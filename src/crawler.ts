import { chromium, Browser, Page } from 'playwright';
import { join } from 'path';
import { writeFileSync, readFileSync } from 'fs';
import { Logger } from './logger.js';
import {
  CrawlerOptions,
  PageData,
  PageLink,
  LinkedFromEntry,
  SessionState,
  CrawlSession,
} from './types.js';
import { SessionManager } from './sessionManager.js';

// Using a Set for faster lookup when checking file extensions
const NON_HTML_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
  '.rar',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.webp',
  '.mp4',
  '.avi',
  '.mov',
  '.mp3',
  '.wav',
  '.exe',
  '.bin',
]);

export class Crawler {
  private options: CrawlerOptions;
  private logger: Logger;
  private sessionManager: SessionManager;
  private browser: Browser | null = null;

  constructor(options: CrawlerOptions, logger?: Logger) {
    this.options = {
      maxDepth: options.maxDepth || 5,
      maxPages: options.maxPages || 10000,
      parallelInstances: options.parallelInstances || 3,
      sessionStorageDir: options.sessionStorageDir || './storage',
      ...options,
    };
    this.logger = logger || new Logger();
    this.sessionManager = new SessionManager(this.options.sessionStorageDir, this.logger);
  }

  private isValidUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      // Check if URL is HTTP or HTTPS
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private isHtmlContent(url: string): boolean {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname.toLowerCase();

      // Check for non-HTML extensions
      for (const ext of NON_HTML_EXTENSIONS) {
        if (pathname.endsWith(ext)) {
          return false;
        }
      }

      // Filter out common non-HTML patterns
      if (
        pathname.includes('/download') ||
        pathname.includes('/file/') ||
        pathname.includes('/media/')
      ) {
        return false;
      }

      return true;
    } catch {
      return true;
    }
  }

  private isInternalLink(url: string, baseUrl: string): boolean {
    try {
      const urlObj = new URL(url);
      const baseObj = new URL(baseUrl);
      return urlObj.hostname === baseObj.hostname;
    } catch {
      return false;
    }
  }

  private normalizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      // Remove fragment
      urlObj.hash = '';
      // Remove common tracking parameters
      const params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
      params.forEach((param) => urlObj.searchParams.delete(param));
      // Normalize hostname and remove default ports for consistent deduping
      urlObj.hostname = urlObj.hostname.toLowerCase();
      if ((urlObj.protocol === 'http:' && urlObj.port === '80') || (urlObj.protocol === 'https:' && urlObj.port === '443')) {
        urlObj.port = '';
      }
      return urlObj.toString().replace(/\/$/, '');
    } catch {
      return url;
    }
  }

  private async loadAuthScript(scriptPath: string, page: Page): Promise<void> {
    try {
      this.logger.info(`Loading authentication script: ${scriptPath}`);
      const scriptContent = readFileSync(scriptPath, 'utf-8');
      await page.evaluate(scriptContent);
      this.logger.info('Authentication script executed successfully');
    } catch (error) {
      this.logger.error(`Failed to execute auth script: ${scriptPath}`, error as Error);
      throw error;
    }
  }

  private async waitForPageLoad(page: Page): Promise<void> {
    try {
      // Try primary strategy: wait for networkidle
      await page.waitForLoadState('networkidle', { timeout: 30000 });
    } catch (error) {
      this.logger.warn(
        `Network idle timeout, falling back to domcontentloaded for ${page.url()}`
      );
      try {
        // Fallback strategy: wait for domcontentloaded
        await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
      } catch (error2) {
        this.logger.warn(
          `Domcontentloaded also timed out for ${page.url()}, proceeding with current state`
        );
      }
    }
  }

  private async extractPageMetadata(page: Page): Promise<any> {
    return await page.evaluate(() => {
      const getMetaContent = (name: string): string => {
        const meta = document.querySelector(`meta[name="${name}"], meta[property="${name}"]`) as HTMLMetaElement;
        return meta?.getAttribute('content') || '';
      };

      return {
        title: (document as any).title || '',
        description: getMetaContent('description'),
        canonical: (document.querySelector('link[rel="canonical"]') as HTMLLinkElement)?.getAttribute('href') || '',
        language: document.documentElement.lang || '',
        viewport: getMetaContent('viewport'),
      };
    });
  }

  private async extractLinks(page: Page, baseUrl: string): Promise<PageLink[]> {
    // Run link extraction inside the page to avoid round-trips.
    // Precompute base URL object once for efficiency.
    return await page.evaluate((baseUrlStr: string) => {
      const links: PageLink[] = [];
      const seenUrls = new Set<string>();
      let baseObj: URL | null = null;
      try {
        baseObj = new URL(baseUrlStr);
      } catch {
        baseObj = null;
      }

      const elements = document.querySelectorAll('a[href]');
      elements.forEach((element: Element) => {
        let href = element.getAttribute('href') || '';

        // Skip empty hrefs and anchors
        if (!href || href.startsWith('#')) {
          return;
        }

        // Handle relative and absolute URLs
        if (href.startsWith('/')) {
          if (baseObj) {
            href = `${baseObj.protocol}//${baseObj.hostname}${href}`;
          } else {
            return;
          }
        } else if (href.startsWith('http://') || href.startsWith('https://')) {
          // Absolute URL, use as-is
        } else if (href.startsWith('mailto:') || href.startsWith('tel:')) {
          // Keep as-is for non-http links
        } else {
          // Relative path
          if (baseObj) {
            try {
              href = new URL(href, baseUrlStr).toString();
            } catch {
              return;
            }
          } else {
            return;
          }
        }

        // Avoid duplicates
        if (seenUrls.has(href)) return;
        seenUrls.add(href);

        const text = element.textContent?.trim() || '';
        links.push({ url: href, text: text.substring(0, 200), internal: false });
      });

      return links;
    }, baseUrl);
  }

  private async capturePage(page: Page, sessionId: string, pageId: string): Promise<string> {
    const snapshotPath = join(
      this.sessionManager.getSessionDir(sessionId),
      'snapshots',
      `${pageId}.png`
    );

    try {
      await page.screenshot({ path: snapshotPath, fullPage: true });
      this.logger.debug(`Screenshot saved: ${snapshotPath}`);
      return snapshotPath;
    } catch (error) {
      this.logger.warn(`Failed to capture screenshot for page ${pageId}`);
      return snapshotPath;
    }
  }

  private async captureHtmlSnapshot(page: Page, sessionId: string, pageId: string): Promise<string> {
    const domPath = join(
      this.sessionManager.getSessionDir(sessionId),
      'html',
      `${pageId}.html`
    );

    try {
      const html = await page.content();
      writeFileSync(domPath, html);
      this.logger.debug(`HTML snapshot saved: ${domPath}`);
      return domPath;
    } catch (error) {
      this.logger.warn(`Failed to capture HTML snapshot for page ${pageId}`);
      return domPath;
    }
  }

  private async crawlPage(
    page: Page,
    url: string,
    depth: number,
    linkedFrom: LinkedFromEntry[],
    sessionId: string,
    baseUrl: string,
    pageIdCounter: () => string
  ): Promise<PageData | null> {
    try {
      const startTime = Date.now();

      // Navigate to page
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

      if (!response) {
        this.logger.warn(`Failed to navigate to ${url}: no response`);
        return null;
      }

      const responseTime = Date.now() - startTime;

      // Wait for page to fully load
      await this.waitForPageLoad(page);

      const pageId = pageIdCounter();
      const currentUrl = page.url();
      const normalizedUrl = this.normalizeUrl(currentUrl);

      // Extract page metadata
      const pageMeta = await this.extractPageMetadata(page);

      // Extract links
      const rawLinks = await this.extractLinks(page, baseUrl);
      const links = rawLinks.map((link) => ({
        ...link,
        internal: this.isInternalLink(link.url, baseUrl),
      }));

      // Capture screenshot and HTML
      const snapshotPath = await this.capturePage(page, sessionId, pageId);
      const domPath = await this.captureHtmlSnapshot(page, sessionId, pageId);

      const pageData: PageData = {
        id: pageId,
        url: currentUrl,
        normalizedUrl,
        depth,
        timestamp: new Date().toISOString(),
        snapshotPath,
        domPath,
        linkedFrom,
        links,
        pageMeta,
        http: {
          status: response.status(),
          statusText: response.statusText(),
          contentType: response.headers()['content-type'] || 'unknown',
          responseTimeMs: responseTime,
        },
      };

      this.logger.info(
        `Crawled [Depth ${depth}] ${pageData.url} (${pageData.http.status}) in ${responseTime}ms`
      );
      return pageData;
    } catch (error) {
      this.logger.error(`Error crawling page ${url}`, error as Error);
      return null;
    }
  }

  private async processQueue(
    queue: Array<{ url: string; depth: number; linkedFrom: LinkedFromEntry[] }>,
    visitedUrls: Set<string>,
    pages: PageData[],
    session: CrawlSession,
    sessionId: string
  ): Promise<void> {
    let pageIdCounter = 0;
    const pageId = () => String(++pageIdCounter + pages.length);

    const processQueue = async (parallelCount: number): Promise<void> => {
      // Process URLs in batches of `parallelCount`.
      // To avoid race conditions when multiple items in the same batch normalize to the same URL,
      // we first synchronously dedupe within the batch and mark normalized URLs as visited,
      // then perform the async page crawls for the remaining items.
      while (queue.length > 0) {
        // Check max pages limit
        if (this.options.maxPages && pages.length >= this.options.maxPages) {
          this.logger.info(`Reached maximum pages limit: ${this.options.maxPages}`);
          break;
        }

        // Get batch of URLs to process
        const batch = queue.splice(0, parallelCount);
        
        // Synchronously check for duplicates within batch and mark as visited
        const itemsToProcess: Array<{ item: typeof batch[0]; normalizedUrl: string }> = [];
        for (const item of batch) {
          const normalizedUrl = this.normalizeUrl(item.url);
          
          if (visitedUrls.has(normalizedUrl)) {
            this.logger.debug(`URL already visited: ${item.url}`);
            // Update linkedFrom for duplicate URL
            const existingPage = pages.find((p) => p.normalizedUrl === normalizedUrl);
            if (existingPage) {
              item.linkedFrom.forEach((link) => {
                if (!existingPage.linkedFrom.some((l) => l.url === link.url)) {
                  existingPage.linkedFrom.push(link);
                }
              });
            }
          } else {
            visitedUrls.add(normalizedUrl);
            itemsToProcess.push({ item, normalizedUrl });
          }
        }
        
        const promises = itemsToProcess.map(async ({ item, normalizedUrl }) => {
          const { url, depth, linkedFrom } = item;

          if (!this.isHtmlContent(url)) {
            this.logger.debug(`Skipping non-HTML content: ${url}`);
            return;
          }

          if (depth > (this.options.maxDepth || 5)) {
            this.logger.debug(`Max depth reached for ${url}`);
            return;
          }

          const page = await this.browser!.newPage();
          try {
            const pageData = await this.crawlPage(
              page,
              url,
              depth,
              linkedFrom,
              sessionId,
              session.baseUrl,
              pageId
            );

            if (pageData) {
              // Prevent duplicates at insertion time in case of race conditions
              const existing = pages.find((p) => p.normalizedUrl === pageData.normalizedUrl);
              if (existing) {
                pageData.linkedFrom.forEach((link) => {
                  if (!existing.linkedFrom.some((l) => l.url === link.url && l.text === link.text)) {
                    existing.linkedFrom.push(link);
                  }
                });
              } else {
                pages.push(pageData);
              }

              // Add new links to queue
              pageData.links.forEach((link) => {
                const normalizedLinkUrl = this.normalizeUrl(link.url);
                if (
                  link.internal &&
                  this.isValidUrl(link.url) &&
                  !visitedUrls.has(normalizedLinkUrl) &&
                  !queue.some((q) => this.normalizeUrl(q.url) === normalizedLinkUrl)
                ) {
                  queue.push({
                    url: link.url,
                    depth: depth + 1,
                    linkedFrom: [{ url: pageData.url, text: link.text }],
                  });
                }
              });
            }
          } finally {
            await page.close();
          }
        });

        await Promise.all(promises);

        // Save state periodically
        this.sessionManager.saveSessionState(sessionId, {
          session,
          visitedUrls,
          pages,
          queue,
          lastUpdate: new Date().toISOString(),
        });
      }
    };

    await processQueue(this.options.parallelInstances!);
  }

  async crawl(
    session: CrawlSession,
    resumeState?: SessionState
  ): Promise<PageData[]> {
    const sessionId = session.id;
    this.sessionManager.initializeSessionDirs(sessionId);

    this.logger.info(`Starting crawl session: ${sessionId}`);
    this.logger.info(`Base URL: ${session.baseUrl}`);
    this.logger.info(`Parallel instances: ${this.options.parallelInstances}`);

    this.browser = await chromium.launch();

    try {
      let visitedUrls: Set<string>;
      let pages: PageData[];
      let queue: Array<{ url: string; depth: number; linkedFrom: LinkedFromEntry[] }>;

      if (resumeState) {
        this.logger.info(`Resuming from session state`);
        visitedUrls = resumeState.visitedUrls;
        pages = resumeState.pages;
        queue = resumeState.queue;
        this.logger.info(`Resumed with ${pages.length} pages and ${queue.length} queued URLs`);
      } else {
        visitedUrls = new Set<string>();
        pages = [];
        queue = [
          {
            url: session.baseUrl,
            depth: 0,
            linkedFrom: [],
          },
        ];
      }

      // If authentication is required, set up before crawling
      if (session.authenticated && this.options.authScript) {
        const page = await this.browser.newPage();
        try {
          await page.goto(session.baseUrl, { waitUntil: 'domcontentloaded' });
          await this.loadAuthScript(this.options.authScript, page);
          // Cookies and auth state are now set for all pages from this context
        } finally {
          await page.close();
        }
      }

      // Process queue
      await this.processQueue(queue, visitedUrls, pages, session, sessionId);

      // Save final crawl data
      this.sessionManager.saveCrawlData(sessionId, pages, session);

      this.logger.info(
        `Crawl session completed. Total pages crawled: ${pages.length}`
      );
      return pages;
    } finally {
      if (this.browser) {
        await this.browser.close();
      }
    }
  }
}
