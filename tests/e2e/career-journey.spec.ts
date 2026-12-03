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
  // Complete onboarding through the real persistence route. In E2E mode the expensive
  // external AI blueprint call is stubbed server-side, while profile/skill writes remain real.
  const onboarding = await page.evaluate(async () => {
    const response = await fetch('/api/onboarding/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'CareerOS' },
      body: JSON.stringify({
        name: 'CareerOS E2E',
        university: 'E2E University',
        degree: 'B.Tech',
        academicYear: '2nd Year',
        branch: 'Computer Science',
        experienceLevel: 'Intermediate Student',
        technicalSkills: ['TypeScript', 'React'],
        nonTechnicalSkills: ['Problem Solving'],
        interests: ['Full-Stack Engineering'],
        careerPreferences: { workStyle: 'Remote or Hybrid' },
        preferredIndustries: ['Technology'],
        preferredLocations: ['Remote'],
        targetRole: 'Frontend Engineer',
        careerGoals: 'Build production-ready applications',
      }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(onboarding.status).toBe(200);
  await page.reload();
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

  // Exercise the persistent workflows behind the remaining CareerOS pillars.
  const callApi = async (path: string, method = 'GET', body?: unknown) =>
    page.evaluate(async ({ path, method, body }) => {
      const response = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'CareerOS',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json() };
    }, { path, method, body });

  const discoveries = await callApi('/api/discover');
  expect(discoveries.status).toBe(200);
  expect(Array.isArray(discoveries.body)).toBeTruthy();

  const skill = await callApi('/api/skills', 'POST', { name: 'E2E TypeScript', proficiency: 75 });
  expect(skill.status).toBe(201);
  expect(skill.body.name).toBe('E2E TypeScript');
  expect((await callApi(`/api/skills/${skill.body.id}`, 'PATCH', { proficiency: 90 })).body.proficiency).toBe(90);
  expect((await callApi(`/api/skills/${skill.body.id}`, 'DELETE')).status).toBe(200);

  const learning = await callApi('/api/learn/items', 'POST', {
    title: 'E2E TypeScript course', platform: 'Test catalog', url: 'https://example.com/course',
  });
  expect(learning.status).toBe(201);
  expect((await callApi(`/api/learn/items/${learning.body.id}`, 'PATCH', { progressPercent: 40 })).status).toBe(200);
  expect((await callApi(`/api/learn/items/${learning.body.id}`, 'DELETE')).status).toBe(200);

  const project = await callApi('/api/projects', 'POST', {
    title: 'E2E portfolio project', techStack: ['TypeScript'], repoUrl: 'https://github.com/example/e2e',
  });
  expect(project.status).toBe(201);
  expect(project.body.title).toBe('E2E portfolio project');
  expect((await callApi(`/api/projects/${project.body.id}`, 'PATCH', { status: 'completed' })).status).toBe(200);
  expect((await callApi(`/api/projects/${project.body.id}`, 'DELETE')).status).toBe(200);

  const opportunity = await callApi('/api/opportunities/saved', 'POST', {
    title: 'E2E open-source program', url: 'https://example.com/program',
  });
  expect(opportunity.status).toBe(201);
  expect((await callApi(`/api/opportunities/saved/${opportunity.body.id}`, 'PATCH', { status: 'interested' })).status).toBe(200);
  expect((await callApi(`/api/opportunities/saved/${opportunity.body.id}`, 'DELETE')).status).toBe(200);

  const resume = await callApi('/api/resumes', 'POST', { title: 'E2E resume', targetRole: 'Frontend Engineer' });
  expect(resume.status).toBe(201);
  expect((await callApi(`/api/resumes/${resume.body.id}`, 'PATCH', { summary: 'E2E profile summary' })).status).toBe(200);
  expect((await callApi(`/api/resumes/${resume.body.id}`, 'DELETE')).status).toBe(200);

  const applications = await callApi('/api/jobs/applications', 'POST', {
    company: 'E2E Company', role: 'Frontend Intern', url: 'https://example.com/job',
  });
  expect(applications.status).toBe(201);
  expect((await callApi(`/api/jobs/applications/${applications.body.id}`, 'PATCH', { stage: 'Applied' })).status).toBe(200);
  expect((await callApi(`/api/jobs/applications/${applications.body.id}`, 'DELETE')).status).toBe(200);

  const conversation = await callApi('/api/agent/conversations', 'POST', { title: 'E2E career session' });
  expect(conversation.status).toBe(201);
  const messages = await callApi(`/api/agent/conversations/${conversation.body.id}/messages`);
  expect(messages.status).toBe(200);
  expect(Array.isArray(messages.body)).toBeTruthy();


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

  await page.getByRole('button', { name: /02\. roadmap/i }).click();
  await expect(page.getByRole('heading', { name: /what.s next/i })).toBeVisible();
  axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await page.getByRole('button', { name: /08\. career ai agent/i }).click();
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
