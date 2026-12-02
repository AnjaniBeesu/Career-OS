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
import { authRateLimit, formatAiRouteError } from './routeUtils.ts';

export function registerSkillsRoutes(apiRouter: Router) {
  // ========================
  // SKILLS MATRIX
  // ========================
  apiRouter.get('/skills', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(skills).where(eq(skills.userId, req.dbUser!.id));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load skills.' });
    }
  });
  
  apiRouter.post('/skills', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const { name, category = 'technical', proficiency = 60, status = 'acquired' } = req.body || {};
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        return res.status(400).json({ error: 'Skill name is required.' });
      }
      const existing = await db.select().from(skills).where(eq(skills.userId, userId));
      const duplicate = existing.find((s) => s.name.trim().toLowerCase() === cleanName.toLowerCase());
      if (duplicate) {
        return res.status(409).json({ error: `"${duplicate.name}" is already in your skills list.` });
      }
      const inserted = await db
        .insert(skills)
        .values({
          userId,
          name: cleanName,
          category: String(category),
          proficiency: Math.min(100, Math.max(0, Number(proficiency) || 60)),
          status: String(status),
          source: 'manual',
        })
        .returning();
  
      await logActivity(userId, `Added skill: ${inserted[0].name}`, `Status: ${inserted[0].status}`, 'learn');
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to add skill.' });
    }
  });
  
  apiRouter.patch('/skills/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { proficiency, status, verified } = req.body || {};
      const update: Record<string, any> = {};
      if (proficiency !== undefined) update.proficiency = Math.min(100, Math.max(0, Number(proficiency)));
      if (status !== undefined) update.status = String(status);
      if (verified !== undefined) update.verified = Boolean(verified);
  
      const updated = await db
        .update(skills)
        .set(update)
        .where(and(eq(skills.id, id), eq(skills.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Skill not found.' });
      await recalculateReadinessScore(userId);
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update skill.' });
    }
  });
  
  apiRouter.delete('/skills/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(skills).where(and(eq(skills.id, id), eq(skills.userId, req.dbUser!.id)));
      await recalculateReadinessScore(req.dbUser!.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete skill.' });
    }
  });
}
