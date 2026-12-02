import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Bot,
  Briefcase,
  Compass,
  FolderGit2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { DashboardPayload, ModuleKey } from '../types/careeros.ts';
import { CommandPalette } from './CommandPalette.tsx';
const PublicPortfolioView = lazy(() => import('./PublicPortfolioView.tsx').then((module) => ({ default: module.PublicPortfolioView })));
const AgentView = lazy(() => import('./modules/AgentView.tsx').then((module) => ({ default: module.AgentView })));
const BuildView = lazy(() => import('./modules/BuildView.tsx').then((module) => ({ default: module.BuildView })));
const DashboardView = lazy(() => import('./modules/DashboardView.tsx').then((module) => ({ default: module.DashboardView })));
const DiscoverView = lazy(() => import('./modules/DiscoverView.tsx').then((module) => ({ default: module.DiscoverView })));
const IdentityView = lazy(() => import('./modules/IdentityView.tsx').then((module) => ({ default: module.IdentityView })));
const JobsView = lazy(() => import('./modules/JobsView.tsx').then((module) => ({ default: module.JobsView })));
const LearnView = lazy(() => import('./modules/LearnView.tsx').then((module) => ({ default: module.LearnView })));
const OpportunitiesView = lazy(() => import('./modules/OpportunitiesView.tsx').then((module) => ({ default: module.OpportunitiesView })));
const RoadmapView = lazy(() => import('./modules/RoadmapView.tsx').then((module) => ({ default: module.RoadmapView })));

function ModuleLoading() {
  return <div className="min-h-48 flex items-center justify-center text-xs text-[#82766E] dark:text-[#A0A0A0]" role="status" aria-live="polite">Loading module…</div>;
}


const NAV_ITEMS: { key: ModuleKey; label: string; short: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', label: 'Command Center', short: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { key: 'discover', label: '01. Discover', short: 'Discover', icon: <Compass className="w-4 h-4" /> },
  { key: 'roadmap', label: '02. Roadmap', short: 'Roadmap', icon: <Map className="w-4 h-4" /> },
  { key: 'learn', label: '03. Learn & Upskill', short: 'Learn', icon: <GraduationCap className="w-4 h-4" /> },
  { key: 'build', label: '04. Build & Showcase', short: 'Build', icon: <FolderGit2 className="w-4 h-4" /> },
  { key: 'opportunities', label: '05. Opportunities', short: 'Opportunities', icon: <Trophy className="w-4 h-4" /> },
  { key: 'identity', label: '06. Identity', short: 'Identity', icon: <UserCheck className="w-4 h-4" /> },
  { key: 'jobs', label: '07. Internships & Jobs', short: 'Jobs', icon: <Briefcase className="w-4 h-4" /> },
  { key: 'agent', label: '08. Career AI Agent', short: 'AI Agent', icon: <Bot className="w-4 h-4" /> },
];

const prefetchModule = (key: ModuleKey) => {
  switch (key) {
    case 'discover': return import('./modules/DiscoverView.tsx');
    case 'roadmap': return import('./modules/RoadmapView.tsx');
    case 'learn': return import('./modules/LearnView.tsx');
    case 'build': return import('./modules/BuildView.tsx');
    case 'opportunities': return import('./modules/OpportunitiesView.tsx');
    case 'identity': return import('./modules/IdentityView.tsx');
    case 'jobs': return import('./modules/JobsView.tsx');
    case 'agent': return import('./modules/AgentView.tsx');
    default: return Promise.resolve();
  }
};

export function WorkspaceShell() {
  const { apiFetch, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [viewingPortfolio, setViewingPortfolio] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [dashError, setDashError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const payload = await apiFetch<DashboardPayload>('/api/dashboard');
      setDashboard(payload);
      setDashError('');
    } catch (err: any) {
      setDashError(err?.message || 'Could not load CareerOS data');
    } finally {
      setLoadingDash(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotifOpen(false);
        setAgentDrawerOpen(false);
        setCommandOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const markNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
      await loadDashboard();
    } catch {
      // ignore notification failure
    }
  };

  if (viewingPortfolio && dashboard?.profile?.portfolioSlug) {
    return (
      <Suspense fallback={<ModuleLoading />}><PublicPortfolioView
        slug={dashboard.profile.portfolioSlug}
        onBack={() => setViewingPortfolio(false)}
      /></Suspense>
    );
  }

  const unreadCount = dashboard?.notifications?.filter((n) => !n.read).length || 0;
  const activeNav = NAV_ITEMS.find((n) => n.key === activeModule) || NAV_ITEMS[0];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full justify-between p-3">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-7 h-7 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] flex items-center justify-center font-display font-bold text-sm shrink-0">
              C
            </div>
            {(!sidebarCollapsed || isMobile) && (
              <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
                CareerOS
              </span>
            )}
          </div>
          {!isMobile ? (
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          ) : (
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="p-1.5 text-[#82766E]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                onMouseEnter={() => { void prefetchModule(item.key); }}
                onFocus={() => { void prefetchModule(item.key); }}
                onClick={() => {
                  setActiveModule(item.key);
                  if (isMobile) setMobileMenuOpen(false);
                }}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A]'
                    : 'text-[#82766E] dark:text-[#A0A0A0] hover:bg-[#FFFFFF] dark:hover:bg-[#0A0A0A] hover:text-[#211A16] dark:hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom User & Readiness */}
      <div className="pt-4 border-t border-[#E7DDD4] dark:border-[#292929] space-y-2">
        {dashboard && (!sidebarCollapsed || isMobile) && (
          <div className="px-2 py-1.5 flex items-center gap-2.5">
            <img
              src={
                dashboard.user.avatarUrl ||
                '/src/assets/images/careeros_default_avatar_1796206135338.jpg'
              }
              alt={dashboard.user.name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-[#E7DDD4] dark:border-[#292929] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{dashboard.user.name}</p>
              <p className="text-[11px] font-mono text-[#82766E] dark:text-[#A0A0A0] truncate">
                {dashboard.profile.readinessScore}% Ready
              </p>
            </div>
          </div>
        )}
        <button
          onClick={logout}
          title="Sign out"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-[#82766E] dark:text-[#A0A0A0] hover:text-rose-500 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-[#FFFFFF]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-black">Skip to main content</a>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden md:flex flex-col shrink-0 border-r border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/60"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="w-64 h-full bg-[#F7F3EF] dark:bg-[#151515] border-r border-[#E7DDD4] dark:border-[#292929]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="h-14 px-4 sm:px-6 border-b border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929]"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="text-[#82766E] dark:text-[#A0A0A0]">CareerOS</span>
              <span className="text-[#82766E] dark:text-[#A0A0A0]">/</span>
              <span className="font-medium truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCommandOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-xs text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]">
                ⌘K
              </kbd>
            </button>

            <button
              onClick={() => setAgentDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Career AI</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                aria-controls="notifications-panel"
                className="relative p-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515]"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] font-mono text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div id="notifications-panel" role="region" aria-label="Notifications" className="absolute right-0 mt-2 w-80 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] shadow-xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markNotificationsRead}
                        className="text-xs text-[#5C3825] dark:text-[#FFD600] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#E7DDD4] dark:divide-[#292929]">
                    {(dashboard?.notifications || []).length === 0 ? (
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] py-3">
                        No notifications yet.
                      </p>
                    ) : (
                      dashboard!.notifications.map((n) => (
                        <div key={n.id} className={`py-2.5 text-xs ${n.read ? 'opacity-65' : ''}`}>
                          <p className="font-medium">{n.title}</p>
                          <p className="text-[#82766E] dark:text-[#A0A0A0] mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              aria-label="Toggle dark or light theme"
              className="p-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515]"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FFD600]" />
              ) : (
                <Moon className="w-4 h-4 text-[#5C3825]" />
              )}
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main id="main-content" tabIndex={-1} aria-label={activeNav.label} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {loadingDash ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-36 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-20 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-[#F7F3EF] dark:bg-[#151515]" />
            </div>
          ) : dashError || !dashboard ? (
            <div role="alert" className="p-8 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] text-center space-y-3">
              <p className="text-sm font-medium">{dashError || 'Workspace unavailable'}</p>
              <button
                onClick={loadDashboard}
                className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : (
            <Suspense fallback={<ModuleLoading />}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeModule === 'dashboard' && (
                  <DashboardView
                    data={dashboard}
                    onRefresh={loadDashboard}
                    onNavigate={setActiveModule}
                    onOpenAgent={() => setAgentDrawerOpen(true)}
                  />
                )}
                {activeModule === 'discover' && <DiscoverView onDataChanged={loadDashboard} />}
                {activeModule === 'roadmap' && <RoadmapView onDataChanged={loadDashboard} />}
                {activeModule === 'learn' && (
                  <LearnView
                    streak={dashboard.profile.learningStreak}
                    onDataChanged={loadDashboard}
                  />
                )}
                {activeModule === 'build' && (
                  <BuildView
                    portfolioSlug={dashboard.profile.portfolioSlug}
                    onOpenPortfolio={() => setViewingPortfolio(true)}
                    onDataChanged={loadDashboard}
                  />
                )}
                {activeModule === 'opportunities' && (
                  <OpportunitiesView onDataChanged={loadDashboard} />
                )}
                {activeModule === 'identity' && (
                  <IdentityView
                    profile={dashboard.profile}
                    userName={dashboard.user.name}
                    integrations={dashboard.integrations}
                    onOpenPortfolio={() => setViewingPortfolio(true)}
                    onDataChanged={loadDashboard}
                  />
                )}
                {activeModule === 'jobs' && (
                  <JobsView
                    defaultRole={dashboard.profile.targetRole}
                    onDataChanged={loadDashboard}
                  />
                )}
                {activeModule === 'agent' && <AgentView onDataChanged={loadDashboard} />}
              </motion.div>
            </AnimatePresence>
            </Suspense>
          )}
        </main>
      </div>

      {/* Global Command Palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={setActiveModule}
      />

      {/* Persistent Contextual Career AI Slide-Over Drawer */}
      {agentDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          onClick={() => setAgentDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="CareerOS AI assistant"
            className="w-full max-w-lg h-full bg-[#FFFFFF] dark:bg-[#151515] border-l border-[#E7DDD4] dark:border-[#292929] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AgentView
              compact
              onDataChanged={loadDashboard}
              onCloseDrawer={() => setAgentDrawerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}