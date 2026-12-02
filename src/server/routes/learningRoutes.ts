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

export function registerLearningRoutes(apiRouter: Router) {
  // ========================
  // MODULE 03 — LEARN & UPSKILL
  // ========================
  apiRouter.get('/learn/catalog', requireAuth, async (req: AuthRequest, res) => {
    try {
      const query = String(req.query.q || '');
      const platform = String(req.query.platform || 'All');
      const [msLearn, directory] = await Promise.all([
        platform === 'All' || platform === 'Microsoft Learn'
          ? fetchMicrosoftLearnResources(query || 'software developer')
          : Promise.resolve([]),
        Promise.resolve(getVerifiedLearningCatalog(query, platform)),
      ]);
  
      res.json({
        items: [...msLearn, ...directory],
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to load learning catalog.' });
    }
  });
  
  apiRouter.get('/learn/items', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(learningItems)
        .where(eq(learningItems.userId, req.dbUser!.id))
        .orderBy(desc(learningItems.updatedAt));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch learning items.' });
    }
  });
  
  apiRouter.post('/learn/items', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const {
        title,
        platform,
        url,
        category = 'course',
        targetSkill = '',
        totalHours = 10,
        status = 'bookmarked',
      } = req.body || {};
  
      if (!title || !platform || !url) {
        return res.status(400).json({ error: 'Title, platform, and URL are required.' });
      }
  
      const inserted = await db
        .insert(learningItems)
        .values({
          userId,
          title: String(title),
          platform: String(platform),
          url: String(url),
          category: String(category),
          targetSkill: String(targetSkill),
          totalHours: Number(totalHours) || 10,
          status: String(status),
          progressPercent: status === 'completed' ? 100 : 0,
        })
        .returning();
  
      await logActivity(userId, `Saved learning resource (${platform})`, inserted[0].title, 'learn');
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to save learning item.' });
    }
  });
  
  apiRouter.patch('/learn/items/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { progressPercent, status, hoursCompleted, credentialUrl, notes } = req.body || {};
  
      const update: Record<string, any> = { updatedAt: new Date() };
      if (progressPercent !== undefined) {
        const pct = Math.min(100, Math.max(0, Number(progressPercent)));
        update.progressPercent = pct;
        if (pct === 100) update.status = 'completed';
        else if (pct > 0) update.status = 'in_progress';
      }
      if (status !== undefined) {
        update.status = String(status);
        if (status === 'completed') update.progressPercent = 100;
      }
      if (hoursCompleted !== undefined) update.hoursCompleted = Math.max(0, Number(hoursCompleted));
      if (credentialUrl !== undefined) update.credentialUrl = String(credentialUrl);
      if (notes !== undefined) update.notes = String(notes);
      const updated = await db
        .update(learningItems)
        .set(update)
        .where(and(eq(learningItems.id, id), eq(learningItems.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Learning item not found.' });
  
      // Cross-module sync: completing a course with a targetSkill updates/adds the skill & notifies roadmap
      if (updated[0].status === 'completed' && updated[0].targetSkill) {
        const userSkills = await db.select().from(skills).where(eq(skills.userId, userId));
        const matched = userSkills.find(
          (s) => s.name.toLowerCase() === updated[0].targetSkill.toLowerCase()
        );
        if (matched) {
          await db
            .update(skills)
            .set({ status: 'acquired', proficiency: Math.max(matched.proficiency, 78) })
            .where(eq(skills.id, matched.id));
        } else {
          await db.insert(skills).values({
            userId,
            name: updated[0].targetSkill,
            category: 'technical',
            proficiency: 75,
            status: 'acquired',
            source: 'course',
          });
        }
        await logActivity(userId, 'Completed course & upgraded skill', `${updated[0].title} -> ${updated[0].targetSkill}`, 'learn');
      }
  
      await recalculateReadinessScore(userId);
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update learning progress.' });
    }
  });
  
  apiRouter.delete('/learn/items/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(learningItems)
        .where(and(eq(learningItems.id, Number(req.params.id)), eq(learningItems.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete learning item.' });
    }
  });
}
