import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, isEmailAllowed, isFirebaseConfigured } from '../lib/firebase';
import type { AppUser } from '../types';

const DEMO_SESSION_KEY = 'letaky-demo-session';

const DEMO_USER: AppUser = {
  uid: 'demo-user',
  email: 'demo@domacnost.local',
  displayName: 'Demo domácnost',
  photoURL: null,
  isDemo: true,
};

export interface AuthState {
  user: AppUser | null;
  loading: boolean;
  unauthorizedEmail: string | null;
  error: string | null;
  isFirebaseConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  enterDemoMode: () => void;
  logout: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Pokud uživatel dříve vstoupil do Demo režimu (a Firebase není nastaven), obnovíme jej
    if (!isFirebaseConfigured || !auth) {
      const hasDemo = window.localStorage.getItem(DEMO_SESSION_KEY) === '1';
      setUser(hasDemo ? DEMO_USER : null);
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setError(null);
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      const email = fbUser.email?.toLowerCase() ?? '';
      if (!isEmailAllowed(email)) {
        setUnauthorizedEmail(email || 'neznámý účet');
        setUser(null);
        setLoading(false);
        // Okamžitě odhlásíme nepovolený účet
        await signOut(auth!);
        return;
      }

      setUnauthorizedEmail(null);
      setUser({
        uid: fbUser.uid,
        email,
        displayName: fbUser.displayName || email.split('@')[0],
        photoURL: fbUser.photoURL,
        isDemo: false,
      });
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setError('Firebase není nakonfigurován. Nastavte .env nebo použijte Demo režim.');
      return;
    }
    setError(null);
    setUnauthorizedEmail(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Přihlášení se nezdařilo.';
      setError(msg);
    }
  }, []);

  const enterDemoMode = useCallback(() => {
    window.localStorage.setItem(DEMO_SESSION_KEY, '1');
    setUnauthorizedEmail(null);
    setError(null);
    setUser(DEMO_USER);
  }, []);

  const logout = useCallback(async () => {
    window.localStorage.removeItem(DEMO_SESSION_KEY);
    if (auth && user && !user.isDemo) {
      await signOut(auth);
    }
    setUser(null);
    setUnauthorizedEmail(null);
  }, [user]);

  return {
    user,
    loading,
    unauthorizedEmail,
    error,
    isFirebaseConfigured,
    signInWithGoogle,
    enterDemoMode,
    logout,
  };
}
