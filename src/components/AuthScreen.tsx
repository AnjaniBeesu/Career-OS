import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, Mail, Moon, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

type AuthMode = 'login' | 'register' | 'forgot';

function formatGoogleAuthError(err: any): string {
  const code = err?.code || '';
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google sign-in popup. Allow popups for this site, open in a new tab, or use Email & Password below.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Google Sign-In in Firebase yet. Please use Email & Password below or authorize this domain in Firebase Auth.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled in Firebase Authentication yet. Please use Email & Password below.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Check your connection and try again.';
  }
  return err?.message || 'Google sign-in could not be completed. Try Email & Password below.';
}

export function AuthScreen() {
  const { signInWithGoogle, loginWithEmail, registerWithEmail } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        showToast({ title: 'Signed in to CareerOS', variant: 'success' });
      } else if (mode === 'register') {
        const verificationRequired = await registerWithEmail(name, email, password);
        if (verificationRequired) {
          setMode('login');
          setPassword('');
          showToast({ title: 'Verify your email', description: 'We sent a verification link to your inbox. Verify it before signing in.', variant: 'success' });
        } else {
          showToast({ title: 'Account created', description: 'Welcome to CareerOS.', variant: 'success' });
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'CareerOS' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not resend verification');
      showToast({ title: 'Check your inbox', description: data.message, variant: 'info' });
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Could not resend verification');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (resetStep === 'request') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not request password reset');
        setResetStep('verify');
        showToast({ title: 'Reset code ready', description: data.message, variant: 'info' });
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, code: resetCode, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Password reset failed');
        showToast({ title: 'Password updated', description: 'Sign in with your new password.', variant: 'success' });
        setMode('login');
        setResetStep('request');
      }
    } catch (err: any) {
      setError(err?.message || 'Password reset failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      await signInWithGoogle();
      showToast({ title: 'Signed in with Google', variant: 'success' });
    } catch (err: any) {
      setError(formatGoogleAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-[#FFFFFF]">
      {/* Left: Auth Form Panel */}
      <a href="#auth-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-black">Skip to sign-in form</a>
      <main id="auth-main" tabIndex={-1} className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-r border-[#E7DDD4] dark:border-[#292929]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] flex items-center justify-center font-display font-bold text-base">
              C
            </div>
            <span className="font-display font-bold text-lg tracking-tight whitespace-nowrap">
              CareerOS
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:opacity-80 transition-opacity"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#FFD600]" /> : <Moon className="w-4 h-4 text-[#5C3825]" />}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-10">
          <p className="text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-2">
            Your career. One operating system.
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mb-6 text-balance">
            {mode === 'login' && 'Sign in to your workspace'}
            {mode === 'register' && 'Create your CareerOS account'}
            {mode === 'forgot' && 'Reset your password'}
          </h1>

          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] mb-6">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white shadow-sm'
                    : 'text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white shadow-sm'
                    : 'text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white'
                }`}
              >
                Create account
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-sm space-y-2">
              <p role="alert" aria-live="assertive">{error}</p>
              {mode === 'login' && error.toLowerCase().includes('verify your email') && (
                <button type="button" onClick={handleResendVerification} disabled={submitting} className="text-xs font-medium underline text-[#5C3825] dark:text-[#FFD600] hover:opacity-80 disabled:opacity-50">
                  Resend verification email
                </button>
              )}
              {mode === 'login' && error.toLowerCase().includes('invalid email or password') && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="text-xs font-medium underline text-[#5C3825] dark:text-[#FFD600] hover:opacity-80"
                >
                  New to CareerOS? Create an account instead
                </button>
              )}
            </div>
          )}

          {mode === 'forgot' ? (
            <form onSubmit={handleForgotSubmit} aria-busy={submitting} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">Email address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#82766E] dark:text-[#A0A0A0]" />
                  <input
                    type="email"
                    id="forgot-email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                  />
                </div>
              </div>

              {resetStep === 'verify' && (
                <>
                  <div>
                    <label htmlFor="reset-code" className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">6-digit verification code</label>
                    <input
                      type="text"
                      id="reset-code"
                    required
                    autoComplete="one-time-code"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 rounded-lg font-mono bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">New password</label>
                    <input
                      type="password"
                      id="reset-new-password"
                    required
                    autoComplete="new-password"
                      minLength={12}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] font-medium text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {submitting ? 'Processing...' : resetStep === 'request' ? 'Send verification code' : 'Update password'}
              </button>

              <button
                type="button"
                onClick={() => { setMode('login'); setResetStep('request'); setError(''); }}
                className="w-full text-center text-xs text-[#82766E] dark:text-[#A0A0A0] hover:underline pt-1"
              >
                Back to sign in
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting || googleSubmitting}
                onClick={handleGoogle}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-sm font-medium transition-colors mb-5 disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
                  />
                </svg>
                {googleSubmitting ? 'Signing in with Google...' : 'Continue with Google'}
              </button>

              <div className="relative flex items-center justify-center mb-5">
                <div className="border-t border-[#E7DDD4] dark:border-[#292929] w-full" />
                <span className="px-3 text-xs text-[#82766E] dark:text-[#A0A0A0] bg-[#FFFFFF] dark:bg-[#0A0A0A] whitespace-nowrap">
                  or continue with email
                </span>
                <div className="border-t border-[#E7DDD4] dark:border-[#292929] w-full" />
              </div>

              <form onSubmit={handleEmailSubmit} aria-busy={submitting || googleSubmitting} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="register-name" className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">Full name</label>
                    <div className="relative">
                      <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#82766E] dark:text-[#A0A0A0]" />
                      <input
                        type="text"
                        id="register-name"
                    required
                    autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#82766E] dark:text-[#A0A0A0]" />
                    <input
                      type="email"
                      id="auth-email"
                    required
                    autoComplete="email"
                    inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@university.edu"
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="text-xs font-medium text-[#82766E] dark:text-[#A0A0A0]">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setMode('forgot'); setError(''); }}
                        className="text-xs text-[#5C3825] dark:text-[#FFD600] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#82766E] dark:text-[#A0A0A0]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="auth-password"
                    required
                    autoComplete="current-password"
                      minLength={mode === 'register' ? 12 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                      className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-[#F7F3EF] dark:bg-[#151515] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C3825] dark:focus:ring-[#FFD600]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#82766E] dark:text-[#A0A0A0]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] font-medium text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  <span>{submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
          Don&apos;t just find jobs. Become the candidate companies want to hire.
        </p>
      </main>

      {/* Right: Architectural Visual Showcase */}
      <aside aria-label="CareerOS overview" className="hidden lg:flex relative overflow-hidden bg-[#151515] items-end">
        <img
          src="/src/assets/images/careeros_auth_backdrop_1796206132985.jpg"
          alt="Minimalist career workspace desk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20" />
        <div className="relative z-10 p-12 max-w-xl text-white">
          <p className="text-xs font-mono tracking-wide text-[#FFD600] mb-3">
            Career Infrastructure
          </p>
          <h2 className="font-display text-3xl font-bold leading-tight mb-4 text-balance">
            Transform career confusion into structured clarity.
          </h2>
          <p className="text-sm text-white/80 leading-relaxed mb-8">
            Eight interconnected modules—from AI career discovery and dynamic roadmaps to live GitHub portfolio sync, hackathons, ATS optimization, and real job matching.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <p className="text-sm font-semibold text-white">01. Discover</p>
              <p className="text-xs text-white/70 mt-1">Aptitude &amp; skill-gap paths</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">02. Build</p>
              <p className="text-xs text-white/70 mt-1">GitHub sync &amp; AI advisor</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">03. Get Hired</p>
              <p className="text-xs text-white/70 mt-1">Live match &amp; interview prep</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}