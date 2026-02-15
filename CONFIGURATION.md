# Nova Configuration Guide

This guide provides detailed information about configuring and using the Nova web crawler.

## Table of Contents

1. [Installation](#installation)
2. [Basic Configuration](#basic-configuration)
3. [Advanced Configuration](#advanced-configuration)
4. [Authentication](#authentication)
5. [Storage Management](#storage-management)
6. [Performance Optimization](#performance-optimization)
7. [Troubleshooting](#troubleshooting)

## Installation

### Prerequisites

- Node.js (v16 or higher)
- npm (v8 or higher)

### Quick Start

```bash
# Clone or download the project
cd nova-parallel

# Install dependencies
npm install

# Build the project
npm run build

# Run a test crawl
npm run crawl https://example.com --depth 1 --max-pages 5
```

## Basic Configuration

### Command-Line Options

#### URL (Required for crawl)
```bash
npm run crawl https://example.com
```

#### Depth Control
Controls how deep the crawler will follow links.
```bash
# Crawl 3 levels deep (default is 5)
npm run crawl https://example.com --depth 3
```

**Recommended Depths:**
- `--depth 1`: Homepage and first-level pages only
- `--depth 2`: Most effective for typical websites
- `--depth 3`: Larger sites with multiple sections
- `--depth 5+`: Research or comprehensive analysis

#### Parallel Processing
Controls the number of pages processed simultaneously.
```bash
# Use 10 parallel instances (default is 3)
npm run crawl https://example.com --parallel 10
```

**Performance Considerations:**
- `--parallel 1`: Slowest but lowest resource usage
- `--parallel 3`: Good balance (default)
- `--parallel 5-10`: Faster for large sites
- `--parallel 15+`: May require significant system resources

#### Maximum Pages
Limits the total number of pages to crawl.
```bash
# Crawl at most 100 pages
npm run crawl https://example.com --max-pages 100
```

#### Storage Directory
Specify where to store crawl data.
```bash
# Use custom storage location
npm run crawl https://example.com --storage /path/to/storage
```

#### Verbose Logging
Enable detailed debug output.
```bash
# Show all debug messages
npm run crawl https://example.com --verbose
```

### Session Management

#### View All Sessions
```bash
npm run start -- list
```

Output:
```
Available sessions:
  session_2024_06_15_01
    Base URL: https://example.com
    Pages: 42
    Started: 2024-06-15T10:30:00Z

  session_2024_06_15_02
    Base URL: https://another-site.com
    Pages: 125
    Started: 2024-06-15T14:20:00Z
```

#### Resume a Session
```bash
npm run start -- resume session_2024_06_15_01
```

## Advanced Configuration

### Authentication

Create an authentication script to handle login:

```javascript
// auth-script.js
async function authenticate() {
  // Navigate to login page if needed
  await page.goto('https://example.com/login');

  // Fill in credentials
  await page.fill('input[type="email"]', process.env.LOGIN_EMAIL || 'your-email@example.com');
  await page.fill('input[type="password"]', process.env.LOGIN_PASSWORD || 'your-password');

  // Click submit
  await page.click('button[type="submit"]');

  // Wait for navigation
  await page.waitForLoadState('networkidle');
}

authenticate();
```

Run with authentication:
```bash
npm run crawl https://example.com --auth ./auth-script.js
```

### Programmatic API

Use Nova in your own code:

```typescript
import { Crawler, SessionManager, Logger, LogLevel } from './dist/index.js';

const logger = new Logger(LogLevel.INFO);
const sessionManager = new SessionManager('./storage');
const session = sessionManager.createSession('https://example.com');

const crawler = new Crawler({
  baseUrl: 'https://example.com',
  maxDepth: 3,
  parallelInstances: 5,
  maxPages: 1000
}, logger);

const pages = await crawler.crawl(session);
console.log(`Crawled ${pages.length} pages`);
```

## Storage Management

### Directory Structure

```
storage/
├── session_2024_06_15_01/
│   ├── page.json              # Main crawl data
│   ├── .session-state.json    # Resume state
│   ├── snapshots/             # Page screenshots
│   │   ├── 1.png
│   │   ├── 2.png
│   │   └── ...
│   └── html/                  # HTML snapshots
│       ├── 1.html
│       ├── 2.html
│       └── ...
└── session_2024_06_15_02/
    └── ...
```

### Session ID Format

Format: `session_YYYY_MM_DD_NN`

- `YYYY`: 4-digit year
- `MM`: 2-digit month (01-12)
- `DD`: 2-digit day (01-31)
- `NN`: 2-digit counter for same-day sessions

Examples:
- `session_2024_06_15_01` (first crawl on June 15, 2024)
- `session_2024_06_15_02` (second crawl on June 15, 2024)

### Cleanup

Remove old sessions to free up disk space:

```bash
# Remove a specific session (replace with actual session ID)
rm -rf storage/session_2024_06_01_01

# Remove all sessions
rm -rf storage/*
```

## Performance Optimization

### For Large Websites

```bash
npm run crawl https://example.com \
  --depth 2 \
  --parallel 10 \
  --max-pages 5000 \
  --storage /fast-ssd/storage
```

### For Slow Websites

```bash
npm run crawl https://example.com \
  --depth 2 \
  --parallel 2 \
  --max-pages 500
```

### For Memory-Constrained Systems

```bash
npm run crawl https://example.com \
  --depth 1 \
  --parallel 2 \
  --max-pages 100
```

### Monitoring Progress

Use verbose logging to see real-time progress:

```bash
npm run crawl https://example.com --verbose
```

### Resuming Interrupted Crawls

If a crawl is interrupted:

1. Stop the process (Ctrl+C)
2. The current state is automatically saved
3. Resume with: `npm run start -- resume session_ID`

The crawler will continue from where it left off without re-crawling visited pages.

## Troubleshooting

### Session Not Found

```bash
# Check available sessions
npm run start -- list

# Verify session directory exists
ls -la storage/session_YYYY_MM_DD_NN
```

### Slow Performance

1. **Reduce parallel instances**: Use `--parallel 2`
2. **Reduce depth**: Use `--depth 1`
3. **Limit pages**: Use `--max-pages 100`
4. **Check system resources**: Monitor CPU and memory

### Missing Screenshots or HTML

1. Check disk space: `df -h`
2. Verify permissions: `chmod 755 storage/`
3. Check logs: `npm run crawl https://example.com --verbose`

### Authentication Failures

1. Verify credentials in auth script
2. Check if login page structure has changed
3. Add more wait times: `await page.waitForTimeout(1000)`
4. Test auth script manually

### Network Timeouts

1. Increase parallel instances: `--parallel 1`
2. The crawler has built-in fallback strategies
3. Check website status separately

### Out of Memory

1. Reduce parallel instances: `--parallel 2`
2. Reduce max pages: `--max-pages 500`
3. Resume session in smaller batches
4. Increase Node.js heap: `NODE_OPTIONS=--max-old-space-size=4096 npm run crawl ...`

## Environment Variables

Set credentials securely:

```bash
# .env file or shell
export LOGIN_EMAIL="user@example.com"
export LOGIN_PASSWORD="secure_password"

npm run crawl https://example.com --auth ./auth-script.js
```

## Best Practices

1. **Start Small**: Test with `--depth 1 --max-pages 10` first
2. **Monitor Resources**: Watch CPU and memory during crawls
3. **Use Reasonable Delays**: Don't hammer servers
4. **Respect robots.txt**: Check website crawling policies
5. **Save Session IDs**: Keep track of important sessions for resume
6. **Regular Backups**: Backup storage directory for important data
7. **Update Scripts**: Keep auth scripts synchronized with website changes

## Support

For issues or questions:
1. Check this guide
2. Review README.md
3. Check verbose logs: `npm run crawl ... --verbose`
4. Inspect stored session data in `storage/`
