import { FunctionDeclaration, Type } from '@google/genai';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
} from '../db/schema.ts';
import {
  createNotification,
  logActivity,
  recalculateReadinessScore,
} from './readiness.ts';
import { discoverLiveOpportunities, fetchExternalJobs } from './integrations.ts';
import { generateContentResilient } from './geminiClient.ts';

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

export async function parseResumeFile(base64Data: string, mimeType: string) {
  const prompt = `Extract structured career onboarding details from this resume document. Return clean arrays for skills, projects, interests, and concise strings for education and career goals.`;
  const response = await generateContentResilient({
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          university: { type: Type.STRING },
          degree: { type: Type.STRING },
          academicYear: { type: Type.STRING },
          branch: { type: Type.STRING },
          experienceLevel: { type: Type.STRING },
          targetRole: { type: Type.STRING },
          technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          nonTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          interests: { type: Type.ARRAY, items: { type: Type.STRING } },
          existingProjects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
          certifications: { type: Type.STRING },
          careerGoals: { type: Type.STRING },
        },
      },
    },
  });

  return JSON.parse(response.text || '{}');
}

export async function generateOnboardingCareerPlan(userId: number) {
  const ctx = await buildUserCareerContext(userId);
  const prompt = `You are CareerOS, an elite career strategist for university students and early-career builders.
Analyze this student's full onboarding profile and generate:
1. A sharp 1-line professional headline and 2-3 sentence executive career bio + strategic AI assessment.
2. Three tailored career paths ranked by fit (with realistic salary ranges, prep timeline, suitability reasons referencing their actual skills/branch, required skills, current skill gaps, learning requirements, recommended projects, and potential employers).
3. Eight prioritized, concrete roadmap milestones with AT LEAST 2 in each horizon (weekly, monthly, short_term, long_term) covering skills, projects, certifications, and internship prep, with real external learning platform URLs (e.g., freeCodeCamp, Kaggle Learn, Coursera, Microsoft Learn, AWS Skill Builder).
4. One initial ATS-ready resume summary and bullet structure based on their existing profile/projects.

Student Context:
${JSON.stringify(ctx, null, 2)}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          bio: { type: Type.STRING },
          aiSummary: { type: Type.STRING },
          primaryTargetRole: { type: Type.STRING },
          careerPaths: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                matchScore: { type: Type.INTEGER },
                demandLevel: { type: Type.STRING },
                salaryRange: { type: Type.STRING },
                prepTimeline: { type: Type.STRING },
                suitabilityReason: { type: Type.STRING },
                requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                skillGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
                learningRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendedProjects: { type: Type.ARRAY, items: { type: Type.STRING } },
                potentialEmployers: { type: Type.ARRAY, items: { type: Type.STRING } },
                internshipNote: { type: Type.STRING },
              },
            },
          },
          milestones: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                horizon: { type: Type.STRING, enum: ['weekly', 'monthly', 'short_term', 'long_term'] },
                category: { type: Type.STRING, enum: ['skill', 'project', 'certification', 'internship', 'placement'] },
                priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
                estimatedHours: { type: Type.INTEGER },
                dueDate: { type: Type.STRING },
                resources: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      url: { type: Type.STRING },
                      platform: { type: Type.STRING },
                    },
                  },
                },
                dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'description', 'horizon', 'category', 'priority'],
            },
          },
          resumeSummary: { type: Type.STRING },
        },
        required: [
          'headline',
          'bio',
          'aiSummary',
          'primaryTargetRole',
          'careerPaths',
          'milestones',
          'resumeSummary',
        ],
      },
    },
  });

  const plan = JSON.parse(response.text || '{}');

  await db
    .update(profiles)
    .set({
      headline: plan.headline || ctx.profile?.targetRole || 'Aspiring Technologist',
      bio: plan.bio || '',
      aiSummary: plan.aiSummary || '',
      targetRole: ctx.profile?.targetRole || plan.primaryTargetRole || 'Software Engineer',
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId));

  if (Array.isArray(plan.careerPaths) && plan.careerPaths.length > 0) {
    await db.delete(careerPaths).where(eq(careerPaths.userId, userId));
    await db.insert(careerPaths).values(
      plan.careerPaths.slice(0, 4).map((cp: any, index: number) => ({
        userId,
        title: cp.title,
        matchScore: Math.min(99, Math.max(40, Number(cp.matchScore) || 75)),
        demandLevel: cp.demandLevel || 'High',
        salaryRange: cp.salaryRange || '$85k - $135k',
        prepTimeline: cp.prepTimeline || '3-6 months',
        suitabilityReason: cp.suitabilityReason || '',
        requiredSkills: cp.requiredSkills || [],
        skillGaps: cp.skillGaps || [],
        learningRequirements: cp.learningRequirements || [],
        recommendedProjects: cp.recommendedProjects || [],
        potentialEmployers: cp.potentialEmployers || [],
        internshipNote: cp.internshipNote || '',
        isPrimary: index === 0,
        isComparing: index < 2,
      }))
    );
  }

  if (Array.isArray(plan.milestones) && plan.milestones.length > 0) {
    await db.delete(milestones).where(eq(milestones.userId, userId));
    const horizonFallbackOrder: ('weekly' | 'monthly' | 'short_term' | 'long_term')[] = [
      'weekly',
      'monthly',
      'short_term',
      'long_term',
    ];
    await db.insert(milestones).values(
      plan.milestones.slice(0, 10).map((m: any, idx: number) => ({
        userId,
        title: m.title,
        description: m.description || '',
        horizon: m.horizon ? normalizeHorizon(m.horizon) : horizonFallbackOrder[idx % 4],
        category: ['skill', 'project', 'certification', 'internship', 'placement'].includes(String(m.category).toLowerCase())
          ? String(m.category).toLowerCase()
          : 'skill',
        priority: ['high', 'medium', 'low'].includes(String(m.priority).toLowerCase())
          ? String(m.priority).toLowerCase()
          : 'medium',
        estimatedHours: Number(m.estimatedHours) || 8,
        dueDate: m.dueDate || '',
        status: 'todo',
        progress: 0,
        resources: Array.isArray(m.resources) ? m.resources : [],
        dependencies: Array.isArray(m.dependencies) ? m.dependencies : [],
        orderIndex: idx,
      }))
    );
  }

  const existingResumes = await db.select().from(resumes).where(eq(resumes.userId, userId));
  if (existingResumes.length === 0) {
    await db.insert(resumes).values({
      userId,
      title: `${plan.primaryTargetRole || ctx.profile?.targetRole || 'Primary'} Resume`,
      targetRole: plan.primaryTargetRole || ctx.profile?.targetRole || 'Software Engineer',
      summary: plan.resumeSummary || plan.bio || '',
      education: ctx.profile?.university
        ? [
            {
              institution: ctx.profile.university,
              degree: `${ctx.profile.degree || 'B.S.'} in ${ctx.profile.branch || 'Computer Science'}`,
              period: ctx.profile.academicYear || 'Current',
            },
          ]
        : [],
      skills: ctx.skills.map((s) => s.name),
      projects: ctx.projects.map((p) => ({
        title: p.title,
        tech: (p.techStack || []).join(', '),
        bullets: [p.description || 'Built end-to-end project architecture.'],
      })),
      atsScore: 68,
      atsFeedback: {
        strengths: ['Aligned with target role keywords'],
        improvements: ['Quantify project outcomes with measurable latency, scale, or user metrics'],
        missingKeywords: plan.careerPaths?.[0]?.skillGaps?.slice(0, 4) || [],
      },
      isPrimary: true,
    });
  }

  await recalculateReadinessScore(userId);
  await logActivity(
    userId,
    'Generated personalized CareerOS blueprint',
    `Mapped ${plan.careerPaths?.length || 0} career paths and ${plan.milestones?.length || 0} roadmap milestones`,
    'discover'
  );
  return plan;
}

export async function generateCareerDiscoveries(userId: number, focusPrompt = '') {
  const ctx = await buildUserCareerContext(userId);
  const existing = await db.select().from(careerPaths).where(eq(careerPaths.userId, userId));
  const existingTitles = existing.map((p) => p.title);
  const profileKws = extractProfileKeywords(ctx);

  const diversityDirective = focusPrompt.trim()
    ? `Generate 4 distinct, specialized career paths focused on "${focusPrompt.trim()}" (covering varied role tracks such as builder/engineering, architecture/infrastructure, applied data/AI, or product/strategy within this focus).`
    : `Generate 4 genuinely DIFFERENT types of career paths spanning distinct tracks (e.g., 1. Software/Platform Engineering, 2. AI/Machine Learning or Data Science, 3. Cloud/DevOps or Cybersecurity, 4. Product Engineering, Business Analytics, or UI/UX Engineering) calibrated to this user's profile.`;

  const prompt = `${diversityDirective}
Do NOT repeat these existing paths already in the user's workspace: ${existingTitles.join(', ') || 'None'}.
Explicitly match keywords from the user's profile (${profileKws.join(', ') || 'general CS'}) into requiredSkills and explain in suitabilityReason which exact profile skills, branch, and interests align with each role.

User Context:
${JSON.stringify(
  {
    profile: ctx.profile,
    skills: ctx.skills.map((s) => `${s.name} (${s.category})`),
    projects: ctx.projects.map((p) => ({ title: p.title, techStack: p.techStack })),
  },
  null,
  2
)}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            matchScore: { type: Type.INTEGER },
            demandLevel: { type: Type.STRING },
            salaryRange: { type: Type.STRING },
            prepTimeline: { type: Type.STRING },
            suitabilityReason: { type: Type.STRING },
            requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
            learningRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedProjects: { type: Type.ARRAY, items: { type: Type.STRING } },
            potentialEmployers: { type: Type.ARRAY, items: { type: Type.STRING } },
            internshipNote: { type: Type.STRING },
          },
          required: [
            'title',
            'matchScore',
            'demandLevel',
            'salaryRange',
            'prepTimeline',
            'suitabilityReason',
            'requiredSkills',
            'skillGaps',
          ],
        },
      },
    },
  });

  const paths = JSON.parse(response.text || '[]');
  if (!Array.isArray(paths) || !paths.length) return [];

  const existingTitleSet = new Set(existingTitles.map((t) => t.toLowerCase()));
  const uniquePaths = paths.filter(
    (cp: any) => cp?.title && !existingTitleSet.has(String(cp.title).toLowerCase())
  );
  const toInsert = (uniquePaths.length > 0 ? uniquePaths : paths).slice(0, 4);
  const hasPrimary = existing.some((p) => p.isPrimary);

  const inserted = await db
    .insert(careerPaths)
    .values(
      toInsert.map((cp: any, idx: number) => ({
        userId,
        title: cp.title,
        matchScore: Math.min(99, Math.max(35, Number(cp.matchScore) || 72)),
        demandLevel: cp.demandLevel || 'High',
        salaryRange: cp.salaryRange || '$80k - $130k',
        prepTimeline: cp.prepTimeline || '3-6 months',
        suitabilityReason: cp.suitabilityReason || '',
        requiredSkills: cp.requiredSkills || [],
        skillGaps: cp.skillGaps || [],
        learningRequirements: cp.learningRequirements || [],
        recommendedProjects: cp.recommendedProjects || [],
        potentialEmployers: cp.potentialEmployers || [],
        internshipNote: cp.internshipNote || '',
        isPrimary: !hasPrimary && idx === 0,
        isComparing: existing.length === 0 && idx < 2,
      }))
    )
    .returning();

  await logActivity(userId, 'Explored new career paths', `Discovered ${inserted.length} AI-matched roles`, 'discover');
  return inserted.map((p) => ({
    ...p,
    matchedKeywords: computePathMatchedKeywords(p, profileKws),
  }));
}

export async function generateDailyPlan(userId: number, availableMinutes = 120) {
  const ctx = await buildUserCareerContext(userId);
  const prompt = `Create a realistic, prioritized "What Should I Do Today?" execution plan for a student who has ${availableMinutes} minutes available today.
Base every item directly on their active roadmap milestones, in-progress courses, unfinished projects, saved opportunities, and job applications.

Context:
${JSON.stringify(
    {
      targetRole: ctx.profile?.targetRole,
      milestones: ctx.milestones.filter((m) => m.status !== 'completed').slice(0, 8),
      learning: ctx.learningItems.filter((l) => l.status !== 'completed').slice(0, 5),
      projects: ctx.projects.filter((p) => p.status !== 'completed').slice(0, 4),
      applications: ctx.jobApplications.slice(0, 5),
    },
    null,
    2
  )}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          focusTheme: { type: Type.STRING },
          actions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                module: { type: Type.STRING },
                minutes: { type: Type.INTEGER },
                priority: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  return JSON.parse(response.text || '{"focusTheme":"Daily Execution","actions":[]}');
}

export async function recalibrateRoadmap(
  userId: number,
  reason: string,
  targetHorizon?: string
) {
  const ctx = await buildUserCareerContext(userId);
  const specificHorizon =
    targetHorizon && targetHorizon !== 'all' ? normalizeHorizon(targetHorizon) : null;

  const horizonInstruction = specificHorizon
    ? `ALL generated milestones MUST use horizon "${specificHorizon}".`
    : `Distribute milestones across missing or needed horizons (weekly, monthly, short_term, long_term).`;

  const prompt = `The user's career state just updated: "${reason}".
Review their current milestones, completed skills, projects, and target role ("${ctx.profile?.targetRole}").
Return 3 concrete, actionable next-step milestones that adapt their roadmap forward without duplicating existing milestones.
${horizonInstruction}

Current Context:
${JSON.stringify(
    {
      targetRole: ctx.profile?.targetRole,
      skills: ctx.skills.map((s) => `${s.name} (${s.status})`),
      projects: ctx.projects.map((p) => `${p.title} (${p.status})`),
      existingMilestones: ctx.milestones.map((m) => `${m.title} [${m.horizon}, ${m.status}]`),
    },
    null,
    2
  )}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            horizon: { type: Type.STRING, enum: ['weekly', 'monthly', 'short_term', 'long_term'] },
            category: { type: Type.STRING, enum: ['skill', 'project', 'certification', 'internship', 'placement'] },
            priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
            estimatedHours: { type: Type.INTEGER },
          },
          required: ['title', 'description', 'horizon', 'category', 'priority'],
        },
      },
    },
  });

  const newItems = JSON.parse(response.text || '[]');
  if (!Array.isArray(newItems) || !newItems.length) return [];

  const existingTitles = new Set(ctx.milestones.map((m) => m.title.toLowerCase()));
  const filtered = newItems.filter((m: any) => m.title && !existingTitles.has(m.title.toLowerCase()));
  if (!filtered.length) return [];

  const inserted = await db
    .insert(milestones)
    .values(
      filtered.slice(0, 3).map((m: any, i: number) => ({
        userId,
        title: m.title,
        description: m.description || '',
        horizon: specificHorizon || normalizeHorizon(m.horizon),
        category: ['skill', 'project', 'certification', 'internship', 'placement'].includes(String(m.category).toLowerCase())
          ? String(m.category).toLowerCase()
          : 'project',
        priority: ['high', 'medium', 'low'].includes(String(m.priority).toLowerCase())
          ? String(m.priority).toLowerCase()
          : 'high',
        estimatedHours: Number(m.estimatedHours) || 10,
        status: 'todo',
        progress: 0,
        orderIndex: ctx.milestones.length + i,
      }))
    )
    .returning();

  await createNotification(
    userId,
    'Roadmap automatically updated',
    `Added ${inserted.length} next-step milestone(s) triggered by: ${reason}`,
    'roadmap',
    'success'
  );
  await recalculateReadinessScore(userId);
  return inserted;
}

export async function adviseProject(userId: number, projectId?: number) {
  const ctx = await buildUserCareerContext(userId);
  const project = projectId ? ctx.projects.find((p) => p.id === projectId) : null;

  if (project) {
    const prompt = `Act as a Senior Engineering Manager & Technical Recruiter reviewing this student project for a target "${ctx.profile?.targetRole}" role.
Provide:
1. A sharp recruiter-facing assessment and how to make the project stand out.
2. Missing technical depth / architecture improvements.
3. Clean Markdown README documentation template tailored to this project.

Project:
${JSON.stringify(project, null, 2)}
Student Skills: ${ctx.skills.map((s) => s.name).join(', ')}`;

    const response = await generateContentResilient({
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recruiterAppealScore: { type: Type.INTEGER },
            summaryFeedback: { type: Type.STRING },
            missingSkillsToHighlight: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            documentationMarkdown: { type: Type.STRING },
          },
        },
      },
    });
    return JSON.parse(response.text || '{}');
  }

  // Suggest 3 portfolio-worthy projects based on skill gaps & target role
  const primaryPath = ctx.careerPaths.find((p) => p.isPrimary) || ctx.careerPaths[0];
  const prompt = `Suggest 3 high-impact, portfolio-defining engineering projects for this student targeting "${ctx.profile?.targetRole || 'Software Engineer'}".
Each project should bridge their skill gaps (${(primaryPath?.skillGaps || []).join(', ')}) and build upon their current skills (${ctx.skills.map((s) => s.name).join(', ')}).`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            description: { type: Type.STRING },
            techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
            linkedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            milestones: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    },
  });
  return JSON.parse(response.text || '[]');
}

export async function analyzeResumeWithAI(
  userId: number,
  resumeData: any,
  jobDescription = ''
) {
  const ctx = await buildUserCareerContext(userId);
  const prompt = `Perform an honest, rigorous ATS and recruiter evaluation of this resume${
    jobDescription ? ` against the following target job description:\n${jobDescription}` : ` for the target role: ${resumeData.targetRole || ctx.profile?.targetRole}`
  }.
Return an ATS score (0-100), specific strengths, concrete bullet-point improvements, missing keywords, and an upgraded professional summary.

Resume:
${JSON.stringify(resumeData, null, 2)}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          atsScore: { type: Type.INTEGER },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvedSummary: { type: Type.STRING },
        },
      },
    },
  });
  return JSON.parse(response.text || '{}');
}

export async function optimizeLinkedInProfile(userId: number) {
  const ctx = await buildUserCareerContext(userId);
  const prompt = `Optimize this candidate's LinkedIn presence and professional bio based on their real skills, projects, and target role ("${ctx.profile?.targetRole}").
Provide:
1. 3 high-converting LinkedIn Headlines.
2. A compelling LinkedIn About section.
3. GitHub Profile README bio.
4. Tips to improve profile completeness and recruiter search visibility.

Context:
${JSON.stringify(
    {
      name: ctx.user?.name,
      profile: ctx.profile,
      skills: ctx.skills.map((s) => s.name),
      projects: ctx.projects.map((p) => ({ title: p.title, desc: p.description, tech: p.techStack })),
    },
    null,
    2
  )}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
          linkedinAbout: { type: Type.STRING },
          githubBio: { type: Type.STRING },
          optimizationChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
  });
  return JSON.parse(response.text || '{}');
}

export async function analyzeJobMatchWithAI(
  userId: number,
  job: { role: string; company: string; description: string; requiredSkills?: string[] }
) {
  const ctx = await buildUserCareerContext(userId);
  const prompt = `Analyze how well this candidate matches the job listing below. Compare their real skills, projects, and experience level honestly.

Candidate Skills: ${ctx.skills.map((s) => `${s.name} (${s.status})`).join(', ')}
Candidate Projects: ${ctx.projects.map((p) => `${p.title}: ${p.techStack.join(', ')}`).join(' | ')}
Candidate Education/Level: ${ctx.profile?.degree} ${ctx.profile?.branch} (${ctx.profile?.experienceLevel})

Job Listing:
Role: ${job.role} at ${job.company}
Tags/Required Skills: ${(job.requiredSkills || []).join(', ')}
Description: ${job.description}`;

  const response = await generateContentResilient({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          matchScore: { type: Type.INTEGER },
          matchedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          resumeTips: { type: Type.ARRAY, items: { type: Type.STRING } },
          prepActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
  });

  return JSON.parse(response.text || '{}');
}

export async function generateInterviewPrepSession(
  userId: number,
  role: string,
  company: string,
  mode: 'technical' | 'behavioral',
  userAnswer?: string,
  questionAsked?: string
) {
  const ctx = await buildUserCareerContext(userId);

  if (userAnswer && questionAsked) {
    const response = await generateContentResilient({
      contents: `You are an interviewer at ${company || 'a top tech company'} for a "${role}" role (${mode} round).
Question asked: "${questionAsked}"
Candidate's answer: "${userAnswer}"
Evaluate their answer honestly with strengths, areas to improve, a score (1-10), and a model answer outline.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            modelAnswerOutline: { type: Type.STRING },
            followUpQuestion: { type: Type.STRING },
          },
        },
      },
    });
    return JSON.parse(response.text || '{}');
  }

  const response = await generateContentResilient({
    contents: `Generate 5 realistic ${mode} interview questions tailored to "${role}" at "${company || 'a technology company'}", referencing the candidate's background (${ctx.skills.map((s) => s.name).slice(0, 8).join(', ')}). Include hints on what interviewers look for.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            focusArea: { type: Type.STRING },
            interviewerHint: { type: Type.STRING },
          },
        },
      },
    },
  });
  return JSON.parse(response.text || '[]');
}

// Module 08: Career AI Agent with controlled cross-module tool execution
const agentToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'update_career_goal',
    description: 'Update the user target career role and trigger career path/roadmap alignment.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetRole: { type: Type.STRING, description: 'New target career role, e.g., Data Scientist' },
        reason: { type: Type.STRING, description: 'Why this update is being made' },
      },
      required: ['targetRole'],
    },
  },
  {
    name: 'add_user_skill',
    description: 'Add a newly demonstrated or acquired skill to the user skill matrix.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        category: { type: Type.STRING, description: 'technical | non-technical | tool' },
        status: { type: Type.STRING, description: 'acquired | in_progress | target' },
        proficiency: { type: Type.INTEGER, description: '0-100' },
      },
      required: ['name'],
    },
  },
  {
    name: 'add_roadmap_milestone',
    description: 'Add a concrete milestone to the user career roadmap.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        horizon: { type: Type.STRING, description: 'weekly | monthly | short_term | long_term' },
        category: { type: Type.STRING, description: 'skill | project | certification | internship | placement' },
        priority: { type: Type.STRING, description: 'high | medium | low' },
        estimatedHours: { type: Type.INTEGER },
      },
      required: ['title', 'description'],
    },
  },
  {
    name: 'add_project_to_portfolio',
    description: 'Log a completed or planned project in the Build & Showcase portfolio and update skills.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        category: { type: Type.STRING },
        description: { type: Type.STRING },
        techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
        status: { type: Type.STRING, description: 'planned | in_progress | completed' },
      },
      required: ['title', 'description'],
    },
  },
  {
    name: 'search_live_jobs',
    description: 'Search live external job and internship APIs (Remotive, Arbeitnow, The Muse) for real open roles.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Role keywords e.g. data science, react, backend intern' },
        jobType: { type: Type.STRING, description: 'All | Internship | Full-Time' },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_live_opportunities',
    description: 'Search live external hackathons, open-source repositories, and competitions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
        category: { type: Type.STRING },
      },
      required: ['query'],
    },
  },
];

export async function runCareerAgentChat(
  userId: number,
  history: { role: string; content: string }[],
  userMessage: string,
  attachment?: { mimeType: string; data: string; name: string }
) {
  const ctx = await buildUserCareerContext(userId);
  const systemInstruction = `You are CareerOS Agent — the central intelligence layer of a student's Career Operating System.
You have complete visibility into the user's live database state across all 8 modules:
- Profile & Goal: ${ctx.profile?.targetRole || 'Not set'} | ${ctx.profile?.degree || ''} ${ctx.profile?.branch || ''} (${ctx.profile?.academicYear || ''})
- Readiness Score: ${ctx.profile?.readinessScore ?? 0}/100 | Streak: ${ctx.profile?.learningStreak ?? 0} days
- Skills (${ctx.skills.length}): ${ctx.skills.map((s) => `${s.name} [${s.status}, ${s.category}]`).join(', ') || 'None'}
- Career Paths: ${ctx.careerPaths.map((p) => `${p.title} (${p.matchScore}% match, gaps: ${p.skillGaps.join(', ')})`).join(' | ') || 'None'}
- Milestones (${ctx.milestones.length}): ${ctx.milestones.slice(0, 8).map((m) => `${m.title} [${m.status}]`).join(' | ') || 'None'}
- Projects (${ctx.projects.length}): ${ctx.projects.map((p) => `${p.title} [${p.status}, ${p.techStack.join('/')}]`).join(' | ') || 'None'}
- Learning (${ctx.learningItems.length}): ${ctx.learningItems.map((l) => `${l.title} (${l.progressPercent}%)`).join(' | ') || 'None'}
- Applications (${ctx.jobApplications.length}): ${ctx.jobApplications.map((a) => `${a.role} @ ${a.company} [${a.stage}]`).join(' | ') || 'None'}

Rules:
1. Be a sharp, strategic personal career strategist—never generic fluff.
2. When the user states a career goal change, completed project, new skill, or asks for real jobs/internships/opportunities, PROACTIVELY call the available tools to update CareerOS modules or fetch real external listings!
3. Never invent fake job URLs or pretend an external API action succeeded if it didn't. Always include real URLs returned by tools.`;

  const contents: any[] = history
    .filter((m) => m.content && String(m.content).trim().length > 0)
    .slice(-10)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content).trim() }],
    }));

  const currentParts: any[] = [{ text: userMessage }];
  if (attachment?.data && attachment?.mimeType) {
    const mime = String(attachment.mimeType).toLowerCase();
    if (mime.startsWith('text/') || attachment.name?.endsWith('.md') || attachment.name?.endsWith('.txt')) {
      const decodedText = Buffer.from(attachment.data, 'base64').toString('utf8').slice(0, 24000);      currentParts.unshift({
        text: `Attached file (${attachment.name || 'document'}):\n${decodedText}`,
      });
    } else {
      currentParts.unshift({
        inlineData: {
          mimeType: attachment.mimeType,
          data: attachment.data,
        },
      });
    }
  }
  contents.push({ role: 'user', parts: currentParts });

  const executedActions: { tool: string; summary: string; status: string }[] = [];
  const collectedToolResults: { tool: string; result: any }[] = [];

  let response = await generateContentResilient({
    contents,
    config: {
      systemInstruction,
      tools: [{ functionDeclarations: agentToolDeclarations }],
    },
  });

  // Up to 3 tool-execution rounds
  for (let round = 0; round < 3; round++) {
    const calls = response.functionCalls;
    if (!calls || calls.length === 0) break;

    const previousContent = response.candidates?.[0]?.content;
    if (!previousContent) break;

    const toolResponseParts: any[] = [];

    for (const call of calls) {
      const args = (call.args || {}) as Record<string, any>;
      let toolResult: any = { ok: true };

      try {
        if (call.name === 'update_career_goal') {
          await db
            .update(profiles)
            .set({ targetRole: String(args.targetRole || ''), updatedAt: new Date() })
            .where(eq(profiles.userId, userId));
          await logActivity(userId, 'Updated target career goal via AI Agent', String(args.targetRole), 'agent');
          executedActions.push({
            tool: 'update_career_goal',
            summary: `Target role updated to ${args.targetRole}`,
            status: 'completed',
          });
          toolResult = { ok: true, targetRole: args.targetRole };
        } else if (call.name === 'add_user_skill') {
          const cleanName = String(args.name || '').trim();
          const existing = ctx.skills.find(
            (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
          );
          if (!existing && cleanName) {
            const insertedSkill = await db
              .insert(skills)
              .values({
                userId,
                name: cleanName,
                category: ['technical', 'non-technical', 'tool'].includes(String(args.category))
                  ? String(args.category)
                  : 'technical',
                status: ['acquired', 'in_progress', 'target'].includes(String(args.status))
                  ? String(args.status)
                  : 'acquired',
                proficiency: Math.min(100, Math.max(10, Number(args.proficiency) || 65)),
                source: 'ai',
              })
              .returning();
            if (insertedSkill[0]) ctx.skills.push(insertedSkill[0]);
            executedActions.push({
              tool: 'add_user_skill',
              summary: `Added skill "${cleanName}" to profile`,
              status: 'completed',
            });
          }
          toolResult = { ok: true, skill: cleanName, alreadyPresent: Boolean(existing) };
        } else if (call.name === 'add_roadmap_milestone') {
          await db.insert(milestones).values({
            userId,
            title: String(args.title || 'Next Milestone'),
            description: String(args.description || ''),
            horizon: normalizeHorizon(args.horizon),
            category: ['skill', 'project', 'certification', 'internship', 'placement'].includes(String(args.category))
              ? String(args.category)
              : 'skill',
            priority: ['high', 'medium', 'low'].includes(String(args.priority)) ? String(args.priority) : 'high',
            estimatedHours: Number(args.estimatedHours) || 8,
            status: 'todo',
            progress: 0,
            orderIndex: ctx.milestones.length,
          });
          executedActions.push({
            tool: 'add_roadmap_milestone',
            summary: `Added roadmap milestone: ${args.title}`,
            status: 'completed',
          });
          toolResult = { ok: true, milestone: args.title };
        } else if (call.name === 'add_project_to_portfolio') {
          const stack = Array.isArray(args.techStack) ? args.techStack.map(String) : [];
          await db.insert(projects).values({
            userId,
            title: String(args.title || 'Project'),
            category: String(args.category || 'Engineering'),
            description: String(args.description || ''),
            techStack: stack,
            linkedSkills: stack,
            status: ['planned', 'in_progress', 'completed'].includes(String(args.status))
              ? String(args.status)
              : 'completed',
            featuredInPortfolio: true,
          });
          for (const skillName of stack.slice(0, 5)) {
            const exists = ctx.skills.some((s) => s.name.trim().toLowerCase() === skillName.trim().toLowerCase());
            if (!exists && skillName.trim()) {
              const insertedSkill = await db
                .insert(skills)
                .values({
                  userId,
                  name: skillName.trim(),
                  category: 'technical',
                  proficiency: 70,
                  status: 'acquired',
                  source: 'project',
                })
                .returning();
              if (insertedSkill[0]) ctx.skills.push(insertedSkill[0]);
            }
          }
          await logActivity(userId, 'Logged project via AI Agent', String(args.title), 'build');
          executedActions.push({
            tool: 'add_project_to_portfolio',
            summary: `Added "${args.title}" to Build & Showcase & synced demonstrated skills`,
            status: 'completed',
          });
          toolResult = { ok: true, project: args.title, syncedSkills: stack };
        } else if (call.name === 'search_live_jobs') {
          const result = await fetchExternalJobs(String(args.query || ''), String(args.jobType || 'All'));
          const top = result.jobs.slice(0, 6).map((j) => ({
            role: j.role,
            company: j.company,
            location: j.location,
            jobType: j.jobType,
            source: j.source,
            url: j.url,
            skills: j.requiredSkills,
          }));
          executedActions.push({
            tool: 'search_live_jobs',
            summary: `Searched live external job feeds (${top.length} matches found)`,
            status: 'completed',
          });
          toolResult = { jobs: top };
        } else if (call.name === 'search_live_opportunities') {
          const opps = await discoverLiveOpportunities(String(args.category || ''), String(args.query || ''));
          const top = opps.slice(0, 6).map((o) => ({
            title: o.title,
            platform: o.platform,
            category: o.category,
            deadline: o.deadline,
            url: o.url,
          }));
          executedActions.push({
            tool: 'search_live_opportunities',
            summary: `Searched live opportunities (${top.length} discovered)`,
            status: 'completed',
          });
          toolResult = { opportunities: top };
        }
      } catch (err: any) {
        toolResult = { ok: false, error: err?.message || 'Tool execution failed' };
      }

      collectedToolResults.push({ tool: call.name || 'tool', result: toolResult });
      toolResponseParts.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: toolResult,
        },
      });
    }

    contents.push(previousContent);
    contents.push({ role: 'user', parts: toolResponseParts });

    try {
      response = await generateContentResilient({
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: agentToolDeclarations }],
        },
      });
    } catch (loopErr) {
      console.warn('Agent post-tool round failed, synthesizing from collected tool results:', loopErr);
      response = { text: '' } as any;
      break;
    }
  }

  let replyText = (response?.text || '').trim();

  // If the model finished the tool loop with pending functionCalls and empty text, force a text-only synthesis pass
  if (!replyText) {
    try {
      const synthesisResponse = await generateContentResilient({
        contents: [
          ...contents,
          {
            role: 'user',
            parts: [
              {
                text: `Provide your final, complete, helpful response to the user now based on all tool results gathered (${JSON.stringify(
                  collectedToolResults
                )}). Do not call any more tools; include concrete recommendations, findings, and real URLs from the tool results.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
        },
      });
      replyText = (synthesisResponse.text || '').trim();
    } catch (synthErr) {
      console.warn('Agent synthesis pass failed, formatting collected tool results directly:', synthErr);
    }
  }

  if (!replyText && collectedToolResults.length > 0) {
    const sections: string[] = [];
    for (const item of collectedToolResults) {
      if (item.tool === 'search_live_jobs' && Array.isArray(item.result?.jobs)) {
        if (item.result.jobs.length > 0) {
          const lines = item.result.jobs.map(
            (j: any) =>
              `- **${j.role}** at **${j.company}** (${j.location || 'Remote'} · ${j.jobType || 'Role'} via ${j.source})\n  Apply / View: ${j.url}`
          );
          sections.push(`Here are live roles matching your search:\n${lines.join('\n')}`);
        } else {
          sections.push('No live external listings matched that exact filter right now — try broadening the role keywords.');
        }
      } else if (item.tool === 'search_live_opportunities' && Array.isArray(item.result?.opportunities)) {
        if (item.result.opportunities.length > 0) {
          const lines = item.result.opportunities.map(
            (o: any) => `- **${o.title}** (${o.platform} · ${o.category}, deadline: ${o.deadline}) — ${o.url}`
          );
          sections.push(`Discovered live opportunities:\n${lines.join('\n')}`);
        }
      }
    }
    if (executedActions.length > 0) {
      const actionLines = executedActions.map((a) => `- ${a.summary}`);
      sections.push(`Workspace updates completed:\n${actionLines.join('\n')}`);
    }
    replyText = sections.join('\n\n');
  }

  if (executedActions.length > 0) {
    await recalculateReadinessScore(userId);
  }

  return {
    reply: replyText || 'I analyzed your CareerOS workspace, though no additional details were returned. Try asking a more specific follow-up question.',
    actionsExecuted: executedActions,
  };
}