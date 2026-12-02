export type ModuleKey =
  | 'dashboard'
  | 'discover'
  | 'roadmap'
  | 'learn'
  | 'build'
  | 'opportunities'
  | 'identity'
  | 'jobs'
  | 'agent';

export interface UserInfo {
  id: number;
  uid: string;
  email: string;
  name: string;
  authProvider: string;
  avatarUrl?: string | null;
}

export interface ProfileData {
  id: number;
  userId: number;
  onboardingCompleted: boolean;
  university: string;
  degree: string;
  academicYear: string;
  branch: string;
  experienceLevel: string;
  targetRole: string;
  careerGoals: string;
  headline: string;
  bio: string;
  portfolioSlug: string | null;
  preferredIndustries: string[];
  preferredLocations: string[];
  targetCompanies: string[];
  interests: string[];
  careerPreferences: Record<string, unknown>;
  existingCertificationsText: string;
  aiSummary: string;
  readinessScore: number;
  learningStreak: number;
  lastActivityDate: string;
}

export interface SkillItem {
  id: number;
  name: string;
  category: string;
  proficiency: number;
  status: 'acquired' | 'in_progress' | 'target';
  source: string;
  verified: boolean;
}

export interface CareerPathItem {
  id: number;
  title: string;
  matchScore: number;
  demandLevel: string;
  salaryRange: string;
  prepTimeline: string;
  suitabilityReason: string;
  requiredSkills: string[];
  skillGaps: string[];
  learningRequirements: string[];
  recommendedProjects: string[];
  potentialEmployers: string[];
  internshipNote: string;
  matchedKeywords?: string[];
  isPrimary: boolean;
  isComparing: boolean;
}

export interface MilestoneItem {
  id: number;
  title: string;
  description: string;
  horizon: 'weekly' | 'monthly' | 'short_term' | 'long_term';
  category: 'skill' | 'project' | 'certification' | 'internship' | 'placement';
  priority: 'high' | 'medium' | 'low';
  estimatedHours: number;
  dueDate: string;
  status: 'todo' | 'in_progress' | 'completed';
  progress: number;
  resources: { title: string; url: string; platform: string }[];
  dependencies: string[];
}

export interface LearningItem {
  id: number;
  title: string;
  platform: string;
  url: string;
  category: string;
  targetSkill: string;
  status: 'bookmarked' | 'in_progress' | 'completed';
  progressPercent: number;
  hoursCompleted: number;
  totalHours: number;
  credentialUrl: string;
  notes: string;
}

export interface ProjectItem {
  id: number;
  title: string;
  category: string;
  description: string;
  documentation: string;
  techStack: string[];
  linkedSkills: string[];
  repoUrl: string;
  liveUrl: string;
  platform: string;
  stars: number;
  language: string;
  featuredInPortfolio: boolean;
  status: 'planned' | 'in_progress' | 'completed';
  milestones: { title: string; done: boolean }[];
  aiReview: string;
}

export interface SavedOpportunityItem {
  id: number;
  externalId: string;
  title: string;
  organizer: string;
  platform: string;
  category: string;
  location: string;
  isRemote: boolean;
  deadline: string;
  difficulty: string;
  requiredSkills: string[];
  eligibility: string;
  url: string;
  status: string;
  reminderDate: string;
}

export interface ResumeItem {
  id: number;
  title: string;
  targetRole: string;
  summary: string;
  experience: { role: string; company: string; period: string; bullets: string[] }[];
  education: { institution: string; degree: string; period: string; gpa?: string }[];
  skills: string[];
  projects: { title: string; tech: string; bullets: string[] }[];
  atsScore: number;
  atsFeedback: { strengths: string[]; improvements: string[]; missingKeywords: string[] };
  isPrimary: boolean;
}

export interface JobApplicationItem {
  id: number;
  externalId: string;
  company: string;
  role: string;
  source: string;
  location: string;
  workMode: string;
  jobType: string;
  salary: string;
  url: string;
  description: string;
  requiredSkills: string[];
  matchScore: number;
  aiAnalysis: {
    matchedSkills: string[];
    missingSkills: string[];
    gaps: string[];
    resumeTips: string[];
    prepActions: string[];
  };
  stage: 'Saved' | 'Preparing' | 'Applied' | 'Assessment' | 'Interview' | 'Selected' | 'Rejected';
  notes: string;
  appliedAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  module: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityItem {
  id: number;
  action: string;
  detail: string;
  module: string;
  createdAt: string;
}

export interface IntegrationItem {
  id: number;
  provider: string;
  username: string;
  status: string;
  syncMode: string;
  lastSyncedAt: string | null;
}

export interface DashboardPayload {
  user: UserInfo;
  profile: ProfileData;
  snapshot: {
    skillsAcquired: number;
    skillsRemaining: number;
    projectsCompleted: number;
    totalProjects: number;
    certifications: number;
    applicationsSubmitted: number;
    totalTrackedJobs: number;
    opportunitiesSaved: number;
  };
  primaryPath: CareerPathItem | null;
  milestones: MilestoneItem[];
  learningItems: LearningItem[];
  projects: ProjectItem[];
  savedOpportunities: SavedOpportunityItem[];
  jobApplications: JobApplicationItem[];
  resumes: ResumeItem[];
  activities: ActivityItem[];
  notifications: NotificationItem[];
  integrations: IntegrationItem[];
}
