import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('google'),
  emailVerified: boolean('email_verified').notNull().default(false),
  avatarUrl: text('avatar_url').default(''),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  university: text('university').notNull().default(''),
  degree: text('degree').notNull().default(''),
  academicYear: text('academic_year').notNull().default(''),
  branch: text('branch').notNull().default(''),
  experienceLevel: text('experience_level').notNull().default('Student'),
  targetRole: text('target_role').notNull().default(''),
  careerGoals: text('career_goals').notNull().default(''),
  headline: text('headline').notNull().default(''),
  bio: text('bio').notNull().default(''),
  portfolioSlug: text('portfolio_slug').unique(),
  preferredIndustries: jsonb('preferred_industries').$type<string[]>().notNull().default([]),
  preferredLocations: jsonb('preferred_locations').$type<string[]>().notNull().default([]),
  targetCompanies: jsonb('target_companies').$type<string[]>().notNull().default([]),
  interests: jsonb('interests').$type<string[]>().notNull().default([]),
  careerPreferences: jsonb('career_preferences').$type<Record<string, unknown>>().notNull().default({}),
  existingCertificationsText: text('existing_certifications_text').notNull().default(''),
  aiSummary: text('ai_summary').notNull().default(''),
  readinessScore: integer('readiness_score').notNull().default(24),
  learningStreak: integer('learning_streak').notNull().default(0),
  lastActivityDate: text('last_activity_date').default(''),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const skills = pgTable('skills', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('technical'),
  proficiency: integer('proficiency').notNull().default(50),
  status: text('status').notNull().default('acquired'),
  source: text('source').notNull().default('manual'),
  verified: boolean('verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const careerPaths = pgTable('career_paths', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  matchScore: integer('match_score').notNull().default(70),
  demandLevel: text('demand_level').notNull().default('High'),
  salaryRange: text('salary_range').notNull().default(''),
  prepTimeline: text('prep_timeline').notNull().default('3-6 months'),
  suitabilityReason: text('suitability_reason').notNull().default(''),
  requiredSkills: jsonb('required_skills').$type<string[]>().notNull().default([]),
  skillGaps: jsonb('skill_gaps').$type<string[]>().notNull().default([]),
  learningRequirements: jsonb('learning_requirements').$type<string[]>().notNull().default([]),
  recommendedProjects: jsonb('recommended_projects').$type<string[]>().notNull().default([]),
  potentialEmployers: jsonb('potential_employers').$type<string[]>().notNull().default([]),
  internshipNote: text('internship_note').notNull().default(''),
  isPrimary: boolean('is_primary').notNull().default(false),
  isComparing: boolean('is_comparing').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const milestones = pgTable('milestones', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  horizon: text('horizon').notNull().default('short_term'),
  category: text('category').notNull().default('skill'),
  priority: text('priority').notNull().default('medium'),
  estimatedHours: integer('estimated_hours').notNull().default(8),
  dueDate: text('due_date').notNull().default(''),
  status: text('status').notNull().default('todo'),
  progress: integer('progress').notNull().default(0),
  resources: jsonb('resources').$type<{ title: string; url: string; platform: string }[]>().notNull().default([]),
  dependencies: jsonb('dependencies').$type<string[]>().notNull().default([]),
  orderIndex: integer('order_index').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const learningItems = pgTable('learning_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  platform: text('platform').notNull(),
  url: text('url').notNull(),
  category: text('category').notNull().default('course'),
  targetSkill: text('target_skill').notNull().default(''),
  status: text('status').notNull().default('bookmarked'),
  progressPercent: integer('progress_percent').notNull().default(0),
  hoursCompleted: integer('hours_completed').notNull().default(0),
  totalHours: integer('total_hours').notNull().default(10),
  credentialUrl: text('credential_url').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Full-Stack'),
  description: text('description').notNull().default(''),
  documentation: text('documentation').notNull().default(''),
  techStack: jsonb('tech_stack').$type<string[]>().notNull().default([]),
  linkedSkills: jsonb('linked_skills').$type<string[]>().notNull().default([]),
  repoUrl: text('repo_url').notNull().default(''),
  liveUrl: text('live_url').notNull().default(''),
  platform: text('platform').notNull().default('manual'),
  stars: integer('stars').notNull().default(0),
  language: text('language').notNull().default(''),
  featuredInPortfolio: boolean('featured_in_portfolio').notNull().default(true),
  status: text('status').notNull().default('in_progress'),
  milestones: jsonb('milestones').$type<{ title: string; done: boolean }[]>().notNull().default([]),
  aiReview: text('ai_review').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const savedOpportunities = pgTable('saved_opportunities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  externalId: text('external_id').notNull(),
  title: text('title').notNull(),
  organizer: text('organizer').notNull().default(''),
  platform: text('platform').notNull(),
  category: text('category').notNull(),
  location: text('location').notNull().default('Remote'),
  isRemote: boolean('is_remote').notNull().default(true),
  deadline: text('deadline').notNull().default(''),
  difficulty: text('difficulty').notNull().default('Intermediate'),
  requiredSkills: jsonb('required_skills').$type<string[]>().notNull().default([]),
  eligibility: text('eligibility').notNull().default(''),
  url: text('url').notNull(),
  status: text('status').notNull().default('saved'),
  reminderDate: text('reminder_date').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const resumes = pgTable('resumes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  targetRole: text('target_role').notNull().default(''),
  summary: text('summary').notNull().default(''),
  experience: jsonb('experience')
    .$type<{ role: string; company: string; period: string; bullets: string[] }[]>()
    .notNull()
    .default([]),
  education: jsonb('education')
    .$type<{ institution: string; degree: string; period: string; gpa?: string }[]>()
    .notNull()
    .default([]),
  skills: jsonb('skills').$type<string[]>().notNull().default([]),
  projects: jsonb('projects')
    .$type<{ title: string; tech: string; bullets: string[] }[]>()
    .notNull()
    .default([]),
  atsScore: integer('ats_score').notNull().default(0),
  atsFeedback: jsonb('ats_feedback')
    .$type<{ strengths: string[]; improvements: string[]; missingKeywords: string[] }>()
    .notNull()
    .default({ strengths: [], improvements: [], missingKeywords: [] }),
  isPrimary: boolean('is_primary').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const jobApplications = pgTable('job_applications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  externalId: text('external_id').notNull(),
  company: text('company').notNull(),
  role: text('role').notNull(),
  source: text('source').notNull(),
  location: text('location').notNull().default(''),
  workMode: text('work_mode').notNull().default('Remote'),
  jobType: text('job_type').notNull().default('Internship'),
  salary: text('salary').notNull().default(''),
  url: text('url').notNull(),
  description: text('description').notNull().default(''),
  requiredSkills: jsonb('required_skills').$type<string[]>().notNull().default([]),
  matchScore: integer('match_score').notNull().default(0),
  aiAnalysis: jsonb('ai_analysis')
    .$type<{
      matchedSkills: string[];
      missingSkills: string[];
      gaps: string[];
      resumeTips: string[];
      prepActions: string[];
    }>()
    .notNull()
    .default({ matchedSkills: [], missingSkills: [], gaps: [], resumeTips: [], prepActions: [] }),
  stage: text('stage').notNull().default('Saved'),
  notes: text('notes').notNull().default(''),
  appliedAt: text('applied_at').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const aiConversations = pgTable('ai_conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull().default('Career Strategy Session'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const aiMessages = pgTable('ai_messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => aiConversations.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  actionsExecuted: jsonb('actions_executed')
    .$type<{ tool: string; summary: string; status: string }[]>()
    .notNull()
    .default([]),
  createdAt: timestamp('created_at').defaultNow(),
});

export const integrations = pgTable('integrations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  provider: text('provider').notNull(),
  username: text('username').notNull().default(''),
  accessToken: text('access_token').notNull().default(''),
  status: text('status').notNull().default('disconnected'),
  syncMode: text('sync_mode').notNull().default('public_api'),
  lastSyncedAt: timestamp('last_synced_at'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  module: text('module').notNull().default('dashboard'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  detail: text('detail').notNull().default(''),
  module: text('module').notNull().default('dashboard'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  skills: many(skills),
  careerPaths: many(careerPaths),
  milestones: many(milestones),
  learningItems: many(learningItems),
  projects: many(projects),
  savedOpportunities: many(savedOpportunities),
  resumes: many(resumes),
  jobApplications: many(jobApplications),
  aiConversations: many(aiConversations),
  integrations: many(integrations),
  notifications: many(notifications),
  activities: many(activities),
}));
