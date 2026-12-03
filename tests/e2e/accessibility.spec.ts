import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function openCareerOS(page: Page): Promise<void> {
  const browserErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('pageerror', (error) => browserErrors.push(error.stack || error.message));
  page.on('console', (message) => {
    // Chromium logs expected HTTP error responses as console errors. Those are
    // checked below with URL/status context so the anonymous session probe
    // (GET /api/auth/me -> 401) is not mistaken for a client-side runtime error.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
      browserErrors.push(message.text());
    }
  });
  page.on('response', (response) => {
    if (response.ok()) return;
    const url = new URL(response.url());
    const expectedAnonymousSessionProbe = response.status() === 401 && url.pathname === '/api/auth/me';
    if (!expectedAnonymousSessionProbe) {
      browserErrors.push('HTTP ' + response.status() + ' from ' + url.pathname);
    }
  });
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText || 'request failed'}`);
  });

  const response = await page.goto('/');
  expect(response?.status(), 'The application document should load successfully').toBe(200);

  try {
    await expect(page.locator('#root > *').first()).toBeVisible({ timeout: 15_000 });
  } catch {
    const rootHtml = await page.locator('#root').innerHTML().catch(() => '<unavailable>');
    throw new Error(
      `CareerOS did not mount. Browser errors: ${JSON.stringify(browserErrors)}. Failed requests: ${JSON.stringify(failedRequests)}. Root HTML: ${rootHtml}`
    );
  }

  expect(browserErrors, 'The application should not emit browser errors').toEqual([]);
}

test('landing page loads and has no serious accessibility violations', async ({ page }) => {
  await openCareerOS(page);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
});

test('main document renders without browser errors', async ({ page }) => {
  await openCareerOS(page);
});
