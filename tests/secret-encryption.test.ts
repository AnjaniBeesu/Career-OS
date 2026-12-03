import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptSecret, encryptSecret } from '../src/lib/secretEncryption.ts';

const TEST_SECRET = 'careeros-secret-encryption-test-key-at-least-32-chars';

function withSessionSecret(run: () => void): void {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = TEST_SECRET;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
}

test('integration secrets encrypt and decrypt with authenticated AES-GCM', () => {
  withSessionSecret(() => {
    const token = 'github-access-token-that-must-not-be-stored-in-plaintext';
    const encrypted = encryptSecret(token);

    assert.match(encrypted, /^enc:v1:/);
    assert.equal(encrypted.includes(token), false);
    assert.equal(decryptSecret(encrypted), token);
  });
});

test('each encryption uses a fresh nonce', () => {
  withSessionSecret(() => {
    const first = encryptSecret('same-token');
    const second = encryptSecret('same-token');

    assert.notEqual(first, second);
    assert.equal(decryptSecret(first), 'same-token');
    assert.equal(decryptSecret(second), 'same-token');
  });
});

test('tampered ciphertext and authentication tags are rejected', () => {
  withSessionSecret(() => {
    const encrypted = encryptSecret('sensitive-token');
    const [prefix, iv, tag, ciphertext] = encrypted.split(':')[0] === 'enc'
      ? ['enc:v1:', ...encrypted.slice('enc:v1:'.length).split('.')]
      : ['', '', '', ''];

    assert.ok(prefix);
    assert.ok(iv && tag && ciphertext);
    const replacement = ciphertext.slice(0, -1) + (ciphertext.endsWith('A') ? 'B' : 'A');
    assert.throws(() => decryptSecret(`${prefix}${iv}.${tag}.${replacement}`));
    assert.throws(() => decryptSecret(`${prefix}${iv}.${'A'.repeat(tag.length)}.${ciphertext}`));
  });
});

test('legacy plaintext tokens remain readable for migration', () => {
  withSessionSecret(() => {
    assert.equal(decryptSecret('legacy-plaintext-token'), 'legacy-plaintext-token');
  });
});

test('encrypted values cannot be decrypted with a different session secret', () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = TEST_SECRET;
  const encrypted = encryptSecret('provider-token');
  process.env.SESSION_SECRET = 'a-different-session-secret-that-is-also-long-enough';
  try {
    assert.throws(() => decryptSecret(encrypted), /SESSION_SECRET has not changed/);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});
