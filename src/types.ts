export interface PageLink {
  url: string;
  normalizedUrl?: string;
  text: string;
  internal: boolean;
  linkType: 'anchor' | 'form' | 'button';
  nofollow: boolean;
  target: string;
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
  id: string; // SHA256 hash of normalizedUrl
  url: string;
  normalizedUrl: string;
  depth: number;
  timestamp: string;
  contentHash: string; // SHA256 hash of normalized page content
  snapshotPath: string;
  domPath: string;
  linkedFrom: LinkedFromEntry[];
  links: PageLink[];
  pageMeta: PageMetadata;
  http: HttpInfo;
  layoutAnalysis?: LayoutAnalysis;
}

export interface RepeatBlock {
  structureSignature: string;
  count: number;
  depth?: number;
}

export interface BlockSegment {
  type: 'hero' | 'form' | 'list' | 'table' | 'grid' | 'content';
  depth: number;
  fields?: number;
  items?: number;
}

export interface StructuralMetrics {
  sectionCount: number;
  formCount: number;
  tableCount: number;
  listCount: number;
  divCount: number;
  maxDomDepth: number;
  // Enhanced metrics for hardened clustering
  totalSections: number;
  totalForms: number;
  totalTables: number;
  totalNavs: number;
  totalHeaders: number;
  totalFooters: number;
  totalDivs: number;
  totalDepth: number;
}

export interface LayoutAnalysis {
  // Original fields (maintained)
  layoutHash?: string;
  normalizedDomStructure: string;
  layoutType?: 'single-column' | 'two-column' | 'grid' | 'complex';
  navigationHash?: string | null;
  urlSegments?: string[];
  urlDepth?: number;
  structuralMetrics: StructuralMetrics;
  repeatBlocks: RepeatBlock[];
  
  // Enterprise clustering fields
  normalizedDomStructureCompressed: string;
  coreLayoutHash?: string;
  coreStructure?: string;
  blocks: BlockSegment[];
  contentDensityScore: number;
  textLength?: number;
  divCount?: number;
  
  // NEW: Hardened clustering signal
  layoutWeightScore: number;
}

export interface CrawlStats {
  totalPages: number;
  totalInternalLinks: number;
  totalExternalLinks: number;
  failedPages: number;
  redirectedPages: number;
  averageResponseTimeMs: number;
}

export interface CrawlSession {
  id: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  baseUrl: string;
  authenticated: boolean;
  crawlVersion: string;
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
