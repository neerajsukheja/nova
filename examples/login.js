/**
 * Example Authentication Script
 * 
 * This is a template that demonstrates how to implement authentication
 * for protected websites. Modify this according to your website's login process.
 * 
 * Usage:
 * npm run crawl https://example.com --auth ./examples/login.js
 */

async function authenticate() {
  // Example 1: Basic form-based login
  /*
  // Wait for the login form to be visible
  await page.waitForSelector('input[type="email"]', { timeout: 5000 });

  // Fill in credentials
  await page.fill('input[type="email"]', process.env.LOGIN_EMAIL || 'your-email@example.com');
  await page.fill('input[type="password"]', process.env.LOGIN_PASSWORD || 'your-password');

  // Click submit button
  await page.click('button[type="submit"]');

  // Wait for navigation to complete
  await page.waitForLoadState('networkidle', { timeout: 10000 });
  */

  // Example 2: OAuth/Social login
  /*
  // Click "Login with Google" button
  await page.click('button:has-text("Login with Google")');

  // Handle the popup or redirect
  const popup = await context.waitForEvent('page');
  await popup.fill('input[type="email"]', 'your-email@gmail.com');
  await popup.click('button:has-text("Next")');

  // Wait for email input
  await page.waitForTimeout(500);
  await popup.fill('input[type="password"]', 'your-password');
  await popup.click('button:has-text("Next")');

  // Wait for redirect back
  await page.waitForLoadState('networkidle');
  await popup.close();
  */

  // Example 3: API-based authentication (if needed)
  /*
  const loginResponse = await page.evaluate(async () => {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'your-email@example.com',
        password: 'your-password'
      }),
      credentials: 'include'
    });
    return response.ok;
  });

  if (loginResponse) {
    console.log('Authentication successful');
  }
  */

  console.log('Authentication script template - modify this for your website');
}

// Execute the authentication function
authenticate();
