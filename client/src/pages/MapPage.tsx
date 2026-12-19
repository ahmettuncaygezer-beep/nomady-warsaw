import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCheck,
  Compass,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatMoney, pickLang, translateNomadStatus } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';
import { LiveNomadMarker, WarsawMap } from '../components/WarsawMap';
import type { HandoverHub, Listing, NomadyEvent } from '../types';

interface DirectMessageRow {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_avatar: string;
  body: string;
  read_at?: string | null;
  created_at: string;
}

function formatChatTime(iso: string) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const MapPage: React.FC = () => {
  const { user, lang, currency, siteSettings, districts, openAuthThen, refreshUnread, notify, t } = useApp();
  const navigate = useNavigate();

  const [listings, setListings] = useState<Listing[]>([]);
  const [nomads, setNomads] = useState<LiveNomadMarker[]>([]);
  const [events, setEvents] = useState<NomadyEvent[]>([]);
  const [hubs, setHubs] = useState<HandoverHub[]>([]);
  const [loading, setLoading] = useState(true);

  const [showBuy, setShowBuy] = useState(true);
  const [showRent, setShowRent] = useState(true);
  const [showNomads, setShowNomads] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [showHubs, setShowHubs] = useState(true);
  const [focusDistrict, setFocusDistrict] = useState('all');

  // Instant Direct Chat Modal state
  const [chatPeer, setChatPeer] = useState<LiveNomadMarker | null>(null);
  const [chatConvId, setChatConvId] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<DirectMessageRow[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatPeerInactive, setChatPeerInactive] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const eurRate = siteSettings?.eur_rate || 4.3;

  useEffect(() => {
    setLoading(true);
    api<{ listings: Listing[]; nomads: LiveNomadMarker[]; events: NomadyEvent[]; hubs: HandoverHub[] }>('/api/map')
      .then((res) => {
        setListings(res.listings || []);
        setNomads(res.nomads || []);
        setEvents(res.events || []);
        setHubs(res.hubs || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const visibleListings = useMemo(
    () =>
      listings.filter((l) => {
        if (focusDistrict !== 'all' && l.district !== focusDistrict) return false;
        if (l.mode === 'buy') return showBuy;
        if (l.mode === 'rent') return showRent;
        return showBuy || showRent;
      }),
    [listings, focusDistrict, showBuy, showRent]
  );

  const visibleNomads = useMemo(
    () => (showNomads ? nomads.filter((n) => focusDistrict === 'all' || n.current_district === focusDistrict) : []),
    [showNomads, nomads, focusDistrict]
  );
  const visibleEvents = useMemo(
    () => (showEvents ? events.filter((e) => focusDistrict === 'all' || e.district === focusDistrict) : []),
    [showEvents, events, focusDistrict]
  );
  const visibleHubs = useMemo(
    () => (showHubs ? hubs.filter((h) => focusDistrict === 'all' || h.district === focusDistrict) : []),
    [showHubs, hubs, focusDistrict]
  );

  const activeDistrictObj = useMemo(
    () => districts.find((d) => d.name === focusDistrict),
    [districts, focusDistrict]
  );
  const mapCenter = useMemo<[number, number]>(
    () => (activeDistrictObj ? [activeDistrictObj.lat, activeDistrictObj.lng] : [52.2297, 21.0122]),
    [activeDistrictObj]
  );
  const mapZoom = activeDistrictObj ? 13 : 12;

  const resetMapFilters = () => {
    setFocusDistrict('all');
    setShowBuy(true);
    setShowRent(true);
    setShowNomads(true);
    setShowEvents(true);
    setShowHubs(true);
  };

  const handleQuickGoLive = () => {
    openAuthThen(() => navigate('/dashboard'));
  };

  const closeDirectChat = useCallback(() => {
    setChatPeer(null);
    setChatConvId(null);
    setChatMessages([]);
    setChatPeerInactive(false);
    setChatDraft('');
  }, []);

  const loadDirectMessages = useCallback(
    async (cid: number) => {
      try {
        const res = await api<{ messages: DirectMessageRow[]; peer_inactive?: boolean }>(
          `/api/messages/conversations/${cid}`
        );
        setChatMessages(res.messages || []);
        setChatPeerInactive(Boolean(res.peer_inactive));
        refreshUnread();
      } catch {
        // ignore background poll errors
      }
    },
    [refreshUnread]
  );

  useEffect(() => {
    if (!chatPeer || !chatConvId) return;
    const poll = () => {
      if (document.visibilityState === 'visible') {
        loadDirectMessages(chatConvId);
      }
    };
    const timer = setInterval(poll, 4500);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [chatPeer, chatConvId, loadDirectMessages]);

  useEffect(() => {
    if (!chatPeer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDirectChat();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [chatPeer, closeDirectChat]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatMessages.length, chatConvId]);

  useEffect(() => {
    if (chatPeer && !chatLoading) {
      chatInputRef.current?.focus();
    }
  }, [chatPeer, chatLoading]);

  const handleSelectListing = useCallback((id: number) => navigate(`/listing/${id}`), [navigate]);
  const handleRsvpEvent = useCallback((id: number) => navigate(`/events/${id}`), [navigate]);

  const handleMessageNomad = useCallback(
    (nomad: LiveNomadMarker) => {
      openAuthThen(async (loggedInUser) => {
        if (loggedInUser.id === nomad.id) {
          navigate('/dashboard');
          return;
        }
        setChatPeer(nomad);
        setChatConvId(null);
        setChatMessages([]);
        setChatPeerInactive(false);
        setChatDraft('');
        setChatLoading(true);
        try {
          const res = await api<{ conversation: { id: number } }>('/api/messages/conversations', {
            method: 'POST',
            body: JSON.stringify({ peer_id: nomad.id }),
          });
          const cid = res.conversation.id;
          setChatConvId(cid);
          await loadDirectMessages(cid);
        } catch (err) {
          notify((err as Error).message, 'err');
          setChatPeer(null);
        } finally {
          setChatLoading(false);
        }
      });
    },
    [openAuthThen, navigate, loadDirectMessages, notify]
  );

  const sendDirectMessage = async (text: string) => {
    const clean = text.trim();
    if (!chatConvId || !clean || chatSending) return;
    setChatSending(true);
    try {
      const res = await api<{ message: DirectMessageRow }>(`/api/messages/conversations/${chatConvId}`, {
        method: 'POST',
        body: JSON.stringify({ body: clean }),
      });
      setChatDraft('');
      setChatMessages((prev) => [...prev, res.message]);
      refreshUnread();
    } catch (err) {
      notify((err as Error).message || 'Message failed to send', 'err');
    } finally {
      setChatSending(false);
    }
  };

  return (
    <div className="pt-14 sm:pt-16 min-h-screen bg-surface-bg text-ink-primary flex flex-col mobile-bottom-pad">
      {/* Control Header */}
      <div className="bg-white border-b border-surface-border px-3.5 sm:px-6 py-3 sm:py-4">
        <div className="max-w-[1600px] mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-bold uppercase tracking-widest text-nomad-emerald">
                <span className="w-2 h-2 rounded-full bg-nomad-emerald" />
                {lang === 'pl' ? 'ŻYWA MAPA WARSZAWY' : 'WARSAW LIVE MAP'}
              </div>
              <h1 className="font-display text-[19px] sm:text-3xl font-extrabold tracking-tight leading-tight">{t.map.title}</h1>
              <p className="hidden sm:block text-sm text-ink-secondary">{t.map.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={handleQuickGoLive}
              className={`xl:hidden px-3.5 py-2 rounded-full text-[11px] font-bold whitespace-nowrap transition shrink-0 mt-1 ${
                user?.location_shared
                  ? 'bg-nomad-emerald text-white'
                  : 'bg-nomad-green text-white hover:bg-nomad-greenDark'
              }`}
            >
              {user?.location_shared
                ? lang === 'pl'
                  ? `Na żywo · ${user.current_district}`
                  : `Live · ${user.current_district}`
                : lang === 'pl'
                  ? 'Udostępnij pin'
                  : 'Go live'}
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 pb-0.5 xl:flex-wrap xl:overflow-visible xl:pr-0">
            {[
              { active: showNomads, set: setShowNomads, label: `${t.map.layerNomads} (${nomads.length})`, color: 'bg-nomad-green text-white border-nomad-green' },
              { active: showBuy, set: setShowBuy, label: t.map.layerBuy, color: 'bg-ink-primary text-white border-ink-primary' },
              { active: showRent, set: setShowRent, label: t.map.layerRent, color: 'bg-nomad-amber text-white border-nomad-amber' },
              { active: showEvents, set: setShowEvents, label: `${t.map.layerEvents} (${events.length})`, color: 'bg-nomad-violet text-white border-nomad-violet' },
              { active: showHubs, set: setShowHubs, label: t.map.layerHubs, color: 'bg-cinema-bg text-[#E5D7C3] border-cinema-bg' },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => chip.set((v) => !v)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold border shrink-0 transition ${
                  chip.active ? chip.color : 'bg-white text-ink-secondary border-surface-border'
                }`}
              >
                {chip.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleQuickGoLive}
              className={`hidden xl:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition shrink-0 ${
                user?.location_shared
                  ? 'bg-nomad-emerald text-white hover:bg-nomad-emerald/90'
                  : 'bg-nomad-green text-white hover:bg-nomad-greenDark'
              }`}
            >
              {user?.location_shared
                ? lang === 'pl'
                  ? `Na żywo · ${user.current_district}`
                  : `Live · ${user.current_district}`
                : t.map.shareYours}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Area */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-3.5 sm:p-6">
        {/* Left Live Feed Sidebar */}
        <div className="lg:col-span-4 space-y-4 order-2 lg:order-1 lg:max-h-[75vh] lg:overflow-y-auto lg:pr-1">
          {/* District Quick Filter (All 18 Districts) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 pb-1 lg:flex-wrap lg:overflow-visible lg:pr-0">
            <button
              type="button"
              onClick={() => setFocusDistrict('all')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${
                focusDistrict === 'all' ? 'bg-ink-primary text-white border-ink-primary' : 'bg-white border-surface-border'
              }`}
            >
              {t.home.allDistricts}
            </button>
            {(districts.length
              ? districts.map((d) => d.name)
              : ['Śródmieście', 'Mokotów', 'Powiśle', 'Wola', 'Ochota', 'Praga-Północ', 'Praga-Południe', 'Żoliborz', 'Ursynów']
            ).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setFocusDistrict(d)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${
                  focusDistrict === d ? 'bg-ink-primary text-white border-ink-primary' : 'bg-white border-surface-border'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-32 rounded-3xl bg-white border border-surface-border" />
              <div className="h-32 rounded-3xl bg-white border border-surface-border" />
            </div>
          ) : (
            visibleNomads.length === 0 &&
            visibleEvents.length === 0 &&
            visibleListings.length === 0 && (
              <div className="p-6 rounded-3xl bg-white border border-surface-border text-center space-y-3">
                <Compass className="w-8 h-8 text-ink-muted mx-auto" />
                <p className="text-xs font-semibold text-ink-secondary">
                  {lang === 'pl'
                    ? 'Brak aktywnych elementów dla wybranych filtrów.'
                    : 'No items match the selected map layers or district.'}
                </p>
                <button
                  type="button"
                  onClick={resetMapFilters}
                  className="px-4 py-2 rounded-full bg-ink-primary text-white text-xs font-bold"
                >
                  {t.market.clearFilters}
                </button>
              </div>
            )
          )}

          {/* Nomads Here Now Cards */}
          {visibleNomads.length > 0 && (
            <div className="p-4 rounded-3xl bg-white border border-surface-border space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-nomad-emerald" />
                  {t.map.layerNomads} ({visibleNomads.length})
                </h2>
              </div>
              <div className="space-y-2.5">
                {visibleNomads.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-surface-bg border border-surface-border"
                  >
                    <Link to={`/u/${n.id}`} className="flex items-center gap-2.5 min-w-0 group">
                      <UserAvatar
                        src={n.avatar_url}
                        name={n.name}
                        sizeClass="w-10 h-10 text-xs border-2 border-nomad-emerald"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1 group-hover:text-nomad-green">
                          {n.name}
                          {n.verified && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />}
                        </div>
                        <div className="text-[11px] text-nomad-emerald font-semibold truncate">
                          {n.current_district} · "{translateNomadStatus(n.location_status, lang)}"
                        </div>
                      </div>
                    </Link>
                    {user?.id === n.id ? (
                      <Link
                        to="/dashboard"
                        className="px-3 py-1.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[11px] font-bold hover:bg-nomad-emerald/25 shrink-0 transition"
                      >
                        {lang === 'pl' ? 'Ty' : 'You'}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMessageNomad(n)}
                        className="p-2 rounded-full bg-ink-primary text-white hover:bg-cinema-elevated shrink-0"
                        title={t.map.messageNomad}
                        aria-label={`${t.map.messageNomad} ${n.name}`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upcoming Events Snapshot */}
          {visibleEvents.length > 0 && (
            <div className="p-4 rounded-3xl bg-white border border-surface-border space-y-2.5">
              <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-nomad-violet" />
                {t.map.layerEvents} ({visibleEvents.length})
              </h2>
              {visibleEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}`}
                  className="block p-2.5 rounded-2xl bg-surface-bg hover:bg-surface-muted border border-surface-border transition"
                >
                  <div className="text-[11px] font-bold text-nomad-green">{ev.district} · {ev.venue}</div>
                  <div className="text-xs font-bold text-ink-primary truncate">
                    {pickLang(ev.title_en, ev.title_pl, lang)}
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Listings Snapshot */}
          {visibleListings.length > 0 && (
            <div className="p-4 rounded-3xl bg-white border border-surface-border space-y-2.5">
              <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-nomad-green" />
                {t.nav.marketplace} ({visibleListings.length})
              </h2>
              {visibleListings.slice(0, 8).map((l) => (
                <Link
                  key={l.id}
                  to={`/listing/${l.id}`}
                  className="flex items-center gap-3 p-2 rounded-2xl bg-surface-bg hover:bg-surface-muted border border-surface-border transition"
                >
                  <img src={l.images[0]} alt={l.title_en} className="w-12 h-10 rounded-xl object-cover shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{pickLang(l.title_en, l.title_pl, lang)}</div>
                    <div className="text-[11px] text-ink-muted">{l.district}</div>
                  </div>
                  <span className="text-xs font-extrabold text-nomad-green shrink-0">
                    {l.mode === 'rent'
                      ? `${formatMoney(l.rent_daily_pln, currency, eurRate)}/d`
                      : formatMoney(l.price_pln, currency, eurRate)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right Interactive Map */}
        <div className="lg:col-span-8 order-1 lg:order-2 h-[50vh] min-h-[320px] lg:h-[75vh] mb-1 lg:mb-0 rounded-2xl sm:rounded-3xl overflow-hidden border border-surface-border shadow-airbnb relative z-0 isolate">
          <WarsawMap
            listings={visibleListings}
            nomads={visibleNomads}
            events={visibleEvents}
            hubs={visibleHubs}
            currentUserId={user?.id ?? null}
            center={mapCenter}
            zoom={mapZoom}
            onSelectListing={handleSelectListing}
            onRsvpEvent={handleRsvpEvent}
            onMessageNomad={handleMessageNomad}
          />
        </div>
      </div>

      {/* Instant In-Map Direct Chat Modal */}
      {chatPeer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={closeDirectChat}
            className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${t.map.messageNomad}: ${chatPeer.name}`}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg h-[82vh] sm:h-[580px] max-h-[90vh] rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border shadow-cinema flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-surface-border bg-surface-bg flex items-center justify-between gap-3 shrink-0">
                <Link to={`/u/${chatPeer.id}`} className="flex items-center gap-3 min-w-0 group">
                  <UserAvatar
                    src={chatPeer.avatar_url}
                    name={chatPeer.name}
                    sizeClass="w-10 h-10 text-xs border-2 border-nomad-emerald"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-ink-primary truncate flex items-center gap-1 group-hover:text-nomad-green">
                      {chatPeer.name}
                      {chatPeer.verified && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />}
                    </div>
                    <div className="text-[11px] text-nomad-emerald font-semibold truncate">
                      ● {chatPeer.current_district} · "{translateNomadStatus(chatPeer.location_status, lang)}"
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-1.5 shrink-0">
                  {chatConvId && (
                    <Link
                      to={`/messages?c=${chatConvId}`}
                      onClick={closeDirectChat}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-surface-border hover:border-ink-primary text-[11px] font-bold text-ink-primary transition"
                    >
                      <span>{lang === 'pl' ? 'Skrzynka' : 'Full Inbox'}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={closeDirectChat}
                    aria-label="Close chat"
                    className="p-2 rounded-full bg-white border border-surface-border hover:bg-surface-muted text-ink-primary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Message Thread */}
              <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-surface-bg/50">
                {chatLoading ? (
                  <div className="space-y-3 animate-pulse py-4">
                    <div className="h-10 w-2/3 rounded-2xl bg-surface-muted" />
                    <div className="h-10 w-1/2 rounded-2xl bg-surface-muted ml-auto" />
                  </div>
                ) : chatMessages.length === 0 ? (
                  <div className="text-center text-xs text-ink-muted py-10 space-y-1.5">
                    <MessageSquare className="w-8 h-8 text-nomad-emerald/60 mx-auto" />
                    <p className="font-semibold text-ink-secondary">
                      {lang === 'pl'
                        ? `Napisz do ${chatPeer.name} w dzielnicy ${chatPeer.current_district}`
                        : `Say hello to ${chatPeer.name} in ${chatPeer.current_district}`}
                    </p>
                    <p>
                      {lang === 'pl'
                        ? 'Wybierz szybką wiadomość lub wpisz własną poniżej.'
                        : 'Pick a quick meetup prompt or write your own message below.'}
                    </p>
                  </div>
                ) : (
                  chatMessages.map((m) => {
                    const mine = m.sender_id === user?.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm shadow-sm ${
                            mine
                              ? 'bg-ink-primary text-white rounded-br-sm'
                              : 'bg-white border border-surface-border text-ink-primary rounded-bl-sm'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-white/60' : 'text-ink-muted'}`}>
                            <span>{formatChatTime(m.created_at)}</span>
                            {mine && (m.read_at ? <CheckCheck className="w-3 h-3 text-nomad-emerald" /> : <Check className="w-3 h-3" />)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Composer */}
              <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-surface-border bg-white space-y-2.5 shrink-0">
                {chatPeerInactive ? (
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-xs text-ink-muted text-center">
                    {lang === 'pl'
                      ? 'Konto użytkownika jest nieaktywne.'
                      : 'This member account is currently inactive.'}
                  </div>
                ) : (
                  <>
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                      {(lang === 'pl'
                        ? [
                            `Cześć! Masz ochotę na kawę na ${chatPeer.current_district}?`,
                            'Coworking dzisiaj w okolicy?',
                            'Może krótkie spotkanie?',
                          ]
                        : [
                            `Hey! Up for coffee in ${chatPeer.current_district}?`,
                            'Coworking nearby today?',
                            'Free for a quick meetup?',
                          ]
                      ).map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          disabled={chatSending || chatLoading || !chatConvId}
                          onClick={() => sendDirectMessage(qr)}
                          className="px-3 py-1 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-[11px] font-semibold shrink-0 disabled:opacity-50"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendDirectMessage(chatDraft);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        ref={chatInputRef}
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        disabled={chatLoading || !chatConvId}
                        placeholder={lang === 'pl' ? `Napisz do ${chatPeer.name}...` : `Message ${chatPeer.name}...`}
                        className="flex-1 min-w-0 px-4 py-2.5 rounded-full border border-surface-border text-sm bg-surface-bg focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={!chatDraft.trim() || chatSending || chatLoading || !chatConvId}
                        aria-label="Send message"
                        className="w-10 h-10 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white flex items-center justify-center shrink-0 transition disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
