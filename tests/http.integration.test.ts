import test from 'node:test';
import assert from 'node:assert/strict';

const origin = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const api = (path: string) => `${origin}/api${path}`;

test('real HTTP health route returns the documented response', async () => {
  const response = await fetch(api('/health'));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: 'CareerOS' });
});

test('real HTTP registration route validates payloads before touching email delivery', async () => {
  const response = await fetch(api('/auth/register'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'invalid', password: 'short' }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid email/i);
});

test('real HTTP roadmap route rejects unauthenticated callers', async () => {
  const response = await fetch(api('/roadmap'));
  assert.equal(response.status, 401);
});

test('real HTTP AI chat route rejects unauthenticated callers before provider access', async () => {
  const response = await fetch(api('/agent/chat'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'test' }),
  });
  assert.equal(response.status, 401);
});
