import crypto from 'node:crypto';

type OAuthStatePayload = {
  userId: number;
  expiresAt: number;
  nonce: string;
  browserBindingHash: string;
};

const consumedNonces = new Map<string, number>();
const STATE_TTL_MS = 10 * 60 * 1000;

function getStateSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('A SESSION_SECRET of at least 32 characters is required for GitHub OAuth.');
  }
  return secret;
}

function signature(encodedPayload: string): string {
  return crypto.createHmac('sha256', getStateSecret()).update(encodedPayload).digest('base64url');
}

export function createGitHubOAuthState(userId: number, browserBinding: string): string {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error('A valid authenticated user is required for GitHub OAuth.');
  }
  if (!browserBinding || browserBinding.length < 32) throw new Error('A browser binding is required for GitHub OAuth.');
  const payload: OAuthStatePayload = {
    userId,
    expiresAt: Date.now() + STATE_TTL_MS,
    nonce: crypto.randomBytes(24).toString('base64url'),
    browserBindingHash: crypto.createHash('sha256').update(browserBinding).digest('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${signature(encoded)}`;
}

export function consumeGitHubOAuthState(state: string, browserBinding: string): OAuthStatePayload | null {
  if (!state || state.length > 2048) return null;
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [encoded, suppliedSignature] = parts;
  const expected = signature(encoded);
  const suppliedBuffer = Buffer.from(suppliedSignature);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OAuthStatePayload;
    if (!Number.isSafeInteger(payload.userId) || payload.userId <= 0) return null;
    if (!browserBinding || typeof payload.browserBindingHash !== 'string') return null;
    const suppliedBindingHash = crypto.createHash('sha256').update(browserBinding).digest();
    const expectedBindingHash = Buffer.from(payload.browserBindingHash, 'hex');
    if (expectedBindingHash.length !== suppliedBindingHash.length || !crypto.timingSafeEqual(expectedBindingHash, suppliedBindingHash)) return null;
    if (!Number.isFinite(payload.expiresAt) || Date.now() >= payload.expiresAt) return null;
    if (typeof payload.nonce !== 'string' || payload.nonce.length < 20) return null;

    for (const [nonce, expiry] of consumedNonces) {
      if (expiry <= Date.now()) consumedNonces.delete(nonce);
    }
    if (consumedNonces.has(payload.nonce)) return null;
    consumedNonces.set(payload.nonce, payload.expiresAt);
    return payload;
  } catch {
    return null;
  }
}
