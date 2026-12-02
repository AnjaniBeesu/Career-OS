import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createGitHubOAuthState } from '../../src/lib/oauthState.ts';

test('critical user journey: register, verify, login, roadmap, chat and logout', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@careeros.test`;
  const password = 'CareerOS-E2E-Password-2026!';

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /sign in to your workspace/i })).toBeVisible();
  let axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await page.getByRole('button', { name: /create account/i }).first().click();
  await page.getByLabel(/full name/i).fill('CareerOS E2E');
  await page.getByLabel(/email address/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.locator('form').getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('heading', { name: /sign in to your workspace/i })).toBeVisible();

  await expect.poll(async () => {
    const response = await request.get('http://127.0.0.1:4010/latest');
    if (!response.ok()) return null;
    return (await response.json()).to?.toLowerCase();
  }, { timeout: 20_000 }).toBe(email);

  const mail = await (await request.get('http://127.0.0.1:4010/latest')).json();
  const link = mail.html.match(/href="([^"]+)"/)?.[1];
  expect(link).toBeTruthy();
  const verificationUrl = new URL(link);
  const verification = await request.post(verificationUrl.origin + '/api/auth/verify-email', {
    form: { token: verificationUrl.searchParams.get('token') },
  });
  expect(verification.status()).toBe(200);

  await page.getByLabel(/email address/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.locator('form').getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByRole('navigation', { name: /primary navigation/i })).toBeVisible({ timeout: 20_000 });

  const roadmap = await page.evaluate(async () => {
    const response = await fetch('/api/roadmap/milestones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'CareerOS' },
      body: JSON.stringify({ title: 'Playwright roadmap milestone', description: 'Created in E2E' }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(roadmap.status).toBe(201);
  expect(roadmap.body.title).toBe('Playwright roadmap milestone');

  const chat = await page.evaluate(async () => {
    const response = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'CareerOS' },
      body: JSON.stringify({ message: 'Help me plan my next career step' }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(chat.status).toBe(200);
  expect(chat.body.message.content).toContain('E2E mock response');

  await page.getByRole('button', { name: /02\\. roadmap/i }).click();
  await expect(page.getByRole('heading', { name: /what.s next/i })).toBeVisible();
  axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await page.getByRole('button', { name: /08\\. career ai agent/i }).click();
  await expect(page.getByRole('heading', { name: /careeros ai strategist/i })).toBeVisible();
  axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const account = await page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).user);
  const browserBinding = 'e2e-browser-binding-secret-with-enough-entropy';
  const oauthState = createGitHubOAuthState(account.id, browserBinding);
  await page.context().addCookies([{
    name: 'careeros_github_oauth_binding',
    value: browserBinding,
    url: 'http://127.0.0.1:3000',
    path: '/auth/github/callback',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  }]);
  await page.goto(`/auth/github/callback?code=mock-code&state=${encodeURIComponent(oauthState)}`);
  await expect(page.getByText(/github connected successfully/i)).toBeVisible();
  await expect(page.getByText(/window will close automatically/i)).toBeVisible();

  const logoutStatus = await page.evaluate(async () => (await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { 'X-Requested-With': 'CareerOS' },
  })).status);
  expect(logoutStatus).toBe(200);
});
