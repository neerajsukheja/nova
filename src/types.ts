export interface PageLink {
  url: string;
  text: string;
  internal: boolean;
}

export interface LinkedFromEntry {
  url: string;
  text: string;
}

export interface PageMetadata {
  title: string;
  description: string;
  canonical: string;
  language: string;
  viewport: string;
}

export interface HttpInfo {
  status: number;
  statusText: string;
  contentType: string;
  responseTimeMs: number;
}

export interface PageData {
  id: string;
  url: string;
  normalizedUrl: string;
  depth: number;
  timestamp: string;
  snapshotPath: string;
  domPath: string;
  linkedFrom: LinkedFromEntry[];
  links: PageLink[];
  pageMeta: PageMetadata;
  http: HttpInfo;
}

export interface CrawlStats {
  totalPages: number;
  totalLinksExtracted?: number;
  totalExternalLinks?: number;
}

export interface CrawlSession {
  id: string;
  startedAt: string;
  baseUrl: string;
  authenticated: boolean;
  depth?: number;
  maxPages?: number;
}

export interface CrawlData {
  crawlSession: CrawlSession;
  stats: CrawlStats;
  pages: PageData[];
}

export interface SessionState {
  session: CrawlSession;
  visitedUrls: Set<string>;
  pages: PageData[];
  queue: Array<{ url: string; depth: number; linkedFrom: LinkedFromEntry[] }>;
  lastUpdate: string;
}

export interface CrawlerOptions {
  maxDepth?: number;
  maxPages?: number;
  parallelInstances?: number;
  authScript?: string;
  baseUrl: string;
  screenshotsDir?: string;
  htmlDir?: string;
  sessionStorageDir?: string;
}
