import crypto from 'node:crypto';

const DEVELOPMENT_SECRET = crypto.randomBytes(32).toString('hex');

/**
 * Returns the stable application secret used for signing sessions and deriving
 * purpose-specific encryption keys. Production must always configure it.
 */
export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET;
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET must be configured in production.');
    }
    return DEVELOPMENT_SECRET;
  }
  if (configured.length < 32 || configured.includes('REPLACE_WITH')) {
    throw new Error('SESSION_SECRET must contain at least 32 characters.');
  }
  return configured;
}
