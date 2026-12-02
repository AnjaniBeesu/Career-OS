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
import { decryptSecret, encryptSecret } from '../../lib/secretEncryption.ts';
import {
  AuthRequest,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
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

export function registerIntegrationRoutes(apiRouter: Router) {
  // ========================
  // EXTERNAL INTEGRATIONS (GITHUB, ETC.)
  // ========================
  apiRouter.get('/integrations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(integrations)
        .where(eq(integrations.userId, req.dbUser!.id));
      res.json({
        oauthConfigured: {
          github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
        },
        connected: rows.map((r) => ({
          id: r.id,
          provider: r.provider,
          username: r.username,
          status: r.status,
          syncMode: r.syncMode,
          lastSyncedAt: r.lastSyncedAt,
          metadata: r.metadata,
        })),
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to load integrations.' });
    }
  });
  
  apiRouter.post('/integrations/github/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const username = String(req.body?.username || '').trim();
      const existing = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.userId, userId), eq(integrations.provider, 'github')))
        .limit(1);
  
      const storedAccessToken = existing[0]?.accessToken || '';
      const accessToken = storedAccessToken ? decryptSecret(storedAccessToken) : undefined;
      if (storedAccessToken && !storedAccessToken.startsWith('enc:v1:') && existing[0]) {
        await db.update(integrations)
          .set({ accessToken: encryptSecret(storedAccessToken) })
          .where(eq(integrations.id, existing[0].id));
      }
      const targetUsername = username || existing[0]?.username;
      if (!targetUsername && !accessToken) {
        return res.status(400).json({ error: 'GitHub username is required for public repository sync.' });
      }
  
      const repos = await fetchGitHubRepos(targetUsername || '', accessToken);
  
      if (existing.length > 0) {
        await db
          .update(integrations)
          .set({
            username: targetUsername || existing[0].username,
            status: 'connected',
            syncMode: accessToken ? 'oauth' : 'public_api',
            lastSyncedAt: new Date(),
            metadata: { repoCount: repos.length },
          })
          .where(eq(integrations.id, existing[0].id));
      } else {
        await db.insert(integrations).values({
          userId,
          provider: 'github',
          username: targetUsername || '',
          status: 'connected',
          syncMode: 'public_api',
          lastSyncedAt: new Date(),
          metadata: { repoCount: repos.length },
        });
      }
  
      // Upsert imported repos into projects
      const userProjects = await db.select().from(projects).where(eq(projects.userId, userId));
      const userSkills = await db.select().from(skills).where(eq(skills.userId, userId));
      let importedCount = 0;
  
      for (const repo of repos.slice(0, 10)) {
        const alreadyExists = userProjects.some((p) => p.repoUrl === repo.url);
        const stack = [repo.language, ...repo.topics.slice(0, 4)].filter(
          (v, i, a) => v && v !== 'Unknown' && a.indexOf(v) === i
        );
  
        if (!alreadyExists) {
          await db.insert(projects).values({
            userId,
            title: repo.name,
            category: 'GitHub Repository',
            description: repo.description || `Synchronized from GitHub (${repo.language})`,
            techStack: stack,
            linkedSkills: stack,
            repoUrl: repo.url,
            liveUrl: repo.homepage || '',
            platform: 'github',
            stars: repo.stars,
            language: repo.language,
            status: 'completed',
            featuredInPortfolio: true,
          });
          importedCount++;
        }
  
        if (repo.language && repo.language !== 'Unknown') {
          const hasSkill = userSkills.some((s) => s.name.toLowerCase() === repo.language.toLowerCase());
          if (!hasSkill) {
            await db.insert(skills).values({
              userId,
              name: repo.language,
              category: 'technical',
              proficiency: 72,
              status: 'acquired',
              source: 'github',
              verified: true,
            });
            userSkills.push({
              id: 0,
              userId,
              name: repo.language,
              category: 'technical',
              proficiency: 72,
              status: 'acquired',
              source: 'github',
              verified: true,
              createdAt: new Date(),
            });
          }
        }
      }
  
      await logActivity(userId, `Synced GitHub (${targetUsername})`, `Imported ${importedCount} repositories`, 'build');
      await recalculateReadinessScore(userId);
      res.json({ ok: true, reposCount: repos.length, importedCount });
    } catch (error: any) {
      console.error('GitHub sync error:', error);
      res.status(502).json({ error: error?.message || 'Failed to sync GitHub repositories.' });
    }
  });
  
  apiRouter.post('/integrations/connect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const { provider, username } = req.body || {};
      if (!provider || !username) {
        return res.status(400).json({ error: 'Provider and username/handle are required.' });
      }
      const existing = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.userId, userId), eq(integrations.provider, String(provider))))
        .limit(1);
  
      if (existing.length) {
        await db
          .update(integrations)
          .set({ username: String(username), status: 'connected', syncMode: 'profile_link', lastSyncedAt: new Date() })
          .where(eq(integrations.id, existing[0].id));
      } else {
        await db.insert(integrations).values({
          userId,
          provider: String(provider),
          username: String(username),
          status: 'connected',
          syncMode: 'profile_link',
          lastSyncedAt: new Date(),
        });
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to connect profile integration.' });
    }
  });
  
  apiRouter.delete('/integrations/:provider', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(integrations)
        .where(and(eq(integrations.userId, req.dbUser!.id), eq(integrations.provider, String(req.params.provider))));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to disconnect integration.' });
    }
  });
  
  apiRouter.get('/integrations/github/oauth-url', requireAuth, async (req: AuthRequest, res) => {
    if (!process.env.GITHUB_CLIENT_ID || !process.env.APP_URL) {
      return res.status(400).json({
        error: 'GitHub OAuth client credentials are not configured. Use public username sync instead.',
      });
    }
    const browserBinding = crypto.randomBytes(32).toString('base64url');
    res.cookie('careeros_github_oauth_binding', browserBinding, { httpOnly: true, secure: true, sameSite: 'lax', path: '/auth/github/callback', maxAge: 10 * 60 * 1000 });
    const state = createGitHubOAuthState(req.dbUser!.id, browserBinding);
    const redirectUri = `${process.env.APP_URL}/auth/github/callback`;
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: 'read:user public_repo',
      state,
    });
    res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
  });
}
