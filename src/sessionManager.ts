import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { CrawlSession, SessionState, PageData, CrawlData } from './types.js';
import { Logger } from './logger.js';

export class SessionManager {
  private storageDir: string;
  private logger: Logger;

  constructor(storageDir: string = './storage', logger?: Logger) {
    this.storageDir = storageDir;
    this.logger = logger || new Logger();
  }

  // Security: Validate path to prevent directory traversal attacks
  private validatePath(requestedPath: string): boolean {
    const basePath = resolve(this.storageDir);
    const fullPath = resolve(requestedPath);
    return fullPath.startsWith(basePath);
  }

  // Security: Sanitize session ID to prevent directory traversal
  private sanitizeSessionId(sessionId: string): string {
    // Session IDs should match format: session_YYYY_MM_DD_NN
    if (!/^session_\d{4}_\d{2}_\d{2}_\d{2}$/.test(sessionId)) {
      throw new Error(`Invalid session ID format: ${sessionId}`);
    }
    return sessionId;
  }

  generateSessionId(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateStr = `${year}_${month}_${day}`;

    let counter = 1;
    while (existsSync(join(this.storageDir, `session_${dateStr}_${String(counter).padStart(2, '0')}`, 'page.json'))) {
      counter++;
    }

    return `session_${dateStr}_${String(counter).padStart(2, '0')}`;
  }

  createSession(
    baseUrl: string,
    authenticated: boolean = false,
    depth?: number,
    maxPages?: number
  ): CrawlSession {
    const sessionId = this.generateSessionId();
    const startedAt = new Date().toISOString();

    return {
      id: sessionId,
      startedAt,
      baseUrl,
      authenticated,
      crawlVersion: '2.0.0',
      depth,
      maxPages,
    };
  }

  getSessionDir(sessionId: string): string {
    const sanitized = this.sanitizeSessionId(sessionId);
    const sessionDir = join(this.storageDir, sanitized);
    if (!this.validatePath(sessionDir)) {
      throw new Error(`Access denied: Invalid path for session ${sessionId}`);
    }
    return sessionDir;
  }

  initializeSessionDirs(sessionId: string): void {
    const sessionDir = this.getSessionDir(sessionId);
    const snapshotsDir = join(sessionDir, 'snapshots');
    const htmlDir = join(sessionDir, 'html');

    [sessionDir, snapshotsDir, htmlDir].forEach((dir) => {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
        this.logger.info(`Created directory: ${dir}`);
      }
    });
  }

  saveSessionState(sessionId: string, state: SessionState): void {
    const sessionDir = this.getSessionDir(sessionId);
    const stateFile = join(sessionDir, '.session-state.json');

    const stateToSave = {
      session: state.session,
      visitedUrls: Array.from(state.visitedUrls),
      pages: state.pages,
      queue: state.queue,
      lastUpdate: new Date().toISOString(),
    };

    writeFileSync(stateFile, JSON.stringify(stateToSave, null, 2));
    this.logger.debug(`Saved session state for ${sessionId}`);
  }

  loadSessionState(sessionId: string): SessionState | null {
    const sessionDir = this.getSessionDir(sessionId);
    const stateFile = join(sessionDir, '.session-state.json');

    if (!existsSync(stateFile)) {
      return null;
    }

    try {
      const data = JSON.parse(readFileSync(stateFile, 'utf-8'));
      return {
        session: data.session,
        visitedUrls: new Set(data.visitedUrls),
        pages: data.pages,
        queue: data.queue,
        lastUpdate: data.lastUpdate,
      };
    } catch (error) {
      this.logger.error(`Failed to load session state for ${sessionId}`, error as Error);
      return null;
    }
  }

  saveCrawlData(sessionId: string, pages: PageData[], session: CrawlSession): void {
    const sessionDir = this.getSessionDir(sessionId);
    const pageFile = join(sessionDir, 'page.json');

    // Compute improved stats
    let totalInternalLinks = 0;
    let totalExternalLinks = 0;
    let failedPages = 0;
    let redirectedPages = 0;
    let totalResponseTimeMs = 0;

    pages.forEach((page) => {
      page.links.forEach((link) => {
        if (link.internal) {
          totalInternalLinks++;
        } else {
          totalExternalLinks++;
        }
      });

      const status = page.http.status;
      if (status >= 400) {
        failedPages++;
      } else if (status >= 300 && status < 400) {
        redirectedPages++;
      }

      totalResponseTimeMs += page.http.responseTimeMs;
    });

    const averageResponseTimeMs = pages.length > 0 ? Math.round(totalResponseTimeMs / pages.length) : 0;

    // Set endedAt and compute durationMs
    const endedAt = new Date().toISOString();
    const startTime = new Date(session.startedAt).getTime();
    const endTime = new Date(endedAt).getTime();
    const durationMs = endTime - startTime;

    const crawlData: CrawlData = {
      crawlSession: {
        ...session,
        endedAt,
        durationMs,
        crawlVersion: '2.0.0',
      },
      stats: {
        totalPages: pages.length,
        totalInternalLinks,
        totalExternalLinks,
        failedPages,
        redirectedPages,
        averageResponseTimeMs,
      },
      pages,
    };

    writeFileSync(pageFile, JSON.stringify(crawlData, null, 2));
    this.logger.info(`Saved crawl data to ${pageFile}`);
  }

  loadCrawlData(sessionId: string): CrawlData | null {
    const sessionDir = this.getSessionDir(sessionId);
    const pageFile = join(sessionDir, 'page.json');

    if (!existsSync(pageFile)) {
      return null;
    }

    try {
      const data = JSON.parse(readFileSync(pageFile, 'utf-8'));
      return data as CrawlData;
    } catch (error) {
      this.logger.error(`Failed to load crawl data for ${sessionId}`, error as Error);
      return null;
    }
  }

  sessionExists(sessionId: string): boolean {
    const sessionDir = this.getSessionDir(sessionId);
    return existsSync(sessionDir);
  }

  listSessions(): string[] {
    const storageDir = this.storageDir;
    if (!existsSync(storageDir)) {
      return [];
    }

    try {
      // Use readdirSync imported above and filter directories that match session_*
      const entries = readdirSync(storageDir, { withFileTypes: true });
      return entries
        .filter((entry): entry is import('fs').Dirent => entry.isDirectory() && entry.name.startsWith('session_'))
        .map((entry) => entry.name);
    } catch (error) {
      this.logger.error('Failed to list sessions', error as Error);
      return [];
    }
  }
}
