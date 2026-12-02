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

export function registerOpportunitiesRoutes(apiRouter: Router) {
  // ========================
  // MODULE 05 — OPPORTUNITIES
  // ========================
  apiRouter.get('/opportunities/discover', requireAuth, async (req: AuthRequest, res) => {
    try {
      const category = String(req.query.category || 'All');
      const query = String(req.query.q || '');
      const [liveItems, launchers] = await Promise.all([
        discoverLiveOpportunities(category, query),
        Promise.resolve(getOpportunityEcosystemLaunchers(query)),
      ]);
      res.json({ items: liveItems, launchers });
    } catch (error) {
      console.error('Discover opportunities error:', error);
      res.status(500).json({ error: 'Failed to discover opportunities.' });
    }
  });
  
  apiRouter.get('/opportunities/saved', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(savedOpportunities)
        .where(eq(savedOpportunities.userId, req.dbUser!.id))
        .orderBy(desc(savedOpportunities.createdAt));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load saved opportunities.' });
    }
  });
  
  apiRouter.post('/opportunities/saved', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const body = req.body || {};
      if (!body.title || !body.url) {
        return res.status(400).json({ error: 'Opportunity title and URL are required.' });
      }
  
      const inserted = await db
        .insert(savedOpportunities)
        .values({
          userId,
          externalId: String(body.externalId || `opp_${Date.now()}`),
          title: String(body.title),
          organizer: String(body.organizer || ''),
          platform: String(body.platform || 'External'),
          category: String(body.category || 'Hackathons'),
          location: String(body.location || 'Remote'),
          isRemote: body.isRemote ?? true,
          deadline: String(body.deadline || ''),
          difficulty: String(body.difficulty || 'Intermediate'),
          requiredSkills: Array.isArray(body.requiredSkills) ? body.requiredSkills : [],
          eligibility: String(body.eligibility || ''),
          url: String(body.url),
          status: String(body.status || 'saved'),
          reminderDate: String(body.reminderDate || ''),
        })
        .returning();
  
      await logActivity(userId, 'Bookmarked opportunity', inserted[0].title, 'opportunities');
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to bookmark opportunity.' });
    }
  });
  
  apiRouter.patch('/opportunities/saved/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { status, reminderDate } = req.body || {};
      const update: Record<string, any> = {};
      if (status !== undefined) update.status = String(status);
      if (reminderDate !== undefined) update.reminderDate = String(reminderDate);
  
      const updated = await db
        .update(savedOpportunities)
        .set(update)
        .where(and(eq(savedOpportunities.id, id), eq(savedOpportunities.userId, userId)))
        .returning();
      if (!updated.length) return res.status(404).json({ error: 'Opportunity not found.' });
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update opportunity.' });
    }
  });
  
  apiRouter.delete('/opportunities/saved/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(savedOpportunities)
        .where(and(eq(savedOpportunities.id, Number(req.params.id)), eq(savedOpportunities.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to remove saved opportunity.' });
    }
  });
}
