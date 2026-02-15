# Nova - Advanced Web Crawler

A powerful, modular web crawler built with TypeScript and Playwright. Nova provides parallel page processing, authentication support, session management, and comprehensive data extraction capabilities.

## Features

- **Parallel Processing**: Process multiple pages simultaneously (default 3 instances)
- **Public & Authenticated Mode**: Crawl both public websites and sites requiring login
- **Full Page Loading**: Ensures dynamic content is fully loaded before capturing data
- **Media Capture**: Automatically captures screenshots and HTML snapshots
- **Metadata Extraction**: Extracts title, description, canonical URL, language, and viewport
- **Link Analysis**: Extracts and categorizes internal and external links
- **Duplicate Handling**: Avoids re-crawling the same URL while updating reference data
- **Pagination Support**: Handles pagination and dynamic content loading
- **Session Management**: Each crawl session has a unique ID with automatic numbering
- **Resume Capability**: Resume interrupted crawls from where they left off
- **Smart Page Loading**: Primary strategy (networkidle) with fallback to domcontentloaded
- **Performance Metrics**: Tracks response time for each page
- **Non-HTML Filtering**: Automatically skips PDFs, images, videos, and other non-HTML content
- **Domain Limiting**: Only crawls within the same domain
- **Robust Error Handling**: Comprehensive logging and error recovery

## Installation

```bash
npm install
```

## Building

```bash
npm run build
```

## Usage

### Start a New Crawl Session

```bash
npm run crawl https://example.com
```

### Crawl with Options

```bash
# Set crawl depth
npm run crawl https://example.com --depth 3

# Set parallel instances
npm run crawl https://example.com --parallel 5

# Limit total pages
npm run crawl https://example.com --max-pages 500

# Enable verbose logging
npm run crawl https://example.com --verbose
```

### Authenticated Crawling

Create an authentication script (`login.js`):

```javascript
// login.js - Example authentication script
async function authenticate() {
  // Find and fill login form
  await page.fill('input[type="email"]', 'your-email@example.com');
  await page.fill('input[type="password"]', 'your-password');

  // Submit form
  await page.click('button[type="submit"]');

  // Wait for navigation
  await page.waitForLoadState('networkidle');
}

authenticate();
```

Then run with authentication:

```bash
npm run crawl https://example.com --auth ./login.js
```

### Resume a Previous Session

```bash
npm run start -- resume session_2024_06_01_01
```

### List All Sessions

```bash
npm run start -- list
```

### View Help

```bash
npm run start
```

## Session ID Format

Sessions are automatically assigned unique IDs in the format:
```
session_YYYY_MM_DD_NN
```

Where:
- `YYYY`: Year
- `MM`: Month (01-12)
- `DD`: Day (01-31)
- `NN`: Sequential counter for multiple crawls on the same day

Example: `session_2024_06_01_01`, `session_2024_06_01_02`

## Storage Structure

```
storage/
├── session_2024_06_01_01/
│   ├── page.json              # Crawl data with all page information
│   ├── .session-state.json    # Session state for resume functionality
│   ├── snapshots/
│   │   ├── 1.png
│   │   ├── 2.png
│   │   └── ...
│   └── html/
│       ├── 1.html
│       ├── 2.html
│       └── ...
└── session_2024_06_01_02/
    └── ...
```

## Output Format

The `page.json` file contains a structured record of the crawl:

```json
{
  "crawlSession": {
    "id": "session_2024_06_01_01",
    "startedAt": "2024-06-01T12:00:00Z",
    "baseUrl": "https://example.com/",
    "authenticated": false
  },
  "stats": {
    "totalPages": 42
  },
  "pages": [
    {
      "id": "1",
      "url": "https://example.com/",
      "normalizedUrl": "https://example.com",
      "depth": 0,
      "timestamp": "2024-06-01T12:00:00Z",
      "snapshotPath": "/storage/session_2024_06_01_01/snapshots/1.png",
      "domPath": "/storage/session_2024_06_01_01/html/1.html",
      "linkedFrom": [],
      "links": [
        {
          "url": "https://example.com/about",
          "text": "About Us",
          "internal": true
        }
      ],
      "pageMeta": {
        "title": "Example Website",
        "description": "Welcome to example.com",
        "canonical": "https://example.com/",
        "language": "en",
        "viewport": "width=device-width, initial-scale=1"
      },
      "http": {
        "status": 200,
        "statusText": "OK",
        "contentType": "text/html; charset=utf-8",
        "responseTimeMs": 234
      }
    }
  ]
}
```

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `--depth` | 5 | Maximum crawl depth |
| `--parallel` | 3 | Number of parallel page processing instances |
| `--max-pages` | 1000 | Maximum number of pages to crawl |
| `--auth` | - | Path to authentication script |
| `--storage` | ./storage | Storage directory for crawl data |
| `--verbose` | false | Enable debug logging |

## API Usage

You can also use Nova programmatically:

```typescript
import { Crawler, SessionManager, Logger } from './src/index.js';

const logger = new Logger();
const sessionManager = new SessionManager('./storage', logger);

// Create a new session
const session = sessionManager.createSession('https://example.com', false);

// Configure and run crawler
const crawler = new Crawler({
  baseUrl: 'https://example.com',
  maxDepth: 3,
  parallelInstances: 5,
  maxPages: 100,
}, logger);

const pages = await crawler.crawl(session);
console.log(`Crawled ${pages.length} pages`);
```

## Filtering Rules

### Non-HTML Content
The crawler automatically skips and doesn't log:
- Documents: .pdf, .doc, .docx, .xls, .xlsx, .ppt, .pptx
- Archives: .zip, .rar
- Images: .png, .jpg, .jpeg, .gif, .svg, .webp
- Videos: .mp4, .avi, .mov
- Audio: .mp3, .wav
- Executables: .exe, .bin

### Link Types Skipped
- `mailto:` links
- `tel:` links
- Hash fragments (#)

### Special Handling
- Tracking parameters (utm_*) are removed from URLs
- Trailing slashes are normalized
- Duplicate URLs are tracked but not re-crawled

## Page Loading Strategy

1. **Primary Strategy**: Waits for `networkidle` (30s timeout)
2. **Fallback 1**: If networkidle fails, waits for `domcontentloaded` (10s timeout)
3. **Fallback 2**: If both fail, proceeds with current page state

This ensures maximum content capture while preventing timeouts on slow-loading pages.

## Error Handling

The crawler includes comprehensive error handling:
- Invalid URLs are skipped with warnings
- Network errors are logged and don't interrupt the crawl
- Timeout errors trigger fallback strategies
- Failed screenshots/snapshots are logged but don't block crawling
- Session state is periodically saved for recovery

## Performance Tips

1. **Adjust Parallel Instances**: Use `--parallel 10` for faster crawling (higher CPU usage)
2. **Set Appropriate Depth**: Use `--depth 2` or `--depth 3` for larger sites
3. **Limit Pages**: Use `--max-pages 500` to crawl a representative sample
4. **Monitor Resources**: Each parallel instance uses one browser context

## Troubleshooting

### Session Resume Not Working
- Verify the session ID exists: `npm run start -- list`
- Check that the storage directory contains the session folder
- Ensure `.session-state.json` exists in the session folder

### Slow Crawling
- Reduce `--parallel` to match your system resources
- Decrease `--depth` to limit crawl scope
- Use `--max-pages` to limit total pages

### Missing Screenshots or HTML
- Check disk space availability
- Verify storage directory permissions
- Review error logs for capture failures

## Development

### Project Structure

```
src/
├── crawler.ts           # Core crawler logic
├── sessionManager.ts    # Session management
├── logger.ts           # Logging utilities
├── types.ts            # TypeScript interfaces
├── cli.ts              # Command-line interface
└── index.ts            # Module exports
```

### Building

```bash
npm run build
```

### Cleaning

```bash
npm run clean
```

## License

MIT
