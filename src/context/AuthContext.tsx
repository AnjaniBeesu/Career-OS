import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { ProfileData, UserInfo } from '../types/careeros.ts';

interface AuthContextValue {
  user: UserInfo | null;
  profile: ProfileData | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  // Store tokens strictly in React memory (never localStorage/sessionStorage)
  const memoryTokenRef = useRef<string | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const explicitAuthInFlightRef = useRef(false);

  const getActiveToken = useCallback(async (): Promise<string | null> => {
    if (firebaseUserRef.current) {
      try {
        return await firebaseUserRef.current.getIdToken();
      } catch {
        return memoryTokenRef.current;
      }
    }
    return memoryTokenRef.current;
  }, []);

  const apiFetch = useCallback(
    async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
      const token = await getActiveToken();
      const headers = new Headers(options.headers || {});
      headers.set('X-Requested-With', 'CareerOS');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, {
        ...options,
        headers,
        credentials: 'same-origin',
      });
      const text = await res.text();
      let data: any = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { error: text };
      }

      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [getActiveToken]
  );

  const refreshSession = useCallback(
    async (throwOnError?: boolean) => {
      const shouldThrow = throwOnError === true;
      try {
        const data = await apiFetch<{ user: UserInfo; profile: ProfileData }>('/api/auth/me');
        setUser(data.user);
        setProfile(data.profile);
      } catch (err) {
        setUser(null);
        setProfile(null);
        if (shouldThrow) {
          throw err;
        }
      } finally {
        setLoading(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      firebaseUserRef.current = fbUser;
      if (explicitAuthInFlightRef.current) {
        return;
      }
      if (fbUser) {
        try {
          memoryTokenRef.current = await fbUser.getIdToken();
        } catch {
          memoryTokenRef.current = null;
        }
        await refreshSession(false);
      } else {
        await refreshSession(false);
      }
    });
    return () => unsub();
  }, [refreshSession]);

  const signInWithGoogle = async () => {
    explicitAuthInFlightRef.current = true;
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      firebaseUserRef.current = cred.user;
      memoryTokenRef.current = await cred.user.getIdToken(true);
      await refreshSession(true);
    } finally {
      explicitAuthInFlightRef.current = false;
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CareerOS',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }
    if (!res.ok) throw new Error(data.error || 'Sign in failed');

    firebaseUserRef.current = null;
    memoryTokenRef.current = null;
    if (data.user) {
      setUser(data.user);
      setProfile(data.profile ?? null);
      setLoading(false);
    } else {
      await refreshSession(true);
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string): Promise<boolean> => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CareerOS',
      },
      credentials: 'same-origin',
      body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
    });
    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    if (data.verificationRequired) return true;

    firebaseUserRef.current = null;
    memoryTokenRef.current = null;
    if (data.user) {
      setUser(data.user);
      setProfile(data.profile ?? null);
      setLoading(false);
    } else {
      await refreshSession(true);
    }
    return false;
  };

  const logout = async () => {
    memoryTokenRef.current = null;
    firebaseUserRef.current = null;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'CareerOS' },
        credentials: 'same-origin',
      });
    } catch {
      // ignore
    }
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        refreshSession: () => refreshSession(false),
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
