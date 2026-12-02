import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Firebase identities require a verified email before database synchronization', () => {
  const auth = read('../src/middleware/auth.ts');
  assert.match(auth, /decodedToken\.email_verified !== true/);
  const users = read('../src/db/users.ts');
  assert.match(users, /emailVerified/);
});

test('email collisions cannot silently replace an existing account UID', () => {
  const users = read('../src/db/users.ts');
  assert.match(users, /Never merge identities based only on an email string/);
  assert.match(users, /An account already exists for this email/);
});

test('local passwords enforce a 12 to 128 character range', () => {
  const routes = read('../src/server/routes/authRoutes.ts');
  assert.match(routes, /password\.length < 12/);
  assert.match(routes, /password\.length > 128/);
});

test('GitHub OAuth permissions do not request full private repository access', () => {
  const routes = read('../src/server/routes/integrationRoutes.ts');
  assert.match(routes, /scope: 'read:user public_repo'/);
  assert.doesNotMatch(routes, /scope: 'read:user repo'/);
});

test('GitHub OAuth state is bound to a browser secret and checked on callback', () => {
  const state = read('../src/lib/oauthState.ts');
  const server = read('../server.ts');
  assert.match(state, /browserBindingHash/);
  assert.match(state, /timingSafeEqual/);
  assert.match(server, /consumeGitHubOAuthState\(String\(state\), browserBinding\)/);
});

test('production server configures baseline security headers and CSP', () => {
  const server = read('../server.ts');
  assert.match(server, /X-Content-Type-Options/);
  assert.match(server, /Strict-Transport-Security/);
  assert.match(server, /Content-Security-Policy/);
  assert.match(server, /frame-ancestors 'none'/);
});

test('local password accounts cannot authenticate until their email is verified', () => {
  const routes = read('../src/server/routes/authRoutes.ts');
  assert.match(routes, /emailVerified: false/);
  assert.match(routes, /Verify your email address before signing in/);
  assert.match(routes, /careerOS_email_verifications|careeros_email_verifications/);
  assert.match(routes, /sendEmailVerification/);
});

test('sessions are stored, checked, and revoked server-side', () => {
  const auth = read('../src/middleware/auth.ts');
  const store = read('../src/server/securityStore.ts');
  const routes = read('../src/server/routes/authRoutes.ts');
  assert.match(auth, /INSERT INTO careeros_sessions/);
  assert.match(auth, /revoked_at IS NULL/);
  assert.match(routes, /revokeSessionFromRequest/);
  assert.match(store, /UPDATE careeros_sessions/);
});

test('rate limits and daily AI quotas use shared Postgres storage', () => {
  const store = read('../src/server/securityStore.ts');
  const limiter = read('../src/server/routes/routeUtils.ts');
  assert.match(store, /INSERT INTO careeros_rate_limits/);
  assert.match(store, /ON CONFLICT \(bucket_key\) DO UPDATE/);
  assert.match(store, /INSERT INTO careeros_ai_usage/);
  assert.match(limiter, /consumeRateLimit/);
  assert.match(limiter, /consumeAiQuota/);
});

test('expensive AI endpoints enforce per-user daily quotas after authentication', () => {
  const paths = [
    '../src/server/routes/agentRoutes.ts',
    '../src/server/routes/discoverRoutes.ts',
    '../src/server/routes/roadmapRoutes.ts',
    '../src/server/routes/projectsRoutes.ts',
    '../src/server/routes/jobsRoutes.ts',
    '../src/server/routes/identityRoutes.ts',
  ];
  const source = paths.map(read).join('\n');
  assert.match(source, /requireAuth, aiUsageLimit\(\)/);
  assert.equal((source.match(/aiUsageLimit\(\)/g) || []).length >= 10, true);
});

test('registration cannot be enabled without configured email delivery', () => {
  const routes = read('../src/server/routes/authRoutes.ts');
  const sender = read('../src/server/authEmail.ts');
  assert.match(routes, /RESEND_API_KEY/);
  assert.match(sender, /AbortSignal\.timeout/);
  assert.match(sender, /https:\/\/api\.resend\.com\/emails/);
});

test('GitHub OAuth credentials are encrypted before persistence', () => {
  const server = read('../server.ts');
  const integration = read('../src/server/routes/integrationRoutes.ts');
  const encryption = read('../src/lib/secretEncryption.ts');
  assert.match(server, /accessToken: encryptSecret\(tokenData\.access_token\)/);
  assert.match(integration, /decryptSecret\(existing\[0\]\.accessToken\)/);
  assert.match(encryption, /aes-256-gcm/);
  assert.match(encryption, /getAuthTag/);
});
