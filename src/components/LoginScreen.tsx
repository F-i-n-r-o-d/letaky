import { Lock, LogIn, ShieldAlert, Sparkles } from 'lucide-react';
import type { AuthState } from '../hooks/useAuth';

interface LoginScreenProps {
  auth: AuthState;
}

export function LoginScreen({ auth }: LoginScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-xl shadow-slate-900/5 dark:shadow-black/30">
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-lg shadow-emerald-600/20 mb-6 mx-auto">
          <Lock className="w-7 h-7" />
        </div>

        <h1 className="text-2xl font-bold text-center tracking-tight text-slate-900 dark:text-white">
          Soukromé Letáky
        </h1>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Soukromá aplikace pro rodinu a přátele. Prohlížení letáků bez reklam a společný
          nákupní sub-leták v reálném čase.
        </p>

        {auth.unauthorizedEmail && (
          <div className="mt-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300 flex gap-3 items-start">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Přístup zamítnut</p>
              <p className="mt-0.5 text-xs opacity-90">
                Účet <span className="font-mono">{auth.unauthorizedEmail}</span> není na seznamu
                povolených e-mailů pro tuto aplikaci.
              </p>
            </div>
          </div>
        )}

        {auth.error && (
          <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
            {auth.error}
          </div>
        )}

        <div className="mt-7 space-y-3">
          {auth.isFirebaseConfigured ? (
            <button
              type="button"
              onClick={auth.signInWithGoogle}
              className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold py-3.5 px-4 transition cursor-pointer shadow-sm"
            >
              <LogIn className="w-5 h-5" />
              Přihlásit se přes Google
            </button>
          ) : (
            <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
              <p className="font-semibold mb-1">Firebase zatím není připojen</p>
              <p>
                Pro ostrý provoz vyplňte proměnné v <code className="font-mono">.env</code> podle{' '}
                <code className="font-mono">.env.example</code>. Aplikaci si ale můžete hned
                vyzkoušet lokálně v Demo režimu.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={auth.enterDemoMode}
            className={`w-full flex items-center justify-center gap-2 rounded-2xl font-semibold py-3.5 px-4 transition cursor-pointer ${
              auth.isFirebaseConfigured
                ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Vyzkoušet Demo režim (lokálně)
          </button>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
          Přístup je chráněn Google přihlášením a allowlistem v Firestore &amp; Storage Rules.
        </p>
      </div>
    </div>
  );
}
