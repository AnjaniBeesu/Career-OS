import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { DashboardPayload, ModuleKey } from '../../types/careeros.ts';

interface DashboardViewProps {
  data: DashboardPayload;
  onRefresh: () => Promise<void>;
  onNavigate: (module: ModuleKey) => void;
  onOpenAgent: () => void;
}

export function DashboardView({ data, onRefresh, onNavigate, onOpenAgent }: DashboardViewProps) {
  const { apiFetch } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();

  const [dailyMinutes, setDailyMinutes] = useState(120);
  const [dailyPlan, setDailyPlan] = useState<{
    focusTheme: string;
    actions: { title: string; module: string; minutes: number; priority: string; reason: string }[];
  } | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  const accentHex = theme === 'dark' ? '#FFD600' : '#5C3825';
  const mutedHex = theme === 'dark' ? '#A0A0A0' : '#82766E';
  const borderHex = theme === 'dark' ? '#292929' : '#E7DDD4';

  const { user, profile, snapshot, primaryPath, milestones, learningItems, projects, jobApplications, activities } = data;

  const completedMilestones = useMemo(
    () => milestones.filter((milestone) => milestone.status === 'completed'),
    [milestones]
  );
  const activeMilestones = useMemo(
    () => milestones.filter((milestone) => milestone.status !== 'completed'),
    [milestones]
  );
  const currentMilestone = activeMilestones[0] || null;
  const nextMilestone = activeMilestones[1] || null;
  const milestoneCompletionPct = milestones.length
    ? Math.round((completedMilestones.length / milestones.length) * 100)
    : 0;

  // Keep chart derivation stable during unrelated UI state updates.
  const breakdownData = useMemo(() => {
    const skillTotal = snapshot.skillsAcquired + snapshot.skillsRemaining;
    const completedLearning = learningItems.filter((item) => item.status === 'completed').length;
    const averageLearningProgress = learningItems.length
      ? Math.round(
          learningItems.reduce((total, item) => total + item.progressPercent, 0) /
            learningItems.length
        )
      : 0;
    const atsScore = data.resumes[0]?.atsScore || 0;

    return [
      {
        name: 'Milestones',
        completed: completedMilestones.length,
        total: Math.max(1, milestones.length),
        pct: milestoneCompletionPct,
      },
      {
        name: 'Skills',
        completed: snapshot.skillsAcquired,
        total: Math.max(1, skillTotal),
        pct: skillTotal ? Math.round((snapshot.skillsAcquired / skillTotal) * 100) : 0,
      },
      {
        name: 'Projects',
        completed: snapshot.projectsCompleted,
        total: Math.max(2, snapshot.totalProjects),
        pct: Math.min(100, snapshot.projectsCompleted * 35),
      },
      {
        name: 'Learning',
        completed: completedLearning,
        total: Math.max(1, learningItems.length),
        pct: averageLearningProgress,
      },
      {
        name: 'ATS Score',
        completed: atsScore,
        total: 100,
        pct: atsScore,
      },
    ];
  }, [completedMilestones.length, data.resumes, learningItems, milestoneCompletionPct, milestones.length, snapshot]);

  const handleGenerateDailyPlan = async () => {
    setLoadingPlan(true);
    try {
      const plan = await apiFetch('/api/roadmap/daily-plan', {
        method: 'POST',
        body: JSON.stringify({ availableMinutes: dailyMinutes }),
      });
      setDailyPlan(plan);
    } catch (err: any) {
      showToast({ title: 'Could not generate daily plan', description: err.message, variant: 'error' });
    } finally {
      setLoadingPlan(false);
    }
  };

  const toggleMilestoneDone = async (id: number, currentStatus: string) => {
    try {
      const nextStatus = currentStatus === 'completed' ? 'todo' : 'completed';
      await apiFetch(`/api/roadmap/milestones/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await onRefresh();
      showToast({
        title: nextStatus === 'completed' ? 'Milestone completed' : 'Milestone reopened',
        variant: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  const snapshotMetrics = [
    { label: 'Skills Acquired', value: snapshot.skillsAcquired, module: 'learn' as ModuleKey },
    { label: 'Skills Remaining', value: snapshot.skillsRemaining, module: 'discover' as ModuleKey },
    { label: 'Projects Completed', value: snapshot.projectsCompleted, module: 'build' as ModuleKey },
    { label: 'Certifications', value: snapshot.certifications, module: 'learn' as ModuleKey },
    { label: 'Applications Sent', value: snapshot.applicationsSubmitted, module: 'jobs' as ModuleKey },
    { label: 'Opportunities Saved', value: snapshot.opportunitiesSaved, module: 'opportunities' as ModuleKey },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome & Readiness Hero Band */}
      <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
              {profile.targetRole || 'Career Target Unset'} · {profile.learningStreak} day streak
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Welcome back, {user.name.split(' ')[0]}
            </h1>
            <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] leading-relaxed">
              {profile.aiSummary || profile.headline || 'Every module in CareerOS is synced to your current progress and target role.'}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-6 shrink-0">
            <div className="min-w-[160px]">
              <div className="flex items-baseline justify-between mb-1.5">
                <span className="text-xs text-[#82766E] dark:text-[#A0A0A0]">Career Readiness</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                  {profile.readinessScore}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E7DDD4] dark:bg-[#292929] overflow-hidden">
                <div
                  className="h-full bg-[#5C3825] dark:bg-[#FFD600] transition-all duration-500"
                  style={{ width: `${profile.readinessScore}%` }}
                />
              </div>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1.5 font-mono tabular-nums">
                Roadmap {milestoneCompletionPct}% complete
              </p>
            </div>

            <button
              onClick={onOpenAgent}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" /> Ask Career AI
            </button>
          </div>
        </div>
      </section>

      {/* Career Snapshot Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {snapshotMetrics.map((m) => (
          <button
            key={m.label}
            onClick={() => onNavigate(m.module)}
            className="text-left p-4 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] transition-colors"
          >
            <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] truncate">{m.label}</p>
            <p className="font-mono text-2xl font-bold tabular-nums mt-2">{m.value}</p>
          </button>
        ))}
      </section>

      {/* Main Asymmetric Split: Roadmap + Chart | Today's Priorities */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Your Roadmap Snapshot */}
          <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Your Roadmap</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] font-mono tabular-nums">
                  {completedMilestones.length} of {milestones.length} milestones completed
                </p>
              </div>
              <button
                onClick={() => onNavigate('roadmap')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline whitespace-nowrap"
              >
                Open timeline <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {milestones.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mb-3">
                  No roadmap milestones yet.
                </p>
                <button
                  onClick={() => onNavigate('roadmap')}
                  className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-medium"
                >
                  Create your roadmap
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E7DDD4] dark:divide-[#292929]">
                {[currentMilestone, nextMilestone].filter(Boolean).map((ms, idx) => (
                  <div key={ms!.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <button
                      onClick={() => toggleMilestoneDone(ms!.id, ms!.status)}
                      aria-label="Toggle milestone completion"
                      className="mt-0.5 text-[#5C3825] dark:text-[#FFD600]"
                    >
                      {ms!.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[#82766E] dark:text-[#A0A0A0]">
                          {idx === 0 ? 'Current Milestone' : 'Next Milestone'} · {ms!.horizon.replace('_', ' ')}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#82766E] dark:text-[#A0A0A0]">
                          {ms!.estimatedHours}h
                        </span>
                      </div>
                      <p className="text-sm font-medium mt-0.5">{ms!.title}</p>
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1 line-clamp-2">
                        {ms!.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Readiness Pillar Breakdown Chart */}
          <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Readiness Breakdown</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                  Derived directly from your skills, milestones, projects, learning, and ATS score
                </p>
              </div>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdownData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    stroke={mutedHex}
                    fontSize={12}
                    tickLine={false}
                    axisLine={{ stroke: borderHex }}
                  />
                  <YAxis
                    stroke={mutedHex}
                    fontSize={11}
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(128,128,128,0.08)' }}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#151515' : '#FFFFFF',
                      borderColor: borderHex,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: any) => [`${value}%`, 'Completion']}
                  />
                  <Bar dataKey="pct" fill={accentHex} radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Right Column: Today's Priorities + Activity Feed */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Today&apos;s Priorities</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                  What Should I Do Today?
                </p>
              </div>
              <select
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
                aria-label="Available minutes today"
                className="px-2.5 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#0A0A0A] text-xs font-mono"
              >
                <option value={45}>45 min</option>
                <option value={90}>90 min</option>
                <option value={120}>2 hrs</option>
                <option value={240}>4 hrs</option>
              </select>
            </div>

            {!dailyPlan ? (
              <div className="space-y-3">
                {/* Deterministic fallback priorities from real active items before AI call */}
                {activeMilestones.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                  >
                    <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
                      {m.category} · {m.priority} priority
                    </p>
                    <p className="text-sm font-medium mt-0.5">{m.title}</p>
                  </div>
                ))}
                {activeMilestones.length === 0 && (
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    Generate a personalized AI action plan for today based on your available time.
                  </p>
                )}
                <button
                  onClick={handleGenerateDailyPlan}
                  disabled={loadingPlan}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {loadingPlan ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating plan...
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5" /> Generate {dailyMinutes}m AI Action Plan
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#5C3825] dark:text-[#FFD600]">
                  Focus: {dailyPlan.focusTheme}
                </p>
                {dailyPlan.actions.map((act, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                  >
                    <div className="flex items-center justify-between text-xs text-[#82766E] dark:text-[#A0A0A0]">
                      <span>{act.module} · {act.priority}</span>
                      <span className="font-mono tabular-nums">{act.minutes}m</span>
                    </div>
                    <p className="text-sm font-medium mt-0.5">{act.title}</p>
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">{act.reason}</p>
                  </div>
                ))}
                <button
                  onClick={handleGenerateDailyPlan}
                  disabled={loadingPlan}
                  className="text-xs text-[#5C3825] dark:text-[#FFD600] hover:underline"
                >
                  Refresh daily plan
                </button>
              </div>
            )}
          </section>

          {/* Recommended For You */}
          <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold">Recommended Next Moves</h2>
            <div className="divide-y divide-[#E7DDD4] dark:divide-[#292929] text-sm">
              <button
                onClick={() => onNavigate('learn')}
                className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#5C3825] dark:hover:text-[#FFD600]"
              >
                <div>
                  <p className="font-medium">
                    Close gap: {primaryPath?.skillGaps?.[0] || 'Core technical skill'}
                  </p>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    Explore courses in Learn &amp; Upskill
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                onClick={() => onNavigate('build')}
                className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#5C3825] dark:hover:text-[#FFD600]"
              >
                <div>
                  <p className="font-medium">
                    {projects.length === 0
                      ? 'Import GitHub repos or start a portfolio project'
                      : `Advisor review for ${projects[0].title}`}
                  </p>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    Open Build &amp; Showcase
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                onClick={() => onNavigate('jobs')}
                className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#5C3825] dark:hover:text-[#FFD600]"
              >
                <div>
                  <p className="font-medium">
                    {jobApplications.length === 0
                      ? `Match live ${profile.targetRole || 'tech'} internships`
                      : `Prep for ${jobApplications[0].role} @ ${jobApplications[0].company}`}
                  </p>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    Open Internships &amp; Jobs
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </section>

          {/* Activity Feed */}
          <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6">
            <h2 className="font-display text-lg font-semibold mb-3">Recent Activity</h2>
            {activities.length === 0 ? (
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Actions across modules will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {activities.slice(0, 6).map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-medium text-[#211A16] dark:text-white">{act.action}</p>
                      {act.detail && (
                        <p className="text-[#82766E] dark:text-[#A0A0A0] mt-0.5">{act.detail}</p>
                      )}
                    </div>
                    <span className="font-mono text-[#82766E] dark:text-[#A0A0A0] shrink-0">
                      {act.module}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}