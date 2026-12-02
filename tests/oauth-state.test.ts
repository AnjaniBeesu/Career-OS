import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubOAuthState, consumeGitHubOAuthState } from '../src/lib/oauthState.ts';

test('GitHub OAuth state is single-use and bound to the initiating browser', () => {
  process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';
  const binding = 'browser-binding-secret-that-is-long-enough';
  const state = createGitHubOAuthState(42, binding);
  assert.equal(consumeGitHubOAuthState(state, 'a-different-browser-binding-secret'), null);
  const payload = consumeGitHubOAuthState(state, binding);
  assert.equal(payload?.userId, 42);
  assert.equal(consumeGitHubOAuthState(state, binding), null);
});

test('GitHub OAuth state rejects tampering and malformed input', () => {
  process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';
  const binding = 'browser-binding-secret-that-is-long-enough';
  const state = createGitHubOAuthState(7, binding);
  assert.equal(consumeGitHubOAuthState(`${state}tampered`, binding), null);
  assert.equal(consumeGitHubOAuthState('', binding), null);
  assert.equal(consumeGitHubOAuthState('not-a-state', binding), null);
});
