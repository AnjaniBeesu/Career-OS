import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { revokeStoredSession } from '../server/securityStore.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { getOrCreateUser, ensureProfileExists } from '../db/users.ts';

const DEVELOPMENT_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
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

export async function signSessionToken(payload: { uid: string; email: string }): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const sid = crypto.randomUUID();
  const body = Buffer.from(JSON.stringify({ ...payload, sid, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  await db.execute(sql`INSERT INTO careeros_sessions (session_id, user_uid, expires_at) VALUES (${sid}, ${payload.uid}, to_timestamp(${exp} / 1000.0))`);
  return `cos.${body}.${sig}`;
}

export function verifySessionToken(
  token: string
): { uid: string; email: string; sid: string; exp: number } | null {
  if (!token.startsWith('cos.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof parsed.uid !== 'string' || !parsed.uid || typeof parsed.email !== 'string' || typeof parsed.sid !== 'string' || !parsed.sid || !Number.isFinite(parsed.exp) || Date.now() >= parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else {
        const keyBuf = Buffer.from(keyHex, 'hex');
        if (keyBuf.length !== derivedKey.length) return resolve(false);
        resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
      }
    });
  });
}

export const SESSION_COOKIE_NAME = 'careeros_session';
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  } as any);
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  } as any);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

function hasValidCsrfSignal(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith.trim().length > 0) {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (typeof origin === 'string' && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  name: string;
  authProvider: string;
  avatarUrl: string | null;
}

export interface AuthRequest extends Request {
  dbUser?: AuthUserRecord;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  let token = '';
  let usedCookieAuth = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split('Bearer ')[1]?.trim() || '';
  }

  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME].trim();
      usedCookieAuth = true;
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  if (usedCookieAuth && isMutatingMethod(req.method) && !hasValidCsrfSignal(req)) {
    return res.status(403).json({ error: 'Forbidden: Missing CSRF verification header or origin' });
  }

  try {
    // 1. Try CareerOS email/password signed session token
    if (token.startsWith('cos.')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        return res.status(401).json({ error: 'Unauthorized: Session expired or invalid' });
      }
      const sessionRows = await db.execute(sql`SELECT session_id FROM careeros_sessions WHERE session_id = ${payload.sid} AND user_uid = ${payload.uid} AND revoked_at IS NULL AND expires_at > NOW() LIMIT 1`);
      if (!sessionRows.rows.length) {
        return res.status(401).json({ error: 'Unauthorized: Session has been revoked or expired' });
      }
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.uid, payload.uid))
        .limit(1);
      if (!rows.length || rows[0].email.toLowerCase() !== payload.email.toLowerCase()) {
        return res.status(401).json({ error: 'Unauthorized: Account not found' });
      }
      await ensureProfileExists(rows[0].id, rows[0].name);
      req.dbUser = rows[0];
      return next();
    }

    // 2. Otherwise verify Firebase Auth ID token
    const decodedToken = await adminAuth.verifyIdToken(token);
    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return res.status(403).json({ error: 'A verified email address is required. Verify your email with your identity provider and sign in again.' });
    }
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email,
      decodedToken.name || '',
      'google',
      decodedToken.picture || '',
      true
    );
    req.dbUser = dbUser;
    return next();
  } catch (error: any) {
    const code = error?.code || '';
    const message = error?.message || 'Unknown error';
    console.error('Error verifying auth token:', code, message);
    if (code === 'auth/id-token-expired') {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    return res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};

export async function revokeSessionFromRequest(req: Request): Promise<void> {
  const authHeader = req.headers.authorization;
  const cookie = parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME];
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : cookie || '';
  if (!token.startsWith('cos.')) return;
  const payload = verifySessionToken(token);
  if (payload) await revokeStoredSession(payload.sid, payload.uid);
}
