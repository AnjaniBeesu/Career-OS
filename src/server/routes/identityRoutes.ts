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

export function registerIdentityRoutes(apiRouter: Router) {
  // ========================
  // MODULE 06 — PROFESSIONAL IDENTITY
  // ========================
  apiRouter.get('/resumes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(resumes)
        .where(eq(resumes.userId, req.dbUser!.id))
        .orderBy(desc(resumes.updatedAt));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load resumes.' });
    }
  });
  
  apiRouter.post('/resumes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const { title, targetRole = '', summary = '', experience = [], education = [], skills: rSkills = [], projects: rProjects = [] } = req.body || {};
      const inserted = await db
        .insert(resumes)
        .values({
          userId,
          title: String(title || 'Tailored Resume'),
          targetRole: String(targetRole),
          summary: String(summary),
          experience: Array.isArray(experience) ? experience : [],
          education: Array.isArray(education) ? education : [],
          skills: Array.isArray(rSkills) ? rSkills : [],
          projects: Array.isArray(rProjects) ? rProjects : [],
          atsScore: 65,
        })
        .returning();
  
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to create resume.' });
    }
  });
  
  apiRouter.patch('/resumes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { title, targetRole, summary, experience, education, skills: rSkills, projects: rProjects } = req.body || {};
      const update: Record<string, any> = { updatedAt: new Date() };
      if (title !== undefined) update.title = String(title);
      if (targetRole !== undefined) update.targetRole = String(targetRole);
      if (summary !== undefined) update.summary = String(summary);
      if (Array.isArray(experience)) update.experience = experience;
      if (Array.isArray(education)) update.education = education;
      if (Array.isArray(rSkills)) update.skills = rSkills;
      if (Array.isArray(rProjects)) update.projects = rProjects;
  
      const updated = await db
        .update(resumes)
        .set(update)
        .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Resume not found.' });
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update resume.' });
    }
  });
  
  apiRouter.post('/resumes/:id/ats-analyze', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const rows = await db
        .select()
        .from(resumes)
        .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
        .limit(1);
      if (!rows.length) return res.status(404).json({ error: 'Resume not found.' });
  
      const jobDescription = String(req.body?.jobDescription || '');
      const analysis = await analyzeResumeWithAI(userId, rows[0], jobDescription);
  
      const updated = await db
        .update(resumes)
        .set({
          atsScore: Math.min(100, Math.max(0, Number(analysis.atsScore) || 70)),
          atsFeedback: {
            strengths: analysis.strengths || [],
            improvements: analysis.improvements || [],
            missingKeywords: analysis.missingKeywords || [],
          },
          updatedAt: new Date(),
        })
        .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
        .returning();
  
      await recalculateReadinessScore(userId);
      res.json({ resume: updated[0], analysis });
    } catch (error) {
      console.error('ATS analyze error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to analyze resume.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.delete('/resumes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(resumes)
        .where(and(eq(resumes.id, Number(req.params.id)), eq(resumes.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete resume.' });
    }
  });
  
  apiRouter.post('/identity/linkedin-bio', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const result = await optimizeLinkedInProfile(req.dbUser!.id);
      res.json(result);
    } catch (error) {
      const errInfo = formatAiRouteError(error, 'Failed to optimize LinkedIn & Bio.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
}
