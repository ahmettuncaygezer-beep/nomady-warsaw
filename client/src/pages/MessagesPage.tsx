import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCheck, MessageSquare, Plus, Search, Send, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { pickLang, translateNomadStatus } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';

interface ConversationItem {
  id: number;
  peer: { id: number; name: string; avatar_url: string; verified: boolean; district: string };
  listing_id: number | null;
  listing_title_en?: string;
  listing_title_pl?: string;
  listing_image?: string | null;
  event_id: number | null;
  event_title_en?: string;
  event_title_pl?: string;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

interface MessageRow {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_avatar: string;
  body: string;
  read_at?: string | null;
  created_at: string;
}

interface PeerCandidate {
  id: number;
  name: string;
  avatar_url: string;
  verified: boolean;
  current_district: string;
  location_status: string;
  location_shared: boolean;
}

function formatTime(iso: string) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const MessagesPage: React.FC = () => {
  const { user, authLoading, lang, openAuthThen, refreshUnread, notify, t } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<number | null>(() => {
    const c = Number(searchParams.get('c'));
    return c || null;
  });
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [peerInactive, setPeerInactive] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [inboxQuery, setInboxQuery] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [peers, setPeers] = useState<PeerCandidate[]>([]);
  const [loadingPeers, setLoadingPeers] = useState(false);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const prevActiveIdRef = useRef<number | null>(null);
  const activeIdRef = useRef<number | null>(activeId);
  activeIdRef.current = activeId;

  const loadConversations = async () => {
    try {
      const res = await api<{ conversations: ConversationItem[] }>('/api/messages/conversations');
      setConversations(res.conversations || []);
      const paramId = Number(searchParams.get('c'));
      if (paramId && res.conversations?.some((c) => c.id === paramId)) {
        setActiveId(paramId);
      } else if (!activeIdRef.current && res.conversations?.length && window.innerWidth >= 768) {
        setActiveId(res.conversations[0].id);
      }
    } catch {
      // ignore
    }
  };

  const loadMessages = async (cid: number, signal?: AbortSignal) => {
    try {
      const res = await api<{ messages: MessageRow[]; peer_inactive?: boolean }>(
        `/api/messages/conversations/${cid}`,
        signal ? { signal } : undefined
      );
      if (signal?.aborted || activeIdRef.current !== cid) return;
      setMessages(res.messages || []);
      setPeerInactive(Boolean(res.peer_inactive));
      setConversations((prev) => prev.map((c) => (c.id === cid ? { ...c, unread_count: 0 } : c)));
      refreshUnread();
    } catch {
      // ignore aborted or transient error
    }
  };

  useEffect(() => {
    const paramId = Number(searchParams.get('c'));
    if (paramId && paramId !== activeId) {
      setActiveId(paramId);
    }
  }, [searchParams]);

  useEffect(() => {
    if (authLoading) return;
    if (!user?.id) {
      setConversations([]);
      setActiveId(null);
      setMessages([]);
      return;
    }
    loadConversations();
  }, [user?.id, authLoading]);

  useEffect(() => {
    if (!user || !activeId) return;
    const controller = new AbortController();
    loadMessages(activeId, controller.signal);
    const poll = () => {
      if (document.visibilityState === 'visible') {
        loadMessages(activeId, controller.signal);
      }
    };
    const msgTimer = setInterval(poll, 4500);
    const convTimer = setInterval(() => {
      if (document.visibilityState === 'visible') loadConversations();
    }, 12000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      controller.abort();
      clearInterval(msgTimer);
      clearInterval(convTimer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [user?.id, activeId]);

  useEffect(() => {
    if (!newChatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewChatOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [newChatOpen]);

  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const switchedThread = prevActiveIdRef.current !== activeId;
    prevActiveIdRef.current = activeId;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (switchedThread || distanceFromBottom < 160) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, activeId]);

  const openNewChatModal = async () => {
    setNewChatOpen(true);
    setLoadingPeers(true);
    try {
      const res = await api<{ peers: PeerCandidate[] }>('/api/messages/peers');
      setPeers(res.peers || []);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setLoadingPeers(false);
    }
  };

  const startChatWithPeer = async (peer: PeerCandidate) => {
    try {
      const res = await api<{ conversation: ConversationItem }>('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ peer_id: peer.id }),
      });
      setNewChatOpen(false);
      await loadConversations();
      setActiveId(res.conversation.id);
      setSearchParams({ c: String(res.conversation.id) });
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  if (authLoading) {
    return (
      <div className="pt-24 max-w-6xl mx-auto px-4">
        <div className="h-[72vh] rounded-3xl bg-white border border-surface-border animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="pt-28 pb-24 max-w-lg mx-auto px-4 text-center space-y-4">
        <MessageSquare className="w-12 h-12 text-nomad-green mx-auto" />
        <h1 className="font-display text-2xl font-extrabold">{t.nav.messages}</h1>
        <p className="text-sm text-ink-secondary">{t.auth.subtitle}</p>
        <button
          type="button"
          onClick={() => openAuthThen()}
          className="px-6 py-3 rounded-full bg-nomad-green text-white text-sm font-bold"
        >
          {t.nav.signIn}
        </button>
      </div>
    );
  }

  const activeConv = conversations.find((c) => c.id === activeId) || null;
  const filteredConvs = inboxQuery.trim()
    ? conversations.filter((c) => {
        const needle = inboxQuery.toLowerCase();
        return (
          c.peer.name.toLowerCase().includes(needle) ||
          (c.listing_title_en || '').toLowerCase().includes(needle) ||
          (c.listing_title_pl || '').toLowerCase().includes(needle) ||
          (c.event_title_en || '').toLowerCase().includes(needle) ||
          (c.event_title_pl || '').toLowerCase().includes(needle) ||
          (c.last_message || '').toLowerCase().includes(needle)
        );
      })
    : conversations;

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!activeId || !clean || sending) return;
    setSending(true);
    try {
      const res = await api<{ message: MessageRow }>(`/api/messages/conversations/${activeId}`, {
        method: 'POST',
        body: JSON.stringify({ body: clean }),
      });
      setDraft('');
      setMessages((prev) => [...prev, res.message]);
      loadConversations();
    } catch (err) {
      notify((err as Error).message || 'Message failed to send', 'err');
    } finally {
      setSending(false);
    }
  };

  const isSocialChat = activeConv && !activeConv.listing_id && !activeConv.event_id;
  const quickReplies = isSocialChat
    ? lang === 'pl'
      ? [
          `Cześć! Masz ochotę na kawę na ${activeConv.peer.district && activeConv.peer.district !== 'Warsaw' ? activeConv.peer.district : 'Śródmieściu'}?`,
          'Coworking dzisiaj w okolicy?',
          'Może krótkie spotkanie po pracy?',
        ]
      : [
          `Hey! Up for coffee in ${activeConv.peer.district && activeConv.peer.district !== 'Warsaw' ? activeConv.peer.district : 'Warsaw'}?`,
          'Coworking nearby today?',
          'Free for a quick meetup later?',
        ]
    : lang === 'pl'
      ? ['Czy nadal aktualne?', 'Spotkamy się przy Metro Świętokrzyska?', 'Mogę odebrać dzisiaj po 17:00']
      : ['Is this still available?', 'Can we meet at Metro Świętokrzyska?', 'I can pick up today after 17:00'];

  return (
    <div className="pt-14 sm:pt-16 pb-[64px] md:pb-4 bg-surface-bg text-ink-primary h-[100svh] flex flex-col overflow-hidden">
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex-1 min-h-0">
        <div className="h-full rounded-2xl sm:rounded-3xl bg-white border border-surface-border shadow-airbnb overflow-hidden grid grid-cols-1 md:grid-cols-12 grid-rows-1">
          {/* Left Column: Conversations List */}
          <div className={`${activeId ? 'hidden md:flex' : 'flex'} md:col-span-4 min-h-0 h-full overflow-hidden flex-col border-r border-surface-border`}>
            <div className="p-4 border-b border-surface-border space-y-3 shrink-0 bg-white">
              <div className="flex items-center justify-between gap-2">
                <h1 className="font-display font-bold text-lg">{t.nav.messages}</h1>
                <button
                  type="button"
                  onClick={openNewChatModal}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-ink-primary hover:bg-cinema-elevated text-white text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'pl' ? 'Nowy czat' : 'New Chat'}
                </button>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-surface-bg border border-surface-border">
                <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <input
                  value={inboxQuery}
                  onChange={(e) => setInboxQuery(e.target.value)}
                  placeholder={lang === 'pl' ? 'Szukaj rozmów...' : 'Search conversations...'}
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-surface-border">
              {filteredConvs.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-ink-muted">
                    {lang === 'pl' ? 'Brak rozmów.' : 'No conversations yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewChatModal}
                    className="px-4 py-2 rounded-full bg-nomad-green text-white text-xs font-bold"
                  >
                    {lang === 'pl' ? 'Napisz do nomada' : 'Start a Chat'}
                  </button>
                </div>
              ) : (
                filteredConvs.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveId(c.id);
                      setSearchParams({ c: String(c.id) });
                    }}
                    className={`w-full p-3.5 text-left flex items-start gap-3 hover:bg-surface-bg transition ${
                      activeId === c.id ? 'bg-surface-bg border-l-4 border-l-nomad-green' : ''
                    }`}
                  >
                    <UserAvatar src={c.peer.avatar_url} name={c.peer.name} sizeClass="w-11 h-11 text-sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm truncate flex items-center gap-1">
                          {c.peer.name}
                          {c.peer.verified && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />}
                        </span>
                        {c.unread_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-nomad-green text-white text-[10px] font-bold">
                            {c.unread_count}
                          </span>
                        )}
                      </div>
                      {c.listing_title_en && (
                        <div className="text-[11px] font-semibold text-nomad-green truncate">
                          {pickLang(c.listing_title_en, c.listing_title_pl, lang)}
                        </div>
                      )}
                      {c.event_title_en && (
                        <div className="text-[11px] font-semibold text-nomad-emerald truncate">
                          {pickLang(c.event_title_en, c.event_title_pl, lang)}
                        </div>
                      )}
                      <div className="text-xs text-ink-muted truncate mt-0.5">{c.last_message || '...'}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Active Chat Pane (Native Full-Screen Sheet on Mobile, Right Pane on Desktop) */}
          <div
            className={`${
              activeId
                ? 'fixed inset-0 z-[60] bg-white flex flex-col md:static md:inset-auto md:z-auto'
                : 'hidden md:flex'
            } md:col-span-8 min-h-0 h-full overflow-hidden flex-col`}
          >
            {activeConv ? (
              <>
                {/* Chat Header */}
                <div className="p-3.5 sm:p-4 border-b border-surface-border flex items-center justify-between gap-3 bg-surface-bg shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(null);
                        setSearchParams({});
                      }}
                      aria-label="Back to inbox"
                      className="md:hidden p-2 rounded-full bg-white border border-surface-border shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <Link to={`/u/${activeConv.peer.id}`} className="flex items-center gap-3 min-w-0 group">
                      <UserAvatar src={activeConv.peer.avatar_url} name={activeConv.peer.name} sizeClass="w-10 h-10 text-xs" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate group-hover:text-nomad-green flex items-center gap-1">
                          {activeConv.peer.name}
                          {activeConv.peer.verified && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {activeConv.peer.district && activeConv.peer.district !== 'Warsaw'
                            ? `${activeConv.peer.district} · ${lang === 'pl' ? 'Warszawa' : 'Warsaw'}`
                            : lang === 'pl'
                              ? 'Warszawa'
                              : 'Warsaw'}
                        </div>
                      </div>
                    </Link>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeConv.listing_id && (
                      <Link
                        to={`/listing/${activeConv.listing_id}`}
                        className="px-3 py-1.5 rounded-full bg-white border border-surface-border text-xs font-bold hover:bg-surface-muted"
                      >
                        {t.map.viewListing}
                      </Link>
                    )}
                    {activeConv.event_id && (
                      <Link
                        to={`/events/${activeConv.event_id}`}
                        className="px-3 py-1.5 rounded-full bg-white border border-surface-border text-xs font-bold hover:bg-surface-muted"
                      >
                        {lang === 'pl' ? 'Wydarzenie' : 'Event'}
                      </Link>
                    )}
                  </div>
                </div>

                {/* Scrollable Message Thread */}
                <div ref={messagesScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3 bg-surface-bg/50">
                  {messages.length === 0 && (
                    <div className="text-center text-xs text-ink-muted py-12">
                      {lang === 'pl'
                        ? `Napisz pierwszą wiadomość do ${activeConv.peer.name}!`
                        : `Say hello to ${activeConv.peer.name} — pick a quick reply or type below.`}
                    </div>
                  )}
                  {messages.map((m) => {
                    const mine = m.sender_id === user.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] sm:max-w-[74%] px-4 py-2.5 rounded-2xl text-sm shadow-sm ${
                            mine
                              ? 'bg-ink-primary text-white rounded-br-sm'
                              : 'bg-white border border-surface-border text-ink-primary rounded-bl-sm'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-white/60' : 'text-ink-muted'}`}>
                            <span>{formatTime(m.created_at)}</span>
                            {mine && (m.read_at ? <CheckCheck className="w-3 h-3 text-nomad-emerald" /> : <Check className="w-3 h-3" />)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pinned Bottom Composer (Always visible, never clipped!) */}
                <div className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-surface-border bg-white space-y-2 shrink-0">
                  {peerInactive ? (
                    <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-xs text-ink-muted text-center">
                      {lang === 'pl'
                        ? 'Konto drugiego użytkownika jest nieaktywne — nie można wysyłać wiadomości.'
                        : 'This member account is currently inactive — new messages are disabled.'}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 text-[11px] text-ink-muted px-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />
                        <span className="line-clamp-1 sm:line-clamp-none">
                          {lang === 'pl'
                            ? 'Ochrona czatu: udostępnianie numerów telefonów, linków komunikatorów i wulgaryzmów jest automatycznie blokowane.'
                            : 'Chat protection: phone numbers, external messaging links & profanity are automatically blocked.'}
                        </span>
                      </div>
                      <div className="flex gap-2 overflow-x-auto no-scrollbar mobile-scroll-fade pr-6">
                        {quickReplies.map((qr) => (
                          <button
                            key={qr}
                            type="button"
                            disabled={sending}
                            onClick={() => sendMessage(qr)}
                            className="px-3 py-1 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-[11px] font-semibold shrink-0 disabled:opacity-50"
                          >
                            {qr}
                          </button>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          sendMessage(draft);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder={lang === 'pl' ? 'Napisz wiadomość...' : 'Write a message...'}
                          className="flex-1 min-w-0 px-4 py-2.5 rounded-full border border-surface-border text-sm bg-surface-bg focus:bg-white focus:outline-none focus:ring-2 focus:ring-nomad-green"
                        />
                        <button
                          type="submit"
                          disabled={!draft.trim() || sending}
                          aria-label={lang === 'pl' ? 'Wyślij wiadomość' : 'Send message'}
                          className="w-11 h-11 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white flex items-center justify-center shrink-0 transition disabled:opacity-40"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-sm text-ink-muted gap-3 p-6">
                <MessageSquare className="w-10 h-10 text-ink-muted/40" />
                <p>{lang === 'pl' ? 'Wybierz rozmowę lub rozpocznij nowy czat.' : 'Select a conversation or start a new chat.'}</p>
                <button
                  type="button"
                  onClick={openNewChatModal}
                  className="px-4 py-2 rounded-full bg-ink-primary text-white text-xs font-bold"
                >
                  + {lang === 'pl' ? 'Nowy czat' : 'New Chat'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Chat Peer Picker Modal (Portaled Bottom Sheet on Mobile) */}
      {newChatOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setNewChatOpen(false)}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Rozpocznij rozmowę z członkiem Nomady' : 'Message a Warsaw Nomad'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-cinema max-h-[82vh] flex flex-col"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1 sm:hidden shrink-0" />
              <div className="flex items-center justify-between shrink-0">
                <h3 className="font-display font-bold text-lg">
                  {lang === 'pl' ? 'Rozpocznij rozmowę z członkiem Nomady' : 'Message a Warsaw Nomad'}
                </h3>
                <button type="button" onClick={() => setNewChatOpen(false)} className="p-2 rounded-full bg-surface-muted">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto space-y-2 flex-1">
                {loadingPeers ? (
                  <p className="text-xs text-ink-muted py-6 text-center">{lang === 'pl' ? 'Ładowanie członków...' : 'Loading members...'}</p>
                ) : peers.length === 0 ? (
                  <p className="text-xs text-ink-muted py-6 text-center">{lang === 'pl' ? 'Brak dostępnych członków do rozmowy.' : 'No members available to message yet.'}</p>
                ) : peers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => startChatWithPeer(p)}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-surface-bg hover:bg-surface-muted border border-surface-border text-left transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar src={p.avatar_url} name={p.name} sizeClass="w-10 h-10 text-xs" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate flex items-center gap-1">
                          {p.name}
                          {p.verified && <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald" />}
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {p.current_district} {p.location_shared ? `· ${translateNomadStatus(p.location_status, lang)}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-ink-primary text-white text-xs font-bold shrink-0">
                      {lang === 'pl' ? 'Czat' : 'Chat'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
