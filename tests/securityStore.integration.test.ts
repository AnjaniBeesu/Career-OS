import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { sql } from 'drizzle-orm';
import { createPool, db } from '../src/db/index.ts';
import { consumeAiQuota, consumeRateLimit, ensureSecurityTables, isSessionActive, revokeStoredSession } from '../src/server/securityStore.ts';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const uid = `security-test-${crypto.randomUUID()}`;
const rateKey = `security-test-rate-${crypto.randomUUID()}`;
let userId = 0;

before(async () => {
  if (!enabled) return;
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL DEFAULT '',
      auth_provider TEXT NOT NULL DEFAULT 'google'
    )
  `));
  await ensureSecurityTables();
  const inserted = await db.execute(sql`
    INSERT INTO users (uid, email, name, auth_provider)
    VALUES (${uid}, ${uid + '@example.test'}, 'Security Test', 'email')
    RETURNING id
  `);
  userId = Number((inserted.rows[0] as { id: number }).id);
});

after(async () => {
  if (enabled && userId) await db.execute(sql`DELETE FROM users WHERE id = ${userId}`);
  await createPool().end();
});

test('Postgres rate limiting is atomic under concurrent requests', { skip: !enabled }, async () => {
  const results = await Promise.all(
    Array.from({ length: 20 }, () => consumeRateLimit(rateKey, 10, 60_000))
  );
  assert.equal(results.filter((result) => result.allowed).length, 10);
  assert.equal(results.filter((result) => !result.allowed).length, 10);
});

test('AI quota is enforced per user and per database day', { skip: !enabled }, async () => {
  const first = await consumeAiQuota(userId, 2);
  const second = await consumeAiQuota(userId, 2);
  const third = await consumeAiQuota(userId, 2);
  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);
  assert.equal(third.allowed, false);
  assert.equal(third.remaining, 0);
});

test('session revocation is persisted in the shared database', { skip: !enabled }, async () => {
  const sessionId = crypto.randomUUID();
  await db.execute(sql`
    INSERT INTO careeros_sessions (session_id, user_uid, expires_at)
    VALUES (${sessionId}, ${uid}, NOW() + INTERVAL '1 day')
  `);
  assert.equal(await isSessionActive(sessionId, uid), true);
  await revokeStoredSession(sessionId, uid);
  assert.equal(await isSessionActive(sessionId, uid), false);
  const result = await db.execute(sql`
    SELECT revoked_at FROM careeros_sessions
    WHERE session_id = ${sessionId} AND user_uid = ${uid}
  `);
  assert.ok(result.rows[0] && (result.rows[0] as { revoked_at: Date | null }).revoked_at);
});
