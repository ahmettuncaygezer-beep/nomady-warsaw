import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

const CONSENT_KEY = 'nomady_cookie_consent';

export const CookieBanner: React.FC = () => {
  const { lang } = useApp();
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onOpen = () => setVisible(true);
    window.addEventListener('nomady:open-cookies', onOpen);
    return () => window.removeEventListener('nomady:open-cookies', onOpen);
  }, []);

  const choose = (level: 'essential' | 'all') => {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ level, ts: new Date().toISOString() }));
    } catch {
      // ignore storage failure
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label={lang === 'pl' ? 'Zgoda na pliki cookie' : 'Cookie preferences'}
      className="fixed bottom-[78px] md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:max-w-md z-[85] rounded-3xl bg-cinema-bg text-white border border-white/15 shadow-cinema p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-nomad-emerald">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{lang === 'pl' ? 'Prywatność i pliki cookie (PKE / RODO)' : 'Privacy & Cookies (Polish PKE / GDPR)'}</span>
        </div>
        <button
          type="button"
          onClick={() => choose('essential')}
          aria-label="Close"
          className="text-white/50 hover:text-white p-0.5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-xs text-white/80 leading-relaxed">
        {lang === 'pl' ? (
          <>
            Nomady używa wyłącznie niezbędnego pliku cookie sesji (<code>nomady_token</code>) oraz lokalnej pamięci do języka, waluty i koszyka — bez trackerów reklamowych. Zobacz{' '}
            <Link to="/cookies" className="underline text-white font-semibold hover:text-nomad-amber">
              Politykę Cookies
            </Link>{' '}
            i{' '}
            <Link to="/privacy" className="underline text-white font-semibold hover:text-nomad-amber">
              RODO
            </Link>
            .
          </>
        ) : (
          <>
            Nomady uses only a strictly necessary session cookie (<code>nomady_token</code>) and local storage for language, currency &amp; cart — zero third-party ad trackers. Read our{' '}
            <Link to="/cookies" className="underline text-white font-semibold hover:text-nomad-amber">
              Cookie Policy
            </Link>{' '}
            &amp;{' '}
            <Link to="/privacy" className="underline text-white font-semibold hover:text-nomad-amber">
              Privacy (RODO)
            </Link>
            .
          </>
        )}
      </p>
      <div className="pt-1">
        <button
          type="button"
          onClick={() => choose('essential')}
          className="w-full py-2.5 px-4 rounded-2xl bg-white text-cinema-bg hover:bg-surface-bg text-xs font-bold transition"
        >
          {lang === 'pl' ? 'Rozumiem' : 'OK, got it'}
        </button>
      </div>
    </aside>
  );
};
