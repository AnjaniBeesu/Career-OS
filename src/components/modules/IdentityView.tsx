import React, { useEffect, useState } from 'react';
import {
  Check,
  FileText,
  Globe,
  Link2,
  Loader2,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { IntegrationItem, ProfileData, ResumeItem } from '../../types/careeros.ts';

export function IdentityView({
  profile,
  userName,
  integrations,
  onOpenPortfolio,
  onDataChanged,
}: {
  profile: ProfileData;
  userName: string;
  integrations: IntegrationItem[];
  onOpenPortfolio: () => void;
  onDataChanged: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'resume' | 'linkedin' | 'profile'>('resume');
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [jdInput, setJdInput] = useState('');
  const [analyzingAts, setAnalyzingAts] = useState(false);
  const [savingResume, setSavingResume] = useState(false);

  const [linkedinData, setLinkedinData] = useState<any>(null);
  const [optimizingLi, setOptimizingLi] = useState(false);

  // Profile editor state
  const [editName, setEditName] = useState(userName);
  const [editUniversity, setEditUniversity] = useState(profile.university);
  const [editDegree, setEditDegree] = useState(profile.degree);
  const [editBranch, setEditBranch] = useState(profile.branch);
  const [editYear, setEditYear] = useState(profile.academicYear);
  const [editTargetRole, setEditTargetRole] = useState(profile.targetRole);
  const [editHeadline, setEditHeadline] = useState(profile.headline);
  const [editBio, setEditBio] = useState(profile.bio);
  const [editGoals, setEditGoals] = useState(profile.careerGoals);
  const [savingProfile, setSavingProfile] = useState(false);

  // Integrations handle input
  const [handles, setHandles] = useState<Record<string, string>>({});

  const loadResumes = async () => {
    try {
      const rows = await apiFetch<ResumeItem[]>('/api/resumes');
      setResumes(rows);
      if (rows.length && !selectedResumeId) setSelectedResumeId(rows[0].id);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadResumes();
  }, []);

  useEffect(() => {
    setEditName(userName);
    setEditUniversity(profile.university);
    setEditDegree(profile.degree);
    setEditBranch(profile.branch);
    setEditYear(profile.academicYear);
    setEditTargetRole(profile.targetRole);
    setEditHeadline(profile.headline);
    setEditBio(profile.bio);
    setEditGoals(profile.careerGoals);
  }, [profile, userName]);

  const activeResume = resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null;

  const updateLocalResume = (patch: Partial<ResumeItem>) => {
    if (!activeResume) return;
    setResumes((prev) => prev.map((r) => (r.id === activeResume.id ? { ...r, ...patch } : r)));
  };

  const handleSaveResume = async () => {
    if (!activeResume) return;
    setSavingResume(true);
    try {
      await apiFetch(\`/api/resumes/\${activeResume.id}\`, {
        method: 'PATCH',
        body: JSON.stringify(activeResume),
      });
      showToast({ title: 'Resume version saved', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingResume(false);
    }
  };

  const handleCreateResume = async () => {
    try {
      const created = await apiFetch<ResumeItem>('/api/resumes', {
        method: 'POST',
        body: JSON.stringify({
          title: \`Tailored Resume (\${new Date().toLocaleDateString()})\`,
          targetRole: profile.targetRole || 'Software Engineer',
          summary: profile.bio || '',
          skills: activeResume?.skills || [],
          education: activeResume?.education || [],
          projects: activeResume?.projects || [],
        }),
      });
      await loadResumes();
      setSelectedResumeId(created.id);
      showToast({ title: 'New resume version created', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not create resume', description: err.message, variant: 'error' });
    }
  };

  const handleDeleteResume = async (id: number) => {
    try {
      await apiFetch(\`/api/resumes/\${id}\`, { method: 'DELETE' });
      const remaining = resumes.filter((r) => r.id !== id);
      setResumes(remaining);
      if (selectedResumeId === id) {
        setSelectedResumeId(remaining[0]?.id || null);
      }
      await onDataChanged();
      showToast({ title: 'Resume version deleted', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Delete failed', description: err.message, variant: 'error' });
    }
  };

  const handleAtsAnalyze = async () => {
    if (!activeResume) return;
    setAnalyzingAts(true);
    try {
      await apiFetch(\`/api/resumes/\${activeResume.id}\`, {
        method: 'PATCH',
        body: JSON.stringify(activeResume),
      });
      const res = await apiFetch<{ resume: ResumeItem; analysis: any }>(
        \`/api/resumes/\${activeResume.id}/ats-analyze\`,
        {
          method: 'POST',
          body: JSON.stringify({ jobDescription: jdInput }),
        }
      );
      setResumes((prev) => prev.map((r) => (r.id === res.resume.id ? res.resume : r)));
      await onDataChanged();
      showToast({
        title: \`ATS Analysis Complete: \${res.resume.atsScore}/100\`,
        variant: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'ATS analysis failed', description: err.message, variant: 'error' });
    } finally {
      setAnalyzingAts(false);
    }
  };

  const handleOptimizeLinkedIn = async () => {
    setOptimizingLi(true);
    try {
      const data = await apiFetch('/api/identity/linkedin-bio', { method: 'POST' });
      setLinkedinData(data);
    } catch (err: any) {
      showToast({ title: 'Optimization failed', description: err.message, variant: 'error' });
    } finally {
      setOptimizingLi(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          university: editUniversity,
          degree: editDegree,
          branch: editBranch,
          academicYear: editYear,
          targetRole: editTargetRole,
          headline: editHeadline,
          bio: editBio,
          careerGoals: editGoals,
        }),
      });
      await onDataChanged();
      showToast({ title: 'Profile saved', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const connectProvider = async (provider: string) => {
    const username = handles[provider]?.trim();
    if (!username) return;
    try {
      if (provider === 'github') {
        await apiFetch('/api/integrations/github/sync', {
          method: 'POST',
          body: JSON.stringify({ username }),
        });
      } else {
        await apiFetch('/api/integrations/connect', {
          method: 'POST',
          body: JSON.stringify({ provider, username }),
        });
      }
      await onDataChanged();
      showToast({ title: \`\${provider} connected\`, variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Connection failed', description: err.message, variant: 'error' });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            06. Professional Identity
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            How do I present myself?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            Multi-version ATS resume builder, LinkedIn optimizer, public portfolio, and ecosystem links.
          </p>
        </div>

        <button
          onClick={onOpenPortfolio}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-xs font-medium whitespace-nowrap"
        >
          <Globe className="w-3.5 h-3.5" /> View Public Portfolio
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] w-fit">
        {[
          { id: 'resume', label: 'AI Resume & ATS' },
          { id: 'linkedin', label: 'LinkedIn & Bio Optimizer' },
          { id: 'profile', label: 'Profile & Integrations' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={\`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap \${
              tab === t.id
                ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white shadow-xs'
                : 'text-[#82766E] dark:text-[#A0A0A0]'
            }\`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'resume' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Resume Editor */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {resumes.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedResumeId(r.id)}
                    className={\`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap \${
                      activeResume?.id === r.id
                        ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                        : 'bg-[#FFFFFF] dark:bg-[#151515] border-[#E7DDD4] dark:border-[#292929]'
                    }\`}
                  >
                    {r.title}
                  </button>
                ))}
                <button
                  onClick={handleCreateResume}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-[#E7DDD4] dark:border-[#292929] text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> New Version
                </button>
              </div>

              {activeResume && (
                <div className="flex items-center gap-2">
                  {resumes.length > 1 && (
                    <button
                      onClick={() => handleDeleteResume(activeResume.id)}
                      aria-label="Delete resume version"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs text-[#82766E] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / PDF
                  </button>
                  <button
                    onClick={handleSaveResume}
                    disabled={savingResume}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" /> {savingResume ? 'Saving...' : 'Save'}
                  </button>
                </div>
              )}
            </div>

            {activeResume ? (
              <div className="p-6 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                      Version Name
                    </label>
                    <input
                      type="text"
                      value={activeResume.title}
                      onChange={(e) => updateLocalResume({ title: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                      Target Role
                    </label>
                    <input
                      type="text"
                      value={activeResume.targetRole}
                      onChange={(e) => updateLocalResume({ targetRole: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                    Professional Summary
                  </label>
                  <textarea
                    rows={3}
                    value={activeResume.summary}
                    onChange={(e) => updateLocalResume({ summary: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                    Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={activeResume.skills.join(', ')}
                    onChange={(e) =>
                      updateLocalResume({
                        skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                      Projects Highlighted ({activeResume.projects.length})
                    </label>
                    <button
                      onClick={() =>
                        updateLocalResume({
                          projects: [
                            ...activeResume.projects,
                            { title: 'New Project', tech: 'TypeScript, React', bullets: ['Built scalable system.'] },
                          ],
                        })
                      }
                      className="text-xs text-[#5C3825] dark:text-[#FFD600] hover:underline"
                    >
                      + Add Project Entry
                    </button>
                  </div>
                  <div className="space-y-3">
                    {activeResume.projects.map((pr, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] space-y-2"
                      >
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={pr.title}
                            onChange={(e) => {
                              const next = [...activeResume.projects];
                              next[idx] = { ...pr, title: e.target.value };
                              updateLocalResume({ projects: next });
                            }}
                            placeholder="Project Title"
                            className="flex-1 px-2.5 py-1.5 rounded bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs font-medium"
                          />
                          <input
                            type="text"
                            value={pr.tech}
                            onChange={(e) => {
                              const next = [...activeResume.projects];
                              next[idx] = { ...pr, tech: e.target.value };
                              updateLocalResume({ projects: next });
                            }}
                            placeholder="Tech stack"
                            className="flex-1 px-2.5 py-1.5 rounded bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs font-mono"
                          />
                          <button
                            onClick={() =>
                              updateLocalResume({
                                projects: activeResume.projects.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-[#82766E] hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={pr.bullets.join('\\n')}
                          onChange={(e) => {
                            const next = [...activeResume.projects];
                            next[idx] = { ...pr, bullets: e.target.value.split('\\n') };
                            updateLocalResume({ projects: next });
                          }}
                          placeholder="Bullet points (one per line)"
                          className="w-full px-2.5 py-1.5 rounded bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-xl border border-[#E7DDD4] dark:border-[#292929] text-center">
                <FileText className="w-7 h-7 mx-auto mb-2 text-[#5C3825] dark:text-[#FFD600]" />
                <button
                  onClick={handleCreateResume}
                  className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
                >
                  Create Your First Resume
                </button>
              </div>
            )}
          </div>

          {/* ATS Scoring & Job Description Analyzer */}
          <div className="lg:col-span-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold">ATS &amp; Job Match Scorer</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                  Paste a target job description for keyword &amp; impact feedback.
                </p>
              </div>
              {activeResume && (
                <span className="font-mono text-2xl font-bold tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                  {activeResume.atsScore}/100
                </span>
              )}
            </div>

            <textarea
              rows={4}
              value={jdInput}
              onChange={(e) => setJdInput(e.target.value)}
              placeholder="Optional: paste a target job description here to compare keywords..."
              className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
            />

            <button
              onClick={handleAtsAnalyze}
              disabled={analyzingAts || !activeResume}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold disabled:opacity-50"
            >
              {analyzingAts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{analyzingAts ? 'Scoring ATS Readiness...' : 'Run AI ATS Analysis'}</span>
            </button>

            {activeResume?.atsFeedback && (
              <div className="space-y-3 pt-2 text-xs">
                {activeResume.atsFeedback.strengths?.length > 0 && (
                  <div>
                    <p className="font-semibold mb-1">Strengths</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#82766E] dark:text-[#A0A0A0]">
                      {activeResume.atsFeedback.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeResume.atsFeedback.improvements?.length > 0 && (
                  <div>
                    <p className="font-semibold mb-1">Recommended Improvements</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#82766E] dark:text-[#A0A0A0]">
                      {activeResume.atsFeedback.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeResume.atsFeedback.missingKeywords?.length > 0 && (
                  <div>
                    <p className="font-semibold mb-1">Missing Keywords</p>
                    <p className="font-mono text-[#5C3825] dark:text-[#FFD600]">
                      {activeResume.atsFeedback.missingKeywords.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'linkedin' && (
        <div className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold">LinkedIn, Bio &amp; GitHub Presence Optimizer</h2>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Generates recruiter-optimized headlines, About copy, and GitHub profile README text from your real projects.
              </p>
            </div>
            <button
              onClick={handleOptimizeLinkedIn}
              disabled={optimizingLi}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
            >
              {optimizingLi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Generate Identity Copy</span>
            </button>
          </div>

          {linkedinData && (
            <div className="grid md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                    Headline Options
                  </h3>
                  <div className="space-y-2">
                    {(linkedinData.headlines || []).map((h: string, i: number) => (
                      <div key={i} className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm">
                        {h}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                    GitHub Profile Bio
                  </h3>
                  <pre className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs font-mono whitespace-pre-wrap">
                    {linkedinData.githubBio}
                  </pre>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                    LinkedIn About Section
                  </h3>
                  <div className="p-4 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm leading-relaxed whitespace-pre-wrap">
                    {linkedinData.linkedinAbout}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
                    Optimization Checklist
                  </h3>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-[#82766E] dark:text-[#A0A0A0]">
                    {(linkedinData.optimizationChecklist || []).map((c: string, i: number) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold">Edit Career Profile</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Full Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Target Role</label>
                <input
                  type="text"
                  value={editTargetRole}
                  onChange={(e) => setEditTargetRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">University</label>
                <input
                  type="text"
                  value={editUniversity}
                  onChange={(e) => setEditUniversity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Degree</label>
                <input
                  type="text"
                  value={editDegree}
                  onChange={(e) => setEditDegree(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Branch / Specialization</label>
                <input
                  type="text"
                  value={editBranch}
                  onChange={(e) => setEditBranch(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Academic Year</label>
                <input
                  type="text"
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Headline</label>
                <input
                  type="text"
                  value={editHeadline}
                  onChange={(e) => setEditHeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Bio</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">Career Goals</label>
              <textarea
                rows={2}
                value={editGoals}
                onChange={(e) => setEditGoals(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
            >
              {savingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>

          {/* External Ecosystem Integrations */}
          <div className="lg:col-span-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Connected Ecosystem</h2>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Transparently shows live API sync vs linked handles.
              </p>
            </div>
            <div className="space-y-3">
              {[
                { id: 'github', name: 'GitHub', placeholder: 'GitHub username', mode: 'Live REST API Sync' },
                { id: 'gitlab', name: 'GitLab', placeholder: 'GitLab handle', mode: 'Profile Link' },
                { id: 'kaggle', name: 'Kaggle', placeholder: 'Kaggle username', mode: 'Profile Link' },
                { id: 'huggingface', name: 'Hugging Face', placeholder: 'HF username', mode: 'Profile Link' },
                { id: 'linkedin', name: 'LinkedIn', placeholder: 'LinkedIn vanity slug', mode: 'Profile Link' },
              ].map((prov) => {
                const conn = integrations.find((i) => i.provider === prov.id);
                return (
                  <div
                    key={prov.id}
                    className="p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-[#5C3825] dark:text-[#FFD600]" />
                        {prov.name}
                      </span>
                      <span className="font-mono text-[#82766E] dark:text-[#A0A0A0]">
                        {conn ? \`Connected (@\${conn.username})\` : prov.mode}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={handles[prov.id] ?? conn?.username ?? ''}
                        onChange={(e) => setHandles({ ...handles, [prov.id]: e.target.value })}
                        placeholder={prov.placeholder}
                        className="flex-1 px-2.5 py-1.5 rounded bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => connectProvider(prov.id)}
                        className="px-3 py-1.5 rounded bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-medium"
                      >
                        {conn ? 'Sync' : 'Connect'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}