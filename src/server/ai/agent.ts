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
import { buildUserCareerContext, normalizeHorizon } from './context.ts';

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
