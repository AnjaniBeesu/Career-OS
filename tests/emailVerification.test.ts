import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createEmailVerificationToken } from '../src/server/authEmail.ts';

test('email verification tokens are random, hashed, and expire after 30 minutes', () => {
  const first = createEmailVerificationToken();
  const second = createEmailVerificationToken();
  assert.notEqual(first.token, second.token);
  assert.equal(first.token.length >= 40, true);
  assert.equal(first.tokenHash, crypto.createHash('sha256').update(first.token).digest('hex'));
  assert.notEqual(first.tokenHash, first.token);
  assert.equal(first.expiresAt.getTime() > Date.now(), true);
  assert.equal(first.expiresAt.getTime() <= Date.now() + 30 * 60 * 1000 + 1000, true);
});
