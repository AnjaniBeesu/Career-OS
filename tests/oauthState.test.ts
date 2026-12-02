import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubOAuthState, consumeGitHubOAuthState } from '../src/lib/oauthState.ts';

test('signed GitHub OAuth state is valid for its intended user', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const state = createGitHubOAuthState(42);
  assert.equal(consumeGitHubOAuthState(state)?.userId, 42);
});

test('GitHub OAuth state cannot be replayed', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const state = createGitHubOAuthState(43);
  assert.equal(consumeGitHubOAuthState(state)?.userId, 43);
  assert.equal(consumeGitHubOAuthState(state), null);
});

test('tampered and malformed GitHub OAuth states are rejected', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const state = createGitHubOAuthState(44);
  const [payload, signature] = state.split('.');
  assert.equal(consumeGitHubOAuthState('not-a-state'), null);
  assert.equal(consumeGitHubOAuthState(`${payload.slice(0, -2)}xx.${signature}`), null);
});
