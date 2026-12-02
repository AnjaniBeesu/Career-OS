import { FunctionDeclaration, Type } from '@google/genai';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  careerPaths,
  integrations,
  jobApplications,
  learningItems,
  milestones,
  profiles,
  projects,
  resumes,
  savedOpportunities,
  skills,
  users,
} from '../../db/schema.ts';
import {
  createNotification,
  logActivity,
  recalculateReadinessScore,
} from '../readiness.ts';
import { discoverLiveOpportunities, fetchExternalJobs } from '../integrations.ts';
import { generateContentResilient } from '../geminiClient.ts';

export function normalizeHorizon(raw?: string): 'weekly' | 'monthly' | 'short_term' | 'long_term' {
  const norm = String(raw || '').toLowerCase().trim().replace(/[-\s]+/g, '_');
  if (norm.includes('week')) return 'weekly';
  if (norm.includes('month')) return 'monthly';
  if (norm.includes('long')) return 'long_term';
  if (norm.includes('short')) return 'short_term';
  return 'short_term';
}

export function extractProfileKeywords(ctx: Awaited<ReturnType<typeof buildUserCareerContext>>): string[] {
  const candidates: string[] = [];
  for (const sk of ctx.skills || []) {
    if (sk.name?.trim()) candidates.push(sk.name.trim());
  }
  for (const intr of ctx.profile?.interests || []) {
    if (String(intr).trim()) candidates.push(String(intr).trim());
  }
  for (const ind of ctx.profile?.preferredIndustries || []) {
    if (String(ind).trim()) candidates.push(String(ind).trim());
  }
  for (const pr of ctx.projects || []) {
    for (const tech of pr.techStack || []) {
      if (String(tech).trim()) candidates.push(String(tech).trim());
    }
  }
  const textFields = [ctx.profile?.branch, ctx.profile?.degree, ctx.profile?.targetRole, ctx.profile?.careerGoals];
  for (const field of textFields) {
    if (field) {
      const parts = String(field)
        .split(/[,/|·;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 36);
      candidates.push(...parts);
    }
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const kw of candidates) {
    const lower = kw.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(kw);
    }
  }
  return unique;
}

export function computePathMatchedKeywords(
  path: {
    title?: string;
    suitabilityReason?: string;
    requiredSkills?: string[];
    learningRequirements?: string[];
    recommendedProjects?: string[];
  },
  profileKeywords: string[]
): string[] {
  const haystack = [
    path.title || '',
    path.suitabilityReason || '',
    ...(path.requiredSkills || []),
    ...(path.learningRequirements || []),
    ...(path.recommendedProjects || []),
  ]
    .join(' ')
    .toLowerCase();

  const matched: string[] = [];
  for (const kw of profileKeywords) {
    const lower = kw.toLowerCase();
    if (lower.length < 2) continue;
    const escaped = lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(haystack) || (lower.length >= 4 && haystack.includes(lower))) {
      matched.push(kw);
    }
  }
  return matched;
}

export async function enrichCareerPathsWithKeywords<
  T extends {
    title?: string;
    suitabilityReason?: string;
    requiredSkills?: string[];
    learningRequirements?: string[];
    recommendedProjects?: string[];
  }
>(userId: number, pathsList: T[]): Promise<(T & { matchedKeywords: string[] })[]> {
  const ctx = await buildUserCareerContext(userId);
  const kws = extractProfileKeywords(ctx);
  return pathsList.map((p) => ({
    ...p,
    matchedKeywords: computePathMatchedKeywords(p, kws),
  }));
}

export async function buildUserCareerContext(userId: number) {
  const [
    userRow,
    profileRow,
    userSkills,
    userPaths,
    userMilestones,
    userLearning,
    userProjects,
    userOpps,
    userJobs,
    userResumes,
    userIntegrations,
  ] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)).limit(1),
    db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
    db.select().from(skills).where(eq(skills.userId, userId)),
    db.select().from(careerPaths).where(eq(careerPaths.userId, userId)),
    db.select().from(milestones).where(eq(milestones.userId, userId)).orderBy(milestones.orderIndex),
    db.select().from(learningItems).where(eq(learningItems.userId, userId)),
    db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt)),
    db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, userId)),
    db.select().from(jobApplications).where(eq(jobApplications.userId, userId)).orderBy(desc(jobApplications.updatedAt)),
    db.select().from(resumes).where(eq(resumes.userId, userId)),
    db.select().from(integrations).where(eq(integrations.userId, userId)),
  ]);

  return {
    user: userRow[0] ? { name: userRow[0].name, email: userRow[0].email } : null,
    profile: profileRow[0] || null,
    skills: userSkills,
    careerPaths: userPaths,
    milestones: userMilestones,
    learningItems: userLearning,
    projects: userProjects,
    savedOpportunities: userOpps,
    jobApplications: userJobs,
    resumes: userResumes,
    integrations: userIntegrations.map((i) => ({
      provider: i.provider,
      username: i.username,
      status: i.status,
      lastSyncedAt: i.lastSyncedAt,
    })),
  };
}
