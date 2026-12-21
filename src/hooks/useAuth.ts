import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { auth, isEmailAllowed, isFirebaseConfigured } from '../lib/firebase';
import type { AppUser } from '../types';

const DEMO_SESSION_KEY = 'letaky-demo-session';

const DEMO_USER: AppUser = {
  uid: 'demo-user',
  email: 'demo@domacnost.local',
  displayName: 'Demo domácnost',
  photoURL: null,
  isDemo: true,
};

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Nesprávný e-mail nebo heslo.';
    case 'auth/invalid-email':
      return 'Zadejte platnou e-mailovou adresu.';
    case 'auth/too-many-requests':
      return 'Příliš mnoho neúspěšných pokusů. Zkuste to prosím za chvíli.';
    case 'auth/user-disabled':
      return 'Tento účet byl zakázán.';
    case 'auth/network-request-failed':
      return 'Chyba sítě. Zkontrolujte připojení k internetu.';
    default:
      return err instanceof Error ? err.message : 'Přihlášení se nezdařilo.';
  }
}

export interface AuthState {
  user: AppUser | null;
  loading: boolean;
  submitting: boolean;
  unauthorizedEmail: string | null;
  error: string | null;
  info: string | null;
  isFirebaseConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  enterDemoMode: () => void;
  logout: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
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

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) {
      setError('Firebase není nakonfigurován. Nastavte .env nebo použijte Demo režim.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Vyplňte e-mail i heslo.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setInfo(null);
    setUnauthorizedEmail(null);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!auth) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Pro obnovení hesla nejdříve zadejte svůj e-mail.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo(`Odkaz pro nastavení nového hesla byl odeslán na ${cleanEmail}.`);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }, []);

  const enterDemoMode = useCallback(() => {
    window.localStorage.setItem(DEMO_SESSION_KEY, '1');
    setUnauthorizedEmail(null);
    setError(null);
    setInfo(null);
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
    submitting,
    unauthorizedEmail,
    error,
    info,
    isFirebaseConfigured,
    signInWithEmail,
    resetPassword,
    enterDemoMode,
    logout,
  };
}
