import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const provider = setupServer(
  http.post('https://github.com/login/oauth/access_token', () =>
    HttpResponse.json({ access_token: 'test-oauth-token', token_type: 'bearer', scope: 'public_repo' })),
  http.get('https://api.github.com/user', () =>
    HttpResponse.json({ id: 42, login: 'careeros-test-user' })),
);

describe('OAuth provider contract (mock)', () => {
  it('returns a token and provider identity from mocked GitHub endpoints', async () => {
    provider.listen({ onUnhandledRequest: 'error' });
    try {
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', { method: 'POST' });
      assert.equal((await tokenResponse.json() as { access_token: string }).access_token, 'test-oauth-token');
      const userResponse = await fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer test-oauth-token' } });
      assert.equal((await userResponse.json() as { login: string }).login, 'careeros-test-user');
    } finally {
      provider.close();
    }
  });
});
