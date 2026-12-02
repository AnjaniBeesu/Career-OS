import crypto from 'crypto';
import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';

/**
 * Database-backed security primitives. These tables live in the application's
 * existing Postgres database, so limits and revocations are shared by all
 * server instances.
 */
export async function ensureSecurityTables(): Promise<void> {
  await db.execute(sql.raw(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE users SET email_verified = TRUE WHERE auth_provider <> 'email';
    CREATE TABLE IF NOT EXISTS careeros_email_verifications (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS careeros_sessions (
      session_id TEXT PRIMARY KEY,
      user_uid TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS careeros_sessions_user_idx
      ON careeros_sessions (user_uid, expires_at);
    CREATE TABLE IF NOT EXISTS careeros_rate_limits (
      bucket_key TEXT PRIMARY KEY,
      request_count INTEGER NOT NULL,
      reset_at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS careeros_rate_limits_reset_idx
      ON careeros_rate_limits (reset_at);
    CREATE INDEX IF NOT EXISTS careeros_email_verifications_expiry_idx
      ON careeros_email_verifications (expires_at);
    CREATE TABLE IF NOT EXISTS careeros_ai_usage (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
      request_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, usage_date)
    );
    CREATE INDEX IF NOT EXISTS careeros_ai_usage_date_idx
      ON careeros_ai_usage (usage_date);
    DELETE FROM careeros_email_verifications WHERE expires_at < NOW();
    DELETE FROM careeros_sessions WHERE expires_at < NOW() OR revoked_at < NOW() - INTERVAL '30 days';
    DELETE FROM careeros_rate_limits WHERE reset_at < NOW() - INTERVAL '1 day';
    DELETE FROM careeros_ai_usage WHERE usage_date < CURRENT_DATE - 90;
  `));
}

export async function consumeRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const digest = crypto.createHash('sha256').update(key).digest('hex');
  const result = await db.execute(sql`
    INSERT INTO careeros_rate_limits (bucket_key, request_count, reset_at)
    VALUES (
      ${digest},
      1,
      NOW() + (${windowMs}::double precision * INTERVAL '1 millisecond')
    )
    ON CONFLICT (bucket_key) DO UPDATE SET
      request_count = CASE
        WHEN careeros_rate_limits.reset_at <= NOW() THEN 1
        ELSE careeros_rate_limits.request_count + 1
      END,
      reset_at = CASE
        WHEN careeros_rate_limits.reset_at <= NOW()
          THEN NOW() + (${windowMs}::double precision * INTERVAL '1 millisecond')
        ELSE careeros_rate_limits.reset_at
      END
    RETURNING request_count, GREATEST(0, EXTRACT(EPOCH FROM (reset_at - NOW()))) AS retry_seconds
  `);
  const row = result.rows[0] as { request_count: number; retry_seconds: number } | undefined;
  if (!row) throw new Error('Rate limit storage did not return a result.');
  return {
    allowed: Number(row.request_count) <= maxAttempts,
    retryAfterSeconds: Math.max(1, Math.ceil(Number(row.retry_seconds))),
  };
}

export async function consumeAiQuota(
  userId: number,
  dailyLimit = 40
): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
  const result = await db.execute(sql`
    INSERT INTO careeros_ai_usage (user_id, usage_date, request_count)
    VALUES (${userId}, CURRENT_DATE, 1)
    ON CONFLICT (user_id, usage_date) DO UPDATE
      SET request_count = careeros_ai_usage.request_count + 1
    RETURNING request_count,
      (CURRENT_DATE + INTERVAL '1 day')::text AS reset_at
  `);
  const row = result.rows[0] as { request_count: number; reset_at: string } | undefined;
  if (!row) throw new Error('AI quota storage did not return a result.');
  const count = Number(row.request_count);
  return {
    allowed: count <= dailyLimit,
    remaining: Math.max(0, dailyLimit - count),
    resetAt: row.reset_at,
  };
}

export async function revokeStoredSession(sessionId: string, userUid: string): Promise<void> {
  await db.execute(sql`
    UPDATE careeros_sessions
    SET revoked_at = COALESCE(revoked_at, NOW())
    WHERE session_id = ${sessionId} AND user_uid = ${userUid}
  `);
}

export async function isSessionActive(sessionId: string, userUid: string): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT 1 FROM careeros_sessions
    WHERE session_id = ${sessionId}
      AND user_uid = ${userUid}
      AND revoked_at IS NULL
      AND expires_at > NOW()
    LIMIT 1
  `);
  return result.rows.length > 0;
}
