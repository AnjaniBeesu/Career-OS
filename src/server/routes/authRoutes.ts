import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  activities,
  aiConversations,
  aiMessages,
  careerPaths,
  integrations,
  jobApplications,
  learningItems,
  milestones,
  notifications,
  profiles,
  projects,
  resumes,
  savedOpportunities,
  skills,
  users,
} from '../../db/schema.ts';
import { ensureProfileExists } from '../../db/users.ts';
import { createGitHubOAuthState } from '../../lib/oauthState.ts';
import {
  AuthRequest,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  revokeSessionFromRequest,
} from '../../middleware/auth.ts';
import {
  adviseProject,
  analyzeJobMatchWithAI,
  analyzeResumeWithAI,
  enrichCareerPathsWithKeywords,
  generateCareerDiscoveries,
  generateDailyPlan,
  generateInterviewPrepSession,
  generateOnboardingCareerPlan,
  normalizeHorizon,
  optimizeLinkedInProfile,
  parseResumeFile,
  recalibrateRoadmap,
  runCareerAgentChat,
} from '../ai.ts';
import {
  discoverLiveOpportunities,
  fetchExternalJobs,
  fetchGitHubRepos,
  fetchMicrosoftLearnResources,
  getJobEcosystemLaunchers,
  getOpportunityEcosystemLaunchers,
  getVerifiedLearningCatalog,
} from '../integrations.ts';
import {
  createNotification,
  logActivity,
  recalculateReadinessScore,
} from '../readiness.ts';
import { authRateLimit, formatAiRouteError } from './routeUtils.ts';

export function registerAuthRoutes(apiRouter: Router) {
  apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'CareerOS' });
  });
  
  // ========================
  // AUTH ROUTES
  // ========================
  apiRouter.post('/auth/register', authRateLimit(5, 15 * 60 * 1000), async (req, res) => {
    try {
      const { email, password, name } = req.body || {};
      const cleanEmail = String(email || '').toLowerCase().trim();
      const cleanName = String(name || '').trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be between 12 and 128 characters.' });
      }
  
      const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
  
      const passwordHash = await hashPassword(String(password));
      const uid = `local_${crypto.randomUUID()}`;
      const inserted = await db
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          name: cleanName || cleanEmail.split('@')[0],
          passwordHash,
          authProvider: 'email',
        })
        .returning();
  
      const user = inserted[0];
      const profile = await ensureProfileExists(user.id, user.name);
      const token = await signSessionToken({ uid: user.uid, email: user.email });
      setSessionCookie(res, token);
      res.status(201).json({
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
      console.error('Register error:', error);
      res.status(500).json({ error: 'Failed to create account.' });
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
  
      const valid = await verifyPassword(String(password), rows[0].passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
  
      const user = rows[0];
      const profile = await ensureProfileExists(user.id, user.name);
      const token = signSessionToken({ uid: user.uid, email: user.email });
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
    try {
      await revokeSessionFromRequest(req);
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      console.error('Logout session revocation failed:', error);
      return res.status(503).json({ error: 'Could not securely revoke the session. Please retry.' });
    }
  });
  
  apiRouter.post('/auth/forgot-password', authRateLimit(3, 60 * 60 * 1000), (_req, res) => {
    // Never generate or return a reset code to the browser. A delivery provider must be
    // configured before password recovery can be enabled safely.
    res.status(503).json({
      error: 'Password recovery is temporarily unavailable because email delivery is not configured. Contact support for account assistance.',
    });
  });
  
  apiRouter.post('/auth/reset-password', authRateLimit(5, 15 * 60 * 1000), (_req, res) => {
    res.status(503).json({
      error: 'Password recovery is temporarily unavailable because email delivery is not configured. Contact support for account assistance.',
    });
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
