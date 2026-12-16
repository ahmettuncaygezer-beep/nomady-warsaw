import React, { useState } from 'react';
import { ArrowUpRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useAdmin } from './AdminContext';
import { NomadyLogo } from '../components/NomadyLogo';

export const AdminLogin: React.FC = () => {
  const { login, lang, setLang, notify } = useAdmin();
  const isPl = lang === 'pl';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      notify(isPl ? 'Sesja administratora aktywowana.' : 'Operations session authenticated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-white flex flex-col justify-between p-5 sm:p-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[780px] h-[380px] rounded-full bg-[#1F6B4E]/15 blur-[120px]"
      />

      <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <NomadyLogo darkText={false} />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-white/70">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34B37E]" />
            Operations Console
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'pl' : 'en')}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold uppercase transition"
          >
            {lang}
          </button>
          <a
            href="/"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/75 hover:text-white transition"
          >
            {isPl ? 'Wróć do serwisu' : 'Storefront'}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center py-10">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[420px] rounded-2xl bg-[#161922] border border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.6)] p-7 sm:p-8 space-y-5"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#34B37E]">
              <Lock className="w-3.5 h-3.5" />
              <span>{isPl ? 'STREFA ZABEZPIECZONA' : 'RESTRICTED ACCESS'}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
              {isPl ? 'Panel Operacyjny Nomady' : 'Nomady Operations Sign In'}
            </h1>
            <p className="text-xs text-white/60 leading-relaxed">
              {isPl
                ? 'Odseparowana sesja administracyjna do zarządzania rynkiem, zamówieniami, CMS i bezpieczeństwem.'
                : 'Isolated administrator session for managing Warsaw inventory, orders, users, CMS, and trust operations.'}
            </p>
          </div>

          <div className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-white/80">
                {isPl ? 'E-mail administratora' : 'Administrator Email'}
              </span>
              <input
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@thenomady.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F1115] border border-white/15 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#2E8B67] focus:ring-1 focus:ring-[#2E8B67]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-white/80">
                {isPl ? 'Hasło' : 'Password'}
              </span>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#0F1115] border border-white/15 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#2E8B67] focus:ring-1 focus:ring-[#2E8B67]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/40 hover:text-white/80"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold tracking-wide transition disabled:opacity-50"
          >
            {submitting
              ? isPl ? 'Weryfikacja...' : 'Verifying...'
              : isPl ? 'Otwórz Konsolę Operacyjną' : 'Authenticate & Enter Console'}
          </button>
        </form>
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/40">
        <span>Nomady Warsaw · Isolated Admin Boundary (/admin)</span>
        <span>HttpOnly Scoped Cookie · No Storefront Coupling</span>
      </footer>
    </div>
  );
};
