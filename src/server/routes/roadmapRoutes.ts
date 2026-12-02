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

export function registerRoadmapRoutes(apiRouter: Router) {
  // ========================
  // MODULE 02 — ROADMAP
  // ========================
  apiRouter.get('/roadmap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(milestones)
        .where(eq(milestones.userId, req.dbUser!.id))
        .orderBy(milestones.orderIndex, milestones.id);
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load roadmap.' });
    }
  });
  
  apiRouter.post('/roadmap/milestones', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const {
        title,
        description = '',
        horizon = 'short_term',
        category = 'skill',
        priority = 'medium',
        estimatedHours = 8,
        dueDate = '',
        resources = [],
        dependencies = [],
      } = req.body || {};
  
      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Milestone title is required.' });
      }
  
      const inserted = await db
        .insert(milestones)
        .values({
          userId,
          title: String(title).trim(),
          description: String(description),
          horizon: normalizeHorizon(horizon),
          category: String(category),
          priority: String(priority),
          estimatedHours: Number(estimatedHours) || 8,
          dueDate: String(dueDate),
          status: 'todo',
          progress: 0,
          resources: Array.isArray(resources) ? resources : [],
          dependencies: Array.isArray(dependencies) ? dependencies : [],
        })
        .returning();
  
      await logActivity(userId, 'Added roadmap milestone', inserted[0].title, 'roadmap');
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to create milestone.' });
    }
  });
  
  apiRouter.patch('/roadmap/milestones/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { status, progress, priority, title, description, horizon } = req.body || {};
  
      const update: Record<string, any> = { updatedAt: new Date() };
      if (status !== undefined) {
        update.status = String(status);
        if (status === 'completed') update.progress = 100;
        else if (status === 'todo') update.progress = 0;
        else if (status === 'in_progress' && progress === undefined) {
          const current = await db
            .select()
            .from(milestones)
            .where(and(eq(milestones.id, id), eq(milestones.userId, userId)))
            .limit(1);
          if (current.length && current[0].progress === 0) {
            update.progress = 25;
          }
        }
      }
      if (progress !== undefined) update.progress = Math.min(100, Math.max(0, Number(progress)));
      if (priority !== undefined) update.priority = String(priority);
      if (horizon !== undefined) update.horizon = normalizeHorizon(horizon);
      if (title !== undefined) update.title = String(title);
      if (description !== undefined) update.description = String(description);
  
      const updated = await db
        .update(milestones)
        .set(update)
        .where(and(eq(milestones.id, id), eq(milestones.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Milestone not found.' });
  
      if (status === 'completed') {
        await logActivity(userId, 'Completed roadmap milestone', updated[0].title, 'roadmap');
      }
      await recalculateReadinessScore(userId);
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update milestone.' });
    }
  });
  
  apiRouter.delete('/roadmap/milestones/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(milestones)
        .where(and(eq(milestones.id, Number(req.params.id)), eq(milestones.userId, req.dbUser!.id)));
      await recalculateReadinessScore(req.dbUser!.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete milestone.' });
    }
  });
  
  apiRouter.post('/roadmap/daily-plan', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const minutes = Math.min(480, Math.max(15, Number(req.body?.availableMinutes) || 120));
      const plan = await generateDailyPlan(req.dbUser!.id, minutes);
      res.json(plan);
    } catch (error) {
      console.error('Daily plan error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to generate daily plan.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.post('/roadmap/recalibrate', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const reason = String(req.body?.reason || 'User requested roadmap progression update');
      const horizon = req.body?.horizon ? String(req.body.horizon) : undefined;
      const added = await recalibrateRoadmap(req.dbUser!.id, reason, horizon);
      res.json({ added });
    } catch (error) {
      console.error('Roadmap recalibrate error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to recalibrate roadmap.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
}
