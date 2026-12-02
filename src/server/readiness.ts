import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activities,
  careerPaths,
  jobApplications,
  learningItems,
  milestones,
  notifications,
  profiles,
  projects,
  resumes,
  skills,
} from '../db/schema.ts';

export async function logActivity(
  userId: number,
  action: string,
  detail: string,
  module: string
) {
  try {
    await db.insert(activities).values({
      userId,
      action,
      detail,
      module,
    });
  } catch (error) {
    console.error('Failed to log activity:', error);
  }
}

export async function createNotification(
  userId: number,
  title: string,
  message: string,
  module: string,
  type = 'info'
) {
  try {
    await db.insert(notifications).values({
      userId,
      title,
      message,
      type,
      module,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}

export async function recalculateReadinessScore(userId: number): Promise<number> {
  try {
    const [
      profileRows,
      userSkills,
      userMilestones,
      userProjects,
      userLearning,
      userResumes,
      userApps,
      userPaths,
    ] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1),
      db.select().from(skills).where(eq(skills.userId, userId)),
      db.select().from(milestones).where(eq(milestones.userId, userId)),
      db.select().from(projects).where(eq(projects.userId, userId)),
      db.select().from(learningItems).where(eq(learningItems.userId, userId)),
      db.select().from(resumes).where(eq(resumes.userId, userId)),
      db.select().from(jobApplications).where(eq(jobApplications.userId, userId)),
      db.select().from(careerPaths).where(eq(careerPaths.userId, userId)),
    ]);

    const profile = profileRows[0];
    if (!profile) return 0;

    // 1. Profile completeness (15 pts)
    let profilePts = 0;
    if (profile.onboardingCompleted) profilePts += 5;
    if (profile.university && profile.degree) profilePts += 3;
    if (profile.targetRole) profilePts += 4;
    if (profile.bio) profilePts += 3;

    // 2. Skills (25 pts)
    const acquiredCount = userSkills.filter((s) => s.status === 'acquired').length;
    const primaryPath = userPaths.find((p) => p.isPrimary) || userPaths[0];
    const targetSkillCount = primaryPath?.requiredSkills?.length || 8;
    const skillPts = Math.min(25, Math.round((acquiredCount / Math.max(targetSkillCount, 4)) * 25));

    // 3. Roadmap milestones (20 pts)
    const completedMilestones = userMilestones.filter((m) => m.status === 'completed').length;
    const totalMilestones = userMilestones.length;
    const roadmapPts =
      totalMilestones > 0
        ? Math.round((completedMilestones / totalMilestones) * 20)
        : 0;

    // 4. Projects (20 pts)
    const completedProjects = userProjects.filter((p) => p.status === 'completed').length;
    const activeProjects = userProjects.length;
    const projectPts = Math.min(20, completedProjects * 7 + Math.min(6, activeProjects * 2));

    // 5. Learning & Certifications (10 pts)
    const completedLearning = userLearning.filter((l) => l.status === 'completed').length;
    const inProgressLearning = userLearning.filter((l) => l.status === 'in_progress').length;
    const learningPts = Math.min(10, completedLearning * 4 + inProgressLearning * 2);

    // 6. Identity & Applications (10 pts)
    const maxAts = userResumes.reduce((acc, r) => Math.max(acc, r.atsScore || 0), 0);
    const resumePts = userResumes.length > 0 ? Math.max(3, Math.round((maxAts / 100) * 6)) : 0;
    const appPts = Math.min(4, userApps.length);

    const totalScore = Math.min(
      100,
      profilePts + skillPts + roadmapPts + projectPts + learningPts + resumePts + appPts
    );

    const today = new Date().toISOString().slice(0, 10);
    let streak = profile.learningStreak || 0;
    if (profile.lastActivityDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      streak = profile.lastActivityDate === yesterday ? streak + 1 : Math.max(1, streak);
    }

    await db
      .update(profiles)
      .set({
        readinessScore: totalScore,
        learningStreak: streak,
        lastActivityDate: today,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId));

    return totalScore;
  } catch (error) {
    console.error('Failed to recalculate readiness score:', error);
    return 0;
  }
}
