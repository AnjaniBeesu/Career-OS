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

export function registerJobsRoutes(apiRouter: Router) {
  // ========================
  // MODULE 07 — INTERNSHIPS & JOBS
  // ========================
  apiRouter.get('/jobs/discover', requireAuth, async (req: AuthRequest, res) => {
    try {
      const query = String(req.query.q || '');
      const jobType = String(req.query.type || 'All');
      const profileRows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, req.dbUser!.id))
        .limit(1);
      const userSkills = await db.select().from(skills).where(eq(skills.userId, req.dbUser!.id));
      const skillNames = userSkills.map((s) => s.name.toLowerCase());
  
      const { jobs, sourcesStatus } = await fetchExternalJobs(query, jobType);
  
      // Quick deterministic baseline skill-match indicator (AI deep match available per job)
      const enriched = jobs.map((j) => {
        const text = `${j.role} ${j.description} ${j.requiredSkills.join(' ')}`.toLowerCase();
        const matched = skillNames.filter((s) => text.includes(s));
        const baseScore = skillNames.length
          ? Math.min(95, 35 + Math.round((matched.length / Math.min(skillNames.length, 6)) * 60))
          : 50;
        return {
          ...j,
          quickMatchScore: baseScore,
          matchedSkillsPreview: matched.slice(0, 5),
        };
      });
  
      const launchers = getJobEcosystemLaunchers(
        query || profileRows[0]?.targetRole || 'software engineer intern',
        profileRows[0]?.preferredLocations?.[0] || 'Remote'
      );
  
      res.json({ jobs: enriched, sourcesStatus, launchers });
    } catch (error) {
      console.error('Jobs discover error:', error);
      res.status(500).json({ error: 'Failed to discover live jobs.' });
    }
  });
  
  apiRouter.get('/jobs/applications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(jobApplications)
        .where(eq(jobApplications.userId, req.dbUser!.id))
        .orderBy(desc(jobApplications.updatedAt));
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: 'Failed to load job applications.' });
    }
  });
  
  apiRouter.post('/jobs/applications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const body = req.body || {};
      if (!body.company || !body.role || !body.url) {
        return res.status(400).json({ error: 'Company, role, and application URL are required.' });
      }
  
      const inserted = await db
        .insert(jobApplications)
        .values({
          userId,
          externalId: String(body.externalId || `job_${Date.now()}`),
          company: String(body.company),
          role: String(body.role),
          source: String(body.source || 'Direct'),
          location: String(body.location || ''),
          workMode: String(body.workMode || 'Remote'),
          jobType: String(body.jobType || 'Internship'),
          salary: String(body.salary || ''),
          url: String(body.url),
          description: String(body.description || ''),
          requiredSkills: Array.isArray(body.requiredSkills) ? body.requiredSkills : [],
          matchScore: Number(body.matchScore || body.quickMatchScore || 0),
          stage: String(body.stage || 'Saved'),
          notes: String(body.notes || ''),
        })
        .returning();
  
      await logActivity(userId, `Tracked ${inserted[0].stage} role`, `${inserted[0].role} at ${inserted[0].company}`, 'jobs');
      await recalculateReadinessScore(userId);
      res.status(201).json(inserted[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to save job application.' });
    }
  });
  
  apiRouter.patch('/jobs/applications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const id = Number(req.params.id);
      const { stage, notes } = req.body || {};
      const update: Record<string, any> = { updatedAt: new Date() };
      if (stage !== undefined) {
        update.stage = String(stage);
        if (stage === 'Applied') update.appliedAt = new Date().toISOString().slice(0, 10);
      }
      if (notes !== undefined) update.notes = String(notes);
  
      const updated = await db
        .update(jobApplications)
        .set(update)
        .where(and(eq(jobApplications.id, id), eq(jobApplications.userId, userId)))
        .returning();
  
      if (!updated.length) return res.status(404).json({ error: 'Application not found.' });
      await logActivity(userId, `Updated stage to ${updated[0].stage}`, `${updated[0].role} @ ${updated[0].company}`, 'jobs');
      await recalculateReadinessScore(userId);
      res.json(updated[0]);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update job application.' });
    }
  });
  
  apiRouter.delete('/jobs/applications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .delete(jobApplications)
        .where(and(eq(jobApplications.id, Number(req.params.id)), eq(jobApplications.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete job application.' });
    }
  });
  
  apiRouter.post('/jobs/match-analyze', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const { applicationId, role, company, description, requiredSkills } = req.body || {};
      const analysis = await analyzeJobMatchWithAI(userId, {
        role: String(role || ''),
        company: String(company || ''),
        description: String(description || ''),
        requiredSkills: Array.isArray(requiredSkills) ? requiredSkills : [],
      });
  
      if (applicationId) {
        await db
          .update(jobApplications)
          .set({
            matchScore: Number(analysis.matchScore) || 0,
            aiAnalysis: {
              matchedSkills: analysis.matchedSkills || [],
              missingSkills: analysis.missingSkills || [],
              gaps: analysis.gaps || [],
              resumeTips: analysis.resumeTips || [],
              prepActions: analysis.prepActions || [],
            },
            updatedAt: new Date(),
          })
          .where(and(eq(jobApplications.id, Number(applicationId)), eq(jobApplications.userId, userId)));
      }
  
      res.json(analysis);
    } catch (error) {
      console.error('Job match analyze error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to analyze job match.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.post('/jobs/interview-prep', requireAuth, aiUsageLimit(), async (req: AuthRequest, res) => {
    try {
      const { role, company, mode = 'technical', userAnswer, questionAsked } = req.body || {};
      const result = await generateInterviewPrepSession(
        req.dbUser!.id,
        String(role || 'Software Engineer'),
        String(company || ''),
        mode === 'behavioral' ? 'behavioral' : 'technical',
        userAnswer ? String(userAnswer) : undefined,
        questionAsked ? String(questionAsked) : undefined
      );
      res.json(result);
    } catch (error) {
      const errInfo = formatAiRouteError(error, 'Failed to run interview preparation.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
}
