import React, { lazy, Suspense, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
const AuthScreen = lazy(() => import('./components/AuthScreen.tsx').then((module) => ({ default: module.AuthScreen })));
const OnboardingWizard = lazy(() => import('./components/OnboardingWizard.tsx').then((module) => ({ default: module.OnboardingWizard })));
const PublicPortfolioView = lazy(() => import('./components/PublicPortfolioView.tsx').then((module) => ({ default: module.PublicPortfolioView })));
const WorkspaceShell = lazy(() => import('./components/WorkspaceShell.tsx').then((module) => ({ default: module.WorkspaceShell })));

function RouteLoading() {
  return <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#0A0A0A] text-sm text-[#82766E] dark:text-[#A0A0A0]" role="status" aria-live="polite">Loading CareerOS…</div>;
}

function CareerOSRouter() {
  const { user, profile, loading, refreshSession } = useAuth();
  const [publicSlug, setPublicSlug] = useState<string | null>(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#/portfolio/')) {
      return hash.replace('#/portfolio/', '').trim();
    }
    return null;
  });

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#/portfolio/')) {
        setPublicSlug(hash.replace('#/portfolio/', '').trim());
      } else {
        setPublicSlug(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (publicSlug) {
    return (
      <Suspense fallback={<RouteLoading />}><PublicPortfolioView
        slug={publicSlug}
        onBack={() => {
          window.location.hash = '';
          setPublicSlug(null);
        }}
      /></Suspense>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-[#FFFFFF] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] flex items-center justify-center font-display font-bold text-lg animate-pulse">
            C
          </div>
          <p className="text-xs font-mono text-[#82766E] dark:text-[#A0A0A0]">
            Initializing CareerOS...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Suspense fallback={<RouteLoading />}><AuthScreen /></Suspense>;
  }

  if (profile && !profile.onboardingCompleted) {
    return <Suspense fallback={<RouteLoading />}><OnboardingWizard onCompleted={refreshSession} /></Suspense>;
  }

  return <Suspense fallback={<RouteLoading />}><WorkspaceShell /></Suspense>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <CareerOSRouter />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
