import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { JobApplicationItem } from '../../types/careeros.ts';

const STAGES: JobApplicationItem['stage'][] = [
  'Saved',
  'Preparing',
  'Applied',
  'Assessment',
  'Interview',
  'Selected',
  'Rejected',
];

export function JobsView({
  defaultRole,
  onDataChanged,
}: {
  defaultRole: string;
  onDataChanged: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'discover' | 'pipeline' | 'interview'>('discover');
  const [query, setQuery] = useState(defaultRole || 'software engineer');
  const [jobType, setJobType] = useState('All');
  const [workModeFilter, setWorkModeFilter] = useState('All');

  const [jobs, setJobs] = useState<any[]>([]);
  const [sourcesStatus, setSourcesStatus] = useState<{ source: string; status: string; count: number }[]>([]);
  const [launchers, setLaunchers] = useState<{ platform: string; url: string }[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const [applications, setApplications] = useState<JobApplicationItem[]>([]);
  const [matchResult, setMatchResult] = useState<{ job: any; analysis: any } | null>(null);
  const [analyzingKey, setAnalyzingKey] = useState<string | null>(null);

  // Interview Prep Simulator
  const [prepRole, setPrepRole] = useState(defaultRole || 'Software Engineer');
  const [prepCompany, setPrepCompany] = useState('');
  const [prepMode, setPrepMode] = useState<'technical' | 'behavioral'>('technical');
  const [questions, setQuestions] = useState<any[]>([]);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [evalResult, setEvalResult] = useState<any>(null);
  const [loadingPrep, setLoadingPrep] = useState(false);

  const loadApplications = async () => {
    try {
      const rows = await apiFetch<JobApplicationItem[]>('/api/jobs/applications');
      setApplications(rows);
    } catch {
      // ignore
    }
  };

  const discoverJobs = async (q = query, type = jobType) => {
    setLoadingJobs(true);
    try {
      const res = await apiFetch<{ jobs: any[]; sourcesStatus: any[]; launchers: any[] }>(
        `/api/jobs/discover?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`
      );
      setJobs(res.jobs || []);
      setSourcesStatus(res.sourcesStatus || []);
      setLaunchers(res.launchers || []);
    } catch (err: any) {
      showToast({ title: 'Failed to load live job feeds', description: err.message, variant: 'error' });
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    loadApplications();
    discoverJobs(query, jobType);
  }, []);

  const handleTrackJob = async (job: any) => {
    try {
      await apiFetch('/api/jobs/applications', {
        method: 'POST',
        body: JSON.stringify({ ...job, stage: 'Saved' }),
      });
      await loadApplications();
      await onDataChanged();
      showToast({ title: `Saved ${job.role} @ ${job.company}`, variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not save job', description: err.message, variant: 'error' });
    }
  };

  const handleDeepMatch = async (job: any, applicationId?: number) => {
    const key = job.externalId || String(applicationId);
    setAnalyzingKey(key);
    try {
      const analysis = await apiFetch('/api/jobs/match-analyze', {
        method: 'POST',
        body: JSON.stringify({
          applicationId,
          role: job.role,
          company: job.company,
          description: job.description,
          requiredSkills: job.requiredSkills,
        }),
      });
      setMatchResult({ job, analysis });
      if (applicationId) await loadApplications();
    } catch (err: any) {
      showToast({ title: 'AI Match failed', description: err.message, variant: 'error' });
    } finally {
      setAnalyzingKey(null);
    }
  };

  const handleUpdateStage = async (id: number, stage: JobApplicationItem['stage']) => {
    try {
      await apiFetch(`/api/jobs/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      await loadApplications();
      await onDataChanged();
    } catch (err: any) {
      showToast({ title: 'Stage update failed', description: err.message, variant: 'error' });
    }
  };

  const handleStartPrep = async () => {
    setLoadingPrep(true);
    setEvalResult(null);
    try {
      const qs = await apiFetch<any[]>('/api/jobs/interview-prep', {
        method: 'POST',
        body: JSON.stringify({ role: prepRole, company: prepCompany, mode: prepMode }),
      });
      setQuestions(qs || []);
      setActiveQuestionIdx(0);
      setUserAnswer('');
    } catch (err: any) {
      showToast({ title: 'Failed to start interview prep', description: err.message, variant: 'error' });
    } finally {
      setLoadingPrep(false);
    }
  };

  const handleEvaluateAnswer = async () => {
    const q = questions[activeQuestionIdx];
    if (!q || !userAnswer.trim()) return;
    setLoadingPrep(true);
    try {
      const res = await apiFetch('/api/jobs/interview-prep', {
        method: 'POST',
        body: JSON.stringify({
          role: prepRole,
          company: prepCompany,
          mode: prepMode,
          questionAsked: q.question,
          userAnswer,
        }),
      });
      setEvalResult(res);
    } catch (err: any) {
      showToast({ title: 'Evaluation failed', description: err.message, variant: 'error' });
    } finally {
      setLoadingPrep(false);
    }
  };

  const filteredJobs = useMemo(
    () => jobs.filter((job) => (
      workModeFilter === 'All' || job.workMode.toLowerCase().includes(workModeFilter.toLowerCase())
    )),
    [jobs, workModeFilter],
  );
  const savedExternalIds = useMemo(
    () => new Set(applications.map((application) => application.externalId)),
    [applications],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            07. Internships &amp; Jobs
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            How do I get selected?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            Live external job feeds, AI profile matching, application pipeline tracking, and mock interviews.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] w-fit">
          {[
            { id: 'discover', label: 'Discover Roles' },
            { id: 'pipeline', label: `Tracker (${applications.length})` },
            { id: 'interview', label: 'Interview Prep' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white shadow-xs'
                  : 'text-[#82766E] dark:text-[#A0A0A0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'discover' && (
        <div className="space-y-6">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#82766E]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && discoverJobs(query, jobType)}
                placeholder="Role, skill, or company..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
              />
            </div>
            <select
              value={jobType}
              onChange={(e) => {
                setJobType(e.target.value);
                discoverJobs(query, e.target.value);
              }}
              className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
            >
              <option value="All">All Types (Internships &amp; Full-Time)</option>
              <option value="Internship">Internships</option>
              <option value="Full-Time">Full-Time</option>
            </select>
            <select
              value={workModeFilter}
              onChange={(e) => setWorkModeFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
            >
              <option value="All">All Work Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
            <button
              onClick={() => discoverJobs(query, jobType)}
              disabled={loadingJobs}
              className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
            >
              {loadingJobs ? 'Fetching...' : 'Search Live Feeds'}
            </button>
          </div>

          {/* External API Connector Summary */}
          {sourcesStatus.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#82766E] dark:text-[#A0A0A0]">
              {sourcesStatus.map((s) => (
                <span key={s.source} className="font-mono">
                  {s.source}: {s.status === 'live' ? `${s.count} live listings` : 'temporarily unavailable'}
                </span>
              ))}
            </div>
          )}

          {/* Job Listings Grid */}
          {loadingJobs ? (
            <div className="grid md:grid-cols-2 gap-4 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
              ))}
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515]">
              <Briefcase className="w-7 h-7 mx-auto mb-2 text-[#5C3825] dark:text-[#FFD600]" />
              <p className="text-sm font-medium">No live API listings matched that filter</p>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                Broaden your search or explore LinkedIn, Wellfound, Internshala, and YC Jobs below.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredJobs.map((job) => {
                const alreadySaved = savedExternalIds.has(job.externalId);
                return (
                  <article
                    key={job.externalId}
                    className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                        <span>
                          {job.company} · {job.source} · {job.workMode}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                          ~{job.quickMatchScore}% match
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold">{job.role}</h3>
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                        {job.location} · {job.jobType} {job.salary !== 'Not disclosed' ? `· ${job.salary}` : ''}
                      </p>
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-2 line-clamp-2 leading-relaxed">
                        {job.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E7DDD4] dark:border-[#292929]">
                      <button
                        onClick={() => handleDeepMatch(job)}
                        disabled={analyzingKey === job.externalId}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline"
                      >
                        {analyzingKey === job.externalId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        AI Match Analysis
                      </button>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleTrackJob(job)}
                          disabled={alreadySaved}
                          className="text-xs font-medium px-2.5 py-1 rounded border border-[#E7DDD4] dark:border-[#292929] disabled:opacity-50"
                        >
                          {alreadySaved ? 'Tracked' : 'Track'}
                        </button>
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                        >
                          Apply <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* External Employment Ecosystems */}
          <section className="pt-4 space-y-3">
            <h2 className="font-display text-base font-semibold">
              Direct Ecosystem Discovery (LinkedIn, Indeed, Wellfound, Internshala, YC &amp; More)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {launchers.map((l) => (
                <a
                  key={l.platform}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3.5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] flex items-center justify-between text-xs font-medium transition-colors"
                >
                  <span>{l.platform}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#5C3825] dark:text-[#FFD600]" />
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'pipeline' && (
        <div className="space-y-4">
          {applications.length === 0 ? (
            <div className="p-10 text-center rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515]">
              <p className="text-sm text-[#82766E] dark:text-[#A0A0A0]">
                No tracked applications yet. Click &ldquo;Track&rdquo; on any discovered role to manage your pipeline.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E7DDD4] dark:border-[#292929] text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    <th className="py-3 px-4">Role &amp; Company</th>
                    <th className="py-3 px-4">Match</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7DDD4] dark:divide-[#292929]">
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td className="py-3.5 px-4">
                        <a
                          href={app.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium hover:underline inline-flex items-center gap-1"
                        >
                          {app.role} <ExternalLink className="w-3 h-3" />
                        </a>
                        <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                          {app.company} · {app.location} · {app.source}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                        {app.matchScore}%
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={app.stage}
                          onChange={(e) => handleUpdateStage(app.id, e.target.value as any)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#0A0A0A] text-xs"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleDeepMatch(app, app.id)}
                            className="text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline whitespace-nowrap"
                          >
                            AI Match
                          </button>
                          <button
                            onClick={() => {
                              setPrepRole(app.role);
                              setPrepCompany(app.company);
                              setTab('interview');
                            }}
                            className="text-xs hover:underline whitespace-nowrap"
                          >
                            Prep
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/jobs/applications/${app.id}`, { method: 'DELETE' });
                                await loadApplications();
                                await onDataChanged();
                                showToast({ title: 'Application removed', variant: 'success' });
                              } catch (err: any) {
                                showToast({ title: 'Remove failed', description: err.message, variant: 'error' });
                              }
                            }}
                            aria-label="Remove application"
                            className="text-[#82766E] hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'interview' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600]" />
              Mock Interview Simulator
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                  Target Role
                </label>
                <input
                  type="text"
                  value={prepRole}
                  onChange={(e) => setPrepRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#82766E] dark:text-[#A0A0A0] mb-1">
                  Company (optional)
                </label>
                <input
                  type="text"
                  value={prepCompany}
                  onChange={(e) => setPrepCompany(e.target.value)}
                  placeholder="e.g., Stripe, Google, Startup"
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['technical', 'behavioral'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setPrepMode(m)}
                    className={`py-2 rounded-lg border text-xs font-medium capitalize ${
                      prepMode === m
                        ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                        : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#E7DDD4] dark:border-[#292929]'
                    }`}
                  >
                    {m} Round
                  </button>
                ))}
              </div>
              <button
                onClick={handleStartPrep}
                disabled={loadingPrep}
                className="w-full py-2.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
              >
                {loadingPrep ? 'Preparing Questions...' : 'Generate Tailored Questions'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4">
            {questions.length === 0 ? (
              <p className="text-sm text-[#82766E] dark:text-[#A0A0A0]">
                Generate a tailored technical or behavioral interview round to practice and receive structured AI feedback.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs text-[#82766E] dark:text-[#A0A0A0]">
                  <span className="font-mono">
                    Question {activeQuestionIdx + 1} of {questions.length} · {questions[activeQuestionIdx]?.focusArea}
                  </span>
                  <div className="flex gap-2">
                    {questions.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setActiveQuestionIdx(idx);
                          setEvalResult(null);
                        }}
                        className={`w-6 h-6 rounded font-mono text-xs ${
                          idx === activeQuestionIdx
                            ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A]'
                            : 'bg-[#F7F3EF] dark:bg-[#0A0A0A]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <h3 className="font-display text-lg font-semibold">
                  {questions[activeQuestionIdx]?.question}
                </h3>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                  Interviewer Hint: {questions[activeQuestionIdx]?.interviewerHint}
                </p>

                <textarea
                  rows={5}
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type your structured answer here..."
                  className="w-full p-3.5 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />

                <button
                  onClick={handleEvaluateAnswer}
                  disabled={loadingPrep || !userAnswer.trim()}
                  className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold disabled:opacity-50"
                >
                  {loadingPrep ? 'Evaluating...' : 'Submit for AI Feedback'}
                </button>

                {evalResult && (
                  <div className="p-4 rounded-xl bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">Interviewer Evaluation</span>
                      <span className="font-mono text-base font-bold text-[#5C3825] dark:text-[#FFD600]">
                        {evalResult.score}/10
                      </span>
                    </div>
                    <div>
                      <p className="font-semibold mb-1">Strengths</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[#82766E] dark:text-[#A0A0A0]">
                        {(evalResult.strengths || []).map((s: string, i: number) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold mb-1">Improvements</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[#82766E] dark:text-[#A0A0A0]">
                        {(evalResult.improvements || []).map((s: string, i: number) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <p className="leading-relaxed">
                      <span className="font-semibold">Model Answer Outline: </span>
                      {evalResult.modelAnswerOutline}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* AI Job Match Deep Analysis Modal */}
      {matchResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setMatchResult(null)}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-[#82766E] dark:text-[#A0A0A0]">
                  {matchResult.job.company}
                </p>
                <h3 className="font-display text-lg font-bold">{matchResult.job.role}</h3>
              </div>
              <span className="font-mono text-2xl font-bold tabular-nums text-[#5C3825] dark:text-[#FFD600]">
                {matchResult.analysis.matchScore}%
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A]">
                <p className="font-semibold mb-1.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Possessed Skills
                </p>
                <p>{(matchResult.analysis.matchedSkills || []).join(', ') || 'See general profile'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A]">
                <p className="font-semibold mb-1.5">Missing Skills</p>
                <p className="text-amber-600 dark:text-[#FFD600]">
                  {(matchResult.analysis.missingSkills || []).join(', ') || 'None identified'}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold">Resume Tailoring Tips</p>
              <ul className="list-disc pl-4 space-y-1 text-[#82766E] dark:text-[#A0A0A0]">
                {(matchResult.analysis.resumeTips || []).map((t: string, i: number) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold">Preparation Checklist</p>
              <ul className="list-disc pl-4 space-y-1 text-[#82766E] dark:text-[#A0A0A0]">
                {(matchResult.analysis.prepActions || []).map((t: string, i: number) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <a
                href={matchResult.job.url}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs font-medium inline-flex items-center gap-1"
              >
                Open Original Listing <ExternalLink className="w-3 h-3" />
              </a>
              <button
                onClick={() => setMatchResult(null)}
                className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}