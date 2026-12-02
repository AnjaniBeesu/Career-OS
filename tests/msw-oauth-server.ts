import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const server = setupServer(
  http.post('https://github.com/login/oauth/access_token', () =>
    HttpResponse.json({ access_token: 'mock-github-access-token', token_type: 'bearer', scope: 'read:user public_repo' })
  ),
  http.get('https://api.github.com/user', () =>
    HttpResponse.json({ id: 123456, login: 'careeros-e2e', name: 'CareerOS E2E', avatar_url: 'https://example.test/avatar.png' })
  )
);
server.listen({ onUnhandledRequest: 'bypass' });
process.on('SIGTERM', () => server.close());
process.on('SIGINT', () => server.close());
