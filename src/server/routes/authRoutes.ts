import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { learningItems, profiles, projects, skills, users } from '../../db/schema.ts';
import { ensureProfileExists } from '../../db/users.ts';
import { createEmailVerificationToken, sendEmailVerification, sendPasswordResetCode } from '../authEmail.ts';

import { AuthRequest, clearSessionCookie, hashPassword, requireAuth, setSessionCookie, signSessionToken, verifyPassword, revokeSessionFromRequest, hasValidCsrfSignal } from '../../middleware/auth.ts';



import { authRateLimit } from './routeUtils.ts';

export function registerAuthRoutes(apiRouter: Router) {
  apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'CareerOS' });
  });
  
  // ========================
  // AUTH ROUTES
  // ========================
  apiRouter.post('/auth/register', authRateLimit(5, 15 * 60 * 1000), async (req, res) => {
    let createdUserId: number | undefined;
    try {
      const { email, password, name } = req.body || {};
      const cleanEmail = String(email || '').toLowerCase().trim();
      const cleanName = String(name || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be between 12 and 128 characters.' });
      }
      if (cleanName.length > 80) return res.status(400).json({ error: 'Name must be 80 characters or fewer.' });
      if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !process.env.APP_URL) {
        return res.status(503).json({ error: 'Email verification is not configured. Account registration is temporarily unavailable.' });
      }

      const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const passwordHash = await hashPassword(password);
      const uid = `local_${crypto.randomUUID()}`;
      const inserted = await db.insert(users).values({
        uid,
        email: cleanEmail,
        name: cleanName || cleanEmail.split('@')[0],
        passwordHash,
        authProvider: 'email',
        emailVerified: false,
      }).returning();
      const user = inserted[0];
      createdUserId = user.id;

      const verification = createEmailVerificationToken();
      await db.execute(sql`
        INSERT INTO careeros_email_verifications (user_id, token_hash, expires_at)
        VALUES (${user.id}, ${verification.tokenHash}, ${verification.expiresAt})
        ON CONFLICT (user_id) DO UPDATE
          SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, created_at = NOW()
      `);
      await sendEmailVerification(cleanEmail, verification.token);

      return res.status(202).json({
        verificationRequired: true,
        message: 'Account created. Check your email and verify the address before signing in.',
      });
    } catch (error) {
      if (createdUserId) {
        await db.execute(sql`DELETE FROM careeros_email_verifications WHERE user_id = ${createdUserId}`).catch(() => undefined);
        await db.delete(users).where(eq(users.id, createdUserId)).catch(() => undefined);
      }
      console.error('Register error:', error);
      return res.status(503).json({ error: 'Could not complete registration or deliver the verification email. Check the email settings and try again.' });
    }
  });

  apiRouter.post('/auth/login', authRateLimit(8, 15 * 60 * 1000), async (req, res) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = String(email || '').toLowerCase().trim();
      if (!cleanEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
  
      const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (!rows.length) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (!rows[0].passwordHash) {
        return res.status(401).json({
          error: 'This account uses Google Sign-In. Click "Continue with Google" above.',
        });
      }
  
      if (!rows[0].emailVerified) {
        return res.status(403).json({ error: 'Verify your email address before signing in. Use the verification link sent to your inbox.' });
      }

      const valid = await verifyPassword(String(password), rows[0].passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
  
      const user = rows[0];
      const profile = await ensureProfileExists(user.id, user.name);
      const token = await signSessionToken({ uid: user.uid, email: user.email });
      setSessionCookie(res, token);
      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          authProvider: user.authProvider,
          avatarUrl: user.avatarUrl,
        },
        profile: profile || null,
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Sign in failed.' });
    }
  });
  
  apiRouter.post('/auth/logout', async (req, res) => {
    if (!hasValidCsrfSignal(req)) return res.status(403).json({ error: 'Invalid request origin.' });
    try {
      await revokeSessionFromRequest(req);
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      console.error('Logout session revocation failed:', error);
      return res.status(503).json({ error: 'Could not securely revoke the session. Please retry.' });
    }
  });
  
  apiRouter.get('/auth/verify-email', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) return res.status(400).send('Invalid verification link.');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    return res.status(200).send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Verify email | CareerOS</title><body style="font-family:system-ui;max-width:560px;margin:12vh auto;padding:24px;line-height:1.6"><h1>Verify your email</h1><p>Confirm this email address to activate your CareerOS account.</p><form method="post" action="/api/auth/verify-email"><input type="hidden" name="token" value="${token}"><button type="submit" style="padding:12px 18px;cursor:pointer">Verify email address</button></form></body></html>`);
  });

  apiRouter.post('/auth/verify-email', async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) return res.status(400).send('Invalid verification link.');
    try {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const result = await db.execute(sql`
        DELETE FROM careeros_email_verifications
        WHERE token_hash = ${tokenHash} AND expires_at > NOW()
        RETURNING user_id
      `);
      const userId = Number((result.rows[0] as { user_id: number } | undefined)?.user_id);
      if (!userId) return res.status(400).send('This verification link is invalid or has expired. Request a new one from CareerOS.');
      await db.execute(sql`UPDATE users SET email_verified = TRUE WHERE id = ${userId} AND auth_provider = 'email'`);
      const userRows = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
      if (userRows[0]) await ensureProfileExists(userRows[0].id, userRows[0].name);
      return res.status(200).send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Email verified | CareerOS</title><body style="font-family:system-ui;max-width:560px;margin:12vh auto;padding:24px;line-height:1.6"><h1>Email verified</h1><p>Your CareerOS account is activated. You can close this page and sign in.</p><a href="/">Return to CareerOS</a></body></html>');
    } catch (error) {
      console.error('Email verification failed:', error);
      return res.status(503).send('Verification is temporarily unavailable. Please retry later.');
    }
  });

  apiRouter.post('/auth/resend-verification', authRateLimit(3, 60 * 60 * 1000), async (req, res) => {
    const email = String(req.body?.email || '').toLowerCase().trim();
    try {
      const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const user = rows[0];
      if (user && user.authProvider === 'email' && !user.emailVerified && process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL && process.env.APP_URL) {
        const verification = createEmailVerificationToken();
        await db.execute(sql`
          INSERT INTO careeros_email_verifications (user_id, token_hash, expires_at)
          VALUES (${user.id}, ${verification.tokenHash}, ${verification.expiresAt})
          ON CONFLICT (user_id) DO UPDATE
            SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, created_at = NOW()
        `);
        await sendEmailVerification(user.email, verification.token);
      }
    } catch (error) {
      console.error('Verification resend failed:', error);
    }
    return res.status(202).json({ message: 'If an unverified account exists for that address, a new verification link has been sent.' });
  });

  apiRouter.post('/auth/forgot-password', authRateLimit(3, 60 * 60 * 1000), async (req, res) => {
    const email = String(req.body?.email || '').toLowerCase().trim();
    const genericResponse = { message: 'If a CareerOS account exists for that address, a password reset code has been sent.' };
    try {
      if (email.length <= 254 && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) && process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL) {
        const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
        const user = rows[0];
        if (user?.passwordHash) {
          const code = String(crypto.randomInt(100000, 1000000));
          const codeHash = crypto.createHash('sha256').update(code).digest('hex');
          await db.update(users).set({
            resetTokenHash: codeHash,
            resetTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
          }).where(eq(users.id, user.id));
          try {
            await sendPasswordResetCode(email, code);
          } catch (deliveryError) {
            await db.update(users).set({ resetTokenHash: null, resetTokenExpiresAt: null }).where(eq(users.id, user.id));
            throw deliveryError;
          }
        }
      }
    } catch (error) {
      console.error('Password reset request failed:', error);
    }
    return res.status(202).json(genericResponse);
  });

  apiRouter.post('/auth/reset-password', authRateLimit(5, 15 * 60 * 1000), async (req, res) => {
    const email = String(req.body?.email || '').toLowerCase().trim();
    const code = String(req.body?.code || '').trim();
    const newPassword = req.body?.newPassword;
    if (!/^[0-9]{6}$/.test(code) || typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Enter the 6-digit code and a password between 12 and 128 characters.' });
    }
    try {
      const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const user = rows[0];
      if (!user?.passwordHash || !user.resetTokenHash || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() <= Date.now()) {
        return res.status(400).json({ error: 'The reset code is invalid or has expired. Request a new code.' });
      }
      const submittedHash = crypto.createHash('sha256').update(code).digest();
      const storedHash = Buffer.from(user.resetTokenHash, 'hex');
      if (storedHash.length !== submittedHash.length || !crypto.timingSafeEqual(storedHash, submittedHash)) {
        return res.status(400).json({ error: 'The reset code is invalid or has expired. Request a new code.' });
      }
      const passwordHash = await hashPassword(newPassword);
      await db.update(users).set({
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      }).where(eq(users.id, user.id));
      await db.execute(sql`UPDATE careeros_sessions SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_uid = ${user.uid}`);
      return res.json({ message: 'Password updated. Sign in with your new password.' });
    } catch (error) {
      console.error('Password reset failed:', error);
      return res.status(503).json({ error: 'Password reset is temporarily unavailable. Please retry.' });
    }
  });

  apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.dbUser!;
      const profileRows = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          authProvider: user.authProvider,
          avatarUrl: user.avatarUrl,
        },
        profile: profileRows[0] || null,
      });
    } catch (error) {
      console.error('GET /auth/me error:', error);
      res.status(500).json({ error: 'Failed to load account.' });
    }
  });
  
  // Public Portfolio Endpoint (no auth required)
  apiRouter.get('/portfolio/:slug', async (req, res) => {
    try {
      const slug = String(req.params.slug || '').trim();
      const profileRows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.portfolioSlug, slug))
        .limit(1);
      if (!profileRows.length) {
        return res.status(404).json({ error: 'Portfolio not found.' });
      }
      const profile = profileRows[0];
      const [userRows, userSkills, userProjects, userLearning] = await Promise.all([
        db.select({ name: users.name, avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, profile.userId)).limit(1),
        db.select().from(skills).where(eq(skills.userId, profile.userId)),
        db
          .select()
          .from(projects)
          .where(and(eq(projects.userId, profile.userId), eq(projects.featuredInPortfolio, true)))
          .orderBy(desc(projects.stars)),
        db
          .select()
          .from(learningItems)
          .where(and(eq(learningItems.userId, profile.userId), eq(learningItems.status, 'completed'))),
      ]);
  
      // This is intentionally public profile data; short edge caching is safe for this route only.
      // Express ETag generation provides conditional revalidation; private API routes remain no-store.
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.json({
        candidate: {
          name: userRows[0]?.name || 'CareerOS Builder',
          avatarUrl: userRows[0]?.avatarUrl || '',
          headline: profile.headline,
          bio: profile.bio,
          university: profile.university,
          degree: profile.degree,
          branch: profile.branch,
          academicYear: profile.academicYear,
          targetRole: profile.targetRole,
        },
        skills: userSkills,
        projects: userProjects,
        certifications: userLearning.filter((l) => l.category === 'certification'),
      });
    } catch (error) {
      console.error('Public portfolio error:', error);
      res.status(500).json({ error: 'Failed to load public portfolio.' });
    }
  });
}
