import test from 'node:test';
import crypto from 'node:crypto';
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

test('GitHub OAuth state creation rejects missing and short session secrets', () => {
  const previous = process.env.SESSION_SECRET;
  const binding = 'browser-binding-secret-that-is-long-enough';
  try {
    delete process.env.SESSION_SECRET;
    assert.throws(() => createGitHubOAuthState(1, binding), /SESSION_SECRET/);
    process.env.SESSION_SECRET = 'too-short';
    assert.throws(() => createGitHubOAuthState(1, binding), /SESSION_SECRET/);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test('GitHub OAuth state creation rejects a missing or short browser binding', () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';
  try {
    assert.throws(() => createGitHubOAuthState(1, ''), /browser binding/);
    assert.throws(() => createGitHubOAuthState(1, 'short'), /browser binding/);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test('GitHub OAuth state rejects a correctly signed but malformed payload', () => {
  const previous = process.env.SESSION_SECRET;
  const secret = 'test-session-secret-with-at-least-32-characters';
  const binding = 'browser-binding-secret-that-is-long-enough';
  process.env.SESSION_SECRET = secret;
  try {
    const encoded = Buffer.from('not-json').toString('base64url');
    const signature = crypto
      .createHmac('sha256', secret)
      .update(encoded)
      .digest('base64url');
    assert.equal(consumeGitHubOAuthState(`${encoded}.${signature}`, binding), null);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});
