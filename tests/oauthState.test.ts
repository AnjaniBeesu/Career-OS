import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubOAuthState, consumeGitHubOAuthState } from '../src/lib/oauthState.ts';

test('signed GitHub OAuth state is valid for its intended user', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const binding = 'browser-binding-value-that-is-at-least-32-bytes';
  const state = createGitHubOAuthState(42, binding);
  assert.equal(consumeGitHubOAuthState(state, binding)?.userId, 42);
});

test('GitHub OAuth state cannot be replayed', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const binding = 'another-browser-binding-value-at-least-32-bytes';
  const state = createGitHubOAuthState(43, binding);
  assert.equal(consumeGitHubOAuthState(state, binding)?.userId, 43);
  assert.equal(consumeGitHubOAuthState(state, binding), null);
});

test('tampered and malformed GitHub OAuth states are rejected', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const state = createGitHubOAuthState(44, 'test-browser-binding-value-at-least-32-bytes');
  const [payload, signature] = state.split('.');
  assert.equal(consumeGitHubOAuthState('not-a-state', 'test-browser-binding-value-at-least-32-bytes'), null);
  assert.equal(consumeGitHubOAuthState(`${payload.slice(0, -2)}xx.${signature}`, 'test-browser-binding-value-at-least-32-bytes'), null);
});


test('GitHub OAuth state is rejected from a different browser session', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const state = createGitHubOAuthState(45, 'initiating-browser-binding-value-at-least-32-bytes');
  assert.equal(consumeGitHubOAuthState(state, 'attacker-browser-binding-value-at-least-32-bytes'), null);
});
