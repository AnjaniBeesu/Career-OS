import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptSecret, encryptSecret } from '../src/lib/secretEncryption.ts';

test('integration credentials are authenticated-encrypted at rest', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const original = 'gho_sensitive_test_access_token';
  const encrypted = encryptSecret(original);
  assert.notEqual(encrypted, original);
  assert.match(encrypted, /^enc:v1:/);
  assert.equal(decryptSecret(encrypted), original);
});

test('tampered encrypted integration credentials are rejected', () => {
  process.env.SESSION_SECRET = 'test-secret-that-is-at-least-32-characters-long';
  const encrypted = encryptSecret('private-token');
  const tampered = encrypted.slice(0, -2) + 'xx';
  assert.throws(() => decryptSecret(tampered));
});

test('legacy plaintext credentials remain readable during migration', () => {
  assert.equal(decryptSecret('legacy-token'), 'legacy-token');
});
