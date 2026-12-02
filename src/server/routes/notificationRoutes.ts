
import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { jobApplications, milestones, notifications, projects, savedOpportunities, skills } from '../../db/schema.ts';


import { AuthRequest, requireAuth } from '../../middleware/auth.ts';





export function registerNotificationRoutes(apiRouter: Router) {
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
}
