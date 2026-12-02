import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const baseURL = process.env.API_BASE_URL || 'http://127.0.0.1:3000';

describe('CareerOS HTTP API integration', () => {
  it('serves the real health endpoint', async () => {
    const response = await fetch(`${baseURL}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, service: 'CareerOS' });
  });

  it('rejects unauthenticated access to protected roadmap API', async () => {
    const response = await fetch(`${baseURL}/api/roadmap`);
    assert.equal(response.status, 401);
  });
});
