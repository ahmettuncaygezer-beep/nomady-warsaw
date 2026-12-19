import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, CheckCircle2, Clock, Copy, Instagram, Mail, MapPin, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CustomSelect } from '../components/ui/CustomSelect';
import { api } from '../lib/api';

type ContactTopic = 'general' | 'support' | 'partnerships' | 'other';

export const ContactPage: React.FC = () => {
  const { lang, user, siteSettings, notify } = useApp();
  const isPl = lang === 'pl';

  const contactEmail = siteSettings?.contact_email?.trim() || 'hello@thenomady.com';
  const partnersEmail = siteSettings?.partners_email?.trim() || 'partners@thenomady.com';
  const rawSupportHours = siteSettings?.support_hours?.trim() || 'Mon – Fri, 09:00 – 18:00 CET';
  const supportHours = isPl
    ? rawSupportHours.replace(/^Mon\s*[–-]\s*Fri/i, 'Pon – Pt')
    : rawSupportHours;
  const instagramUrl = siteSettings?.social_instagram?.trim() || 'https://www.instagram.com/thenomady.pl/';
  const facebookUrl =
    siteSettings?.social_facebook?.trim() || 'https://www.facebook.com/share/1dTUL1PSf6/?mibextid=wwXIfr';

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [topic, setTopic] = useState<ContactTopic>('general');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (user?.name && !name) setName(user.name);
    if (user?.email && !email) setEmail(user.email);
  }, [user?.name, user?.email]);

  const topicOptions = useMemo(
    () => [
      { value: 'general', label: isPl ? 'Ogólne pytanie' : 'General Question' },
      { value: 'support', label: isPl ? 'Pomoc i ogłoszenia' : 'Support & Listing Help' },
      { value: 'partnerships', label: isPl ? 'Współpraca i partnerstwa' : 'Partnerships' },
      { value: 'other', label: isPl ? 'Inny temat' : 'Other' },
    ],
    [isPl]
  );

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopiedEmail(true);
      notify(isPl ? `Skopiowano ${contactEmail}` : `Copied ${contactEmail}`);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      notify(isPl ? 'Nie udało się skopiować adresu' : 'Copy not permitted by browser', 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      notify(isPl ? 'Podaj swoje imię (min. 2 znaki).' : 'Please enter your name (at least 2 characters).', 'err');
      return;
    }
    if (!email.trim()) {
      notify(isPl ? 'Podaj adres e-mail.' : 'Please enter your email address.', 'err');
      return;
    }
    if (message.trim().length < 10) {
      notify(isPl ? 'Wiadomość powinna mieć co najmniej 10 znaków.' : 'Please write at least 10 characters.', 'err');
      return;
    }

    setSending(true);
    try {
      const res = await api<{ ok: boolean; confirmation_id: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          topic,
          message: message.trim(),
          website,
        }),
      });
      setConfirmationId(res.confirmation_id || 'MSG-OK');
      setMessage('');
      notify(isPl ? 'Wiadomość została wysłana.' : 'Message sent to the Nomady team.');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Minimal Editorial Header */}
        <div className="space-y-3 max-w-2xl">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-nomad-green">
            Nomady Warsaw
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink-primary">
            {isPl ? 'Kontakt' : 'Contact us'}
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            {isPl
              ? 'Masz pytanie, potrzebujesz pomocy z ogłoszeniem lub chcesz nawiązać współpracę w Warszawie? Napisz do nas bezpośrednio.'
              : 'Questions, listing help, or Warsaw partnerships? Send us a note and our team will reply straight to your inbox.'}
          </p>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Clean Message Form */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-surface-border p-6 sm:p-8 shadow-sm">
            {confirmationId ? (
              <div className="py-6 space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-nomad-emerald/10 text-nomad-emerald flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-nomad-emerald">
                    {confirmationId}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-ink-primary">
                    {isPl ? 'Wiadomość otrzymana' : 'Message received'}
                  </h2>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {isPl
                      ? `Dziękujemy za kontakt. Nasz zespół w Warszawie odpisze na podany adres e-mail (zwykle w godzinach ${supportHours}).`
                      : `Thanks for reaching out. Our Warsaw team has your message and will reply directly to your inbox (${supportHours}).`}
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmationId(null)}
                    className="px-5 py-2.5 rounded-full bg-ink-primary hover:bg-nomad-green text-white text-xs font-bold transition"
                  >
                    {isPl ? 'Wyślij kolejną wiadomość' : 'Send another message'}
                  </button>
                  <Link
                    to="/marketplace"
                    className="px-5 py-2.5 rounded-full bg-surface-bg border border-surface-border hover:border-ink-primary text-xs font-bold text-ink-primary transition"
                  >
                    {isPl ? 'Wróć do rynku' : 'Browse marketplace'}
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <label className="flex flex-col justify-between h-full gap-1.5">
                    <span className="text-xs font-semibold text-ink-secondary leading-tight">
                      {isPl ? 'Imię i nazwisko *' : 'Your name *'}
                    </span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isPl ? 'Jan Kowalski' : 'Alex Nowak'}
                      className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border bg-surface-bg/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green/30 focus:border-nomad-green/50 text-sm text-ink-primary placeholder:text-ink-muted transition"
                    />
                  </label>

                  <label className="flex flex-col justify-between h-full gap-1.5">
                    <span className="text-xs font-semibold text-ink-secondary leading-tight">
                      {isPl ? 'Adres e-mail *' : 'Email address *'}
                    </span>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border bg-surface-bg/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green/30 focus:border-nomad-green/50 text-sm text-ink-primary placeholder:text-ink-muted transition"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-ink-secondary">
                    {isPl ? 'Temat' : 'Topic'}
                  </span>
                  <CustomSelect
                    value={topic}
                    onChange={(val) => setTopic(val as ContactTopic)}
                    options={topicOptions}
                    searchable={false}
                    ariaLabel={isPl ? 'Temat wiadomości' : 'Message topic'}
                  />
                </div>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-secondary">
                      {isPl ? 'Wiadomość *' : 'Message *'}
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {message.length}/3000
                    </span>
                  </div>
                  <textarea
                    required
                    rows={5}
                    minLength={10}
                    maxLength={3000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      isPl
                        ? 'Napisz krótko, w czym możemy pomóc...'
                        : 'Tell us how we can help...'
                    }
                    className="w-full px-3.5 py-3 rounded-xl border border-surface-border bg-surface-bg/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green/30 focus:border-nomad-green/50 text-sm text-ink-primary placeholder:text-ink-muted leading-relaxed resize-y transition"
                  />
                </label>

                {/* Honeypot anti-spam field */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="hidden"
                />

                <div className="pt-1 space-y-2.5">
                  <button
                    type="submit"
                    disabled={sending}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-ink-primary hover:bg-nomad-green text-white text-sm font-bold disabled:opacity-45 disabled:hover:bg-ink-primary transition"
                  >
                    <Send className="w-4 h-4" />
                    {sending
                      ? isPl
                        ? 'Wysyłanie...'
                        : 'Sending...'
                      : isPl
                        ? 'Wyślij wiadomość'
                        : 'Send message'}
                  </button>
                  <p className="text-xs text-ink-muted">
                    {isPl
                      ? `Wiadomości trafiają na ${contactEmail}`
                      : `Messages go to ${contactEmail}`}
                  </p>
                </div>
              </form>
            )}
          </div>

          {/* Right: Direct Contact Details */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl bg-white border border-surface-border p-6 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <Mail className="w-3.5 h-3.5 text-nomad-green" />
                {isPl ? 'Bezpośredni e-mail' : 'Direct email'}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <a
                  href={`mailto:${contactEmail}`}
                  className="font-display text-lg font-bold text-ink-primary hover:text-nomad-green transition break-all"
                >
                  {contactEmail}
                </a>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bg border border-surface-border hover:border-ink-primary text-xs font-semibold text-ink-secondary hover:text-ink-primary transition shrink-0"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-nomad-emerald" />
                      {isPl ? 'Skopiowano' : 'Copied'}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {isPl ? 'Kopiuj' : 'Copy'}
                    </>
                  )}
                </button>
              </div>

              <div className="pt-3 border-t border-surface-border text-xs text-ink-secondary flex items-center justify-between gap-2 flex-wrap">
                <span>{isPl ? 'Współpraca i partnerstwa:' : 'Partnerships:'}</span>
                <a
                  href={`mailto:${partnersEmail}`}
                  className="font-semibold text-ink-primary hover:text-nomad-green transition"
                >
                  {partnersEmail}
                </a>
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-surface-border p-6 space-y-4 shadow-sm text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-nomad-emerald shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-ink-muted">
                    {isPl ? 'Lokalizacja' : 'Location'}
                  </div>
                  <div className="font-semibold text-ink-primary">
                    {isPl ? 'Warszawa, Polska' : 'Warsaw, Poland'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-3 border-t border-surface-border">
                <Clock className="w-4 h-4 text-nomad-amber shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-ink-muted">
                    {isPl ? 'Godziny odpowiedzi' : 'Support hours'}
                  </div>
                  <div className="font-semibold text-ink-primary">{supportHours}</div>
                  <div className="text-xs text-ink-muted mt-0.5">
                    {isPl ? 'Zazwyczaj odpowiadamy w ciągu kilku godzin.' : 'Usually replies within a few hours.'}
                  </div>
                </div>
              </div>

              {instagramUrl && (
                <div className="flex items-start gap-3 pt-3 border-t border-surface-border">
                  <Instagram className="w-4 h-4 text-nomad-green shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink-muted">Instagram</div>
                    <a
                      href={instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-ink-primary hover:text-nomad-green transition"
                    >
                      <span>
                        {(() => {
                          try {
                            const seg = new URL(instagramUrl).pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
                            return seg ? `@${seg}` : 'Instagram';
                          } catch {
                            return '@thenomady.pl';
                          }
                        })()}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {facebookUrl && (
                <div className="flex items-start gap-3 pt-3 border-t border-surface-border">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#1877F2] fill-current shrink-0 mt-0.5" aria-hidden="true">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z" />
                  </svg>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink-muted">Facebook</div>
                    <a
                      href={facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-ink-primary hover:text-[#1877F2] transition"
                    >
                      <span>Nomady Warsaw</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="px-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              <Link to="/refunds" className="hover:text-ink-primary hover:underline underline-offset-2">
                {isPl ? 'Bezpieczeństwo i zwroty' : 'Safety & Handover'}
              </Link>
              <span>·</span>
              <Link to="/dsa" className="hover:text-ink-primary hover:underline underline-offset-2">
                {isPl ? 'Zgłoszenia DSA / Prawne' : 'DSA / Legal notice'}
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
