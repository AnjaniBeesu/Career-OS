import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Calendar,
  ExternalLink,
  Loader2,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import type { SavedOpportunityItem } from '../../types/careeros.ts';

const CATEGORIES = [
  'All',
  'Hackathons',
  'Open-Source Programs',
  'Coding Competitions',
  'Fellowships',
  'Scholarships',
  'Research Opportunities',
  'Technical Events',
];

export function OpportunitiesView({ onDataChanged }: { onDataChanged: () => Promise<void> }) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [liveItems, setLiveItems] = useState<any[]>([]);
  const [launchers, setLaunchers] = useState<any[]>([]);
  const [saved, setSaved] = useState<SavedOpportunityItem[]>([]);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSaved = async () => {
    try {
      const rows = await apiFetch<SavedOpportunityItem[]>('/api/opportunities/saved');
      setSaved(rows);
    } catch {
      // ignore
    }
  };

  const discover = async (cat = category, q = query) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: any[]; launchers: any[] }>(
        `/api/opportunities/discover?category=${encodeURIComponent(cat)}&q=${encodeURIComponent(q)}`
      );
      setLiveItems(res.items || []);
      setLaunchers(res.launchers || []);
    } catch (err: any) {
      showToast({ title: 'Discovery error', description: err.message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSaved();
    discover('All', '');
  }, []);

  const handleBookmark = async (opp: any) => {
    try {
      await apiFetch('/api/opportunities/saved', {
        method: 'POST',
        body: JSON.stringify(opp),
      });
      await loadSaved();
      await onDataChanged();
      showToast({ title: 'Opportunity bookmarked', variant: 'success' });
    } catch (err: any) {
      showToast({ title: 'Bookmark failed', description: err.message, variant: 'error' });
    }
  };

  const handleUpdateSaved = async (id: number, patch: Partial<SavedOpportunityItem>) => {
    try {
      await apiFetch(`/api/opportunities/saved/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadSaved();
    } catch (err: any) {
      showToast({ title: 'Could not update saved opportunity', description: err.message, variant: 'error' });
    }
  };

  const filteredItems = liveItems.filter((item) => {
    if (remoteOnly && !item.isRemote) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600] mb-1">
            05. Opportunities Ecosystem
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Where can I participate?
          </h1>
          <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mt-1">
            Live GitHub open-source issues, search-grounded hackathons &amp; fellowships, and verified ecosystem directories.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#82766E]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && discover(category, query)}
              placeholder="Search Python, AI, MLH, GSoC..."
              className="pl-8 pr-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-xs w-56"
            />
          </div>
          <button
            onClick={() => discover(category, query)}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
          >
            {loading ? 'Searching...' : 'Discover'}
          </button>
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setCategory(cat);
                discover(cat, query);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                  : 'bg-[#FFFFFF] dark:bg-[#151515] border-[#E7DDD4] dark:border-[#292929] text-[#82766E] dark:text-[#A0A0A0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] cursor-pointer">
          <input
            type="checkbox"
            checked={remoteOnly}
            onChange={(e) => setRemoteOnly(e.target.checked)}
            className="accent-[#5C3825] dark:accent-[#FFD600]"
          />
          Remote only
        </label>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Live Aggregated Feed */}
        <div className="lg:col-span-8 space-y-4">
          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] text-center">
              <Trophy className="w-7 h-7 mx-auto text-[#5C3825] dark:text-[#FFD600] mb-2" />
              <p className="text-sm font-medium">No matching live opportunities loaded right now</p>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                Try another keyword or browse verified external platforms directly below.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <article
                  key={item.externalId}
                  className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    <span>
                      {item.platform} · {item.category} · {item.location} · {item.difficulty}
                    </span>
                    <span className="font-mono">
                      Deadline: {item.deadline || 'See page'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold">{item.title}</h3>
                  {item.description && (
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7DDD4] dark:border-[#292929]">
                    <span className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
                      {(item.requiredSkills || []).join(' · ') || 'Open eligibility'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleBookmark(item)}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:text-[#5C3825] dark:hover:text-[#FFD600]"
                      >
                        <Bookmark className="w-3.5 h-3.5" /> Save
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C3825] dark:text-[#FFD600] hover:underline"
                      >
                        Apply on {item.platform} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Direct Verified Platform Directories */}
          <section className="pt-4 space-y-3">
            <h2 className="font-display text-base font-semibold">
              Verified External Opportunity Directories
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {launchers.map((l) => (
                <a
                  key={l.platform}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-4 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] flex items-center justify-between transition-colors"
                >
                  <div>
                    <p className="text-sm font-semibold">{l.platform}</p>
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">{l.note}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600] shrink-0" />
                </a>
              ))}
            </div>
          </section>
        </div>

        {/* Saved Opportunities & Deadline Tracker */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">
              Saved &amp; Reminders ({saved.length})
            </h2>
          </div>

          {saved.length === 0 ? (
            <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
              Save any hackathon, fellowship, or open-source issue to track deadlines and application status.
            </p>
          ) : (
            <div className="space-y-3">
              {saved.map((opp) => (
                <div
                  key={opp.id}
                  className="p-3.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={opp.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium hover:underline"
                    >
                      {opp.title}
                    </a>
                    <button
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/opportunities/saved/${opp.id}`, { method: 'DELETE' });
                          await loadSaved();
                          await onDataChanged();
                          showToast({ title: 'Removed saved opportunity', variant: 'success' });
                        } catch (err: any) {
                          showToast({ title: 'Remove failed', description: err.message, variant: 'error' });
                        }
                      }}
                      aria-label="Remove saved opportunity"
                      className="text-[#82766E] hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                    {opp.platform} · {opp.deadline || 'Rolling'}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <select
                      value={opp.status}
                      onChange={(e) => handleUpdateSaved(opp.id, { status: e.target.value })}
                      className="flex-1 px-2 py-1 rounded border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-xs"
                    >
                      <option value="saved">Saved</option>
                      <option value="applying">Preparing</option>
                      <option value="applied">Applied</option>
                      <option value="accepted">Selected</option>
                    </select>
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#82766E]" />
                      <input
                        type="date"
                        value={opp.reminderDate}
                        onChange={(e) => handleUpdateSaved(opp.id, { reminderDate: e.target.value })}
                        className="px-1.5 py-1 rounded border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}