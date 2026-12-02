import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Flame,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { CareerPathItem, LearningItem, SkillItem } from '../../types/careeros.ts';

const PLATFORMS = [
  'All',
  'Microsoft Learn',
  'freeCodeCamp',
  'Kaggle Learn',
  'Google Cloud Skills Boost',
  'AWS Skill Builder',
  'Coursera',
  'Udemy',
  'edX',
  'Codecademy',
  'Cisco Networking Academy',
  'YouTube',
];

export function LearnView({
  streak,
  onDataChanged,
}: {
  streak: number;
  onDataChanged: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [paths, setPaths] = useState<CareerPathItem[]>([]);
  const [myItems, setMyItems] = useState<LearningItem[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('All');
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Add new skill form
  const [newSkill, setNewSkill] = useState('');

  const loadWorkspace = async () => {
    try {
      const [sk, cp, li] = await Promise.all([
        apiFetch<SkillItem[]>('/api/skills'),
        apiFetch<CareerPathItem[]>('/api/discover'),
        apiFetch<LearningItem[]>('/api/learn/items'),
      ]);
      setSkills(sk);
      setPaths(cp);
      setMyItems(li);
    } catch (err: any) {
      showToast({ title: 'Failed to load learning data', description: err.message, variant: 'error' });
    }
  };

  const loadCatalog = async (q = query, pf = platform) => {
    setLoadingCatalog(true);
    try {
      const data = await apiFetch<{ items: any[] }>(
        `/api/learn/catalog?q=${encodeURIComponent(q)}&platform=${encodeURIComponent(pf)}`
      );
      setCatalog(data.items || []);
    } catch {
      setCatalog([]);
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
    loadCatalog('', 'All');
  }, []);

  const handleBookmark = async (course: any) => {
    try {
      await apiFetch('/api/learn/items', {
        method: 'POST',
        body: JSON.stringify({
          title: course.title,
          platform: course.platform,
          url: course.url,
          category: course.category,
          targetSkill: course.targetSkill,
          totalHours: course.totalHours,
          status: 'in_progress',
        }),
      });
      await loadWorkspace();
      await onDataChanged();
      showToast({ title: 'Added to your learning tracker', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not save resource', description: err.message, variant: 'error' });
    }
  };

  const handleUpdateProgress = async (id: number, progressPercent: number) => {
    try {
      await apiFetch(`/api/learn/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ progressPercent }),
      });
      await loadWorkspace();
      await onDataChanged();
      if (progressPercent === 100) {
        showToast({
          title: 'Course completed & skill upgraded',
          description: 'Your skill matrix and readiness score have been updated.',
          variant: 'success',
        });
      }
    } catch (err: any) {
      showToast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSkill.trim();
    if (!clean) return;
    if (skills.some((s) => s.name.trim().toLowerCase() === clean.toLowerCase())) {
      showToast({ title: `"${clean}" is already in your skills`, variant: 'info' });
      return;
    }
    try {
      await apiFetch('/api/skills', {
        method: 'POST',
        body: JSON.stringify({ name: clean, status: 'acquired' }),
      });
      setNewSkill('');
      await loadWorkspace();
      await onDataChanged();
      showToast({ title: `Added skill "${clean}"`, variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not add skill', description: err.message, variant: 'error' });
    }
  };

  const handleDeleteSkill = async (id: number, name: string) => {
    try {
      await apiFetch(`/api/skills/${id}`, { method: 'DELETE' });
      await loadWorkspace();
      await onDataChanged();
      showToast({ title: `Removed "${name}"`, variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not remove skill', description: err.message, variant: 'error' });
    }
  };

  const primaryPath = paths.find((p) => p.isPrimary) || paths[0];
  const gaps = primaryPath?.skillGaps || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            03. Learn &amp; Upskill
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            What should I learn?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            Close target skill gaps via Microsoft Learn API &amp; verified external learning ecosystems.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] font-mono text-sm tabular-nums">
          <Flame className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600]" />
          <span>{streak} day learning streak</span>
        </div>
      </div>

      {/* Skill Gap Analysis & Skill Matrix */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Skill Gap Analysis</h2>
          {gaps.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Missing for {primaryPath?.title}:
              </p>
              {gaps.map((gap) => (
                <div
                  key={gap}
                  className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                >
                  <span className="text-sm font-medium">{gap}</span>
                  <button
                    onClick={() => {
                      setQuery(gap);
                      loadCatalog(gap, platform);
                    }}
                    className="text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline whitespace-nowrap"
                  >
                    Find courses
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
              Set a primary path in Discover to highlight target skill gaps.
            </p>
          )}

          <div className="pt-4 border-t border-[#E7DDD4] dark:border-[#292929] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0]">
                Your Skills ({skills.length})
              </h3>
            </div>
            <form onSubmit={handleAddSkill} className="flex gap-2">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Add skill (e.g., Kubernetes)"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#E7DDD4] dark:divide-[#292929]">
              {skills.map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{s.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[#82766E] dark:text-[#A0A0A0]">
                      {s.source}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSkill(s.id, s.name)}
                      aria-label={`Remove ${s.name}`}
                      className="text-[#82766E] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Active Learning Tracker (Manual Progress Only — Honest Sync) */}
        <section className="lg:col-span-7 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold">Active Learning &amp; Certifications</h2>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Update your real progress manually as you complete external modules.
              </p>
            </div>
          </div>

          {myItems.length === 0 ? (
            <div className="p-8 text-center rounded-lg border border-dashed border-[#E7DDD4] dark:border-[#292929]">
              <p className="text-sm text-[#82766E] dark:text-[#A0A0A0]">
                Bookmark any course from the external platform catalog below to track progress and certifications.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
                        {item.platform} · {item.category} {item.targetSkill ? `· ${item.targetSkill}` : ''}
                      </p>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-display text-sm font-semibold hover:underline inline-flex items-center gap-1 mt-0.5"
                      >
                        {item.title} <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                      <span className="font-mono text-xs tabular-nums">{item.progressPercent}%</span>
                      <button
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/learn/items/${item.id}`, { method: 'DELETE' });
                            await loadWorkspace();
                            await onDataChanged();
                            showToast({ title: 'Learning item removed', variant: 'success' });
                          } catch (err: any) {
                            showToast({ title: 'Remove failed', description: err.message, variant: 'error' });
                          }
                        }}
                        aria-label="Remove learning item"
                        className="text-[#82766E] hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={item.progressPercent}
                      onChange={(e) => handleUpdateProgress(item.id, Number(e.target.value))}
                      className="flex-1 accent-[#5C3825] dark:accent-[#FFD600]"
                    />
                    <button
                      onClick={() => handleUpdateProgress(item.id, 100)}
                      className="px-2.5 py-1 rounded border border-[#E7DDD4] dark:border-[#292929] text-xs font-medium hover:border-[#5C3825] dark:hover:border-[#FFD600] whitespace-nowrap"
                    >
                      Mark Complete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* External Learning Platform Discovery */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">External Learning Ecosystem</h2>
            <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
              Live Microsoft Learn Catalog API &amp; direct verified platform discovery
            </p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#82766E]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadCatalog(query, platform)}
                placeholder="Search skill or topic..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs"
              />
            </div>
            <button
              onClick={() => loadCatalog(query, platform)}
              className="px-3.5 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
            >
              Search
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {PLATFORMS.map((pf) => (
            <button
              key={pf}
              onClick={() => {
                setPlatform(pf);
                loadCatalog(query, pf);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                platform === pf
                  ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                  : 'bg-[#FFFFFF] dark:bg-[#151515] border-[#E7DDD4] dark:border-[#292929] text-[#82766E] dark:text-[#A0A0A0]'
              }`}
            >
              {pf}
            </button>
          ))}
        </div>

        {loadingCatalog ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
            ))}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalog.map((course, idx) => (
              <article
                key={idx}
                className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    <span>
                      {course.platform} · {course.sourceMode === 'official_api' ? 'Official API' : 'Direct Platform'}
                    </span>
                    <span className="font-mono tabular-nums">{course.totalHours}h</span>
                  </div>
                  <h3 className="font-display text-sm font-semibold leading-snug">{course.title}</h3>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1.5 line-clamp-2">
                    {course.summary}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-[#E7DDD4] dark:border-[#292929]">
                  <a
                    href={course.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline"
                  >
                    Open Platform <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    onClick={() => handleBookmark(course)}
                    disabled={myItems.some((i) => i.url === course.url)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-md border border-[#E7DDD4] dark:border-[#292929] hover:border-[#5C3825] dark:hover:border-[#FFD600] disabled:opacity-50"
                  >
                    <Bookmark className="w-3 h-3" /> {myItems.some((i) => i.url === course.url) ? 'Tracked' : 'Track'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}