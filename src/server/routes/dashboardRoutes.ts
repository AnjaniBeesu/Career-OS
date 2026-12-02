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

export function registerDashboardRoutes(apiRouter: Router) {
  // ========================
  // AUTHENTICATED DASHBOARD & ONBOARDING
  // ========================
  apiRouter.get('/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const [
        profileRows,
        userSkills,
        userPaths,
        userMilestones,
        userLearning,
        userProjects,
        userOpps,
        userJobs,
        userResumes,
        userActivities,
        userNotifications,
        userIntegrations,
      ] = await Promise.all([
        db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
        db.select().from(skills).where(eq(skills.userId, userId)),
        db.select().from(careerPaths).where(eq(careerPaths.userId, userId)),
        db.select().from(milestones).where(eq(milestones.userId, userId)).orderBy(milestones.orderIndex),
        db.select().from(learningItems).where(eq(learningItems.userId, userId)),
        db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt)),
        db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, userId)),
        db.select().from(jobApplications).where(eq(jobApplications.userId, userId)).orderBy(desc(jobApplications.updatedAt)),
        db.select().from(resumes).where(eq(resumes.userId, userId)),
        db.select().from(activities).where(eq(activities.userId, userId)).orderBy(desc(activities.createdAt)).limit(12),
        db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(15),
        db.select().from(integrations).where(eq(integrations.userId, userId)),
      ]);
  
      const primaryPath = userPaths.find((p) => p.isPrimary) || userPaths[0] || null;
      const acquiredSkills = userSkills.filter((s) => s.status === 'acquired');
      const remainingSkillGaps = primaryPath?.skillGaps?.length
        ? primaryPath.skillGaps
        : userSkills.filter((s) => s.status !== 'acquired').map((s) => s.name);
  
      res.json({
        user: {
          id: req.dbUser!.id,
          name: req.dbUser!.name,
          email: req.dbUser!.email,
          avatarUrl: req.dbUser!.avatarUrl,
        },
        profile: profileRows[0],
        snapshot: {
          skillsAcquired: acquiredSkills.length,
          skillsRemaining: remainingSkillGaps.length,
          projectsCompleted: userProjects.filter((p) => p.status === 'completed').length,
          totalProjects: userProjects.length,
          certifications: userLearning.filter((l) => l.category === 'certification' && l.status === 'completed').length,
          applicationsSubmitted: userJobs.filter((j) => ['Applied', 'Assessment', 'Interview', 'Selected'].includes(j.stage)).length,
          totalTrackedJobs: userJobs.length,
          opportunitiesSaved: userOpps.length,
        },
        primaryPath,
        milestones: userMilestones,
        learningItems: userLearning,
        projects: userProjects,
        savedOpportunities: userOpps,
        jobApplications: userJobs,
        resumes: userResumes,
        activities: userActivities,
        notifications: userNotifications,
        integrations: userIntegrations.map((i) => ({
          id: i.id,
          provider: i.provider,
          username: i.username,
          status: i.status,
          syncMode: i.syncMode,
          lastSyncedAt: i.lastSyncedAt,
        })),
      });
    } catch (error) {
      console.error('Dashboard fetch error:', error);
      res.status(500).json({ error: 'Failed to load dashboard.' });
    }
  });
  
  apiRouter.post('/onboarding/parse-resume', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { base64Data, mimeType } = req.body || {};
      if (!base64Data || !mimeType) {
        return res.status(400).json({ error: 'Resume file data and mimeType are required.' });
      }
      const parsed = await parseResumeFile(String(base64Data), String(mimeType));
      res.json(parsed);
    } catch (error) {
      console.error('Parse resume error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to parse resume with AI.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.post('/onboarding/complete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const {
        name,
        university,
        degree,
        academicYear,
        branch,
        technicalSkills = [],
        nonTechnicalSkills = [],
        interests = [],
        careerPreferences = {},
        preferredIndustries = [],
        experienceLevel = 'Student',
        existingProjects = [],
        existingCertificationsText = '',
        targetCompanies = [],
        preferredLocations = [],
        targetRole = '',
        careerGoals = '',
      } = req.body || {};
  
      if (name && String(name).trim()) {
        await db.update(users).set({ name: String(name).trim() }).where(eq(users.id, userId));
      }
  
      await db
        .update(profiles)
        .set({
          onboardingCompleted: true,
          university: String(university || ''),
          degree: String(degree || ''),
          academicYear: String(academicYear || ''),
          branch: String(branch || ''),
          experienceLevel: String(experienceLevel || 'Student'),
          targetRole: String(targetRole || ''),
          careerGoals: String(careerGoals || ''),
          preferredIndustries: Array.isArray(preferredIndustries) ? preferredIndustries : [],
          preferredLocations: Array.isArray(preferredLocations) ? preferredLocations : [],
          targetCompanies: Array.isArray(targetCompanies) ? targetCompanies : [],
          interests: Array.isArray(interests) ? interests : [],
          careerPreferences: careerPreferences || {},
          existingCertificationsText: String(existingCertificationsText || ''),
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, userId));
  
      // Seed skills from onboarding (deduplicated case-insensitively)
      await db.delete(skills).where(and(eq(skills.userId, userId), eq(skills.source, 'onboarding')));
      const existingSkills = await db.select().from(skills).where(eq(skills.userId, userId));
      const seenSkillNames = new Set(existingSkills.map((s) => s.name.trim().toLowerCase()));
      const skillRows: any[] = [];
      for (const s of Array.isArray(technicalSkills) ? technicalSkills : []) {
        const clean = String(s).trim();
        if (clean && !seenSkillNames.has(clean.toLowerCase())) {
          seenSkillNames.add(clean.toLowerCase());
          skillRows.push({
            userId,
            name: clean,
            category: 'technical',
            proficiency: 65,
            status: 'acquired',
            source: 'onboarding',
          });
        }
      }
      for (const s of Array.isArray(nonTechnicalSkills) ? nonTechnicalSkills : []) {
        const clean = String(s).trim();
        if (clean && !seenSkillNames.has(clean.toLowerCase())) {
          seenSkillNames.add(clean.toLowerCase());
          skillRows.push({
            userId,
            name: clean,
            category: 'non-technical',
            proficiency: 70,
            status: 'acquired',
            source: 'onboarding',
          });
        }
      }
      if (skillRows.length > 0) {
        await db.insert(skills).values(skillRows);
      }
  
      // Seed existing projects if supplied
      if (Array.isArray(existingProjects) && existingProjects.length > 0) {
        for (const proj of existingProjects) {
          if (proj?.title) {
            await db.insert(projects).values({
              userId,
              title: String(proj.title),
              description: String(proj.description || ''),
              techStack: Array.isArray(proj.techStack) ? proj.techStack : [],
              linkedSkills: Array.isArray(proj.techStack) ? proj.techStack : [],
              status: 'completed',
              featuredInPortfolio: true,
            });
          }
        }
      }
  
      // Generate AI Career Blueprint (Career Paths + Dynamic Roadmap + Profile Summary)
      const plan = await generateOnboardingCareerPlan(userId);
      res.json({ ok: true, plan });
    } catch (error) {
      console.error('Onboarding complete error:', error);
      const errInfo = formatAiRouteError(error, 'Failed to finalize onboarding and generate career plan.');
      res.status(errInfo.status).json({ error: errInfo.message });
    }
  });
  
  apiRouter.patch('/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const {
        name,
        university,
        degree,
        academicYear,
        branch,
        experienceLevel,
        targetRole,
        careerGoals,
        headline,
        bio,
        preferredIndustries,
        preferredLocations,
        targetCompanies,
        interests,
      } = req.body || {};
  
      if (name !== undefined && String(name).trim()) {
        await db.update(users).set({ name: String(name).trim() }).where(eq(users.id, userId));
      }
  
      const updatePayload: Record<string, any> = { updatedAt: new Date() };
      if (university !== undefined) updatePayload.university = String(university);
      if (degree !== undefined) updatePayload.degree = String(degree);
      if (academicYear !== undefined) updatePayload.academicYear = String(academicYear);
      if (branch !== undefined) updatePayload.branch = String(branch);
      if (experienceLevel !== undefined) updatePayload.experienceLevel = String(experienceLevel);
      if (targetRole !== undefined) updatePayload.targetRole = String(targetRole);
      if (careerGoals !== undefined) updatePayload.careerGoals = String(careerGoals);
      if (headline !== undefined) updatePayload.headline = String(headline);
      if (bio !== undefined) updatePayload.bio = String(bio);
      if (Array.isArray(preferredIndustries)) updatePayload.preferredIndustries = preferredIndustries;
      if (Array.isArray(preferredLocations)) updatePayload.preferredLocations = preferredLocations;
      if (Array.isArray(targetCompanies)) updatePayload.targetCompanies = targetCompanies;
      if (Array.isArray(interests)) updatePayload.interests = interests;
  
      const updated = await db
        .update(profiles)
        .set(updatePayload)
        .where(eq(profiles.userId, userId))
        .returning();
  
      await recalculateReadinessScore(userId);
      res.json({ profile: updated[0] });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });
}
