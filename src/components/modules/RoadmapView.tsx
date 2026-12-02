import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { MilestoneItem } from '../../types/careeros.ts';

export function RoadmapView({ onDataChanged }: { onDataChanged: () => Promise<void> }) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [horizonFilter, setHorizonFilter] = useState<string>('all');
  const [recalibrating, setRecalibrating] = useState(false);

  // Daily plan state
  const [minutes, setMinutes] = useState(90);
  const [dailyPlan, setDailyPlan] = useState<any>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  // Add Milestone Form
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<'weekly' | 'monthly' | 'short_term' | 'long_term'>('short_term');
  const [category, setCategory] = useState<'skill' | 'project' | 'certification' | 'internship' | 'placement'>('skill');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [estimatedHours, setEstimatedHours] = useState(10);

  const loadRoadmap = async () => {
    setLoading(true);
    try {
      const rows = await apiFetch<MilestoneItem[]>('/api/roadmap');
      setMilestones(rows);
    } catch (err: any) {
      showToast({ title: 'Failed to load roadmap', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoadmap();
  }, []);

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/roadmap/milestones', {
        method: 'POST',
        body: JSON.stringify({ title, description, horizon, category, priority, estimatedHours }),
      });
      setTitle('');
      setDescription('');
      setShowAdd(false);
      await loadRoadmap();
      await onDataChanged();
      showToast({ title: 'Milestone added to roadmap', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not add milestone', description: err.message, variant: 'error' });
    }
  };

  const handleUpdateMilestone = async (id: number, patch: Partial<MilestoneItem>) => {
    try {
      await apiFetch(`/api/roadmap/milestones/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadRoadmap();
      await onDataChanged();
    } catch (err: any) {
      showToast({ title: 'Failed to update milestone', description: err.message, variant: 'error' });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/roadmap/milestones/${id}`, { method: 'DELETE' });
      await loadRoadmap();
      await onDataChanged();
    } catch (err: any) {
      showToast({ title: 'Delete failed', description: err.message, variant: 'error' });
    }
  };

  const handleRecalibrate = async (targetHorizon?: string) => {
    setRecalibrating(true);
    try {
      const h = targetHorizon || (horizonFilter !== 'all' ? horizonFilter : undefined);
      const res = await apiFetch<{ added: MilestoneItem[] }>('/api/roadmap/recalibrate', {
        method: 'POST',
        body: JSON.stringify({
          horizon: h,
          reason: h
            ? `Generate ${h.replace('_', ' ')} milestones tailored to current profile and skills`
            : 'User updated skills and projects; compute next career steps',
        }),
      });
      await loadRoadmap();
      await onDataChanged();
      showToast({
        title: 'Roadmap recalibrated by AI',
        description: `${res.added?.length || 0} new adaptive milestone(s) added.`,
        variant: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'Recalibration failed', description: err.message, variant: 'error' });
    } finally {
      setRecalibrating(false);
    }
  };

  const handleDailyPlan = async () => {
    setLoadingPlan(true);
    try {
      const plan = await apiFetch('/api/roadmap/daily-plan', {
        method: 'POST',
        body: JSON.stringify({ availableMinutes: minutes }),
      });
      setDailyPlan(plan);
    } catch (err: any) {
      showToast({ title: 'Failed to build daily plan', description: err.message, variant: 'error' });
    } finally {
      setLoadingPlan(false);
    }
  };

  const filtered = milestones.filter((m) => horizonFilter === 'all' || m.horizon === horizonFilter);
  const completedCount = milestones.filter((m) => m.status === 'completed').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            02. Dynamic Career Roadmap
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            What&apos;s next?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1 font-mono tabular-nums">
            {completedCount} of {milestones.length} milestones completed · Adapts automatically as you learn &amp; ship
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleRecalibrate()}
            disabled={recalibrating}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-xs font-medium whitespace-nowrap"
          >
            {recalibrating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>AI Recalibrate</span>
          </button>
          <button
            onClick={() => {
              if (horizonFilter !== 'all') {
                setHorizon(horizonFilter as any);
              }
              setShowAdd(!showAdd);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Milestone
          </button>
        </div>
      </div>

      {/* Add Milestone Form */}
      {showAdd && (
        <form
          onSubmit={handleAddMilestone}
          className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] space-y-4"
        >
          <h2 className="font-display text-base font-semibold">New Roadmap Milestone</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Milestone title"
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <select
              value={horizon}
              onChange={(e) => setHorizon(e.target.value as any)}
              className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            >
              <option value="weekly">Weekly Goal</option>
              <option value="monthly">Monthly Goal</option>
              <option value="short_term">Short-Term</option>
              <option value="long_term">Long-Term</option>
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            >
              <option value="skill">Skill Target</option>
              <option value="project">Project Deadline</option>
              <option value="certification">Certification</option>
              <option value="internship">Internship Prep</option>
              <option value="placement">Placement Prep</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Actionable details or deliverables"
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <div className="flex gap-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
              >
                <option value="high">High Priority</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <input
                type="number"
                min={1}
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(Number(e.target.value))}
                className="w-20 px-3 py-2 rounded-lg font-mono bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
            >
              Save Milestone
            </button>
          </div>
        </form>
      )}

      {/* Horizon Filter + What Should I Do Today */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] w-fit max-w-full overflow-x-auto">
            {[
              { id: 'all', label: 'All Milestones', count: milestones.length },
              { id: 'weekly', label: 'Weekly', count: milestones.filter((m) => m.horizon === 'weekly').length },
              { id: 'monthly', label: 'Monthly', count: milestones.filter((m) => m.horizon === 'monthly').length },
              { id: 'short_term', label: 'Short-Term', count: milestones.filter((m) => m.horizon === 'short_term').length },
              { id: 'long_term', label: 'Long-Term', count: milestones.filter((m) => m.horizon === 'long_term').length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setHorizonFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  horizonFilter === tab.id
                    ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white shadow-xs'
                    : 'text-[#82766E] dark:text-[#A0A0A0]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-8 text-center space-y-3">
              <p className="font-display text-base font-semibold">
                No {horizonFilter === 'all' ? '' : `${horizonFilter.replace('_', '-')} `}milestones yet
              </p>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] max-w-md mx-auto">
                Generate AI-calibrated {horizonFilter === 'all' ? 'roadmap' : horizonFilter.replace('_', '-')} goals or add a custom milestone directly.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  onClick={() => handleRecalibrate(horizonFilter)}
                  disabled={recalibrating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold disabled:opacity-50"
                >
                  {recalibrating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>
                    Generate {horizonFilter === 'all' ? 'Roadmap' : horizonFilter.replace('_', '-')} Milestones
                  </span>
                </button>
                <button
                  onClick={() => {
                    if (horizonFilter !== 'all') setHorizon(horizonFilter as any);
                    setShowAdd(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Milestone
                </button>
              </div>
            </div>
          ) : (
            <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-[#E7DDD4] dark:before:bg-[#292929]">
              {filtered.map((ms) => (
                <div
                  key={ms.id}
                  className="relative rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-5"
                >
                  <button
                    onClick={() =>
                      handleUpdateMilestone(ms.id, {
                        status: ms.status === 'completed' ? 'todo' : 'completed',
                      })
                    }
                    aria-label="Toggle milestone status"
                    className="absolute -left-[25px] top-5 bg-[#FFFFFF] dark:bg-[#0A0A0A] rounded-full text-[#5C3825] dark:text-[#FFD600]"
                  >
                    {ms.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    <span>
                      {ms.horizon.replace('_', ' ')} · {ms.category} · {ms.priority} priority
                    </span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span>{ms.estimatedHours}h est.</span>
                      <span>{ms.progress}%</span>
                      <button
                        onClick={() => handleDelete(ms.id)}
                        aria-label="Delete milestone"
                        className="hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3
                    className={`font-display text-base font-semibold ${
                      ms.status === 'completed' ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {ms.title}
                  </h3>
                  {ms.description && (
                    <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
                      {ms.description}
                    </p>
                  )}

                  {ms.dependencies && ms.dependencies.length > 0 && (
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-2">
                      Depends on: {ms.dependencies.join(', ')}
                    </p>
                  )}

                  {/* Progress Slider */}
                  <div className="mt-4 flex items-center gap-4">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={25}
                      value={ms.progress}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        handleUpdateMilestone(ms.id, {
                          progress: val,
                          status: val === 100 ? 'completed' : val > 0 ? 'in_progress' : 'todo',
                        });
                      }}
                      className="flex-1 accent-[#5C3825] dark:accent-[#FFD600]"
                    />
                    <select
                      value={ms.status}
                      onChange={(e) => handleUpdateMilestone(ms.id, { status: e.target.value as any })}
                      className="px-2.5 py-1 rounded-md border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#0A0A0A] text-xs"
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>

                  {ms.resources && ms.resources.length > 0 && (
                    <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-[#E7DDD4] dark:border-[#292929]">
                      {ms.resources.map((res, rIdx) => (
                        <a
                          key={rIdx}
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline"
                        >
                          {res.title} ({res.platform}) <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: What Should I Do Today? */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold">What Should I Do Today?</h2>
            <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
              Get a prioritized daily action plan fitted to your schedule.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs font-mono"
            >
              <option value={30}>30 minutes available</option>
              <option value={60}>1 hour available</option>
              <option value={90}>1.5 hours available</option>
              <option value={180}>3 hours available</option>
            </select>
            <button
              onClick={handleDailyPlan}
              disabled={loadingPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
            >
              {loadingPlan ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
              Plan Today
            </button>
          </div>

          {dailyPlan && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold text-[#5C3825] dark:text-[#FFD600]">
                {dailyPlan.focusTheme}
              </p>
              {dailyPlan.actions?.map((a: any, idx: number) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                >
                  <div className="flex items-center justify-between text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    <span>{a.priority} priority</span>
                    <span className="font-mono tabular-nums">{a.minutes}m</span>
                  </div>
                  <p className="text-sm font-medium mt-0.5">{a.title}</p>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">{a.reason}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}