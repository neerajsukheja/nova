/**
 * Nova Crawler - Programmatic Usage Example
 * 
 * This example demonstrates how to use Nova's crawler modules directly
 * in your own TypeScript/JavaScript code.
 */

import { Crawler, SessionManager, Logger, LogLevel } from '../dist/index.js';

async function exampleBasicCrawl() {
  console.log('\n=== Example 1: Basic Crawl ===\n');

  // Create a logger with debug level
  const logger = new Logger(LogLevel.INFO);

  // Create a new session
  const sessionManager = new SessionManager('./storage', logger);
  const session = sessionManager.createSession('https://example.com', false);

  // Configure and run crawler
  const crawler = new Crawler(
    {
      baseUrl: 'https://example.com',
      maxDepth: 2,
      parallelInstances: 3,
      maxPages: 50,
      sessionStorageDir: './storage',
    },
    logger
  );

  try {
    const pages = await crawler.crawl(session);
    console.log(`\n✓ Crawl completed successfully`);
    console.log(`  Session ID: ${session.id}`);
    console.log(`  Pages crawled: ${pages.length}`);
    console.log(`  Storage: ${sessionManager.getSessionDir(session.id)}`);
  } catch (error) {
    logger.error('Crawl failed', error as Error);
  }
}

async function exampleAuthenticatedCrawl() {
  console.log('\n=== Example 2: Authenticated Crawl ===\n');

  const logger = new Logger(LogLevel.INFO);
  const sessionManager = new SessionManager('./storage', logger);
  const session = sessionManager.createSession('https://example.com', true);

  const crawler = new Crawler(
    {
      baseUrl: 'https://example.com',
      maxDepth: 2,
      parallelInstances: 3,
      maxPages: 50,
      sessionStorageDir: './storage',
      authScript: './examples/login.js', // Path to your auth script
    },
    logger
  );

  try {
    const pages = await crawler.crawl(session);
    console.log(`\n✓ Authenticated crawl completed`);
    console.log(`  Pages crawled: ${pages.length}`);
  } catch (error) {
    logger.error('Crawl failed', error as Error);
  }
}

async function exampleResumeCrawl() {
  console.log('\n=== Example 3: Resume Crawl ===\n');

  const logger = new Logger(LogLevel.INFO);
  const sessionManager = new SessionManager('./storage', logger);

  // Try to find a previous session
  const sessions = sessionManager.listSessions();
  if (sessions.length === 0) {
    console.log('No previous sessions found. Start a new crawl first.');
    return;
  }

  const sessionId = sessions[0];
  console.log(`Resuming session: ${sessionId}`);

  const resumeState = sessionManager.loadSessionState(sessionId);
  const crawlData = sessionManager.loadCrawlData(sessionId);

  if (!resumeState || !crawlData) {
    console.log('Cannot load session state');
    return;
  }

  const crawler = new Crawler(
    {
      baseUrl: crawlData.crawlSession.baseUrl,
      maxDepth: 3,
      parallelInstances: 5,
      sessionStorageDir: './storage',
    },
    logger
  );

  try {
    const pages = await crawler.crawl(resumeState.session, resumeState);
    console.log(`\n✓ Resume completed`);
    console.log(`  Total pages crawled: ${pages.length}`);
  } catch (error) {
    logger.error('Resume failed', error as Error);
  }
}

async function exampleListSessions() {
  console.log('\n=== Example 4: List Sessions ===\n');

  const sessionManager = new SessionManager('./storage');
  const sessions = sessionManager.listSessions();

  if (sessions.length === 0) {
    console.log('No sessions found');
    return;
  }

  console.log('Available sessions:');
  sessions.forEach((sessionId) => {
    const crawlData = sessionManager.loadCrawlData(sessionId);
    if (crawlData) {
      console.log(`\n  ${sessionId}`);
      console.log(`    Base URL: ${crawlData.crawlSession.baseUrl}`);
      console.log(`    Pages: ${crawlData.stats.totalPages}`);
      console.log(`    Started: ${crawlData.crawlSession.startedAt}`);
    }
  });
}

// Uncomment one of the examples to run
// Note: Make sure to comment out the others before running

// exampleBasicCrawl();
// exampleAuthenticatedCrawl();
// exampleResumeCrawl();
// exampleListSessions();

console.log('Uncomment one of the examples in this file to run it');
