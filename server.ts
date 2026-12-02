import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { consumeGitHubOAuthState } from './src/lib/oauthState.ts';
import { fileURLToPath } from 'url';
import { and, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { integrations } from './src/db/schema.ts';
import { apiRouter } from './src/server/routes.ts';
import { ensureSecurityTables } from './src/server/securityStore.ts';
import { encryptSecret } from './src/lib/secretEncryption.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || process.env.SESSION_SECRET.includes('REPLACE_WITH'))) {
    throw new Error('Production startup blocked: SESSION_SECRET must be configured with at least 32 characters.');
  }
  await ensureSecurityTables();
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', 'weak');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    const cspNonce = crypto.randomBytes(18).toString('base64');
    res.locals.cspNonce = cspNonce;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader('Content-Security-Policy', `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'nonce-${cspNonce}' https://www.gstatic.com https://apis.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://generativelanguage.googleapis.com; frame-src https://*.firebaseapp.com https://accounts.google.com`);
    }
    next();
  });
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '8mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2kb' }));

  // User-specific API data must never be stored by browsers or shared CDN caches.
  // Express keeps ETag generation enabled for diagnostics/conditional requests, but no-store wins.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  // Mount API routes
  app.use('/api', apiRouter);

  // GitHub OAuth Callback (handles trailing slash variations)
  app.get(['/auth/github/callback', '/auth/github/callback/'], async (req, res) => {
    try {
      const { code, state } = req.query;
      if (!code || !state || !process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
        return res.status(400).send('Missing GitHub OAuth code or configuration.');
      }
      const bindingCookie = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('careeros_github_oauth_binding='));
      const browserBinding = bindingCookie ? decodeURIComponent(bindingCookie.slice('careeros_github_oauth_binding='.length)) : '';
      res.clearCookie('careeros_github_oauth_binding', { httpOnly: true, secure: true, sameSite: 'lax', path: '/auth/github/callback' });
      const parsedState = consumeGitHubOAuthState(String(state), browserBinding);
      if (!parsedState) return res.status(400).send('Invalid, expired, or browser-mismatched GitHub OAuth state. Restart the connection flow.');
      const userId = parsedState.userId;

      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code: String(code),
          redirect_uri: `${process.env.APP_URL}/auth/github/callback`,
        }),
      });
      const tokenData: any = await tokenRes.json();
      if (!tokenData.access_token) {
        return res.status(400).send('GitHub OAuth token exchange failed.');
      }

      const ghUserRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
        },
      });
      const ghUser: any = await ghUserRes.json();

      const existing = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.userId, userId), eq(integrations.provider, 'github')))
        .limit(1);

      if (existing.length) {
        await db
          .update(integrations)
          .set({
            username: ghUser.login || '',
            accessToken: encryptSecret(tokenData.access_token),
            status: 'connected',
            syncMode: 'oauth',
            lastSyncedAt: new Date(),
          })
          .where(eq(integrations.id, existing[0].id));
      } else {
        await db.insert(integrations).values({
          userId,
          provider: 'github',
          username: ghUser.login || '',
          accessToken: encryptSecret(tokenData.access_token),
          status: 'connected',
          syncMode: 'oauth',
          lastSyncedAt: new Date(),
        });
      }

      res.send(`<!doctype html><html><body style="background:#0A0A0A;color:#fff;font-family:sans-serif;padding:24px;">
        <script nonce="${res.locals.cspNonce}">
          if (window.opener) {
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'github' }, window.location.origin);
            window.close();
          } else {
            window.location.href = '/';
          }
        </script>
        <p>GitHub connected successfully. This window will close automatically.</p>
      </body></html>`);
    } catch (error) {
      console.error('GitHub OAuth callback error:', error);
      res.status(500).send('Failed to complete GitHub authentication.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, {
      etag: true,
      setHeaders(res, filePath) {
        if (path.basename(filePath) === 'index.html') {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}src${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerOS server running on port ${PORT}`);
  });
}

startServer();
