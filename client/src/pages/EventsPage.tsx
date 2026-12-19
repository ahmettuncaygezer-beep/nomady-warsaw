import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, MapPin, PlusCircle, Search, ThumbsUp, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../lib/uploadValidation';
import { formatMoney, pickLang, translateEventCategory } from '../i18n/translations';
import { CustomSelect } from '../components/ui/CustomSelect';
import { CustomDateTimePicker } from '../components/ui/CustomDatePicker';
import type { NomadyEvent } from '../types';

function defaultEventDateTime(): string {
  const d = new Date(Date.now() + 2 * 86400000);
  return `${d.toISOString().slice(0, 10)}T18:30`;
}

interface Poll {
  id: number;
  question_en: string;
  question_pl: string;
  options: Array<{ id: string; label_en: string; label_pl: string; votes: number }>;
  user_voted: boolean;
}

export const EventsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, currency, siteSettings, districts, openAuthThen, openVerifiedThen, notify, t } = useApp();
  const [events, setEvents] = useState<NomadyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [districtFilter, setDistrictFilter] = useState(searchParams.get('district') || 'all');
  const [when, setWhen] = useState<'upcoming' | 'past'>(searchParams.get('when') === 'past' ? 'past' : 'upcoming');
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [debouncedQ, setDebouncedQ] = useState(searchParams.get('q') || '');
  const [polls, setPolls] = useState<Poll[]>([]);
  const [hostOpen, setHostOpen] = useState(false);

  // Host form
  const [titleEn, setTitleEn] = useState('');
  const [titlePl, setTitlePl] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descPl, setDescPl] = useState('');
  const [evCat, setEvCat] = useState('Social Mixer');
  const [evDist, setEvDist] = useState('Mokotów');
  const [venue, setVenue] = useState('');
  const [address, setAddress] = useState('');
  const [startAt, setStartAt] = useState(() => defaultEventDateTime());
  const [endAt, setEndAt] = useState('');
  const [pricePln, setPricePln] = useState('0');
  const [capacity, setCapacity] = useState('45');
  const [coverImage, setCoverImage] = useState('/media/events/ev_01.jpg');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [submittingHost, setSubmittingHost] = useState(false);

  const eurRate = siteSettings?.eur_rate || 4.3;

  useEffect(() => {
    const urlDist = searchParams.get('district') || 'all';
    const urlWhen = searchParams.get('when') === 'past' ? 'past' : 'upcoming';
    const urlQ = searchParams.get('q') || '';
    if (urlDist !== districtFilter) setDistrictFilter(urlDist);
    if (urlWhen !== when) setWhen(urlWhen);
    if (urlQ !== q) { setQ(urlQ); setDebouncedQ(urlQ); }
  }, [searchParams]);

  useEffect(() => {
    const tmr = window.setTimeout(() => setDebouncedQ(q), 250);
    return () => window.clearTimeout(tmr);
  }, [q]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (districtFilter !== 'all') next.set('district', districtFilter);
    if (when === 'past') next.set('when', 'past');
    if (debouncedQ.trim()) next.set('q', debouncedQ.trim());
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [districtFilter, when, debouncedQ]);

  useEffect(() => {
    if (!hostOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHostOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hostOpen]);

  const loadEvents = async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (category !== 'all') p.set('category', category);
      if (districtFilter !== 'all') p.set('district', districtFilter);
      if (debouncedQ.trim()) p.set('q', debouncedQ.trim());
      p.set('when', when);
      const qs = p.toString();
      const [eRes, pRes] = await Promise.all([
        api<{ events: NomadyEvent[] }>(`/api/events${qs ? `?${qs}` : ''}`, signal ? { signal } : undefined),
        api<{ polls: Poll[] }>('/api/polls?scope=events', signal ? { signal } : undefined),
      ]);
      setEvents(eRes.events || []);
      setPolls(pRes.polls || []);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setEvents([]);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadEvents(controller.signal);
    return () => controller.abort();
  }, [category, districtFilter, when, debouncedQ]);

  const handleRsvp = (evId: number) => {
    openAuthThen(async () => {
      try {
        const res = await api<{ going: boolean; rsvp_count: number; ticket_code: string | null }>(`/api/events/${evId}/rsvp`, {
          method: 'POST',
        });
        setEvents((prev) =>
          prev.map((ev) =>
            ev.id === evId
              ? {
                  ...ev,
                  rsvp_count: res.rsvp_count,
                  user_rsvp: res.going ? { ticket_code: res.ticket_code || 'NMD', status: 'going' } : null,
                }
              : ev
          )
        );
        notify(
          res.going
            ? lang === 'pl'
              ? `Udział potwierdzony! Bilet: ${res.ticket_code}`
              : `RSVP confirmed! Ticket: ${res.ticket_code}`
            : lang === 'pl'
              ? 'Anulowano udział'
              : 'RSVP cancelled',
          'info'
        );
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handleUpvote = (evId: number) => {
    openAuthThen(async () => {
      try {
        const res = await api<{ voted: boolean; count: number }>('/api/votes', {
          method: 'POST',
          body: JSON.stringify({ target_type: 'event', target_id: evId }),
        });
        setEvents((prev) => prev.map((e) => (e.id === evId ? { ...e, voted: res.voted, upvotes_count: res.count } : e)));
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handlePollVote = (pollId: number, optionId: string) => {
    openAuthThen(async () => {
      try {
        const res = await api<{ poll: Poll }>('/api/votes', {
          method: 'POST',
          body: JSON.stringify({ target_type: 'poll', target_id: pollId, option_id: optionId }),
        });
        setPolls((prev) => prev.map((p) => (p.id === pollId ? res.poll : p)));
        notify(lang === 'pl' ? 'Głos oddany!' : 'Vote counted!');
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    const { valid, error } = validatePhotoFiles([file], lang);
    if (error) notify(error, 'err');
    if (!valid.length) return;

    setUploadingCover(true);
    try {
      const fd = new FormData();
      fd.append('files', valid[0]);
      const res = await api<{ urls: string[] }>('/api/upload', { method: 'POST', body: fd });
      if (res.urls?.[0]) {
        setCoverImage(res.urls[0]);
        notify(lang === 'pl' ? 'Zdjęcie wydarzenia wgrane!' : 'Cover image uploaded!');
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const startMs = new Date(startAt).getTime();
    let computedEnd = endAt.trim();
    if (!computedEnd && Number.isFinite(startMs)) {
      const endDt = new Date(startMs + 3 * 3600000);
      const pad = (n: number) => String(n).padStart(2, '0');
      computedEnd = `${endDt.getFullYear()}-${pad(endDt.getMonth() + 1)}-${pad(endDt.getDate())}T${pad(endDt.getHours())}:${pad(endDt.getMinutes())}`;
    }
    if (!computedEnd || new Date(computedEnd).getTime() <= startMs) {
      notify(lang === 'pl' ? 'Godzina zakończenia musi być późniejsza niż rozpoczęcia.' : 'End date/time must be after start date/time.', 'err');
      return;
    }
    openVerifiedThen(async () => {
      setSubmittingHost(true);
      try {
        await api('/api/events', {
          method: 'POST',
          body: JSON.stringify({
            title_en: titleEn,
            title_pl: titlePl || titleEn,
            description_en: descEn,
            description_pl: descPl || descEn,
            category: evCat,
            district: evDist,
            venue,
            address: address.trim() || `${venue}, ${evDist}, Warsaw`,
            start_at: startAt,
            end_at: computedEnd,
            price_pln: Math.max(0, Number(pricePln) || 0),
            capacity: Number(capacity) || 40,
            cover_image: coverImage,
          }),
        });
        setHostOpen(false);
        setTitleEn('');
        setTitlePl('');
        setDescEn('');
        setDescPl('');
        setVenue('');
        setAddress('');
        setEndAt('');
        setPricePln('0');
        setCoverImage('/media/events/ev_01.jpg');
        notify(lang === 'pl' ? 'Wydarzenie opublikowane!' : 'Event created in Warsaw!');
        loadEvents();
      } catch (err) {
        notify((err as Error).message, 'err');
      } finally {
        setSubmittingHost(false);
      }
    });
  };

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-nomad-green">
              {lang === 'pl' ? 'Warszawa · Spotkania' : 'Warsaw Gatherings'}
            </span>
            <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight mt-1 leading-tight">{t.events.title}</h1>
            <p className="text-xs sm:text-base text-ink-secondary mt-1">{t.events.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => openVerifiedThen(() => setHostOpen(true))}
            className="inline-flex items-center gap-2 px-5 h-10 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shadow-sm transition self-start whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            {t.events.hostEvent}
          </button>
        </div>

        {/* Upcoming / Past Tabs + Search + Category & District Filter Pills */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex items-center bg-white border border-surface-border rounded-full p-1 h-10 self-start">
              {(['upcoming', 'past'] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setWhen(tabKey)}
                  className={`h-8 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition ${
                    when === tabKey ? 'bg-nomad-green text-white shadow-sm' : 'text-ink-secondary hover:text-nomad-greenDark'
                  }`}
                >
                  {tabKey === 'upcoming'
                    ? lang === 'pl' ? 'Nadchodzące' : 'Upcoming'
                    : lang === 'pl' ? 'Minione' : 'Past'}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <div className="flex-1 sm:w-64 h-10 flex items-center gap-2 px-3.5 rounded-full border border-surface-border bg-white">
                <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={lang === 'pl' ? 'Szukaj wydarzenia...' : 'Search event, venue, vibe...'}
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
                {q && (
                  <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="text-ink-muted hover:text-ink-primary">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="w-full sm:w-52 shrink-0">
                <CustomSelect
                  value={districtFilter}
                  onChange={setDistrictFilter}
                  align="right"
                  minMenuWidth={240}
                  searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                  triggerClassName="w-full h-10 px-4 rounded-full text-xs font-bold border border-surface-border bg-white text-ink-primary"
                  options={[
                    { value: 'all', label: t.home.allDistricts },
                    ...districts.map((d) => ({
                      value: d.name,
                      label: d.name,
                      description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
                    })),
                  ]}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 pb-0.5 sm:flex-wrap sm:overflow-visible sm:pr-0">
            {['all', 'Rooftop Party', 'Gear Swap', 'Coworking', 'Social Mixer', 'Outdoor'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold border shrink-0 transition ${
                  category === cat ? 'bg-nomad-green text-white border-nomad-green shadow-sm' : 'bg-white border-surface-border text-ink-secondary hover:border-nomad-green/40 hover:text-nomad-greenDark'
                }`}
              >
                {cat === 'all' ? t.home.modeAll : translateEventCategory(cat, lang)}
              </button>
            ))}
          </div>
        </div>

        {/* Community Poll */}
        {polls.map((poll) => {
          const totalVotes = poll.options.reduce((a, o) => a + o.votes, 0) || 1;
          return (
            <div key={poll.id} className="p-6 rounded-3xl bg-nomad-greenSoft border border-nomad-green/25 text-ink-primary shadow-sm space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-nomad-green">{t.events.pollTitle}</div>
              <h2 className="font-display text-xl font-bold text-nomad-greenDark">{pickLang(poll.question_en, poll.question_pl, lang)}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {poll.options.map((opt) => {
                  const pct = Math.round((opt.votes / totalVotes) * 100);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={poll.user_voted}
                      onClick={() => handlePollVote(poll.id, opt.id)}
                      className="relative overflow-hidden text-left p-3.5 rounded-2xl border border-nomad-green/20 bg-white/90 hover:bg-white hover:border-nomad-green/50 shadow-[0_1px_2px_rgba(22,82,59,0.04)] transition disabled:cursor-default"
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-nomad-green/20 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="min-w-0 leading-snug text-ink-primary">{pickLang(opt.label_en, opt.label_pl, lang)}</span>
                        <span className="whitespace-nowrap shrink-0 tabular-nums text-nomad-greenDark">{pct}% ({opt.votes})</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Events Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-3xl bg-white border border-surface-border overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-surface-muted" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/3 bg-surface-muted rounded" />
                  <div className="h-5 w-3/4 bg-surface-muted rounded" />
                  <div className="h-3 w-full bg-surface-muted rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white border border-surface-border text-center space-y-3">
            <p className="text-sm font-semibold text-ink-secondary">
              {lang === 'pl'
                ? 'Brak wydarzeń spełniających wybrane kryteria w Warszawie.'
                : 'No Warsaw events match your selected filters.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setDistrictFilter('all');
                setQ('');
                setWhen('upcoming');
              }}
              className="px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
            >
              {t.market.clearFilters}
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => {
            const evPast = new Date(ev.start_at) < new Date();
            return (
            <div
              key={ev.id}
              className="rounded-3xl bg-white border border-surface-border overflow-hidden shadow-sm hover:shadow-airbnb-hover transition flex flex-col"
            >
              <Link to={`/events/${ev.id}`} className="relative aspect-[16/10] overflow-hidden block">
                <img src={ev.cover_image} alt={ev.title_en} className="w-full h-full object-cover" />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-nomad-greenDark/85 backdrop-blur-sm text-white text-xs font-bold">
                  {translateEventCategory(ev.category, lang)}
                </span>
                <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-white/95 text-ink-primary text-xs font-bold">
                  {ev.price_pln > 0 ? formatMoney(ev.price_pln, currency, eurRate) : lang === 'pl' ? 'Wstęp wolny' : 'Free'}
                </span>
              </Link>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-nomad-green flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(ev.start_at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <Link to={`/events/${ev.id}`} className="font-display font-bold text-lg leading-snug line-clamp-2 min-h-[3.1rem] hover:text-nomad-green">
                    {pickLang(ev.title_en, ev.title_pl, lang)}
                  </Link>
                  <p className="text-xs text-ink-secondary line-clamp-2 min-h-[2rem]">
                    {pickLang(ev.description_en, ev.description_pl, lang)}
                  </p>
                  <div className="text-xs text-ink-muted flex items-center gap-1 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{ev.venue} · {ev.district}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpvote(ev.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border ${
                      ev.voted ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green' : 'bg-surface-bg border-surface-border hover:border-nomad-green/40'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> {ev.upvotes_count}
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-ink-muted flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {ev.rsvp_count}/{ev.capacity}
                    </span>
                    <button
                      type="button"
                      disabled={evPast}
                      onClick={() => handleRsvp(ev.id)}
                      className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition disabled:opacity-55 ${
                        evPast
                          ? 'bg-surface-muted text-ink-muted cursor-not-allowed'
                          : ev.user_rsvp
                            ? 'bg-nomad-emerald text-white'
                            : 'bg-nomad-green text-white hover:bg-nomad-greenDark'
                      }`}
                    >
                      {evPast ? (
                        lang === 'pl' ? 'Zakończone' : 'Ended'
                      ) : ev.user_rsvp ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {t.events.going}
                        </span>
                      ) : (
                        t.events.rsvpNow
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Host Event Modal (Portaled Bottom Sheet on Mobile above Navbar) */}
      {hostOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setHostOpen(false)}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-label={t.events.hostEvent}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleHostSubmit}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-cinema max-h-[90vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1 sm:hidden" />
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">{t.events.hostEvent}</h3>
                <button type="button" onClick={() => setHostOpen(false)} className="p-2 rounded-full bg-surface-muted">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder={lang === 'pl' ? 'Tytuł wydarzenia (angielski) *' : 'Event Title (English) *'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <input
                value={titlePl}
                onChange={(e) => setTitlePl(e.target.value)}
                placeholder={lang === 'pl' ? 'Tytuł (polski · opcjonalnie)' : 'Polish Title (optional)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <textarea
                required
                rows={2}
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                placeholder={lang === 'pl' ? 'Opis spotkania (angielski) *' : 'What happens at this gathering? *'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <textarea
                rows={2}
                value={descPl}
                onChange={(e) => setDescPl(e.target.value)}
                placeholder={lang === 'pl' ? 'Opis (polski · opcjonalnie)' : 'Polish Description (optional)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <CustomSelect
                  value={evCat}
                  onChange={setEvCat}
                  ariaLabel={lang === 'pl' ? 'Kategoria wydarzenia' : 'Event Category'}
                  searchable={false}
                  triggerClassName="w-full px-3 py-2 rounded-xl border border-surface-border text-sm font-medium bg-white"
                  options={['Rooftop Party', 'Gear Swap', 'Coworking', 'Social Mixer', 'Outdoor'].map((c) => ({
                    value: c,
                    label: translateEventCategory(c, lang),
                  }))}
                />
                <CustomSelect
                  value={evDist}
                  onChange={setEvDist}
                  ariaLabel={lang === 'pl' ? 'Dzielnica' : 'District'}
                  minMenuWidth={230}
                  searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                  triggerClassName="w-full px-3 py-2 rounded-xl border border-surface-border text-sm font-medium bg-white"
                  options={districts.map((d) => ({
                    value: d.name,
                    label: d.name,
                    description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
                  }))}
                />
              </div>
              <input
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder={lang === 'pl' ? 'Miejsce (np. Koneser, Powiśle)' : 'Venue (e.g. Koneser Courtyard)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={lang === 'pl' ? 'Dokładny adres (opcjonalnie · np. ul. Mokotowska 12)' : 'Street address (optional · e.g. ul. Mokotowska 12)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-ink-secondary block">
                    {lang === 'pl' ? 'Początek (data i godzina)' : 'Start Date & Time'}
                  </span>
                  <CustomDateTimePicker
                    value={startAt}
                    onChange={setStartAt}
                    minDate={new Date().toISOString().slice(0, 10)}
                    lang={lang}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-ink-secondary block">
                    {lang === 'pl' ? 'Koniec (opcjonalnie · +3h)' : 'End Date & Time (optional)'}
                  </span>
                  <CustomDateTimePicker
                    value={endAt}
                    onChange={setEndAt}
                    minDate={startAt ? startAt.slice(0, 10) : new Date().toISOString().slice(0, 10)}
                    lang={lang}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-[11px] font-bold text-ink-secondary leading-tight block">
                    {lang === 'pl' ? 'Limit miejsc' : 'Max Capacity'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder={lang === 'pl' ? 'Limit miejsc' : 'Capacity'}
                    className="w-full h-[42px] px-3 rounded-xl border border-surface-border text-sm"
                  />
                </label>
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-[11px] font-bold text-ink-secondary leading-tight block">
                    {lang === 'pl' ? 'Cena wstępu (PLN · 0 = darmo)' : 'Ticket Price (PLN · 0 = Free)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={pricePln}
                    onChange={(e) => setPricePln(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-surface-border text-sm"
                  />
                </label>
              </div>
              <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-surface-border bg-surface-bg text-xs font-semibold cursor-pointer hover:border-nomad-green">
                <span>
                  {uploadingCover
                    ? lang === 'pl' ? 'Wgrywanie...' : 'Uploading...'
                    : coverImage.startsWith('/uploads/')
                      ? lang === 'pl' ? '✓ Własne zdjęcie gotowe' : '✓ Custom cover ready'
                      : lang === 'pl'
                        ? 'Wgraj własne zdjęcie (opcjonalnie · maks. 10 MB · tylko zdjęcia)'
                        : 'Upload custom cover photo (optional · max 10 MB · photos only)'}
                </span>
                <input
                  type="file"
                  accept={PHOTO_ACCEPT_ATTR}
                  onChange={(e) => {
                    handleCoverUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
              <button type="submit" disabled={uploadingCover || submittingHost} className="w-full py-3 rounded-2xl bg-nomad-green text-white font-bold text-sm disabled:opacity-50">
                {submittingHost ? '...' : lang === 'pl' ? 'Opublikuj wydarzenie' : 'Publish Event'}
              </button>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
