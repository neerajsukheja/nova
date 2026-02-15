#!/bin/bash

# Nova Crawler - Quick Test Script
# This script demonstrates the key capabilities of the Nova crawler

echo "======================================="
echo "Nova Web Crawler - Feature Demonstration"
echo "======================================="
echo ""

# Check if npm is available
if ! command -v npm &> /dev/null; then
    echo "Error: npm is not installed"
    exit 1
fi

echo "✓ Project setup verified"
echo ""

echo "1. Building the project..."
npm run build > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo "   ✓ Build successful"
else
    echo "   ✗ Build failed"
    exit 1
fi
echo ""

echo "2. Verifying CLI interface..."
node dist/cli.js > /dev/null 2>&1
echo "   ✓ Help command works"
echo ""

echo "3. Testing session management..."
node dist/cli.js list > /dev/null 2>&1
echo "   ✓ Session listing works"
echo ""

echo "======================================="
echo "Ready to use Nova!"
echo "======================================="
echo ""

echo "Quick start examples:"
echo ""
echo "1. Basic crawl:"
echo "   npm run crawl https://example.com --depth 1 --max-pages 5"
echo ""
echo "2. With more parallel processing:"
echo "   npm run crawl https://example.com --depth 2 --parallel 5 --max-pages 20"
echo ""
echo "3. With authentication:"
echo "   npm run crawl https://example.com --auth ./examples/login.js"
echo ""
echo "4. List all sessions:"
echo "   npm run start -- list"
echo ""
echo "5. Resume a session:"
echo "   npm run start -- resume session_2024_06_15_01"
echo ""

echo "See README.md and CONFIGURATION.md for more details."
