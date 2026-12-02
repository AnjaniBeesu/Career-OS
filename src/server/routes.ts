import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
} from '../db/schema.ts';
import { ensureProfileExists } from '../db/users.ts';
import {
  AuthRequest,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../middleware/auth.ts';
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
} from './ai.ts';
import {
  discoverLiveOpportunities,
  fetchExternalJobs,
  fetchGitHubRepos,
  fetchMicrosoftLearnResources,
  getJobEcosystemLaunchers,
  getOpportunityEcosystemLaunchers,
  getVerifiedLearningCatalog,
} from './integrations.ts';
import {
  createNotification,
  logActivity,
  recalculateReadinessScore,
} from './readiness.ts';

export const apiRouter = Router();

function formatAiRouteError(error: any, fallback: string): { status: number; message: string } {
  const raw = String(error?.message || error || '').trim();
  if (!raw) return { status: 500, message: fallback };
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return { status: 502, message: `${fallback} (AI service authorization/key issue: ${raw.slice(0, 180)})` };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503') || raw.includes('high demand') || raw.includes('timed out')) {
    return { status: 503, message: `${fallback} (AI service temporarily busy — please retry: ${raw.slice(0, 700)})` };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: `${fallback} (AI rate/quota limit reached, please retry shortly)` };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return { status: 502, message: `${fallback} (Model/endpoint issue: ${raw.slice(0, 400)})` };
  }
  return { status: 500, message: `${fallback} (${raw.slice(0, 500)})` };
}

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'CareerOS' });
});

// ========================
// AUTH ROUTES
// ========================
apiRouter.post('/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    const cleanEmail = String(email || '').toLowerCase().trim();
    const cleanName = String(name || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(String(password));
    const uid = `local_${crypto.randomUUID()}`;
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        name: cleanName || cleanEmail.split('@')[0],
        passwordHash,
        authProvider: 'email',
      })
      .returning();

    const user = inserted[0];
    const profile = await ensureProfileExists(user.id, user.name);
    const token = signSessionToken({ uid: user.uid, email: user.email });
    setSessionCookie(res, token);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        authProvider: user.authProvider,
        avatarUrl: user.avatarUrl,
      },
      profile: profile || null,
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!rows.length) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!rows[0].passwordHash) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Click "Continue with Google" above.',
      });
    }

    const valid = await verifyPassword(String(password), rows[0].passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = rows[0];
    const profile = await ensureProfileExists(user.id, user.name);
    const token = signSessionToken({ uid: user.uid, email: user.email });
    setSessionCookie(res, token);
    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        authProvider: user.authProvider,
        avatarUrl: user.avatarUrl,
      },
      profile: profile || null,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed.' });
  }
});

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
    if (!cleanEmail) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!rows.length || rows[0].authProvider !== 'email') {
      return res.json({
        ok: true,
        message: 'If an email/password account exists for this address, a reset verification code has been issued.',
      });
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const resetTokenHash = crypto.createHash('sha256').update(resetCode).digest('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 15);

    await db
      .update(users)
      .set({ resetTokenHash, resetTokenExpiresAt: expires })
      .where(eq(users.id, rows[0].id));

    // Return verification status (note: in environments without SMTP relay configured, user can verify via issued one-time code or contact support)
    res.json({
      ok: true,
      message: 'Verification code generated. Enter your verification code and new password below.',
      demoResetCode: process.env.SMTP_HOST ? undefined : resetCode,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Failed to initiate password reset.' });
  }
});

apiRouter.post('/auth/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body || {};
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail || !code || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Valid email, 6-digit code, and 6+ character password are required.' });
    }

    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!rows.length || !rows[0].resetTokenHash || !rows[0].resetTokenExpiresAt) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    if (new Date() > rows[0].resetTokenExpiresAt) {
      return res.status(400).json({ error: 'Reset code has expired.' });
    }

    const providedHash = crypto.createHash('sha256').update(String(code).trim()).digest('hex');
    if (providedHash !== rows[0].resetTokenHash) {
      return res.status(400).json({ error: 'Invalid reset code.' });
    }

    const passwordHash = await hashPassword(String(newPassword));
    await db
      .update(users)
      .set({ passwordHash, resetTokenHash: null, resetTokenExpiresAt: null })
      .where(eq(users.id, rows[0].id));

    res.json({ ok: true, message: 'Password updated. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const profileRows = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    res.json({
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        authProvider: user.authProvider,
        avatarUrl: user.avatarUrl,
      },
      profile: profileRows[0] || null,
    });
  } catch (error) {
    console.error('GET /auth/me error:', error);
    res.status(500).json({ error: 'Failed to load account.' });
  }
});

// Public Portfolio Endpoint (no auth required)
apiRouter.get('/portfolio/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const profileRows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.portfolioSlug, slug))
      .limit(1);
    if (!profileRows.length) {
      return res.status(404).json({ error: 'Portfolio not found.' });
    }
    const profile = profileRows[0];
    const [userRows, userSkills, userProjects, userLearning] = await Promise.all([
      db.select({ name: users.name, avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, profile.userId)).limit(1),
      db.select().from(skills).where(eq(skills.userId, profile.userId)),
      db
        .select()
        .from(projects)
        .where(and(eq(projects.userId, profile.userId), eq(projects.featuredInPortfolio, true)))
        .orderBy(desc(projects.stars)),
      db
        .select()
        .from(learningItems)
        .where(and(eq(learningItems.userId, profile.userId), eq(learningItems.status, 'completed'))),
    ]);

    res.json({
      candidate: {
        name: userRows[0]?.name || 'CareerOS Builder',
        avatarUrl: userRows[0]?.avatarUrl || '',
        headline: profile.headline,
        bio: profile.bio,
        university: profile.university,
        degree: profile.degree,
        branch: profile.branch,
        academicYear: profile.academicYear,
        targetRole: profile.targetRole,
      },
      skills: userSkills,
      projects: userProjects,
      certifications: userLearning.filter((l) => l.category === 'certification'),
    });
  } catch (error) {
    console.error('Public portfolio error:', error);
    res.status(500).json({ error: 'Failed to load public portfolio.' });
  }
});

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

apiRouter.post('/discover/generate', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/roadmap/daily-plan', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/roadmap/recalibrate', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/projects/:id/ai-review', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/projects/ai-suggest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const suggestions = await adviseProject(req.dbUser!.id);
    res.json({ suggestions });
  } catch (error) {
    const errInfo = formatAiRouteError(error, 'Failed to suggest AI projects.');
    res.status(errInfo.status).json({ error: errInfo.message });
  }
});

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

apiRouter.post('/resumes/:id/ats-analyze', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/identity/linkedin-bio', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await optimizeLinkedInProfile(req.dbUser!.id);
    res.json(result);
  } catch (error) {
    const errInfo = formatAiRouteError(error, 'Failed to optimize LinkedIn & Bio.');
    res.status(errInfo.status).json({ error: errInfo.message });
  }
});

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

apiRouter.post('/jobs/match-analyze', requireAuth, async (req: AuthRequest, res) => {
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

apiRouter.post('/jobs/interview-prep', requireAuth, async (req: AuthRequest, res) => {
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

// ========================
// MODULE 08 — AI CAREER AGENT
// ========================
apiRouter.get('/agent/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, req.dbUser!.id))
      .orderBy(desc(aiConversations.updatedAt));
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

apiRouter.post('/agent/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const inserted = await db
      .insert(aiConversations)
      .values({
        userId: req.dbUser!.id,
        title: String(req.body?.title || 'New Career Strategy Session'),
      })
      .returning();
    res.status(201).json(inserted[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create conversation.' });
  }
});

apiRouter.get('/agent/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const rows = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, convId), eq(aiMessages.userId, req.dbUser!.id)))
      .orderBy(aiMessages.createdAt);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

apiRouter.post('/agent/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    let { conversationId, message, attachment } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    if (!conversationId) {
      const conv = await db
        .insert(aiConversations)
        .values({
          userId,
          title: String(message).slice(0, 48),
        })
        .returning();
      conversationId = conv[0].id;
    }

    const history = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, Number(conversationId)), eq(aiMessages.userId, userId)))
      .orderBy(aiMessages.createdAt);

    const result = await runCareerAgentChat(
      userId,
      history.map((h) => ({ role: h.role, content: h.content })),
      String(message).trim(),
      attachment
    );

    await db.insert(aiMessages).values({
      conversationId: Number(conversationId),
      userId,
      role: 'user',
      content: String(message).trim(),
    });

    const savedAssistant = await db
      .insert(aiMessages)
      .values({
        conversationId: Number(conversationId),
        userId,
        role: 'assistant',
        content: result.reply,
        actionsExecuted: result.actionsExecuted,
      })
      .returning();

    await db
      .update(aiConversations)
      .set({ updatedAt: new Date() })
      .where(eq(aiConversations.id, Number(conversationId)));

    res.json({
      conversationId: Number(conversationId),
      message: savedAssistant[0],
      actionsExecuted: result.actionsExecuted,
    });
  } catch (error) {
    console.error('Agent chat error:', error);
    const errInfo = formatAiRouteError(error, 'Career AI Agent encountered an error processing your request.');
    res.status(errInfo.status).json({ error: errInfo.message });
  }
});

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

    const accessToken = existing[0]?.accessToken || undefined;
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
  const state = Buffer.from(JSON.stringify({ userId: req.dbUser!.id })).toString('base64url');
  const redirectUri = `${process.env.APP_URL}/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'read:user repo',
    state,
  });
  res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
});

// ========================
// NOTIFICATIONS & GLOBAL SEARCH
// ========================
apiRouter.patch('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

apiRouter.get('/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    const q = String(req.query.q || '').toLowerCase().trim();
    if (!q) return res.json({ results: [] });
    const userId = req.dbUser!.id;

    const [userSkills, userMilestones, userProjects, userJobs, userOpps] = await Promise.all([
      db.select().from(skills).where(eq(skills.userId, userId)),
      db.select().from(milestones).where(eq(milestones.userId, userId)),
      db.select().from(projects).where(eq(projects.userId, userId)),
      db.select().from(jobApplications).where(eq(jobApplications.userId, userId)),
      db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, userId)),
    ]);

    const results = [
      ...userSkills
        .filter((s) => s.name.toLowerCase().includes(q))
        .map((s) => ({ type: 'Skill', title: s.name, subtitle: `${s.category} · ${s.source}`, module: 'learn' })),
      ...userMilestones
        .filter((m) => m.title.toLowerCase().includes(q))
        .map((m) => ({ type: 'Milestone', title: m.title, subtitle: `${m.horizon} · ${m.status}`, module: 'roadmap' })),
      ...userProjects
        .filter((p) => p.title.toLowerCase().includes(q))
        .map((p) => ({ type: 'Project', title: p.title, subtitle: p.techStack.join(', '), module: 'build' })),
      ...userJobs
        .filter((j) => `${j.role} ${j.company}`.toLowerCase().includes(q))
        .map((j) => ({ type: 'Application', title: `${j.role} @ ${j.company}`, subtitle: j.stage, module: 'jobs' })),
      ...userOpps
        .filter((o) => o.title.toLowerCase().includes(q))
        .map((o) => ({ type: 'Opportunity', title: o.title, subtitle: o.platform, module: 'opportunities' })),
    ].slice(0, 12);

    res.json({ results });
  } catch (error) {
    res.status(500).json({ error: 'Search failed.' });
  }
});