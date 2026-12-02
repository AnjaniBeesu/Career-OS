import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { ProjectItem } from '../../types/careeros.ts';

export function BuildView({
  portfolioSlug,
  onOpenPortfolio,
  onDataChanged,
}: {
  portfolioSlug: string | null;
  onOpenPortfolio: () => void;
  onDataChanged: () => Promise<void>;
}) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [githubUsername, setGithubUsername] = useState('');
  const [syncingGh, setSyncingGh] = useState(false);

  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [activeReview, setActiveReview] = useState<{ projectId: number; data: any } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Full-Stack');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');

  const loadProjects = async () => {
    setLoading(true);
    try {
      const rows = await apiFetch<ProjectItem[]>('/api/projects');
      setProjects(rows);
    } catch (err: any) {
      showToast({ title: 'Failed to load projects', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          description,
          techStack: techStack.split(',').map((s) => s.trim()).filter(Boolean),
          repoUrl,
          liveUrl,
          status: 'in_progress',
        }),
      });
      setTitle('');
      setDescription('');
      setTechStack('');
      setRepoUrl('');
      setLiveUrl('');
      setShowCreate(false);
      await loadProjects();
      await onDataChanged();
      showToast({ title: 'Project created & skills synced', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Could not create project', description: err.message, variant: 'error' });
    }
  };

  const handleGitHubSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUsername.trim()) {
      showToast({ title: 'Enter a GitHub username to sync', variant: 'info' });
      return;
    }
    setSyncingGh(true);
    try {
      const res = await apiFetch<{ reposCount: number; importedCount: number }>(
        '/api/integrations/github/sync',
        {
          method: 'POST',
          body: JSON.stringify({ username: githubUsername.trim() }),
        }
      );
      await loadProjects();
      await onDataChanged();
      showToast({
        title: 'GitHub repositories synced',
        description: `Found ${res.reposCount} repos, imported ${res.importedCount} new projects & extracted languages.`,
        variant: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'GitHub sync failed', description: err.message, variant: 'error' });
    } finally {
      setSyncingGh(false);
    }
  };

  const handleAiSuggest = async () => {
    setLoadingSuggest(true);
    try {
      const res = await apiFetch<{ suggestions: any[] }>('/api/projects/ai-suggest', { method: 'POST' });
      setSuggestions(res.suggestions || []);
    } catch (err: any) {
      showToast({ title: 'AI Advisor error', description: err.message, variant: 'error' });
    } finally {
      setLoadingSuggest(false);
    }
  };

  const handleAiReview = async (id: number) => {
    setReviewingId(id);
    try {
      const review = await apiFetch(`/api/projects/${id}/ai-review`, { method: 'POST' });
      setActiveReview({ projectId: id, data: review });
      await loadProjects();
      showToast({ title: 'AI Project Advisor review ready', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Review failed', description: err.message, variant: 'error' });
    } finally {
      setReviewingId(null);
    }
  };

  const toggleFeatured = async (p: ProjectItem) => {
    try {
      await apiFetch(`/api/projects/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ featuredInPortfolio: !p.featuredInPortfolio }),
      });
      await loadProjects();
      showToast({
        title: !p.featuredInPortfolio ? 'Featured on public portfolio' : 'Hidden from public portfolio',
        variant: 'success',
      });
    } catch (err: any) {
      showToast({ title: 'Update failed', description: err.message, variant: 'error' });
    }
  };

  const updateStatus = async (p: ProjectItem, status: ProjectItem['status']) => {
    try {
      await apiFetch(`/api/projects/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadProjects();
      await onDataChanged();
    } catch (err: any) {
      showToast({ title: 'Status update failed', description: err.message, variant: 'error' });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            04. Build &amp; Showcase
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            What can I create?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            Sync real GitHub repositories, get AI Project Advisor reviews, and curate your public portfolio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {portfolioSlug && (
            <button
              onClick={onOpenPortfolio}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-xs font-medium hover:border-[#5C3825] dark:hover:border-[#FFD600] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" /> Public Portfolio
            </button>
          )}
          <button
            onClick={handleAiSuggest}
            disabled={loadingSuggest}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-xs font-medium hover:border-[#5C3825] dark:hover:border-[#FFD600] whitespace-nowrap"
          >
            {loadingSuggest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>AI Project Ideas</span>
          </button>
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Project
          </button>
        </div>
      </div>

      {/* GitHub Live Repository Sync + Connected Platforms */}
      <section className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600]" />
            Import Real GitHub Repositories
          </h2>
          <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-0.5">
            Fetches live repos, stars, and programming languages directly from GitHub&apos;s REST API.
          </p>
        </div>
        <form onSubmit={handleGitHubSync} className="flex items-center gap-2">
          <input
            type="text"
            value={githubUsername}
            onChange={(e) => setGithubUsername(e.target.value)}
            placeholder="GitHub username (e.g. torvalds)"
            className="px-3.5 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs w-56"
          />
          <button
            type="submit"
            disabled={syncingGh}
            className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap disabled:opacity-50"
          >
            {syncingGh ? 'Syncing...' : 'Sync GitHub'}
          </button>
        </form>
      </section>

      {/* Create Project Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="p-6 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] space-y-4"
        >
          <h2 className="font-display text-base font-semibold">Create Portfolio Project</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title"
              className="px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category (e.g., AI/ML, Full-Stack, Systems)"
              className="px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <input
              type="text"
              value={techStack}
              onChange={(e) => setTechStack(e.target.value)}
              placeholder="Tech stack (comma-separated: React, PostgreSQL, Python)"
              className="sm:col-span-2 px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Problem solved, architecture, and measurable outcomes..."
              className="sm:col-span-2 px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="GitHub / GitLab / Kaggle / Hugging Face URL"
              className="px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
            <input
              type="url"
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              placeholder="Live demo / Figma / CodePen URL"
              className="px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3.5 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
            >
              Save Project
            </button>
          </div>
        </form>
      )}

      {/* AI Suggested Projects */}
      {suggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold">AI Project Advisor Recommendations</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {suggestions.map((sug, i) => (
              <div
                key={i}
                className="p-5 rounded-xl border border-[#5C3825]/40 dark:border-[#FFD600]/40 bg-[#F7F3EF] dark:bg-[#151515] flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
                    {sug.category}
                  </p>
                  <h3 className="font-display text-base font-semibold">{sug.title}</h3>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1.5 leading-relaxed">
                    {sug.description}
                  </p>
                  <p className="text-xs font-mono mt-3">
                    {(sug.techStack || []).join(' · ')}
                  </p>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await apiFetch('/api/projects', {
                        method: 'POST',
                        body: JSON.stringify({
                          title: sug.title,
                          category: sug.category,
                          description: sug.description,
                          techStack: sug.techStack,
                          linkedSkills: sug.linkedSkills,
                          milestones: (sug.milestones || []).map((m: string) => ({ title: m, done: false })),
                          status: 'planned',
                        }),
                      });
                      await loadProjects();
                      await onDataChanged();
                      showToast({ title: 'Added project to workspace', variant: 'success' });
                    } catch (err: any) {
                      showToast({ title: 'Could not add project', description: err.message, variant: 'error' });
                    }
                  }}
                  className="mt-4 w-full py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
                >
                  Start Building This
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Projects Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515]">
          <FolderGit2 className="w-8 h-8 mx-auto text-[#5C3825] dark:text-[#FFD600] mb-3" />
          <h2 className="font-display text-lg font-semibold mb-1">Your project workspace is empty</h2>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mb-4">
            Import your GitHub repositories above, or ask the AI Project Advisor for portfolio ideas.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {projects.map((p) => (
            <article
              key={p.id}
              className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] mb-2">
                  <span>
                    {p.category} · {p.platform}
                  </span>
                  <div className="flex items-center gap-3">
                    {p.stars > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Star className="w-3.5 h-3.5 text-[#FFD600]" /> {p.stars}
                      </span>
                    )}
                    <select
                      value={p.status}
                      onChange={(e) => updateStatus(p, e.target.value as any)}
                      className="px-2 py-0.5 rounded border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#0A0A0A] text-xs"
                    >
                      <option value="planned">Planned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/projects/${p.id}`, { method: 'DELETE' });
                          await loadProjects();
                          await onDataChanged();
                          showToast({ title: 'Project removed', variant: 'success' });
                        } catch (err: any) {
                          showToast({ title: 'Delete failed', description: err.message, variant: 'error' });
                        }
                      }}
                      aria-label="Delete project"
                      className="hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="font-display text-lg font-semibold">{p.title}</h3>
                <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1 leading-relaxed">
                  {p.description || 'No description provided yet.'}
                </p>
                {p.techStack.length > 0 && (
                  <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mt-3">
                    {p.techStack.join(' · ')}
                  </p>
                )}

                {p.aiReview && (
                  <div className="mt-3 p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    <span className="font-semibold text-[#211A16] dark:text-white">Advisor Note: </span>
                    {p.aiReview}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7DDD4] dark:border-[#292929]">
                <div className="flex items-center gap-3 text-xs font-medium">
                  {p.repoUrl && (
                    <a
                      href={p.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <GitBranch className="w-3.5 h-3.5" /> Repo
                    </a>
                  )}
                  {p.liveUrl && (
                    <a
                      href={p.liveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Live
                    </a>
                  )}
                  <button
                    onClick={() => toggleFeatured(p)}
                    className={`text-xs ${
                      p.featuredInPortfolio
                        ? 'text-[#5C3825] dark:text-[#FFD600]'
                        : 'text-[#82766E] dark:text-[#A0A0A0]'
                    }`}
                  >
                    {p.featuredInPortfolio ? 'Featured in Portfolio' : 'Hidden from Portfolio'}
                  </button>
                </div>

                <button
                  onClick={() => handleAiReview(p.id)}
                  disabled={reviewingId === p.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-xs font-medium whitespace-nowrap"
                >
                  {reviewingId === p.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#5C3825] dark:text-[#FFD600]" />
                  )}
                  <span>AI Review &amp; README</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* AI Review Drawer / Modal */}
      {activeReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setActiveReview(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] overflow-y-auto rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">AI Project Advisor Report</h3>
              <span className="font-mono text-sm font-bold text-[#5C3825] dark:text-[#FFD600]">
                Recruiter Appeal: {activeReview.data.recruiterAppealScore}/100
              </span>
            </div>
            <p className="text-sm leading-relaxed">{activeReview.data.summaryFeedback}</p>
            <div>
              <h4 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                Recommended Improvements
              </h4>
              <ul className="list-disc pl-5 text-sm space-y-1">
                {(activeReview.data.improvements || []).map((imp: string, i: number) => (
                  <li key={i}>{imp}</li>
                ))}
              </ul>
            </div>
            {activeReview.data.documentationMarkdown && (
              <div>
                <h4 className="text-xs font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                  Generated README.md Documentation
                </h4>
                <pre className="p-3 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                  {activeReview.data.documentationMarkdown}
                </pre>
              </div>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => setActiveReview(null)}
                className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}