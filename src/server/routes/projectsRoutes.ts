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

export function registerProjectsRoutes(apiRouter: Router) {
  // ========================
  // MODULE 04 — BUILD & SHOWCASE
  // ========================
  apiRouter.get('/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(projects)
        .where(eq(projects.userId, req.dbUser!.id))
        .orderBy(desc(projects.updatedAt));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load projects.' });
    }
  });
  
  apiRouter.post('/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const {
        title,
        category = 'Full-Stack',
        description = '',
        documentation = '',
        techStack = [],
        linkedSkills = [],
        repoUrl = '',
        liveUrl = '',
        platform = 'manual',
        status = 'in_progress',
        featuredInPortfolio = true,
        milestones: projMilestones = [],
      } = req.body || {};
  
      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Project title is required.' });
      }
  
      const cleanStack = Array.isArray(techStack) ? techStack.map(String).filter(Boolean) : [];
      const cleanLinked = Array.isArray(linkedSkills) && linkedSkills.length > 0
        ? linkedSkills.map(String).filter(Boolean)
        : cleanStack;
  
      const inserted = await db
        .insert(projects)
        .values({
          userId,
          title: String(title).trim(),
          category: String(category),
          description: String(description),
          documentation: String(documentation),
          techStack: cleanStack,
          linkedSkills: cleanLinked,
          repoUrl: String(repoUrl),
          liveUrl: String(liveUrl),
          platform: String(platform),
          status: String(status),
          featuredInPortfolio: Boolean(featuredInPortfolio),
          milestones: Array.isArray(projMilestones) ? projMilestones : [],
        })
        .returning();
  
      // Sync demonstrated skills
      const existingSkills = await db.select().from(skills).where(eq(skills.userId, userId));
      for (const sk of cleanLinked.slice(0, 6)) {
        if (!existingSkills.some((s) => s.name.toLowerCase() === sk.toLowerCase())) {
          await db.insert(skills).values({
            userId,
            name: sk,
            category: 'technical',
            proficiency: 68,
            status: 'acquired',
            source: 'project',
          });
        }
      }
  
      await logActivity(userId, 'Created project in Build & Showcase', inserted[0].title, 'build');
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to create project.' });
    }
  });
  
  apiRouter.patch('/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const {
        title,
        category,
        description,
        documentation,
        techStack,
        repoUrl,
        liveUrl,
        status,
        featuredInPortfolio,
        milestones: projMilestones,
      } = req.body || {};
  
      const update: Record<string, any> = { updatedAt: new Date() };
      if (title !== undefined) update.title = String(title);
      if (category !== undefined) update.category = String(category);
      if (description !== undefined) update.description = String(description);
      if (documentation !== undefined) update.documentation = String(documentation);
      if (Array.isArray(techStack)) update.techStack = techStack;
      if (repoUrl !== undefined) update.repoUrl = String(repoUrl);
      if (liveUrl !== undefined) update.liveUrl = String(liveUrl);
      if (status !== undefined) update.status = String(status);
      if (featuredInPortfolio !== undefined) update.featuredInPortfolio = Boolean(featuredInPortfolio);
      if (Array.isArray(projMilestones)) update.milestones = projMilestones;
  
      const updated = await db
        .update(projects)
        .set(update)
        .where(and(eq(projects.id, id), eq(projects.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Project not found.' });
  
      if (status === 'completed') {
        await logActivity(userId, 'Completed portfolio project', updated[0].title, 'build');
      }
      await recalculateReadinessScore(userId);
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });
  
  apiRouter.delete('/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(projects)
        .where(and(eq(projects.id, Number(req.params.id)), eq(projects.userId, req.dbUser!.id)));
      await recalculateReadinessScore(req.dbUser!.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete project.' });
    }
  });
  
  apiRouter.post('/projects/:id/ai-review', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const review = await adviseProject(userId, id);
      await db
        .update(projects)
        .set({
          aiReview: review.summaryFeedback || '',
          ...(review.documentationMarkdown ? { documentation: review.documentationMarkdown } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(projects.id, id), eq(projects.userId, userId)));
      res.json(review);
    } catch (error) {
      console.error('Project AI review error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to analyze project with AI Advisor.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.post('/projects/ai-suggest', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const suggestions = await adviseProject(req.dbUser!.id);
      res.json({ suggestions });
    } catch (error) {
      const errInfo = formatAiRouteError(error, 'Failed to suggest AI projects.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
}
