# Nova Web Crawler - Project Instructions

## Project Overview

Nova is a powerful, modular web crawler built with TypeScript and Playwright. It provides parallel page processing, authentication support, session management, and comprehensive data extraction capabilities.

## Project Structure

```
nova-parallel/
├── src/
│   ├── crawler.ts           # Core crawler engine
│   ├── sessionManager.ts    # Session and storage management
│   ├── logger.ts            # Logging utilities
│   ├── types.ts             # TypeScript interfaces and types
│   ├── cli.ts               # Command-line interface
│   └── index.ts             # Main exports
├── examples/
│   ├── login.js             # Authentication script template
│   └── programmatic-usage.ts # API usage examples
├── dist/                    # Compiled JavaScript (generated)
├── storage/                 # Crawl session storage (generated)
├── package.json
├── tsconfig.json
├── README.md
├── CONFIGURATION.md
└── .gitignore
```

## Key Components

### 1. Crawler (`src/crawler.ts`)
- **Parallel Processing**: Processes 3 pages concurrently by default
- **Page Loading**: Smart fallback strategy (networkidle → domcontentloaded)
- **Data Extraction**: Captures metadata, links, screenshots, and HTML
- **Duplicate Handling**: Tracks visited URLs to avoid re-crawling
- **Non-HTML Filtering**: Automatically skips PDFs, images, videos, etc.
- **Response Timing**: Tracks performance metrics for each page

### 2. Session Manager (`src/sessionManager.ts`)
- **Session Creation**: Generates unique session IDs (session_YYYY_MM_DD_NN)
- **State Management**: Saves and resumes crawl sessions
- **Storage Organization**: Manages folder structure for each session
- **Data Persistence**: Stores crawl data in JSON format

### 3. Logger (`src/logger.ts`)
- **Log Levels**: DEBUG, INFO, WARN, ERROR
- **Formatted Output**: Timestamps and severity levels
- **Flexible Configuration**: Adjustable verbosity

### 4. CLI Interface (`src/cli.ts`)
- **Commands**: crawl, resume, list
- **Options Parsing**: Flexible argument handling
- **Help System**: Comprehensive usage information

## Installation & Setup

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Run help
npm run start
```

## Common Commands

```bash
# Start a new crawl
npm run crawl https://example.com

# With options
npm run crawl https://example.com --depth 3 --parallel 5

# With authentication
npm run crawl https://example.com --auth ./login.js

# List sessions
npm run start -- list

# Resume session
npm run start -- resume session_2024_06_15_01
```

## Session Format

Sessions are stored with unique IDs:
- Format: `session_YYYY_MM_DD_NN`
- Example: `session_2024_06_15_01`, `session_2024_06_15_02`

Each session contains:
- `page.json`: Complete crawl data
- `.session-state.json`: State for resuming
- `snapshots/`: Page screenshots
- `html/`: HTML snapshots

## Important Features

### Parallel Processing
- Default: 3 concurrent pages
- Configurable: `--parallel N`
- Each instance processes one page independently

### Smart Page Loading
1. **Try**: Wait for networkidle (30s timeout)
2. **Fallback**: If failed, wait for domcontentloaded (10s)
3. **Final**: If both fail, proceed with current state

### Session Resume
- Interrupted crawls are automatically saved
- Resume from last checkpoint: `npm run start -- resume session_ID`
- Avoids re-crawling visited pages

### Content Filtering
**Skipped File Types:**
- PDFs, docs, presentations
- Images (PNG, JPG, SVG, etc.)
- Videos, audio
- Executables

**Filtered Links:**
- Non-HTML URLs not added to crawl queue
- External links logged but not crawled
- Only same-domain URLs are followed

## Development Guidelines

### Adding New Features

1. **Extend Crawler**: Add methods to `src/crawler.ts`
2. **Update Types**: Add interfaces to `src/types.ts`
3. **Add CLI Options**: Extend parser in `src/cli.ts`
4. **Build**: `npm run build`
5. **Test**: `npm run crawl https://test-site.com`

### Error Handling

- All functions have try-catch blocks
- Errors are logged with context
- Crawls continue despite individual page failures
- Session state is preserved for resume

### Code Style

- TypeScript with strict mode
- Async/await for asynchronous code
- Clear function documentation
- Modular architecture

## Testing

### Quick Test
```bash
npm run build
npm run crawl https://example.com --depth 1 --max-pages 3 --verbose
```

### Session Resume Test
```bash
npm run start -- list
npm run start -- resume <session_id>
```

### Authentication Test
1. Create `test-auth.js` script
2. Run: `npm run crawl https://protected-site.com --auth ./test-auth.js`

## Performance Considerations

### Optimal Settings

| Scenario | Depth | Parallel | Max Pages |
|----------|-------|----------|-----------|
| Small site | 1-2 | 3-5 | 50-100 |
| Medium site | 2-3 | 5-10 | 500-1000 |
| Large site | 2-3 | 10-15 | 5000+ |
| Slow server | 1-2 | 2-3 | 100-300 |

### System Requirements

- **Minimum**: 2GB RAM, --parallel 2-3
- **Recommended**: 4GB RAM, --parallel 5-10
- **Performance**: 8GB+ RAM, --parallel 15+

## Troubleshooting

### Build Errors
- Clear dist: `npm run clean`
- Rebuild: `npm run build`
- Check TypeScript: Review compiler errors

### Runtime Issues
- Enable verbose: `--verbose`
- Check storage: `ls -la storage/`
- Verify URLs: Test in browser first

### Session Issues
- List sessions: `npm run start -- list`
- Verify paths: `ls storage/session_YYYY_MM_DD_NN/`
- Check state: `cat storage/session_YYYY_MM_DD_NN/.session-state.json`

## Important Notes

1. **Respects robots.txt**: Check website policies before crawling
2. **Rate Limiting**: Adjust delays for high-traffic sites
3. **Storage**: Large crawls use significant disk space
4. **Memory**: Monitor for large-scale crawling
5. **Permissions**: Ensure write access to storage directory

## Deployment

### Production Setup

```bash
# Install
npm install --production

# Build
npm run build

# Run
NODE_OPTIONS=--max-old-space-size=4096 npm run crawl https://example.com --parallel 10
```

### Docker (if needed)
Create `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm install && npm run build
CMD ["npm", "run", "crawl"]
```

## Future Enhancements

Potential features for future versions:
- Distributed crawling across multiple machines
- Machine learning for content classification
- Advanced filtering and data extraction
- API server for crawler management
- Real-time progress tracking
- Custom crawl strategies
- Database backend support
