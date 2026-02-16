import { Crawler } from './crawler.js';
import { SessionManager } from './sessionManager.js';
import { Logger, LogLevel } from './logger.js';

interface CLIArguments {
  command: 'crawl' | 'resume' | 'list' | 'help';
  url?: string;
  depth?: number;
  parallel?: number;
  maxPages?: number;
  auth?: string;
  storage?: string;
  verbose?: boolean;
  [key: string]: string | number | boolean | undefined;
}

class CLIParser {
  parseArgs(args: string[]): CLIArguments {
    const parsed: CLIArguments = {
      command: 'help',
    };

    if (args.length === 0) {
      return parsed;
    }

    const firstArg = args[0];
    if (['crawl', 'resume', 'list', 'help'].includes(firstArg)) {
      parsed.command = firstArg as 'crawl' | 'resume' | 'list' | 'help';
    }

    for (let i = 1; i < args.length; i++) {
      const arg = args[i];

      if (arg.startsWith('--')) {
        const key = arg.substring(2);
        const nextArg = args[i + 1];

        if (nextArg && !nextArg.startsWith('--')) {
          const value = nextArg;
          // Type conversion for known numeric options
          if (['depth', 'parallel', 'max-pages'].includes(key)) {
            parsed[key.replace(/-/g, '')] = parseInt(value, 10);
          } else {
            parsed[key.replace(/-/g, '')] = value;
          }
          i++;
        } else {
          parsed[key.replace(/-/g, '')] = true;
        }
      } else if (arg.startsWith('-')) {
        const key = arg.substring(1);
        parsed[key] = true;
      } else if (!parsed.url && (parsed.command === 'crawl' || parsed.command === 'resume')) {
        parsed.url = arg;
      }
    }

    return parsed;
  }
}

async function showHelp(): Promise<void> {
  console.log(`
Nova - A Powerful Web Crawler

Usage:
  npm run crawl <url> [options]          Start a new crawl session
  npm run start -- resume <sessionId>    Resume a previous crawl session
  npm run start -- list                  List all session IDs

Options:
  --auth <scriptPath>                    Path to authentication script
  --depth <number>                       Maximum crawl depth (default: 5)
  --parallel <number>                    Number of parallel instances (default: 3)
  --max-pages <number>                   Maximum pages to crawl (default: 1000)
  --storage <path>                       Storage directory (default: ./storage)
  --verbose                              Enable verbose logging

Examples:
  npm run crawl https://example.com
  npm run crawl https://example.com --depth 3 --parallel 5
  npm run crawl https://example.com --auth ./login.js
  npm run start -- resume session_2024_06_01_01
  npm run start -- list
  `);
}

async function crawlCommand(args: CLIArguments, logger: Logger): Promise<void> {
  if (!args.url) {
    console.error('Error: URL is required for crawl command');
    await showHelp();
    process.exit(1);
  }

  try {
    const sessionManager = new SessionManager(args.storage || './storage', logger);
    const session = sessionManager.createSession(args.url, !!args.auth);
    sessionManager.initializeSessionDirs(session.id);

    const crawler = new Crawler(
      {
        baseUrl: args.url,
        maxDepth: args.depth || 5,
        parallelInstances: args.parallel || 3,
        maxPages: args.maxPages || 1000,
        sessionStorageDir: args.storage || './storage',
        authScript: args.auth,
      },
      logger
    );

    const pages = await crawler.crawl(session);
    console.log(`\n✓ Crawl completed successfully`);
    console.log(`  Session ID: ${session.id}`);
    console.log(`  Pages crawled: ${pages.length}`);
    console.log(`  Storage: ${sessionManager.getSessionDir(session.id)}`);
  } catch (error) {
    logger.error('Crawl failed', error as Error);
    process.exit(1);
  }
}

async function resumeCommand(args: CLIArguments, logger: Logger): Promise<void> {
  if (!args.url) {
    console.error('Error: Session ID is required for resume command');
    await showHelp();
    process.exit(1);
  }

  const sessionId = args.url; // In resume, the first positional arg is sessionId
  const sessionManager = new SessionManager(args.storage || './storage', logger);

  if (!sessionManager.sessionExists(sessionId)) {
    console.error(`Error: Session not found: ${sessionId}`);
    process.exit(1);
  }

  try {
    const resumeState = sessionManager.loadSessionState(sessionId);
    const crawlData = sessionManager.loadCrawlData(sessionId);

    if (!resumeState || !crawlData) {
      console.error(`Error: Cannot load session state for ${sessionId}`);
      process.exit(1);
    }

    logger.info(`Resuming session: ${sessionId}`);

    const crawler = new Crawler(
      {
        baseUrl: crawlData.crawlSession.baseUrl,
        maxDepth: crawlData.crawlSession.depth || 5,
        parallelInstances: args.parallel !== undefined ? parseInt(args.parallel as unknown as string) : 3,
        maxPages: crawlData.crawlSession.maxPages || 1000,
        sessionStorageDir: args.storage || './storage',
        authScript: args.auth,
      },
      logger
    );

    const pages = await crawler.crawl(resumeState.session, resumeState);
    console.log(`\n✓ Resume completed successfully`);
    console.log(`  Session ID: ${sessionId}`);
    console.log(`  Total pages crawled: ${pages.length}`);
  } catch (error) {
    logger.error('Resume failed', error as Error);
    process.exit(1);
  }
}

async function listCommand(_args: CLIArguments, logger: Logger): Promise<void> {
  const sessionManager = new SessionManager('./storage', logger);
  const sessions = sessionManager.listSessions();

  if (sessions.length === 0) {
    console.log('No crawl sessions found.');
    return;
  }

  console.log('\nAvailable sessions:');
  sessions.forEach((session) => {
    const crawlData = sessionManager.loadCrawlData(session);
    if (crawlData) {
      console.log(`  ${session}`);
      console.log(`    Base URL: ${crawlData.crawlSession.baseUrl}`);
      console.log(`    Pages crawled: ${crawlData.stats.totalPages}`);
      console.log(`    Started: ${crawlData.crawlSession.startedAt}`);
    }
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const parser = new CLIParser();
  const parsed = parser.parseArgs(args);

  const logLevel = parsed.verbose ? LogLevel.DEBUG : LogLevel.INFO;
  const logger = new Logger(logLevel);

  try {
    switch (parsed.command) {
      case 'crawl':
        await crawlCommand(parsed, logger);
        break;
      case 'resume':
        await resumeCommand(parsed, logger);
        break;
      case 'list':
        await listCommand(parsed, logger);
        break;
      case 'help':
      default:
        await showHelp();
        break;
    }
  } catch (error) {
    logger.error('Unexpected error', error as Error);
    process.exit(1);
  }
}

main();
