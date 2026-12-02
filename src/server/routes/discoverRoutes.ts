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
import { aiUsageLimit, authRateLimit, formatAiRouteError } from './routeUtils.ts';

export function registerDiscoverRoutes(apiRouter: Router) {
  // ========================
  // MODULE 01 — DISCOVER
  // ========================
  apiRouter.get('/discover', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(careerPaths)
        .where(eq(careerPaths.userId, req.dbUser!.id))
        .orderBy(desc(careerPaths.matchScore));
      const enriched = await enrichCareerPathsWithKeywords(req.dbUser!.id, rows);
      res.json(enriched);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load career discoveries.' });
    }
  });
  
  apiRouter.post('/discover/generate', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const focus = String(req.body?.focus || '');
      const created = await generateCareerDiscoveries(req.dbUser!.id, focus);
      res.json(created);
    } catch (error) {
      console.error('Discover generate error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to generate AI career discoveries.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.patch('/discover/:id/primary', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      await db.update(careerPaths).set({ isPrimary: false }).where(eq(careerPaths.userId, userId));
      const updated = await db
        .update(careerPaths)
        .set({ isPrimary: true })
        .where(and(eq(careerPaths.id, id), eq(careerPaths.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Career path not found.' });
  
      await db
        .update(profiles)
        .set({ targetRole: updated[0].title, updatedAt: new Date() })
        .where(eq(profiles.userId, userId));
      await recalibrateRoadmap(userId, `Primary career target switched to ${updated[0].title}`);
      await logActivity(userId, 'Set primary career path', updated[0].title, 'discover');
      const [enriched] = await enrichCareerPathsWithKeywords(userId, updated);
      res.json(enriched);
    } catch (error) {
      res.status(500).json({ error: 'Failed to set primary career path.' });
    }
  });
  
  apiRouter.patch('/discover/:id/compare', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const existing = await db
        .select()
        .from(careerPaths)
        .where(and(eq(careerPaths.id, id), eq(careerPaths.userId, userId)))
        .limit(1);
      if (!existing.length) return res.status(404).json({ error: 'Career path not found.' });
  
      const updated = await db
        .update(careerPaths)
        .set({ isComparing: !existing[0].isComparing })
        .where(and(eq(careerPaths.id, id), eq(careerPaths.userId, userId)))
        .returning();
      const [enriched] = await enrichCareerPathsWithKeywords(userId, updated);
      res.json(enriched);
    } catch (error) {
      res.status(500).json({ error: 'Failed to toggle comparison.' });
    }
  });
  
  apiRouter.delete('/discover/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(careerPaths)
        .where(and(eq(careerPaths.id, Number(req.params.id)), eq(careerPaths.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete career path.' });
    }
  });
}
