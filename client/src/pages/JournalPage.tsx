import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Search, ThumbsUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { pickLang, translateJournalCategory } from '../i18n/translations';
import type { Article } from '../types';

interface JournalPoll {
  id: number;
  question_en: string;
  question_pl: string;
  options: Array<{ id: string; label_en: string; label_pl: string; votes: number }>;
  user_voted: boolean;
}

export const JournalPage: React.FC = () => {
  const { lang, openAuthThen, notify, t } = useApp();
  const [articles, setArticles] = useState<Article[]>([]);
  const [polls, setPolls] = useState<JournalPoll[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');

  useEffect(() => {
    const tmr = window.setTimeout(() => setDebouncedQ(q), 250);
    return () => window.clearTimeout(tmr);
  }, [q]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const p = new URLSearchParams();
    if (category !== 'all') p.set('category', category);
    if (debouncedQ.trim()) p.set('q', debouncedQ.trim());
    const qs = p.toString();

    Promise.all([
      api<{ articles: Article[] }>(`/api/journal${qs ? `?${qs}` : ''}`, { signal: controller.signal }),
      api<{ polls: JournalPoll[] }>('/api/polls?scope=journal', { signal: controller.signal }),
    ])
      .then(([aRes, pRes]) => {
        setArticles(aRes.articles || []);
        setPolls(pRes.polls || []);
      })
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') setArticles([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [category, debouncedQ]);

  const handleUpvote = (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    openAuthThen(async () => {
      try {
        const res = await api<{ voted: boolean; count: number }>('/api/votes', {
          method: 'POST',
          body: JSON.stringify({ target_type: 'article', target_id: id }),
        });
        setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, voted: res.voted, upvotes_count: res.count } : a)));
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handlePollVote = (pollId: number, optionId: string) => {
    openAuthThen(async () => {
      try {
        const res = await api<{ poll: JournalPoll }>('/api/votes', {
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

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-nomad-emerald">
              <BookOpen className="w-3.5 h-3.5 inline mr-1" />{' '}
              {lang === 'pl' ? 'MAGAZYN MIEJSKI WARSZAWY' : 'WARSAW FIELD MAGAZINE'}
            </span>
            <h1 className="font-display text-2xl sm:text-5xl font-extrabold tracking-tight mt-1">{t.journal.title}</h1>
            <p className="text-xs sm:text-base text-ink-secondary mt-1">{t.journal.subtitle}</p>
          </div>

          <div className="w-full sm:w-72 flex items-center gap-2 px-4 py-2.5 rounded-full border border-surface-border bg-white">
            <Search className="w-4 h-4 text-ink-muted shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={lang === 'pl' ? 'Szukaj poradnika, dzielnicy...' : 'Search guides, metro, Mokotów...'}
              className="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="text-ink-muted hover:text-ink-primary">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 pb-0.5 sm:flex-wrap sm:overflow-visible sm:pr-0">
          {['all', 'Circular Living', 'Districts', 'Relocation', 'Budget & Food', 'Student Life'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold border shrink-0 transition ${
                category === cat ? 'bg-nomad-green text-white border-nomad-green shadow-sm' : 'bg-white border-surface-border text-ink-secondary hover:border-nomad-green/40 hover:text-nomad-greenDark'
              }`}
            >
              {cat === 'all' ? t.home.modeAll : translateJournalCategory(cat, lang)}
            </button>
          ))}
        </div>

        {polls.map((poll) => {
          const totalVotes = poll.options.reduce((a, o) => a + o.votes, 0) || 1;
          return (
            <div key={poll.id} className="p-5 sm:p-6 rounded-3xl bg-nomad-greenSoft border border-nomad-green/25 text-ink-primary shadow-sm space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-nomad-green">
                {lang === 'pl' ? 'Ankieta czytelników' : 'Reader Poll'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-nomad-greenDark">{pickLang(poll.question_en, poll.question_pl, lang)}</h2>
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
                      <div className="absolute inset-y-0 left-0 bg-nomad-green/20 transition-all" style={{ width: `${pct}%` }} />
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

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-3xl bg-white border border-surface-border overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-surface-muted" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/3 bg-surface-muted rounded" />
                  <div className="h-6 w-3/4 bg-surface-muted rounded" />
                  <div className="h-3 w-full bg-surface-muted rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : articles.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white border border-surface-border text-center space-y-3">
            <p className="text-sm font-semibold text-ink-secondary">
              {lang === 'pl' ? 'Brak poradników pasujących do wyszukiwania.' : 'No field guides match your search.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setQ('');
              }}
              className="px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
            >
              {t.market.clearFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {articles.map((art) => (
              <Link
                key={art.id}
                to={`/journal/${art.slug}`}
                className="group rounded-3xl bg-white border border-surface-border overflow-hidden hover:shadow-airbnb-hover transition flex flex-col"
              >
                <div className="aspect-[16/10] overflow-hidden">
                  <img src={art.cover_image} alt={art.title_en} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-nomad-green">{translateJournalCategory(art.category, lang)}</span>
                      <span className="text-ink-muted">{art.read_minutes} {t.journal.minRead}</span>
                    </div>
                    <h2 className="font-serif-editorial text-2xl font-semibold leading-snug line-clamp-2 min-h-[3.75rem]">
                      {pickLang(art.title_en, art.title_pl, lang)}
                    </h2>
                    <p className="text-sm text-ink-secondary line-clamp-3 min-h-[3.75rem]">
                      {pickLang(art.excerpt_en, art.excerpt_pl, lang)}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-surface-border flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink-muted">{art.author_name} · {art.district}</span>
                    <button
                      type="button"
                      onClick={(e) => handleUpvote(e, art.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                        art.voted ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green' : 'bg-surface-bg border-surface-border hover:border-nomad-green/40'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" /> {art.upvotes_count}
                    </button>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
