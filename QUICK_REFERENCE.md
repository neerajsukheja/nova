# Nova Web Crawler - Quick Reference

## Installation

```bash
npm install
npm run build
```

## Basic Usage

### Start a New Crawl
```bash
npm run crawl https://example.com
```

### With Options
```bash
npm run crawl https://example.com \
  --depth 2 \
  --parallel 5 \
  --max-pages 100 \
  --verbose
```

### With Authentication
```bash
npm run crawl https://example.com --auth ./examples/login.js
```

### Resume a Session
```bash
npm run start -- resume session_2024_06_15_01
```

### List All Sessions
```bash
npm run start -- list
```

### Show Help
```bash
npm run start
```

## Configuration Options

| Option | Default | Example |
|--------|---------|---------|
| `--depth` | 5 | `--depth 3` |
| `--parallel` | 3 | `--parallel 10` |
| `--max-pages` | 1000 | `--max-pages 500` |
| `--auth` | - | `--auth ./login.js` |
| `--storage` | ./storage | `--storage /tmp/nova` |
| `--verbose` | false | `--verbose` |

## Session ID Format

```
session_YYYY_MM_DD_NN

Example: session_2024_06_15_01
```

## Storage Structure

```
storage/session_ID/
├── page.json              # Main crawl data
├── .session-state.json    # Resume state
├── snapshots/             # Screenshots
└── html/                  # HTML snapshots
```

## Common Tasks

### Small Website (Quick Test)
```bash
npm run crawl https://example.com --depth 1 --max-pages 10
```

### Medium Website
```bash
npm run crawl https://example.com --depth 2 --parallel 5 --max-pages 500
```

### Large Website
```bash
npm run crawl https://example.com --depth 2 --parallel 10 --max-pages 5000
```

### Slow Website
```bash
npm run crawl https://example.com --depth 1 --parallel 2 --max-pages 100
```

### Protected Website
```bash
npm run crawl https://example.com --auth ./examples/login.js --depth 2
```

## Output Format

Each crawl generates:
- `page.json` - Complete crawl data with all pages
- `snapshots/` - PNG screenshots of each page
- `html/` - HTML snapshots of each page
- `.session-state.json` - State for resume functionality

## Troubleshooting

### Session Not Found
```bash
npm run start -- list  # See available sessions
```

### Build Issues
```bash
npm run clean
npm run build
```

### Check Logs
```bash
npm run crawl https://example.com --verbose
```

### Clear Storage
```bash
rm -rf storage/
```

## Performance Tips

1. **Increase parallel**: `--parallel 10` for faster crawling
2. **Reduce depth**: `--depth 1` for limited scope
3. **Limit pages**: `--max-pages 100` for quick tests
4. **Monitor resources**: Check CPU and memory usage
5. **Resume sessions**: Save progress with built-in resume

## API Usage

```typescript
import { Crawler, SessionManager, Logger } from './dist/index.js';

const logger = new Logger();
const sessionManager = new SessionManager('./storage');
const session = sessionManager.createSession('https://example.com');

const crawler = new Crawler({
  baseUrl: 'https://example.com',
  maxDepth: 2,
  parallelInstances: 5,
}, logger);

const pages = await crawler.crawl(session);
```

## Documentation

- **README.md** - Complete user guide
- **CONFIGURATION.md** - Advanced configuration
- **PROJECT_SUMMARY.md** - Project overview
- **IMPLEMENTATION_CHECKLIST.md** - Features checklist
- **examples/login.js** - Auth template
- **examples/programmatic-usage.ts** - API examples

## System Requirements

- Node.js 16+
- 2GB RAM minimum
- 500MB+ disk space for storage
- Modern CPU (multi-core recommended)

## Commands Summary

```bash
# Setup
npm install
npm run build

# Crawl
npm run crawl https://example.com

# Resume
npm run start -- resume session_ID

# List
npm run start -- list

# Help
npm run start

# Clean
npm run clean
```

## Next Steps

1. Read README.md for overview
2. Run: `npm run crawl https://example.com --depth 1 --max-pages 5`
3. Check results in storage/ directory
4. Review page.json for output format
5. Customize with options as needed

---

**Ready to crawl!** 🚀
