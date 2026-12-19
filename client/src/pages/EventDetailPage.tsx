import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Edit3, Flag, MapPin, MessageSquare, ShieldCheck, Star, Ticket, Trash2, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { formatMoney, pickLang, translateEventCategory } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';
import { WarsawMap } from '../components/WarsawMap';
import { CustomSelect } from '../components/ui/CustomSelect';
import { CustomDateTimePicker } from '../components/ui/CustomDatePicker';
import type { NomadyEvent, Review } from '../types';

export const EventDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, lang, currency, siteSettings, districts, openAuthThen, notify, t } = useApp();
  const eurRate = siteSettings?.eur_rate || 4.3;
  const [event, setEvent] = useState<NomadyEvent | null>(null);

  usePageMeta(
    event ? `${pickLang(event.title_en, event.title_pl, lang)} — Nomady Warsaw` : null,
    event ? pickLang(event.description_en, event.description_pl, lang).slice(0, 155) : null
  );
  const [loading, setLoading] = useState(true);
  const [attendees, setAttendees] = useState<Array<{ id: number; name: string; avatar_url: string; current_district: string }>>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitleEn, setEditTitleEn] = useState('');
  const [editTitlePl, setEditTitlePl] = useState('');
  const [editDescEn, setEditDescEn] = useState('');
  const [editDescPl, setEditDescPl] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editDistrict, setEditDistrict] = useState('Śródmieście');
  const [editStart, setEditStart] = useState('');
  const [editCap, setEditCap] = useState('40');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const loadEventDetail = async () => {
    const res = await api<{ event: NomadyEvent; can_review?: boolean; attendees: typeof attendees; reviews: Review[] }>(`/api/events/${id}`);
    setEvent(res.event);
    setCanReview(Boolean(res.can_review));
    setAttendees(res.attendees || []);
    setReviews(res.reviews || []);
    setEditTitleEn(res.event.title_en || '');
    setEditTitlePl(res.event.title_pl || res.event.title_en || '');
    setEditDescEn(res.event.description_en || '');
    setEditDescPl(res.event.description_pl || res.event.description_en || '');
    setEditVenue(res.event.venue || '');
    setEditDistrict(res.event.district || 'Śródmieście');
    setEditStart((res.event.start_at || '').slice(0, 16));
    setEditCap(String(res.event.capacity || 40));
  };

  useEffect(() => {
    setLoading(true);
    loadEventDetail()
      .catch(() => setEvent(null))
      .finally(() => setLoading(false));
  }, [id, user?.id]);

  useEffect(() => {
    if (!editOpen && !reportOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditOpen(false);
        setReportOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editOpen, reportOpen]);

  if (loading) {
    return (
      <div className="pt-24 max-w-5xl mx-auto px-4 pb-20 animate-pulse space-y-6">
        <div className="h-6 w-36 bg-surface-muted rounded-xl" />
        <div className="h-[380px] bg-surface-muted rounded-3xl" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="pt-28 text-center space-y-3">
        <p className="font-display font-bold text-xl">
          {lang === 'pl' ? 'Nie znaleziono wydarzenia' : 'Event not found'}
        </p>
        <Link to="/events" className="text-sm font-bold underline">
          {lang === 'pl' ? 'Powrót do wydarzeń' : 'Back to Events'}
        </Link>
      </div>
    );
  }

  const isPast = new Date(event.start_at) < new Date();

  const toggleRsvp = () => {
    if (isPast) return;
    openAuthThen(async () => {
      try {
        const res = await api<{ going: boolean; rsvp_count: number; ticket_code: string | null }>(`/api/events/${event.id}/rsvp`, {
          method: 'POST',
        });
        await loadEventDetail();
        notify(
          res.going
            ? lang === 'pl'
              ? `Udział potwierdzony (${res.ticket_code})`
              : `RSVP confirmed (${res.ticket_code})`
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

  const handleDeleteEvent = async () => {
    if (!window.confirm(lang === 'pl' ? 'Na pewno usunąć to wydarzenie?' : 'Permanently delete this event?')) return;
    try {
      await api(`/api/events/${event.id}`, { method: 'DELETE' });
      notify(lang === 'pl' ? 'Wydarzenie usunięte.' : 'Event deleted.', 'info');
      navigate('/events');
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setReporting(true);
    try {
      await api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'event', target_id: event.id, reason: reportReason.trim() }),
      });
      setReportOpen(false);
      setReportReason('');
      notify(lang === 'pl' ? 'Zgłoszenie wysłane do moderacji.' : 'Event report sent to moderation.');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setReporting(false);
    }
  };

  const handleMessageOrganizer = () => {
    openAuthThen(async (loggedInUser) => {
      if (loggedInUser.id === event.organizer_id) {
        notify(lang === 'pl' ? 'Jesteś organizatorem tego wydarzenia.' : 'You are the organizer of this event.', 'info');
        return;
      }
      try {
        const res = await api<{ conversation: { id: number } }>('/api/messages/conversations', {
          method: 'POST',
          body: JSON.stringify({
            peer_id: event.organizer_id,
            event_id: event.id,
            initial_message:
              lang === 'pl'
                ? `Cześć! Pytanie o wydarzenie "${event.title_pl || event.title_en}".`
                : `Hi! Question about "${event.title_en}".`,
          }),
        });
        navigate(`/messages?c=${res.conversation.id}`);
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    openAuthThen(async () => {
      setSubmittingRev(true);
      try {
        const res = await api<{ review: Review }>('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            target_type: 'event',
            target_id: event.id,
            rating: revRating,
            comment: revComment,
          }),
        });
        setReviews((prev) => [res.review, ...prev]);
        setRevComment('');
        notify(lang === 'pl' ? 'Opinia dodana!' : 'Event review published!');
      } catch (err) {
        notify((err as Error).message, 'err');
      } finally {
        setSubmittingRev(false);
      }
    });
  };

  const isOrganizer = Boolean(user && user.id === event.organizer_id);
  const canEditEvent = Boolean(user && (user.id === event.organizer_id || user.role === 'admin'));

  const handleSaveEventEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ event: NomadyEvent }>(`/api/events/${event.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title_en: editTitleEn,
          title_pl: editTitlePl || editTitleEn,
          description_en: editDescEn,
          description_pl: editDescPl || editDescEn,
          venue: editVenue,
          district: editDistrict,
          start_at: editStart || event.start_at,
          capacity: Number(editCap) || 40,
        }),
      });
      setEvent((prev) => (prev ? { ...prev, ...res.event } : prev));
      setEditOpen(false);
      notify(lang === 'pl' ? 'Wydarzenie zaktualizowane!' : 'Event details updated!');
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        <Link to="/events" className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
          <ArrowLeft className="w-4 h-4" /> {t.events.title}
        </Link>

        <div className="rounded-3xl overflow-hidden bg-white border border-surface-border shadow-airbnb">
          <div className="aspect-[4/3] sm:aspect-[16/8] relative overflow-hidden">
            <img src={event.cover_image} alt={event.title_en} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-cinema-bg/85 via-cinema-bg/20 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 text-white space-y-2">
              <span className="px-3 py-1 rounded-full bg-nomad-green text-xs font-bold">
                {translateEventCategory(event.category, lang)}
              </span>
              <h1 className="font-display text-xl sm:text-4xl font-extrabold leading-tight">{pickLang(event.title_en, event.title_pl, lang)}</h1>
            </div>
          </div>

          <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8">
            <div className="md:col-span-8 space-y-6">
              <div className="flex flex-wrap gap-4 text-xs font-bold text-ink-secondary">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-nomad-green" />
                  {new Date(event.start_at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-nomad-green" />
                  {event.venue} · {event.address}
                </span>
              </div>

              <p className="text-base text-ink-secondary leading-relaxed">
                {pickLang(event.description_en, event.description_pl, lang)}
              </p>

              <div className="space-y-3">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-nomad-emerald" />
                  {t.events.attendees} ({event.rsvp_count}/{event.capacity})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {attendees.map((a) => (
                    <Link
                      key={a.id}
                      to={`/u/${a.id}`}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-xs font-semibold transition"
                    >
                      <UserAvatar src={a.avatar_url} name={a.name} sizeClass="w-6 h-6 text-[10px]" />
                      <span>{a.name}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="h-[260px] rounded-2xl overflow-hidden border border-surface-border">
                <WarsawMap events={[event]} center={[event.lat, event.lng]} zoom={14} />
              </div>

              <div className="space-y-4 pt-2 border-t border-surface-border">
                <h3 className="font-display font-bold text-base">
                  {lang === 'pl' ? `Opinie społeczności (${reviews.length})` : `Community Reviews (${reviews.length})`}
                </h3>
                {reviews.map((r) => (
                  <div key={r.id} className="p-4 rounded-2xl bg-surface-bg border border-surface-border text-sm">
                    <div className="font-bold text-xs mb-1 flex items-center gap-1">
                      {r.author_name} · <Star className="w-3 h-3 fill-nomad-amber text-nomad-amber" /> {r.rating}.0
                    </div>
                    <p className="text-ink-secondary">{r.comment}</p>
                  </div>
                ))}

                {isOrganizer ? (
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-xs text-ink-muted">
                    {lang === 'pl'
                      ? 'Jesteś organizatorem tego wydarzenia — nie możesz dodawać opinii o własnym spotkaniu.'
                      : 'You are the organizer of this event and cannot review your own gathering.'}
                  </div>
                ) : !canReview ? (
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-xs text-ink-secondary">
                    {lang === 'pl'
                      ? 'Tylko zweryfikowani uczestnicy z aktywną rezerwacją (RSVP) mogą dodać opinię o wydarzeniu.'
                      : 'Only verified attendees with an RSVP reservation can review this event.'}
                  </div>
                ) : (
                  <form onSubmit={handleReviewSubmit} className="space-y-3 pt-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-ink-secondary">
                        {lang === 'pl' ? 'Ocena:' : 'Rating:'}
                      </span>
                      <div className="w-28">
                        <CustomSelect
                          value={String(revRating)}
                          onChange={(v) => setRevRating(Number(v))}
                          searchable={false}
                          minMenuWidth={120}
                          triggerClassName="w-full px-3 py-1.5 rounded-xl border border-surface-border text-xs font-bold bg-white"
                          options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} ★` }))}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        required
                        value={revComment}
                        onChange={(e) => setRevComment(e.target.value)}
                        placeholder={lang === 'pl' ? 'Podziel się wrażeniami...' : 'Share how this event was...'}
                        className="flex-1 min-w-0 px-4 py-2.5 rounded-full border border-surface-border text-sm"
                      />
                      <button
                        type="submit"
                        disabled={submittingRev}
                        className="px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold shrink-0"
                      >
                        {t.detail.submitReview}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <div className="md:col-span-4 space-y-4">
              <div className="p-5 rounded-2xl bg-surface-bg border border-surface-border space-y-4">
                <Link to={`/u/${event.organizer_id}`} className="flex items-center gap-3 group">
                  <UserAvatar src={event.organizer_avatar} name={event.organizer_name} sizeClass="w-11 h-11 text-sm" />
                  <div>
                    <div className="text-xs text-ink-muted">{lang === 'pl' ? 'Organizator' : 'Hosted by'}</div>
                    <div className="font-bold text-sm flex items-center gap-1 group-hover:text-nomad-green">
                      {event.organizer_name}
                      {Boolean(event.organizer_verified) && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald" />}
                    </div>
                  </div>
                </Link>

                {canEditEvent && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="py-2.5 rounded-2xl bg-white hover:bg-surface-muted border border-surface-border font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {lang === 'pl' ? 'Edytuj' : 'Edit Event'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteEvent}
                      className="py-2.5 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {lang === 'pl' ? 'Usuń' : 'Delete'}
                    </button>
                  </div>
                )}

                {event.user_rsvp && (
                  <div className="p-3 rounded-xl bg-nomad-emerald/15 border border-nomad-emerald/30 text-xs font-bold text-nomad-emerald flex items-center gap-2">
                    <Ticket className="w-4 h-4" />
                    {t.events.ticketCode}: {event.user_rsvp.ticket_code}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isPast}
                  onClick={toggleRsvp}
                  className={`w-full py-3.5 rounded-2xl font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-55 ${
                    isPast
                      ? 'bg-surface-muted text-ink-muted cursor-not-allowed'
                      : event.user_rsvp
                        ? 'bg-ink-primary text-white'
                        : 'bg-nomad-green text-white hover:bg-nomad-greenDark'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isPast
                    ? lang === 'pl' ? 'Wydarzenie zakończone' : 'Event Ended'
                    : event.user_rsvp
                      ? t.events.cancelRsvp
                      : event.price_pln > 0
                        ? lang === 'pl'
                          ? `Rezerwuj miejsce · Płatność na miejscu (${formatMoney(event.price_pln, currency, eurRate)})`
                          : `Reserve Spot · Pay at Door (${formatMoney(event.price_pln, currency, eurRate)})`
                        : t.events.rsvpNow}
                </button>

                <button
                  type="button"
                  onClick={handleMessageOrganizer}
                  className="w-full py-2.5 rounded-2xl bg-white hover:bg-surface-muted border border-surface-border font-bold text-xs flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  {lang === 'pl' ? 'Napisz do organizatora' : 'Message Organizer'}
                </button>

                {!isOrganizer && (
                  <button
                    type="button"
                    onClick={() => openAuthThen(() => setReportOpen(true))}
                    className="w-full py-2 rounded-full text-[11px] font-semibold text-ink-muted hover:text-nomad-green flex items-center justify-center gap-1.5 transition"
                  >
                    <Flag className="w-3 h-3" />
                    {lang === 'pl' ? 'Zgłoś wydarzenie' : 'Report Event'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {editOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setEditOpen(false)}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Edytuj wydarzenie' : 'Edit Event'}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveEventEdit}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-cinema max-h-[90vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{lang === 'pl' ? 'Edytuj wydarzenie' : 'Edit Event'}</h3>
              <button type="button" onClick={() => setEditOpen(false)} className="p-2 rounded-full bg-surface-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-ink-secondary">{lang === 'pl' ? 'Tytuł (EN) *' : 'Title (EN) *'}</span>
              <input
                required
                value={editTitleEn}
                onChange={(e) => setEditTitleEn(e.target.value)}
                placeholder={lang === 'pl' ? 'Tytuł po angielsku' : 'Event Title (EN)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-ink-secondary">{lang === 'pl' ? 'Tytuł (PL)' : 'Title (PL)'}</span>
              <input
                value={editTitlePl}
                onChange={(e) => setEditTitlePl(e.target.value)}
                placeholder={lang === 'pl' ? 'Tytuł po polsku' : 'Event Title (PL)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-ink-secondary">{lang === 'pl' ? 'Opis (EN) *' : 'Description (EN) *'}</span>
              <textarea
                required
                rows={2}
                value={editDescEn}
                onChange={(e) => setEditDescEn(e.target.value)}
                placeholder={lang === 'pl' ? 'Opis po angielsku' : 'Description (EN)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-ink-secondary">{lang === 'pl' ? 'Opis (PL)' : 'Description (PL)'}</span>
              <textarea
                rows={2}
                value={editDescPl}
                onChange={(e) => setEditDescPl(e.target.value)}
                placeholder={lang === 'pl' ? 'Opis po polsku' : 'Description (PL)'}
                className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <CustomSelect
                value={editDistrict}
                onChange={setEditDistrict}
                minMenuWidth={220}
                searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                triggerClassName="w-full px-3 py-2 rounded-xl border border-surface-border text-sm font-medium bg-white"
                options={districts.map((d) => ({
                  value: d.name,
                  label: d.name,
                  description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
                }))}
              />
              <input
                type="number"
                min={5}
                value={editCap}
                onChange={(e) => setEditCap(e.target.value)}
                placeholder={lang === 'pl' ? 'Limit miejsc' : 'Capacity'}
                className="px-3 py-2 rounded-xl border border-surface-border text-sm"
              />
            </div>
            <input
              required
              value={editVenue}
              onChange={(e) => setEditVenue(e.target.value)}
              placeholder={lang === 'pl' ? 'Miejsce' : 'Venue'}
              className="w-full px-4 py-2 rounded-xl border border-surface-border text-sm"
            />
            <CustomDateTimePicker value={editStart} onChange={setEditStart} lang={lang} />
            <button type="submit" className="w-full py-3 rounded-2xl bg-nomad-green text-white font-bold text-sm">
              {lang === 'pl' ? 'Zapisz zmiany' : 'Save Changes'}
            </button>
          </form>
        </div>,
          document.body
        )}

      {reportOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setReportOpen(false)}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Zgłoś wydarzenie' : 'Report Event'}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleReportSubmit}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-cinema"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg flex items-center gap-2">
                  <Flag className="w-4 h-4 text-nomad-green" />
                  {lang === 'pl' ? 'Zgłoś wydarzenie' : 'Report Event'}
                </h3>
                <button type="button" onClick={() => setReportOpen(false)} className="p-2 rounded-full bg-surface-muted">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                required
                minLength={5}
                maxLength={500}
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder={lang === 'pl' ? 'Opisz powód zgłoszenia...' : 'Explain why this event violates community rules...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportOpen(false)} className="px-4 py-2 rounded-full border border-surface-border text-xs font-bold">
                  {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                </button>
                <button type="submit" disabled={reporting} className="px-5 py-2 rounded-full bg-nomad-green text-white text-xs font-bold disabled:opacity-50">
                  {reporting ? '...' : lang === 'pl' ? 'Wyślij zgłoszenie' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
