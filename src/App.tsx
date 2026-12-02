import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { OnboardingWizard } from './components/OnboardingWizard.tsx';
import { PublicPortfolioView } from './components/PublicPortfolioView.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';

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
      <PublicPortfolioView
        slug={publicSlug}
        onBack={() => {
          window.location.hash = '';
          setPublicSlug(null);
        }}
      />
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
    return <AuthScreen />;
  }

  if (profile && !profile.onboardingCompleted) {
    return <OnboardingWizard onCompleted={refreshSession} />;
  }

  return <WorkspaceShell />;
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
