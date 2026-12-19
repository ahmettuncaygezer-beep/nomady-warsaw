import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { UserAvatar } from './UserAvatar';
import type { User } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export const GoogleLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
  </svg>
);

interface GooglePendingProfile {
  name: string;
  email: string;
  avatar_url: string;
}

interface AuthCardProps {
  initialTab?: 'login' | 'register';
  onSuccess?: () => void;
  onClose?: () => void;
  isModal?: boolean;
  returnTo?: string;
}

export const AuthCard: React.FC<AuthCardProps> = ({
  initialTab = 'login',
  onSuccess,
  onClose,
  isModal = true,
  returnTo,
}) => {
  const { setUser, refreshMe, siteSettings, t, lang, notify } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [view, setView] = useState<'login' | 'register' | 'forgot'>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [homeCity, setHomeCity] = useState('Warsaw, Poland');
  const [showPass, setShowPass] = useState(false);

  // Forgot/Reset Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetDevCode, setResetDevCode] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [customGoogleName, setCustomGoogleName] = useState('');
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [googleDemoMode, setGoogleDemoMode] = useState(false);
  const [gsiLoadError, setGsiLoadError] = useState(false);
  const [googlePendingProfile, setGooglePendingProfile] = useState<GooglePendingProfile | null>(null);
  const [googlePendingPayload, setGooglePendingPayload] = useState<{
    credential?: string;
    demoProfile?: { email: string; name: string };
  } | null>(null);
  const [googleName, setGoogleName] = useState('');
  const [googleHomeCity, setGoogleHomeCity] = useState('Warsaw, Poland');
  const [googleTermsAccepted, setGoogleTermsAccepted] = useState(false);
  const [googleMarketing, setGoogleMarketing] = useState(false);
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
  const gsiButtonRef = useRef<HTMLDivElement | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  useEffect(() => {
    setView(initialTab);
    setError('');
  }, [initialTab]);

  useEffect(() => {
    api<{
      googleClientId: string | null;
      googleOAuthEnabled?: boolean;
      googleDemoMode: boolean;
    }>('/api/auth/config')
      .then((res) => {
        setGoogleClientId(res.googleClientId || null);
        setGoogleOAuthEnabled(Boolean(res.googleOAuthEnabled));
        setGoogleDemoMode(Boolean(res.googleDemoMode));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const gComplete = params.get('google_complete') === '1';
    const gErr = params.get('google_error');

    if (gErr) {
      const messages: Record<string, { en: string; pl: string }> = {
        cancelled: {
          en: 'Google sign-in was cancelled. You can try again or use email below.',
          pl: 'Logowanie przez Google zostało anulowane. Spróbuj ponownie lub użyj e-maila.',
        },
        invalid_state: {
          en: 'Google sign-in session expired. Please try again.',
          pl: 'Sesja logowania Google wygasła. Spróbuj ponownie.',
        },
        not_configured: {
          en: 'Google OAuth redirect is not configured on this server.',
          pl: 'Logowanie Google OAuth nie jest skonfigurowane na tym serwerze.',
        },
        admin_blocked: {
          en: 'Administrator accounts must sign in with email and password.',
          pl: 'Konta administratorów muszą logować się przez e-mail i hasło.',
        },
        suspended: {
          en: 'This account is suspended. Contact info@thenomady.com.',
          pl: 'To konto jest zawieszone. Skontaktuj się z info@thenomady.com.',
        },
        different_account: {
          en: 'This email is already linked to a different Google account.',
          pl: 'Ten adres e-mail jest już połączony z innym kontem Google.',
        },
        session_expired: {
          en: 'Your session expired before linking Google. Please sign in and retry.',
          pl: 'Twoja sesja wygasła przed połączeniem z Google. Zaloguj się ponownie.',
        },
        failed: {
          en: 'Google authentication failed. Please try again.',
          pl: 'Uwierzytelnienie Google nie powiodło się. Spróbuj ponownie.',
        },
      };
      const entry = messages[gErr] || messages.failed;
      setError(lang === 'pl' ? entry.pl : entry.en);
      params.delete('google_error');
      const nextSearch = params.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`, { replace: true });
    }

    if (gComplete) {
      api<{ profile: GooglePendingProfile | null }>('/api/auth/google/pending')
        .then((res) => {
          if (res.profile) {
            setGooglePendingProfile(res.profile);
            setGooglePendingPayload(null);
            setGoogleName(res.profile.name || '');
            setGoogleHomeCity('Warsaw, Poland');
            setGoogleTermsAccepted(false);
            setGoogleMarketing(false);
            setView('register');
          } else {
            setError(
              lang === 'pl'
                ? 'Sesja rejestracji Google wygasła. Kliknij ponownie przycisk Google.'
                : 'Your Google sign-up session expired. Please click Continue with Google again.'
            );
          }
        })
        .catch(() => {});
    }
  }, [location.pathname, location.search, lang, navigate]);

  const switchView = (next: 'login' | 'register' | 'forgot') => {
    setView(next);
    setGooglePickerOpen(false);
    setError('');
  };

  const hasPwComplexity =
    password.length >= 8 && /[A-Za-z\u00C0-\u024F]/.test(password) && /\d/.test(password);
  const passStrength =
    hasPwComplexity && password.length >= 10 && /[A-Z!@#$%^&*]/.test(password)
      ? { label: lang === 'pl' ? 'Silne' : 'Strong', color: 'bg-nomad-emerald', w: 'w-full' }
      : hasPwComplexity
        ? { label: lang === 'pl' ? 'Średnie' : 'Good', color: 'bg-nomad-amber', w: 'w-2/3' }
        : password.length > 0
          ? {
              label:
                lang === 'pl'
                  ? 'Min. 8 znaków, litera i cyfra'
                  : 'Min 8 chars with letter & number',
              color: 'bg-red-500',
              w: 'w-1/3',
            }
          : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (view === 'register' && password !== confirmPassword) {
      setError(lang === 'pl' ? 'Hasła nie są identyczne.' : 'Passwords do not match.');
      return;
    }
    if (view === 'register' && !acceptedTerms) {
      setError(
        lang === 'pl'
          ? 'Aby utworzyć konto, zaakceptuj Regulamin i Politykę Prywatności (RODO).'
          : 'You must accept the Terms of Service and Privacy Policy (RODO).'
      );
      return;
    }
    setLoading(true);
    try {
      const endpoint = view === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        view === 'login'
          ? { email, password }
          : { name, email, password, home_city: homeCity, accepted_terms: true, marketing_consent: marketingConsent };
      const res = await api<{ user: User }>(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      setUser(res.user);
      await refreshMe();
      onSuccess?.();
      if (view === 'register' && !res.user.verified) {
        notify(
          lang === 'pl'
            ? `Witaj, ${res.user.name}! Zweryfikuj e-mail oraz telefon SMS, aby kupować i sprzedawać.`
            : `Welcome, ${res.user.name}! Verify both Email and SMS to buy & sell.`,
          'info'
        );
      } else {
        notify(lang === 'pl' ? `Witaj, ${res.user.name}!` : `Welcome, ${res.user.name}!`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api<{ devCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setResetDevCode(res.devCode || null);
      setResetStep(2);
      notify(lang === 'pl' ? 'Kod resetujący wygenerowany' : '6-digit reset code generated', 'info');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api<{ user: User }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
      });
      setUser(res.user);
      await refreshMe();
      onSuccess?.();
      notify(lang === 'pl' ? 'Hasło zresetowane i zalogowano!' : 'Password updated & signed in!');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const clearPendingGoogleState = useCallback(() => {
    setGooglePendingProfile(null);
    setGooglePendingPayload(null);
    setGoogleTermsAccepted(false);
    setGoogleMarketing(false);
    api('/api/auth/google/cancel-pending', { method: 'POST' }).catch(() => {});
    const params = new URLSearchParams(location.search);
    if (params.has('google_complete')) {
      params.delete('google_complete');
      const nextSearch = params.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);

  const submitGoogleAuth = useCallback(
    async (payload: {
      credential?: string;
      demoProfile?: { email: string; name: string };
      accepted_terms?: boolean;
      marketing_consent?: boolean;
      name?: string;
      home_city?: string;
    }) => {
      setError('');
      setLoading(true);
      try {
        const res = await api<{ user: User; isNewUser?: boolean }>('/api/auth/google', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setUser(res.user);
        await refreshMe();
        setGooglePickerOpen(false);
        setGooglePendingProfile(null);
        setGooglePendingPayload(null);
        setGoogleTermsAccepted(false);
        setGoogleMarketing(false);
        onSuccess?.();
        if (res.isNewUser) {
          notify(
            lang === 'pl'
              ? `Witamy, ${res.user.name}! Konto Google utworzone i zweryfikowane.`
              : `Welcome, ${res.user.name}! Google account created & verified.`
          );
        } else {
          notify(
            lang === 'pl' ? `Zalogowano przez Google: ${res.user.name}` : `Signed in with Google as ${res.user.name}`
          );
        }
      } catch (err) {
        const e = err as Error & { code?: string; data?: { profile?: GooglePendingProfile } };
        if (e.code === 'TERMS_REQUIRED') {
          const fallbackName = payload.demoProfile?.name || payload.demoProfile?.email?.split('@')[0] || '';
          const fallbackEmail = payload.demoProfile?.email || '';
          const profile = e.data?.profile || {
            name: fallbackName,
            email: fallbackEmail,
            avatar_url: '',
          };
          setGooglePendingProfile(profile);
          setGooglePendingPayload({
            credential: payload.credential,
            demoProfile: payload.demoProfile,
          });
          setGoogleName(profile.name || '');
          setGoogleHomeCity('Warsaw, Poland');
          setGoogleTermsAccepted(false);
          setGoogleMarketing(false);
          setGooglePickerOpen(false);
        } else {
          setError(e.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [lang, notify, onSuccess, refreshMe, setUser]
  );

  const handleCompleteGoogleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleTermsAccepted) {
      setError(
        lang === 'pl'
          ? 'Aby utworzyć konto, zaakceptuj Regulamin i Politykę Prywatności (RODO).'
          : 'You must accept the Terms of Service and Privacy Policy (RODO).'
      );
      return;
    }
    setError('');
    setLoading(true);
    try {
      let res: { user: User; isNewUser?: boolean };
      try {
        res = await api<{ user: User; isNewUser?: boolean }>('/api/auth/google/complete', {
          method: 'POST',
          body: JSON.stringify({
            accepted_terms: true,
            marketing_consent: googleMarketing,
            name: googleName.trim() || googlePendingProfile?.name,
            home_city: googleHomeCity.trim() || 'Warsaw, Poland',
          }),
        });
      } catch (completeErr) {
        if (googlePendingPayload) {
          res = await api<{ user: User; isNewUser?: boolean }>('/api/auth/google', {
            method: 'POST',
            body: JSON.stringify({
              ...googlePendingPayload,
              accepted_terms: true,
              marketing_consent: googleMarketing,
              name: googleName.trim() || googlePendingProfile?.name,
              home_city: googleHomeCity.trim() || 'Warsaw, Poland',
            }),
          });
        } else {
          throw completeErr;
        }
      }
      setUser(res.user);
      await refreshMe();
      setGooglePendingProfile(null);
      setGooglePendingPayload(null);
      setGoogleTermsAccepted(false);
      setGoogleMarketing(false);
      onSuccess?.();
      notify(
        lang === 'pl'
          ? `Witamy, ${res.user.name}! Konto Google utworzone i zweryfikowane.`
          : `Welcome, ${res.user.name}! Google account created & verified.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!googleClientId || googleOAuthEnabled || view === 'forgot' || googlePendingProfile) return;
    const renderGsi = () => {
      if (!gsiButtonRef.current || !window.google?.accounts?.id) return;
      gsiButtonRef.current.innerHTML = '';
      const containerWidth = gsiContainerRef.current?.clientWidth || 340;
      const btnWidth = Math.max(240, Math.min(400, Math.floor(containerWidth)));
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          if (resp?.credential) {
            submitGoogleAuth({
              credential: resp.credential,
              accepted_terms: view === 'register' && acceptedTerms ? true : undefined,
              marketing_consent: view === 'register' && acceptedTerms ? marketingConsent : undefined,
            });
          }
        },
      });
      window.google.accounts.id.renderButton(gsiButtonRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: view === 'register' ? 'signup_with' : 'signin_with',
        locale: lang,
        width: btnWidth,
      });
    };

    if (window.google?.accounts?.id) {
      renderGsi();
      return;
    }

    const onScriptErr = () => setGsiLoadError(true);
    const existingScript = document.querySelector<HTMLScriptElement>('script[data-nomady-gsi="1"]');
    if (existingScript) {
      existingScript.addEventListener('load', renderGsi);
      existingScript.addEventListener('error', onScriptErr);
      return () => {
        existingScript.removeEventListener('load', renderGsi);
        existingScript.removeEventListener('error', onScriptErr);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.nomadyGsi = '1';
    script.addEventListener('load', renderGsi);
    script.addEventListener('error', onScriptErr);
    document.head.appendChild(script);
    return () => {
      script.removeEventListener('load', renderGsi);
      script.removeEventListener('error', onScriptErr);
    };
  }, [googleClientId, googleOAuthEnabled, view, googlePendingProfile, lang, acceptedTerms, marketingConsent, submitGoogleAuth]);

  const handleGoogleSignIn = (demoEmail: string, demoName: string) =>
    submitGoogleAuth({
      demoProfile: { email: demoEmail, name: demoName },
      accepted_terms: view === 'register' && acceptedTerms ? true : undefined,
      marketing_consent: view === 'register' && acceptedTerms ? marketingConsent : undefined,
    });

  const handleStartOAuthRedirect = () => {
    const mode = view === 'register' ? 'register' : 'login';
    const currentPath =
      location.pathname === '/login' || location.pathname === '/register'
        ? '/dashboard'
        : `${location.pathname}${location.search}`;
    const targetReturn = returnTo || currentPath || '/dashboard';
    const params = new URLSearchParams({
      mode,
      returnTo: targetReturn,
    });
    if (view === 'register' && acceptedTerms) {
      params.set('accepted_terms', '1');
      if (marketingConsent) params.set('marketing_consent', '1');
    }
    window.location.href = `/api/auth/google/start?${params.toString()}`;
  };

  const canGoogle = Boolean(googleOAuthEnabled || googleClientId || googleDemoMode);

  return (
    <div
      className={`relative w-full max-w-md bg-white text-ink-primary shadow-cinema overflow-hidden border border-surface-border ${
        isModal
          ? 'rounded-t-[28px] sm:rounded-3xl'
          : 'rounded-3xl'
      }`}
    >
      {isModal && <div className="w-10 h-1 rounded-full bg-surface-border mx-auto mt-2.5 sm:hidden" />}
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-surface-muted hover:bg-surface-border flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className={`p-5 sm:p-7 max-h-[88vh] overflow-y-auto ${isModal ? 'pb-[max(1.25rem,env(safe-area-inset-bottom))]' : ''}`}>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nomad-emerald/10 text-nomad-emerald text-xs font-bold mb-3">
          <ShieldCheck className="w-3.5 h-3.5" /> {lang === 'pl' ? 'Zweryfikowana Społeczność Warszawy' : 'Warsaw Verified Community'}
        </div>
        <h2 className="font-display text-2xl font-bold tracking-tight">{t.auth.welcomeBack}</h2>
        <p className="text-sm text-ink-secondary mt-1">{t.auth.subtitle}</p>

        {view !== 'forgot' && (
          <>
            {!googlePendingProfile && (
              <div className="mt-5 grid grid-cols-2 p-1 rounded-2xl bg-surface-muted mb-4">
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className={`py-2 rounded-xl text-xs font-bold transition ${
                    view === 'login' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                  }`}
                >
                  {t.auth.loginTab}
                </button>
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className={`py-2 rounded-xl text-xs font-bold transition ${
                    view === 'register' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                  }`}
                >
                  {t.auth.registerTab}
                </button>
              </div>
            )}

            {canGoogle && (
              <>
                {googlePendingProfile ? (
                  <form
                    onSubmit={handleCompleteGoogleSignup}
                    className="mt-4 p-4 rounded-2xl bg-surface-bg border border-nomad-green/35 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink-primary">
                        {lang === 'pl' ? 'Dokończ rejestrację Google (RODO)' : 'Complete Google Sign-Up (RODO)'}
                      </span>
                      <button
                        type="button"
                        onClick={clearPendingGoogleState}
                        className="text-xs text-ink-muted hover:text-ink-primary"
                      >
                        {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                      </button>
                    </div>

                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-surface-border">
                      <UserAvatar
                        src={googlePendingProfile.avatar_url}
                        name={googleName || googlePendingProfile.name}
                        sizeClass="w-10 h-10 text-xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-ink-primary truncate">
                          {googleName || googlePendingProfile.name}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate">{googlePendingProfile.email}</div>
                      </div>
                      <GoogleLogoSvg size={16} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={googleName}
                        onChange={(e) => setGoogleName(e.target.value)}
                        placeholder={t.auth.nameLabel}
                        className="w-full px-3 py-2 rounded-xl border border-surface-border bg-white text-xs focus:outline-none focus:ring-2 focus:ring-nomad-green"
                      />
                      <input
                        type="text"
                        value={googleHomeCity}
                        onChange={(e) => setGoogleHomeCity(e.target.value)}
                        placeholder={t.auth.homeCityLabel}
                        className="w-full px-3 py-2 rounded-xl border border-surface-border bg-white text-xs focus:outline-none focus:ring-2 focus:ring-nomad-green"
                      />
                    </div>

                    <label className="flex items-start gap-2 text-xs text-ink-secondary leading-snug cursor-pointer">
                      <input
                        type="checkbox"
                        checked={googleTermsAccepted}
                        onChange={(e) => setGoogleTermsAccepted(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                      />
                      <span>
                        {lang === 'pl' ? (
                          <>
                            Potwierdzam ukończenie 18 lat oraz akceptuję{' '}
                            <Link to="/terms" onClick={onClose} className="font-bold underline">Regulamin</Link> i{' '}
                            <Link to="/privacy" onClick={onClose} className="font-bold underline">Politykę Prywatności (RODO)</Link>. *
                          </>
                        ) : (
                          <>
                            I confirm I am 18+ and accept the{' '}
                            <Link to="/terms" onClick={onClose} className="font-bold underline">Terms of Service</Link> &amp;{' '}
                            <Link to="/privacy" onClick={onClose} className="font-bold underline">Privacy Policy (RODO)</Link>. *
                          </>
                        )}
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-[11px] text-ink-secondary leading-snug cursor-pointer">
                      <input
                        type="checkbox"
                        checked={googleMarketing}
                        onChange={(e) => setGoogleMarketing(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                      />
                      <span>
                        {lang === 'pl'
                          ? 'Opcjonalnie (art. 398 PKE): Chcę otrzymywać e-mailem zaproszenia na wydarzenia w Warszawie.'
                          : 'Optional (Art. 398 PKE): Send me Warsaw event invitations by email.'}
                      </span>
                    </label>
                    {error && !googlePickerOpen && <p className="text-xs text-red-600 font-semibold">{error}</p>}
                    <button
                      type="submit"
                      disabled={!googleTermsAccepted || loading}
                      className="w-full py-2.5 rounded-xl bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold disabled:opacity-45 transition"
                    >
                      {loading ? '...' : lang === 'pl' ? 'Utwórz zweryfikowane konto Google' : 'Complete Google Sign-Up'}
                    </button>
                    <p className="text-[10.5px] text-ink-muted leading-relaxed">
                      {lang === 'pl' ? (
                        <>
                          Klauzula RODO (art. 13): Administratorem danych jest {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} ({siteSettings?.legal_address?.trim() || 'z siedzibą w Warszawie'}). Szczegóły w{' '}
                          <Link to="/privacy" onClick={onClose} className="underline font-semibold">Polityce Prywatności</Link>.
                        </>
                      ) : (
                        <>
                          RODO Art. 13 Notice: Data controller is {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} ({siteSettings?.legal_address?.trim() || 'Warsaw, Poland'}). Full details in{' '}
                          <Link to="/privacy" onClick={onClose} className="underline font-semibold">Privacy Policy</Link>.
                        </>
                      )}
                    </p>
                  </form>
                ) : googleOAuthEnabled ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleStartOAuthRedirect}
                    className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-surface-border bg-white hover:bg-surface-bg font-semibold text-sm transition shadow-sm disabled:opacity-50"
                  >
                    <GoogleLogoSvg />
                    {view === 'register' ? t.auth.signUpGoogle : t.auth.signInGoogle}
                  </button>
                ) : googleClientId ? (
                  <div className="space-y-2">
                    <div ref={gsiContainerRef} className="w-full flex justify-center min-h-[44px]">
                      <div ref={gsiButtonRef} />
                    </div>
                    {gsiLoadError && (
                      <p className="text-xs text-red-600 text-center">
                        {lang === 'pl'
                          ? 'Nie udało się załadować przycisku Google (sprawdź blokadę reklam).'
                          : 'Could not load Google Sign-In button. Check ad/tracker blockers or use email below.'}
                      </p>
                    )}
                  </div>
                ) : !googlePickerOpen ? (
                  <button
                    type="button"
                    onClick={() => setGooglePickerOpen(true)}
                    className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-surface-border bg-white hover:bg-surface-bg font-semibold text-sm transition shadow-sm"
                  >
                    <GoogleLogoSvg />
                    {view === 'register' ? t.auth.signUpGoogle : t.auth.signInGoogle}
                  </button>
                ) : (
                  <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                        {lang === 'pl'
                          ? googleDemoMode ? 'Lokalne konto testowe Google' : 'Logowanie Google'
                          : googleDemoMode ? 'Local Google Account Picker' : 'Google Sign-In'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGooglePickerOpen(false)}
                        className="text-xs text-ink-muted hover:text-ink-primary"
                      >
                        {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleGoogleSignIn('alex@thenomady.com', 'Alex Rivera')}
                      className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-surface-border hover:border-nomad-green text-left transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink-primary">Alex Rivera</div>
                        <div className="text-[11px] text-ink-muted truncate">alex@thenomady.com</div>
                      </div>
                      <span className="text-[11px] font-bold text-nomad-green shrink-0">
                        {lang === 'pl' ? 'Demo konto →' : 'Demo user →'}
                      </span>
                    </button>
                    <div className="space-y-2 pt-1 border-t border-surface-border">
                      <div className="text-[11px] font-semibold text-ink-muted">
                        {lang === 'pl' ? 'Lub wpisz własne dane Google:' : 'Or enter custom Google details:'}
                      </div>
                      <input
                        type="text"
                        value={customGoogleName}
                        onChange={(e) => setCustomGoogleName(e.target.value)}
                        placeholder={lang === 'pl' ? 'Imię i nazwisko (np. Jan Kowalski)' : 'Full name (e.g. Jan Kowalski)'}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-surface-border bg-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={customGoogleEmail}
                          onChange={(e) => setCustomGoogleEmail(e.target.value)}
                          placeholder="your.name@gmail.com"
                          className="flex-1 px-3 py-2 text-xs rounded-xl border border-surface-border bg-white"
                        />
                        <button
                          type="button"
                          disabled={!customGoogleEmail.includes('@') || loading}
                          onClick={() =>
                            handleGoogleSignIn(
                              customGoogleEmail,
                              customGoogleName.trim() || customGoogleEmail.split('@')[0]
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-ink-primary text-white text-xs font-bold disabled:opacity-40"
                        >
                          {lang === 'pl' ? 'Dalej' : 'Continue'}
                        </button>
                      </div>
                      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
                    </div>
                  </div>
                )}

                {!googlePendingProfile && (
                  <div className="my-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-surface-border" />
                    <span className="text-xs text-ink-muted font-medium">{t.auth.orEmail}</span>
                    <div className="h-px flex-1 bg-surface-border" />
                  </div>
                )}
              </>
            )}

            {!googlePendingProfile && (
              <form onSubmit={handleSubmit} className="space-y-2.5">
              {view === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.auth.nameLabel}
                    className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
                  />
                  <p className="text-[11px] text-ink-muted px-1">
                    {lang === 'pl'
                      ? 'Podaj prawdziwe imię — wulgarne, erotyczne nazwy lub numery telefonów są blokowane.'
                      : 'Use a clean display name — profanity, explicit terms, or phone numbers are automatically blocked.'}
                  </p>
                  <input
                    type="text"
                    value={homeCity}
                    onChange={(e) => setHomeCity(e.target.value)}
                    placeholder={t.auth.homeCityLabel}
                    className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
                  />
                </>
              )}

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.auth.emailLabel}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
              />

              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordLabel}
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {view === 'register' && passStrength && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div className={`h-full ${passStrength.color} ${passStrength.w} transition-all`} />
                  </div>
                  <div className="text-[11px] font-semibold text-ink-muted">{passStrength.label}</div>
                </div>
              )}

              {view === 'register' && (
                <>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={lang === 'pl' ? 'Potwierdź hasło' : 'Confirm Password'}
                    className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
                  />
                  <label className="flex items-start gap-2.5 pt-1 text-xs text-ink-secondary leading-snug cursor-pointer select-none">
                    <input
                      type="checkbox"
                      required
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                    />
                    <span>
                      {lang === 'pl' ? (
                        <>
                          Potwierdzam ukończenie 18 lat oraz akceptuję{' '}
                          <Link to="/terms" onClick={onClose} className="font-bold text-ink-primary underline hover:text-nomad-green">
                            Regulamin
                          </Link>{' '}
                          i{' '}
                          <Link to="/privacy" onClick={onClose} className="font-bold text-ink-primary underline hover:text-nomad-green">
                            Politykę Prywatności (RODO)
                          </Link>
                          . *
                        </>
                      ) : (
                        <>
                          I confirm I am 18+ and accept the{' '}
                          <Link to="/terms" onClick={onClose} className="font-bold text-ink-primary underline hover:text-nomad-green">
                            Terms of Service
                          </Link>{' '}
                          and{' '}
                          <Link to="/privacy" onClick={onClose} className="font-bold text-ink-primary underline hover:text-nomad-green">
                            Privacy Policy (RODO)
                          </Link>
                          . *
                        </>
                      )}
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-[11px] text-ink-secondary leading-snug cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={marketingConsent}
                      onChange={(e) => setMarketingConsent(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                    />
                    <span>
                      {lang === 'pl'
                        ? 'Opcjonalnie (art. 398 PKE): Chcę otrzymywać e-mailem zaproszenia na wydarzenia w Warszawie oraz nowości Nomady (zgodę można cofnąć w każdej chwili w Paszporcie).'
                        : 'Optional (Art. 398 PKE): Send me Warsaw event invitations and Nomady updates by email (withdrawable anytime in Passport).'}
                    </span>
                  </label>
                </>
              )}

              {error && !googlePickerOpen && <p className="text-xs text-red-600 font-semibold">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-50"
              >
                {loading ? '...' : view === 'login' ? t.auth.submitLogin : t.auth.submitRegister}
              </button>

              {view === 'register' && (
                <p className="text-[10.5px] text-ink-muted leading-relaxed pt-1">
                  {lang === 'pl' ? (
                    <>
                      Klauzula RODO (art. 13): Administratorem danych jest {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} ({siteSettings?.legal_address?.trim() || 'z siedzibą w Warszawie'}). Dane przetwarzamy w celu świadczenia usługi Konta (art. 6 ust. 1 lit. b RODO). Pełna treść i prawa (w tym skarga do Prezesa UODO) w{' '}
                      <Link to="/privacy" onClick={onClose} className="underline font-semibold">Polityce Prywatności</Link>.
                    </>
                  ) : (
                    <>
                      RODO Art. 13 Notice: Data controller is {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} ({siteSettings?.legal_address?.trim() || 'registered office in Warsaw, Poland'}). Processed to provide Account services (Art. 6(1)(b) GDPR). Full rights &amp; Prezes UODO complaint details in{' '}
                      <Link to="/privacy" onClick={onClose} className="underline font-semibold">Privacy Policy</Link>.
                    </>
                  )}
                </p>
              )}

              {view === 'login' && (
                <button
                  type="button"
                  onClick={() => switchView('forgot')}
                  className="w-full text-center text-xs font-semibold text-ink-muted hover:text-nomad-green pt-1"
                >
                  {lang === 'pl' ? 'Nie pamiętasz hasła?' : 'Forgot password?'}
                </button>
              )}
            </form>
            )}
          </>
        )}

        {/* Forgot / Reset Password View */}
        {view === 'forgot' && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                <KeyRound className="w-4 h-4 text-nomad-green" />
                {lang === 'pl' ? 'Resetowanie hasła' : 'Reset your password'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setResetStep(1);
                  switchView('login');
                }}
                className="text-xs font-bold text-ink-muted hover:text-ink-primary"
              >
                ← {t.auth.loginTab}
              </button>
            </div>

            {resetStep === 1 ? (
              <form onSubmit={handleForgotRequest} className="space-y-3">
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder={t.auth.emailLabel}
                  className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm"
                />
                {error && !googlePickerOpen && <p className="text-xs text-red-600 font-semibold">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-ink-primary text-white text-xs font-bold"
                >
                  {loading ? '...' : lang === 'pl' ? 'Wyślij kod 6-cyfrowy' : 'Send 6-Digit Reset Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-3">
                {resetDevCode && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                    Local Dev Reset Code: <strong className="font-mono">{resetDevCode}</strong>
                  </div>
                )}
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm font-mono"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={lang === 'pl' ? 'Nowe hasło (min. 8 znaków)' : 'New Password (8+ chars)'}
                  className="w-full px-4 py-2.5 rounded-xl border border-surface-border text-sm"
                />
                {error && !googlePickerOpen && <p className="text-xs text-red-600 font-semibold">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-nomad-green text-white text-xs font-bold"
                >
                  {loading ? '...' : lang === 'pl' ? 'Ustaw nowe hasło' : 'Reset Password & Sign In'}
                </button>
              </form>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export const AuthModal: React.FC = () => {
  const { authModalOpen, authInitialTab, setAuthModalOpen } = useApp();

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  return (
    <div
      onClick={() => setAuthModalOpen(false)}
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account authentication"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md"
      >
        <AuthCard
          initialTab={authInitialTab}
          onSuccess={() => setAuthModalOpen(false)}
          onClose={() => setAuthModalOpen(false)}
          isModal
        />
      </div>
    </div>
  );
};
