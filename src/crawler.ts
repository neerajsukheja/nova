import { chromium, Browser, Page } from 'playwright';
import { join, resolve } from 'path';
import { writeFileSync, readFileSync } from 'fs';
import { createHash } from 'crypto';
import { Logger } from './logger.js';
import {
  CrawlerOptions,
  PageData,
  PageLink,
  LinkedFromEntry,
  SessionState,
  CrawlSession,
  LayoutAnalysis,
  RepeatBlock,
  BlockSegment,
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
      // Prevent localhost and private IPs from being crawled in production
      const hostname = urlObj.hostname || '';
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.startsWith('192.168.') || hostname.startsWith('10.')) {
        this.logger.warn(`Blocked crawl attempt to private IP: ${url}`);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  // Security: Validate path to prevent directory traversal attacks
  private validateFilePath(basePath: string, fullPath: string): boolean {
    const base = resolve(basePath);
    const full = resolve(fullPath);
    return full.startsWith(base);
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

  private generatePageId(normalizedUrl: string): string {
    // Generate deterministic SHA256-based page ID
    const hash = createHash('sha256');
    hash.update(normalizedUrl);
    return hash.digest('hex').substring(0, 16);
  }

  private generateContentHash(html: string): string {
    // Generate SHA256 hash of normalized HTML (removes timestamps, IDs, data attributes)
    let normalized = html;
    // Remove data attributes that might change
    normalized = normalized.replace(/data-[a-z-]+=["'][^"']*["']/gi, '');
    // Remove common timestamp patterns
    normalized = normalized.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^"'\s]*/gi, '');
    // Remove dynamic IDs
    normalized = normalized.replace(/id=["'](?!main|header|footer)[^"']*["']/gi, '');

    const hash = createHash('sha256');
    hash.update(normalized);
    return hash.digest('hex');
  }

  private async analyzeLayoutStructure(page: Page): Promise<LayoutAnalysis> {
    // Hardened layout analysis for enterprise clustering
    // Aggressive DOM simplification, deterministic traversal, wrapper elimination
    return await page.evaluate((): LayoutAnalysis => {
      const result = {
        normalizedDomStructure: '',
        normalizedDomStructureCompressed: '',
        coreStructure: '',
        repeatBlocks: [] as RepeatBlock[],
        blocks: [] as BlockSegment[],
        textLength: 0,
        divCount: 0,
        structuralMetrics: {
          sectionCount: 0,
          formCount: 0,
          tableCount: 0,
          listCount: 0,
          divCount: 0,
          maxDomDepth: 0,
          totalSections: 0,
          totalForms: 0,
          totalTables: 0,
          totalNavs: 0,
          totalHeaders: 0,
          totalFooters: 0,
          totalDivs: 0,
          totalDepth: 0,
        },
        layoutType: 'complex' as 'single-column' | 'two-column' | 'grid' | 'complex',
        contentDensityScore: 0,
        layoutWeightScore: 0,
      };

      // PHASE 3 HARDENED: Only 10 allowed structural tags (removed UL, LI)
      const structuralTags = new Set([
        'HEADER', 'NAV', 'MAIN', 'SECTION', 'ARTICLE', 'ASIDE', 'FOOTER',
        'FORM', 'TABLE', 'DIV'
      ]);
      const coreTags = new Set([
        'HEADER', 'NAV', 'MAIN', 'SECTION', 'ARTICLE', 'ASIDE', 'FOOTER', 'FORM', 'TABLE'
      ]); // Exclude DIV completely from core
      const trivialTags = new Set(['SPAN', 'A']);
      const MAX_DEPTH = 10; // Phase 3: reduced from 12 to 10

      // Helper: Get element depth
      const getElementDepth = (el: Element): number => {
        let depth = 0;
        let current: Element | null = el;
        while (current && current !== document.documentElement) {
          depth++;
          current = current.parentElement;
        }
        return depth;
      };

      // Helper: Check if element is a wrapper div (single child, no id, no class, no role)
      const isWrapperDiv = (el: Element): boolean => {
        if (el.tagName !== 'DIV') return false;
        if (el.children.length !== 1) return false;
        if (el.id) return false;
        if (el.className) return false;
        if (el.getAttribute('role')) return false;
        return true;
      };

      // Helper: Remove wrapper divs recursively
      const removeWrapperDivs = (el: Element): Element => {
        if (isWrapperDiv(el) && el.children.length === 1) {
          const child = el.children[0] as Element;
          return removeWrapperDivs(child);
        }
        return el;
      };

      // PHASE 3 HARDENED: Iterative, deterministic top-down left-right traversal
      // No recursive calls, single traversal pass
      const buildDomStructureIterative = (): string => {
        const stack: Array<{ el: Element; depth: number }> = [
          { el: document.documentElement, depth: 0 }
        ];
        let structure = '';
        const visited = new Set<Element>();

        while (stack.length > 0) {
          const { el, depth } = stack.pop() || { el: document.documentElement, depth: 0 };

          // Skip if visited or depth exceeded
          if (visited.has(el) || depth > MAX_DEPTH) continue;
          visited.add(el);

          const tag = el.tagName;
          if (structuralTags.has(tag)) {
            structure += tag.toLowerCase() + '>';
          }

          // Push children in reverse order for left-to-right processing (due to stack LIFO)
          if (el.children) {
            for (let i = el.children.length - 1; i >= 0; i--) {
              const child = el.children[i] as Element;
              stack.push({ el: child, depth: depth + 1 });
            }
          }
        }

        return structure.replace(/>$/, '');
      };

      // PHASE 3 HARDENED: Iterative core structure (semantic tags only, no DIV)
      const buildCoreStructureIterative = (): string => {
        const stack: Array<{ el: Element; depth: number }> = [
          { el: document.documentElement, depth: 0 }
        ];
        let structure = '';
        const visited = new Set<Element>();

        while (stack.length > 0) {
          const { el, depth } = stack.pop() || { el: document.documentElement, depth: 0 };

          if (visited.has(el) || depth > MAX_DEPTH) continue;
          visited.add(el);

          const tag = el.tagName;
          if (coreTags.has(tag)) {
            structure += tag.toLowerCase() + '>';
          }

          if (el.children) {
            for (let i = el.children.length - 1; i >= 0; i--) {
              const child = el.children[i] as Element;
              stack.push({ el: child, depth: depth + 1 });
            }
          }
        }

        return structure.replace(/>$/, '');
      };

      // PHASE 3 HARDENED: Enhanced tag collapsing (consecutive identical + deep div chains)
      const compressStructure = (structure: string): string => {
        if (!structure) return '';

        let compressed = '';
        const parts = structure.split('>').filter(p => p);
        let i = 0;

        while (i < parts.length) {
          const currentTag = parts[i];
          let count = 1;

          // Count consecutive identical tags
          while (i + count < parts.length && parts[i + count] === currentTag) {
            count++;
          }

          // PHASE 3 HARDENED: Collapse deep div chains (>2 consecutive divs)
          if (currentTag === 'div' && count > 2) {
            compressed += `div{${count}}>`;
          } else if (count > 1) {
            compressed += `${currentTag}{${count}}>`;
          } else {
            compressed += `${currentTag}>`;
          }

          i += count;
        }

        return compressed.replace(/>$/, '');
      };

      // Detect repeat blocks (siblings with similar structure)
      const detectRepeatBlocks = (): RepeatBlock[] => {
        const blocks: RepeatBlock[] = [];
        const blockMap = new Map<string, RepeatBlock>();

        // Single pass through document
        const stack: Array<{ el: Element; depth: number }> = [
          { el: document.documentElement, depth: 0 }
        ];
        const visited = new Set<Element>();

        while (stack.length > 0) {
          const { el, depth } = stack.pop() || { el: document.documentElement, depth: 0 };

          if (visited.has(el) || depth > 6) continue;
          visited.add(el);

          if (el.children && el.children.length >= 3) {
            const signatures = new Map<string, number>();

            for (let i = 0; i < el.children.length; i++) {
              const child = el.children[i] as Element;
              const childTag = child.tagName.toLowerCase();
              const firstGrandchildTag = child.children.length > 0
                ? (child.children[0] as Element).tagName.toLowerCase()
                : '';

              const sig = firstGrandchildTag ? `${childTag}>${firstGrandchildTag}` : childTag;

              if (sig && !trivialTags.has(child.tagName)) {
                signatures.set(sig, (signatures.get(sig) || 0) + 1);
              }
            }

            for (const [sig, count] of signatures) {
              if (count >= 3) {
                const key = `${sig}_${count}`;
                if (!blockMap.has(key)) {
                  blockMap.set(key, {
                    structureSignature: sig,
                    count,
                    depth,
                  });
                }
              }
            }
          }

          if (el.children) {
            for (let i = el.children.length - 1; i >= 0; i--) {
              stack.push({ el: el.children[i] as Element, depth: depth + 1 });
            }
          }
        }

        return Array.from(blockMap.values()).slice(0, 20);
      };

      // Detect content blocks
      const detectBlocks = (): BlockSegment[] => {
        const blocks: BlockSegment[] = [];

        // Hero block
        const hero = document.querySelector('header img, [class*="hero"] img, .hero, [role="banner"] img');
        if (hero && hero.getBoundingClientRect().height > 100) {
          blocks.push({ type: 'hero', depth: getElementDepth(hero) });
        }

        // Form blocks
        const forms = Array.from(document.querySelectorAll('form'));
        for (const form of forms) {
          const inputs = form.querySelectorAll('input, select, textarea');
          if (inputs.length >= 3) {
            blocks.push({ type: 'form', depth: getElementDepth(form), fields: inputs.length });
          }
        }

        // List blocks
        const lists = Array.from(document.querySelectorAll('ul, ol'));
        for (const list of lists) {
          const items = list.querySelectorAll('li');
          if (items.length >= 5) {
            blocks.push({ type: 'list', depth: getElementDepth(list), items: items.length });
          }
        }

        // Table blocks
        const tables = Array.from(document.querySelectorAll('table'));
        for (const table of tables) {
          const rows = table.querySelectorAll('tr');
          if (rows.length >= 3) {
            blocks.push({ type: 'table', depth: getElementDepth(table), items: rows.length });
          }
        }

        // Grid block
        const container = document.querySelector('[class*="grid"], [class*="container"]');
        if (container) {
          const children = Array.from(container.children).filter(
            (child): child is Element => child instanceof Element
          );
          if (children.length >= 3) {
            const widths = children.map(c => c.getBoundingClientRect().width);
            const avgWidth = widths.reduce((a, b) => a + b, 0) / widths.length;
            const similarWidth = widths.filter(w => Math.abs(w - avgWidth) < avgWidth * 0.1).length;
            if (similarWidth >= 3) {
              blocks.push({ type: 'grid', depth: getElementDepth(container), items: similarWidth });
            }
          }
        }

        // Content block
        const articles = Array.from(document.querySelectorAll('article, [class*="content"], main'));
        for (const article of articles) {
          const text = article.textContent || '';
          if (text.length > 500) {
            blocks.push({ type: 'content', depth: getElementDepth(article) });
          }
        }

        return blocks;
      };

      // Calculate content density
      const calculateContentDensity = (): number => {
        const textLength = (document.body.textContent || '').length;
        const divCount = document.querySelectorAll('div').length || 1;
        return textLength / divCount;
      };

      // Detect layout type
      const detectLayoutType = (): 'single-column' | 'two-column' | 'grid' | 'complex' => {
        const mainBlocks = Array.from(document.querySelectorAll('main, [role="main"], section, article'));

        if (mainBlocks.length === 0) return 'complex';

        const rects = mainBlocks.map(el => el.getBoundingClientRect());
        const viewportWidth = window.innerWidth;

        const verticallyStacked = rects.every((rect, i) =>
          i === 0 || rect.top > rects[i - 1].bottom
        );

        if (verticallyStacked && rects.length > 1) return 'single-column';

        const sideByeSide = rects.filter(rect =>
          rect.width > viewportWidth * 0.3 && rect.width < viewportWidth * 0.7
        ).length >= 2;

        if (sideByeSide) return 'two-column';

        const gridItems = rects.filter(rect => rect.width < viewportWidth * 0.35).length;
        if (gridItems >= 3) return 'grid';

        return 'complex';
      };

      // PHASE 3 HARDENED: Single traversal for all metrics
      const collectMetrics = (): void => {
        // Count structural elements
        result.structuralMetrics.totalHeaders = document.querySelectorAll('header').length;
        result.structuralMetrics.totalNavs = document.querySelectorAll('nav').length;
        result.structuralMetrics.totalSections = document.querySelectorAll('section').length;
        result.structuralMetrics.totalForms = document.querySelectorAll('form').length;
        result.structuralMetrics.totalTables = document.querySelectorAll('table').length;
        result.structuralMetrics.totalFooters = document.querySelectorAll('footer').length;
        result.structuralMetrics.totalDivs = document.querySelectorAll('div').length;

        // Calculate total depth
        let maxDepth = 0;
        const stack: Array<{ el: Element; depth: number }> = [
          { el: document.documentElement, depth: 0 }
        ];
        while (stack.length > 0) {
          const { el, depth } = stack.pop() || { el: document.documentElement, depth: 0 };
          maxDepth = Math.max(maxDepth, depth);
          if (el.children) {
            for (let i = el.children.length - 1; i >= 0; i--) {
              stack.push({ el: el.children[i] as Element, depth: depth + 1 });
            }
          }
        }
        result.structuralMetrics.totalDepth = maxDepth;

        // Legacy metrics for backward compatibility
        result.structuralMetrics.sectionCount = result.structuralMetrics.totalSections;
        result.structuralMetrics.formCount = result.structuralMetrics.totalForms;
        result.structuralMetrics.tableCount = result.structuralMetrics.totalTables;
        result.structuralMetrics.listCount = document.querySelectorAll('ul, ol').length;
        result.structuralMetrics.divCount = result.structuralMetrics.totalDivs;
        result.structuralMetrics.maxDomDepth = result.structuralMetrics.totalDepth;
      };

      // Build structures using hardened iterative methods
      result.normalizedDomStructure = buildDomStructureIterative();
      result.coreStructure = buildCoreStructureIterative();
      result.normalizedDomStructureCompressed = compressStructure(result.normalizedDomStructure);

      // Collect all metrics (single pass)
      collectMetrics();

      // Collect text and layout info
      result.textLength = (document.body.textContent || '').length;
      result.divCount = result.structuralMetrics.totalDivs;

      // Collect blocks and repeat patterns
      result.repeatBlocks = detectRepeatBlocks();
      result.blocks = detectBlocks();
      result.contentDensityScore = calculateContentDensity();
      result.layoutType = detectLayoutType();

      // PHASE 3 HARDENED: Calculate layoutWeightScore for clustering stability
      // layoutWeightScore = (repeatBlocks.length * 3) + (blocks.length * 5) + (totalSections * 2) + (totalForms * 4)
      result.layoutWeightScore =
        (result.repeatBlocks.length * 3) +
        (result.blocks.length * 5) +
        (result.structuralMetrics.totalSections * 2) +
        (result.structuralMetrics.totalForms * 4);

      return result;
    });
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
        title: document.title || '',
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
    const rawLinks = await page.evaluate((baseUrlStr: string) => {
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
        const nofollow = (element.getAttribute('rel') || '').includes('nofollow');
        const target = element.getAttribute('target') || '_self';
        links.push({ url: href, text: text.substring(0, 200), internal: false, linkType: 'anchor', nofollow, target });
      });

      return links;
    }, baseUrl);

    // Add normalizedUrl after evaluation
    return rawLinks.map((link: PageLink) => ({ 
      ...link, 
      normalizedUrl: this.normalizeUrl(link.url) 
    }));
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
    baseUrl: string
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

      const currentUrl = page.url();
      const normalizedUrl = this.normalizeUrl(currentUrl);
      const pageId = this.generatePageId(normalizedUrl);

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

      // Compute content hash from HTML
      const html = await page.content();
      const contentHash = this.generateContentHash(html);

      // Analyze layout structure
      const layoutData = await this.analyzeLayoutStructure(page);
      const layoutHash = this.generatePageId(layoutData.normalizedDomStructureCompressed);
        const coreLayoutHash = this.generatePageId(layoutData.coreStructure || '');
      // Extract URL segments
      try {
        const urlObj = new URL(currentUrl);
        const urlSegments = urlObj.pathname
          .split('/')
          .filter(s => s.length > 0)
          .slice(0, 5);
        const urlDepth = urlSegments.length;

        const layoutAnalysis: LayoutAnalysis = {
          layoutHash,
          normalizedDomStructure: layoutData.normalizedDomStructure,
          normalizedDomStructureCompressed: layoutData.normalizedDomStructureCompressed,
          coreLayoutHash,
          layoutType: layoutData.layoutType,
          navigationHash: null,
          urlSegments,
          urlDepth,
          structuralMetrics: layoutData.structuralMetrics,
          repeatBlocks: layoutData.repeatBlocks,
          blocks: layoutData.blocks,
          contentDensityScore: Math.round(layoutData.contentDensityScore * 100) / 100,
          layoutWeightScore: layoutData.layoutWeightScore,
        };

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
          contentHash,
          layoutAnalysis,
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
        this.logger.error(`Error building layout analysis for ${url}`, error as Error);
        // Fallback: return page data without layout analysis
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
          contentHash,
          http: {
            status: response.status(),
            statusText: response.statusText(),
            contentType: response.headers()['content-type'] || 'unknown',
            responseTimeMs: responseTime,
          },
        };
        return pageData;
      }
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
              session.baseUrl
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
