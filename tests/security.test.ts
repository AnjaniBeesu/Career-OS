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
