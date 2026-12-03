import crypto from 'node:crypto';
import { getSessionSecret } from '../middleware/auth.ts';

const PREFIX = 'enc:v1:';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_SALT = Buffer.from('CareerOS integration secrets v1', 'utf8');
const KEY_INFO = Buffer.from('aes-256-gcm', 'utf8');

function deriveEncryptionKey(): Buffer {
  const sessionSecret = getSessionSecret();
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(sessionSecret, 'utf8'),
      KEY_SALT,
      KEY_INFO,
      32
    )
  );
}

/**
 * Encrypts a provider token using AES-256-GCM.
 * A fresh nonce is generated for every encryption operation.
 */
export function encryptSecret(plaintext: string): string {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new TypeError('A non-empty integration secret is required.');
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return PREFIX + [iv, authTag, ciphertext]
    .map((part) => part.toString('base64url'))
    .join('.');
}

/**
 * Decrypts versioned AES-GCM tokens. Unversioned values are returned as-is
 * to support one-time migration of tokens stored before encryption existed.
 */
export function decryptSecret(value: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError('A non-empty integration secret is required.');
  }

  if (!value.startsWith(PREFIX)) {
    return value;
  }

  const encodedParts = value.slice(PREFIX.length).split('.');
  if (encodedParts.length !== 3 || encodedParts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw new Error('Stored integration secret has an invalid encrypted format.');
  }

  const [encodedIv, encodedTag, encodedCiphertext] = encodedParts;
  const iv = Buffer.from(encodedIv, 'base64url');
  const authTag = Buffer.from(encodedTag, 'base64url');
  const ciphertext = Buffer.from(encodedCiphertext, 'base64url');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH || ciphertext.length === 0) {
    throw new Error('Stored integration secret has an invalid encrypted format.');
  }

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Unable to decrypt stored integration secret. Confirm SESSION_SECRET has not changed.');
  }
}
