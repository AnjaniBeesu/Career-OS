import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Compass, Loader2, Scale, Sparkles, Star, Trash2 } from 'lucide-react';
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
import type { CareerPathItem } from '../../types/careeros.ts';

const EXPLORE_PRESETS = [
  'Software Engineering',
  'Artificial Intelligence',
  'Data Science',
  'Cybersecurity',
  'Product Management',
  'UI/UX Design',
  'Cloud & DevOps',
  'Business Analytics',
];

export function DiscoverView({ onDataChanged }: { onDataChanged: () => Promise<void> }) {
  const { apiFetch } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();

  const [paths, setPaths] = useState<CareerPathItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [focusInput, setFocusInput] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadPaths = async () => {
    setLoading(true);
    try {
      const rows = await apiFetch<CareerPathItem[]>('/api/discover');
      setPaths(rows);
      if (rows.length && !selectedId) {
        setSelectedId(rows.find((r) => r.isPrimary)?.id || rows[0].id);
      }
    } catch (err: any) {
      showToast({ title: 'Failed to load career paths', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPaths();
  }, []);

  const handleDiscover = async (focus?: string) => {
    setGenerating(true);
    try {
      const created = await apiFetch<CareerPathItem[]>('/api/discover/generate', {
        method: 'POST',
        body: JSON.stringify({ focus: focus ?? focusInput }),
      });
      setPaths((prev) => [...created, ...prev]);
      if (created[0]) setSelectedId(created[0].id);
      await onDataChanged();
      showToast({ title: 'AI Career Paths discovered', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Discovery failed', description: err.message, variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handleSetPrimary = async (id: number) => {
    try {
      await apiFetch(`/api/discover/${id}/primary`, { method: 'PATCH' });
      await loadPaths();
      await onDataChanged();
      showToast({ title: 'Primary career goal updated & roadmap recalibrated', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  const handleToggleCompare = async (id: number) => {
    try {
      const updated = await apiFetch<CareerPathItem>(`/api/discover/${id}/compare`, { method: 'PATCH' });
      setPaths((prev) => prev.map((p) => (p.id === id ? updated : p)));
    } catch (err: any) {
      showToast({ title: 'Compare toggle failed', description: err.message, variant: 'error' });
    }
  };

  const handleDeletePath = async (id: number) => {
    try {
      await apiFetch(`/api/discover/${id}`, { method: 'DELETE' });
      const remaining = paths.filter((p) => p.id !== id);
      setPaths(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id || null);
      }
      await onDataChanged();
      showToast({ title: 'Career path removed', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not remove path', description: err.message, variant: 'error' });
    }
  };

  const selectedPath = paths.find((p) => p.id === selectedId) || paths[0] || null;
  const comparedPaths = paths.filter((p) => p.isComparing).slice(0, 4);

  const accentHex = theme === 'dark' ? '#FFD600' : '#5C3825';
  const mutedHex = theme === 'dark' ? '#A0A0A0' : '#82766E';
  const borderHex = theme === 'dark' ? '#292929' : '#E7DDD4';

  return (
    <div className="space-y-8">
      {/* Header + Exploration Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            01. Career Discovery Engine
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Where should I start?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            AI recommendations calibrated to your actual skills, degree, and career goals.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <input
            type="text"
            value={focusInput}
            onChange={(e) => setFocusInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleDiscover()}
            placeholder="Explore domain or aptitude (e.g. FinTech AI)..."
            className="flex-1 md:w-64 px-3.5 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm"
          />
          <button
            onClick={() => handleDiscover()}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Discovering Paths...' : 'Run Career Discovery'}</span>
          </button>
        </div>
      </div>

      {/* Quick Explore Presets */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {EXPLORE_PRESETS.map((preset) => (
          <button
            key={preset}
            onClick={() => {
              setFocusInput(preset);
              handleDiscover(preset);
            }}
            disabled={generating}
            className="px-3 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            {preset}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-5 h-80 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
          <div className="lg:col-span-7 h-80 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
        </div>
      ) : paths.length === 0 ? (
        <div className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-10 text-center">
          <Compass className="w-8 h-8 mx-auto text-[#5C3825] dark:text-[#FFD600] mb-3" />
          <h2 className="font-display text-lg font-semibold mb-1">Discover your best-fit career paths</h2>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mb-4">
            Run an AI aptitude and skill analysis to compare roles, salaries, and skill gaps.
          </p>
          <button
            onClick={() => handleDiscover('')}
            disabled={generating}
            className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-medium disabled:opacity-50"
          >
            {generating ? 'Analyzing Profile...' : 'Run Career Discovery'}
          </button>
        </div>
      ) : (
        <>
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Path List */}
            <div className="lg:col-span-5 space-y-3">
              {paths.map((p) => {
                const isSelected = selectedPath?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`cursor-pointer p-4 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-[#5C3825] dark:border-[#FFD600] bg-[#F7F3EF] dark:bg-[#151515]'
                        : 'border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515]/60 hover:border-[#82766E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                      <span>
                        {p.isPrimary ? 'Primary Target · ' : ''}
                        Demand: {p.demandLevel} · {p.prepTimeline}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                        {p.matchScore}% match
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold">{p.title}</h3>
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                      {p.salaryRange} · {p.skillGaps.length} skill gaps
                    </p>
                    {p.matchedKeywords && p.matchedKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {p.matchedKeywords.slice(0, 5).map((kw) => (
                          <span
                            key={kw}
                            className="px-2 py-0.5 rounded-md bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-[11px] font-mono text-[#5C3825] dark:text-[#FFD600]"
                          >
                            {kw}
                          </span>
                        ))}
                        {p.matchedKeywords.length > 5 && (
                          <span className="text-[11px] font-mono text-[#82766E] dark:text-[#A0A0A0] self-center">
                            +{p.matchedKeywords.length - 5} matched
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-[#E7DDD4] dark:border-[#292929]">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetPrimary(p.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline"
                        >
                          <Star className="w-3.5 h-3.5" /> {p.isPrimary ? 'Primary Goal' : 'Set Primary Goal'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleCompare(p.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white"
                        >
                          <Scale className="w-3.5 h-3.5" /> {p.isComparing ? 'In Compare' : 'Compare'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePath(p.id);
                        }}
                        aria-label="Remove career path"
                        className="text-[#82766E] hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Deep Role Breakdown */}
            {selectedPath && (
              <div className="lg:col-span-7 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E7DDD4] dark:border-[#292929]">
                  <div>
                    <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
                      {selectedPath.matchScore}% Profile Alignment · {selectedPath.salaryRange}
                    </p>
                    <h2 className="font-display text-2xl font-bold mt-1">{selectedPath.title}</h2>
                  </div>
                  <button
                    onClick={() => handleSetPrimary(selectedPath.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {selectedPath.isPrimary ? 'Active Primary Career' : 'Commit to This Path'}
                  </button>
                </div>

                {selectedPath.matchedKeywords && selectedPath.matchedKeywords.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]">
                    <h3 className="text-xs font-semibold text-[#5C3825] dark:text-[#FFD600] mb-2">
                      Matched Profile Keywords ({selectedPath.matchedKeywords.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPath.matchedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs font-mono"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Why This Career Suits You
                  </h3>
                  <p className="text-sm leading-relaxed">{selectedPath.suitabilityReason}</p>
                </div>

                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                      Required Core Skills
                    </h3>
                    <ul className="space-y-1.5 text-sm">
                      {selectedPath.requiredSkills.map((sk) => {
                        const isMatched = (selectedPath.matchedKeywords || []).some(
                          (kw) =>
                            sk.toLowerCase().includes(kw.toLowerCase()) ||
                            kw.toLowerCase().includes(sk.toLowerCase())
                        );
                        return (
                          <li
                            key={sk}
                            className="flex items-center justify-between py-1 border-b border-[#E7DDD4]/60 dark:border-[#292929]/60"
                          >
                            <span>{sk}</span>
                            {isMatched && (
                              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                                matched
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                      Your Current Skill Gaps
                    </h3>
                    <ul className="space-y-1.5 text-sm">
                      {selectedPath.skillGaps.map((gap) => (
                        <li key={gap} className="py-1 border-b border-[#E7DDD4]/60 dark:border-[#292929]/60 text-amber-600 dark:text-[#FFD600]">
                          {gap}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-5 pt-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                      Recommended Portfolio Projects
                    </h3>
                    <ul className="space-y-1.5 text-sm list-disc pl-4">
                      {selectedPath.recommendedProjects.map((pr, idx) => (
                        <li key={idx}>{pr}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                      Potential Employers &amp; Internships
                    </h3>
                    <p className="text-sm font-medium">
                      {selectedPath.potentialEmployers.join(' · ')}
                    </p>
                    {selectedPath.internshipNote && (
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-2 leading-relaxed">
                        {selectedPath.internshipNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Multi-Path Comparison Matrix */}
          {comparedPaths.length >= 2 && (
            <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold">Side-by-Side Career Comparison</h2>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    Comparing {comparedPaths.length} selected paths across alignment, prep time, and skill gaps
                  </p>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={comparedPaths.map((c) => ({
                        role: c.title.split(' ').slice(0, 2).join(' '),
                        match: c.matchScore,
                        gaps: c.skillGaps.length * 10,
                      }))}
                    >
                      <XAxis dataKey="role" stroke={mutedHex} fontSize={12} tickLine={false} axisLine={{ stroke: borderHex }} />
                      <YAxis stroke={mutedHex} fontSize={11} domain={[0, 100]} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: theme === 'dark' ? '#151515' : '#FFFFFF',
                          borderColor: borderHex,
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="match" name="Match %" fill={accentHex} radius={[4, 4, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-7 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E7DDD4] dark:border-[#292929] text-xs text-[#82766E] dark:text-[#A0A0A0]">
                        <th className="py-2 pr-4">Role</th>
                        <th className="py-2 pr-4">Match</th>
                        <th className="py-2 pr-4">Demand</th>
                        <th className="py-2 pr-4">Timeline</th>
                        <th className="py-2">Salary Range</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7DDD4] dark:divide-[#292929]">
                      {comparedPaths.map((cp) => (
                        <tr key={cp.id}>
                          <td className="py-2.5 pr-4 font-medium">{cp.title}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                            {cp.matchScore}%
                          </td>
                          <td className="py-2.5 pr-4">{cp.demandLevel}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs">{cp.prepTimeline}</td>
                          <td className="py-2.5 font-mono text-xs">{cp.salaryRange}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}