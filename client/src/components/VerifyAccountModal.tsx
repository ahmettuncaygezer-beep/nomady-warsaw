import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { CustomSelect } from './ui/CustomSelect';
import type { User } from '../types';

const COUNTRY_CODES = [
  { value: '+48', label: '+48 (PL)', description: 'Poland / Polska' },
  { value: '+90', label: '+90 (TR)', description: 'Turkey / Türkiye' },
  { value: '+49', label: '+49 (DE)', description: 'Germany / Niemcy' },
  { value: '+44', label: '+44 (UK)', description: 'United Kingdom' },
  { value: '+33', label: '+33 (FR)', description: 'France' },
  { value: '+34', label: '+34 (ES)', description: 'Spain' },
  { value: '+39', label: '+39 (IT)', description: 'Italy' },
  { value: '+31', label: '+31 (NL)', description: 'Netherlands' },
  { value: '+380', label: '+380 (UA)', description: 'Ukraine' },
  { value: '+1', label: '+1 (US/CA)', description: 'USA / Canada' },
];

export const VerifyAccountModal: React.FC = () => {
  const { user, verifyModalOpen, setVerifyModalOpen, completeVerification, verifyReason, verifyInitialTab, lang, notify } = useApp();

  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  const [countryCode, setCountryCode] = useState('+48');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!verifyModalOpen) {
      setError('');
      setDevCode(null);
      setCodeSent(false);
      setDigits(['', '', '', '', '', '']);
      return;
    }
    setChannel(verifyInitialTab || 'email');
    if (user?.phone && user.phone.startsWith('+')) {
      const matched = COUNTRY_CODES.find((c) => user.phone!.startsWith(c.value));
      if (matched) {
        setCountryCode(matched.value);
        setPhoneLocal(user.phone.slice(matched.value.length));
      }
    }
  }, [verifyModalOpen, verifyInitialTab, user?.phone]);

  useEffect(() => {
    if (!verifyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVerifyModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [verifyModalOpen, setVerifyModalOpen]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!verifyModalOpen || !user) return null;

  const fullPhone = () => {
    const cleaned = phoneLocal.replace(/[\s\-().]/g, '').replace(/^0+/, '');
    if (cleaned.startsWith('+')) return cleaned;
    return `${countryCode}${cleaned}`;
  };

  const switchChannel = (next: 'email' | 'sms') => {
    setChannel(next);
    setCodeSent(false);
    setDevCode(null);
    setDigits(['', '', '', '', '', '']);
    setError('');
  };

  const handleSendCode = async () => {
    setError('');
    const targetPhone = channel === 'sms' ? fullPhone() : undefined;
    if (channel === 'sms' && (!targetPhone || targetPhone.replace(/\D/g, '').length < 8)) {
      setError(
        lang === 'pl'
          ? 'Wpisz poprawny numer telefonu komórkowego.'
          : 'Please enter a valid mobile phone number.'
      );
      return;
    }
    setSending(true);
    try {
      const res = await api<{
        ok: boolean;
        channel: string;
        phone?: string;
        delivered?: boolean;
        devCode?: string;
      }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify(channel === 'sms' ? { channel: 'sms', phone: targetPhone } : { channel: 'email' }),
      });
      if (res.phone) setNormalizedPhone(res.phone);
      setCodeSent(true);
      setDevCode(res.devCode || null);
      setCooldown(30);
      setDigits(['', '', '', '', '', '']);
      setTimeout(() => inputRefs.current[0]?.focus(), 40);
      notify(
        channel === 'sms'
          ? lang === 'pl' ? '6-cyfrowy kod SMS wysłany!' : '6-digit SMS code sent!'
          : lang === 'pl' ? '6-cyfrowy kod wysłany na e-mail!' : '6-digit code sent to your email!',
        'info'
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[idx] = '';
      setDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6; i++) {
        if (idx + i < 6 && cleaned[i]) next[idx + i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, idx + cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = cleaned[0];
    setDigits(next);
    if (idx < 5) inputRefs.current[idx + 1]?.focus();
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const otpJoined = digits.join('');

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpJoined.length !== 6) {
      setError(lang === 'pl' ? 'Wpisz pełny 6-cyfrowy kod.' : 'Enter all 6 verification digits.');
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const payload =
        channel === 'sms'
          ? { channel: 'sms', phone: normalizedPhone || fullPhone(), code: otpJoined }
          : { channel: 'email', code: otpJoined };
      const res = await api<{ user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.user.verified) {
        completeVerification(res.user);
        notify(
          lang === 'pl'
            ? 'Konto w pełni zweryfikowane (e-mail + telefon)! Możesz już wystawiać, kupować i wynajmować.'
            : 'Account fully verified (email + phone)! You can now list, sell, buy & rent in Warsaw.'
        );
      } else {
        const nextTab = !res.user.phone_verified ? 'sms' : 'email';
        completeVerification(res.user);
        setChannel(nextTab);
        setCodeSent(false);
        setDevCode(null);
        setDigits(['', '', '', '', '', '']);
        notify(
          nextTab === 'sms'
            ? lang === 'pl'
              ? 'E-mail potwierdzony (1/2)! Teraz zweryfikuj numer telefonu SMS.'
              : 'Email verified (1/2)! Now verify your mobile phone via SMS.'
            : lang === 'pl'
              ? 'Telefon potwierdzony (1/2)! Teraz zweryfikuj adres e-mail.'
              : 'Phone verified (1/2)! Now verify your email address.',
          'info'
        );
        // Re-open immediately on remaining required step
        setTimeout(() => setVerifyModalOpen(true, undefined, nextTab), 60);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      onClick={() => setVerifyModalOpen(false)}
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'pl' ? 'Weryfikacja konta' : 'Member Verification'}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white text-ink-primary shadow-[0_28px_70px_rgba(20,19,17,0.3)] border border-surface-border overflow-hidden max-h-[92vh] overflow-y-auto pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="h-1.5 bg-gradient-to-r from-nomad-emerald via-nomad-amber to-nomad-green" />
        <div className="w-10 h-1 rounded-full bg-surface-border mx-auto mt-2 sm:hidden" />
        <button
          type="button"
          onClick={() => setVerifyModalOpen(false)}
          aria-label="Close verification"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-surface-muted hover:bg-surface-border flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-8 space-y-5">
          <div className="space-y-1.5 pr-8">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[11px] font-extrabold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === 'pl' ? 'Weryfikacja konta' : 'Member Verification'}
            </div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight">
              {lang === 'pl' ? 'Zweryfikuj konto, aby handlować' : 'Verify once to buy, rent & sell'}
            </h2>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {verifyReason ||
                (lang === 'pl'
                  ? 'Ze względów bezpieczeństwa (Rozdział V Regulaminu) tylko w pełni zweryfikowani użytkownicy mogą publikować oferty i składać zamówienia. Potwierdź zarówno e-mail, jak i numer telefonu (SMS):'
                  : 'For Warsaw community safety (Section V of Terms), both Email and Phone (SMS) verification are required to publish listings or place orders:')}
            </p>
            <div className="flex items-center gap-2 pt-1 text-[11px] font-bold">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${user.email_verified ? 'bg-nomad-emerald/15 border-nomad-emerald/30 text-nomad-emerald' : 'bg-surface-muted border-surface-border text-ink-secondary'}`}>
                <CheckCircle2 className="w-3 h-3" />
                {lang === 'pl' ? '1. E-mail' : '1. Email'}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${user.phone_verified ? 'bg-nomad-emerald/15 border-nomad-emerald/30 text-nomad-emerald' : 'bg-surface-muted border-surface-border text-ink-secondary'}`}>
                <CheckCircle2 className="w-3 h-3" />
                {lang === 'pl' ? '2. SMS' : '2. SMS'}
              </span>
              <span className="ml-auto text-ink-muted font-mono">
                {(user.email_verified ? 1 : 0) + (user.phone_verified ? 1 : 0)}/2
              </span>
            </div>
          </div>

          {/* Channel Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-surface-muted">
            <button
              type="button"
              onClick={() => switchChannel('email')}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                channel === 'email' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-nomad-green" />
              {lang === 'pl' ? 'Kod na E-mail' : 'Email Code'}
              {Boolean(user.email_verified) && <CheckCircle2 className="w-3.5 h-3.5 text-nomad-emerald" />}
            </button>
            <button
              type="button"
              onClick={() => switchChannel('sms')}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                channel === 'sms' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-nomad-green" />
              {lang === 'pl' ? 'SMS na telefon' : 'Phone SMS'}
              {Boolean(user.phone_verified) && <CheckCircle2 className="w-3.5 h-3.5 text-nomad-emerald" />}
            </button>
          </div>

          {channel === 'email' ? (
            <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                    {lang === 'pl' ? 'Twój adres e-mail' : 'Registered Email'}
                  </div>
                  <div className="text-sm font-bold text-ink-primary truncate">{user.email}</div>
                </div>
                <button
                  type="button"
                  disabled={sending || cooldown > 0}
                  onClick={handleSendCode}
                  className="px-4 py-2 rounded-full bg-ink-primary hover:bg-cinema-elevated text-white text-xs font-bold shrink-0 disabled:opacity-50 transition"
                >
                  {sending
                    ? '...'
                    : cooldown > 0
                      ? `${cooldown}s`
                      : codeSent
                        ? lang === 'pl' ? 'Wyślij ponownie' : 'Resend'
                        : lang === 'pl' ? 'Wyślij kod' : 'Send Code'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-3">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                {lang === 'pl' ? 'Numer telefonu komórkowego (SMS OTP)' : 'Mobile Phone Number (SMS OTP)'}
              </div>
              <div className="flex gap-2">
                <div className="w-32 shrink-0">
                  <CustomSelect
                    value={countryCode}
                    onChange={setCountryCode}
                    options={COUNTRY_CODES}
                    searchable={false}
                    ariaLabel="Country code"
                    minMenuWidth={220}
                    triggerClassName="w-full px-3 py-2.5 rounded-xl border border-surface-border bg-white text-xs font-bold text-ink-primary"
                  />
                </div>
                <input
                  type="tel"
                  value={phoneLocal}
                  onChange={(e) => setPhoneLocal(e.target.value)}
                  placeholder="501 234 567"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-surface-border bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-nomad-green/35"
                />
              </div>
              <button
                type="button"
                disabled={sending || cooldown > 0}
                onClick={handleSendCode}
                className="w-full py-2.5 rounded-xl bg-ink-primary hover:bg-cinema-elevated text-white text-xs font-bold disabled:opacity-50 transition"
              >
                {sending
                  ? '...'
                  : cooldown > 0
                    ? `${lang === 'pl' ? 'Ponowne wysłanie za' : 'Resend in'} ${cooldown}s`
                    : codeSent
                      ? lang === 'pl' ? 'Wyślij ponownie kod SMS' : 'Resend 6-Digit SMS Code'
                      : lang === 'pl' ? 'Wyślij 6-cyfrowy kod SMS' : 'Send 6-Digit SMS Code'}
              </button>
            </div>
          )}

          {devCode && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-amber-900 font-semibold">
                <Sparkles className="w-4 h-4 text-nomad-amber shrink-0" />
                <span>
                  {lang === 'pl' ? 'Kod testowy (lokalny):' : 'Local Dev Code:'}{' '}
                  <strong className="font-mono text-sm tracking-wider">{devCode}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDigits(devCode.slice(0, 6).split(''))}
                className="px-2.5 py-1 rounded-full bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-bold text-[11px]"
              >
                {lang === 'pl' ? 'Wpisz' : 'Fill'}
              </button>
            </div>
          )}

          {/* 6-Box OTP Entry */}
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-ink-secondary text-center">
                {lang === 'pl' ? 'Wpisz 6-cyfrowy kod weryfikacyjny' : 'Enter 6-digit verification code'}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {digits.map((d, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={d}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    aria-label={`Verification digit ${idx + 1}`}
                    className="h-12 text-center font-mono text-lg font-extrabold rounded-xl border border-surface-border bg-surface-bg focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green"
                  />
                ))}
              </div>
            </div>

            {error && <p className="text-xs font-semibold text-red-600 text-center">{error}</p>}

            <button
              type="submit"
              disabled={verifying || otpJoined.length !== 6}
              className="w-full py-3.5 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-45"
            >
              {verifying
                ? '...'
                : lang === 'pl' ? 'Potwierdź kod weryfikacyjny' : 'Confirm Verification Code'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
