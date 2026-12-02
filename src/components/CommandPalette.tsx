import React, { useEffect, useState } from 'react';
import {
  Bot,
  Briefcase,
  Compass,
  FolderGit2,
  GraduationCap,
  LayoutDashboard,
  Map,
  Moon,
  Search,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { ModuleKey } from '../types/careeros.ts';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (module: ModuleKey) => void;
}

const MODULES: { key: ModuleKey; label: string; desc: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', label: 'Command Center', desc: 'Overview, readiness, and today priorities', icon: <LayoutDashboard className="w-4 h-4" /> },
  { key: 'discover', label: '01. Discover', desc: 'AI career paths, aptitude & role comparison', icon: <Compass className="w-4 h-4" /> },
  { key: 'roadmap', label: '02. Roadmap', desc: 'Dynamic milestones & daily action plan', icon: <Map className="w-4 h-4" /> },
  { key: 'learn', label: '03. Learn & Upskill', desc: 'Skill gaps, Microsoft Learn & external courses', icon: <GraduationCap className="w-4 h-4" /> },
  { key: 'build', label: '04. Build & Showcase', desc: 'Projects, GitHub sync & AI project advisor', icon: <FolderGit2 className="w-4 h-4" /> },
  { key: 'opportunities', label: '05. Opportunities', desc: 'Hackathons, open-source & competitions', icon: <Trophy className="w-4 h-4" /> },
  { key: 'identity', label: '06. Professional Identity', desc: 'AI resume builder, ATS scorer & LinkedIn bio', icon: <UserCheck className="w-4 h-4" /> },
  { key: 'jobs', label: '07. Internships & Jobs', desc: 'Live jobs, AI match engine & interview prep', icon: <Briefcase className="w-4 h-4" /> },
  { key: 'agent', label: '08. AI Career Agent', desc: 'Persistent strategist connected to all modules', icon: <Bot className="w-4 h-4" /> },
];

export function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const { apiFetch } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<
    { type: string; title: string; subtitle: string; module: ModuleKey }[]
  >([]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      if (!query.trim()) {
        setResults([]);
        return;
      }
      try {
        const data = await apiFetch<{ results: any[] }>(
          `/api/search?q=${encodeURIComponent(query.trim())}`
        );
        setResults(data.results || []);
      } catch {
        setResults([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open, apiFetch]);

  if (!open) return null;

  const filteredModules = MODULES.filter(
    (m) =>
      !query.trim() ||
      `${m.label} ${m.desc}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-palette-title"
        tabIndex={-1}
        className="w-full max-w-xl rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          );
          if (!focusable.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E7DDD4] dark:border-[#292929]">
          <h2 id="command-palette-title" className="sr-only">Search CareerOS</h2>
          <Search className="w-4 h-4 text-[#82766E] dark:text-[#A0A0A0]" />
          <input
            autoFocus
            aria-label="Search CareerOS"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules, skills, projects, milestones, jobs..."
            className="flex-1 bg-transparent text-sm focus:outline-none text-[#211A16] dark:text-white"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {results.length > 0 && (
            <div>
              <p className="px-3 py-1 text-xs font-medium text-[#82766E] dark:text-[#A0A0A0]">
                Workspace Matches
              </p>
              {results.map((r, i) => (
                <button
                  key={`${r.type}_${i}`}
                  onClick={() => {
                    onNavigate(r.module);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left hover:bg-[#F7F3EF] dark:hover:bg-[#0A0A0A] transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">{r.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
                    {r.type}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div role="group" aria-label="Navigation">
            <p className="px-3 py-1 text-xs font-medium text-[#82766E] dark:text-[#A0A0A0]">
              Navigation
            </p>
            {filteredModules.map((m) => (
              <button
                key={m.key}
                onClick={() => {
                  onNavigate(m.key);
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-[#F7F3EF] dark:hover:bg-[#0A0A0A] transition-colors"
              >
                <span className="text-[#5C3825] dark:text-[#FFD600]">{m.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{m.label}</p>
                  <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] truncate">{m.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-[#E7DDD4] dark:border-[#292929]">
            <button
              onClick={() => {
                toggleTheme();
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-[#F7F3EF] dark:hover:bg-[#0A0A0A] text-sm"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FFD600]" />
              ) : (
                <Moon className="w-4 h-4 text-[#5C3825]" />
              )}
              <span>Switch to {theme === 'dark' ? 'Light (Chocolate & White)' : 'Dark (Obsidian & Yellow)'} Theme</span>
            </button>
            <button
              onClick={() => {
                onNavigate('agent');
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-[#F7F3EF] dark:hover:bg-[#0A0A0A] text-sm"
            >
              <Sparkles className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600]" />
              <span>Ask CareerOS AI Strategist</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
