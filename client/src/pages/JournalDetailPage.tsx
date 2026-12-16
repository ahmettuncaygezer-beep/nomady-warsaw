import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ThumbsUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { pickLang, translateJournalCategory } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';
import type { Article } from '../types';

interface CommentRow {
  id: number;
  author_name: string;
  author_avatar: string;
  author_district: string;
  content: string;
  created_at: string;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={i} className="font-semibold text-ink-primary">{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={i} className="italic">{tok.slice(1, -1)}</em>;
    }
    return tok;
  });
}

function renderRichBody(body: string): React.ReactNode {
  const blocks = body.split(/\n{2,}/);
  return blocks.map((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;
    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1 && /^###\s+/.test(lines[0])) {
      return (
        <h3 key={bIdx} className="font-display font-bold text-lg text-ink-primary pt-2">
          {renderInlineMarkdown(lines[0].replace(/^###\s+/, ''))}
        </h3>
      );
    }
    if (lines.length === 1 && /^##\s+/.test(lines[0])) {
      return (
        <h2 key={bIdx} className="font-display font-extrabold text-xl text-ink-primary pt-3">
          {renderInlineMarkdown(lines[0].replace(/^##\s+/, ''))}
        </h2>
      );
    }

    const segments: Array<{ kind: 'text' | 'list'; items: string[] }> = [];
    for (const line of lines) {
      const isBullet = /^[-*•]\s+/.test(line);
      const kind = isBullet ? 'list' : 'text';
      const content = isBullet ? line.replace(/^[-*•]\s+/, '') : line;
      const last = segments[segments.length - 1];
      if (last && last.kind === kind) {
        last.items.push(content);
      } else {
        segments.push({ kind, items: [content] });
      }
    }

    return (
      <div key={bIdx} className="space-y-2.5">
        {segments.map((seg, sIdx) =>
          seg.kind === 'list' ? (
            <ul key={sIdx} className="list-disc pl-5 space-y-1.5">
              {seg.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          ) : (
            <p key={sIdx}>
              {seg.items.map((line, lIdx) => (
                <React.Fragment key={lIdx}>
                  {lIdx > 0 && <br />}
                  {renderInlineMarkdown(line)}
                </React.Fragment>
              ))}
            </p>
          )
        )}
      </div>
    );
  });
}

export const JournalDetailPage: React.FC = () => {
  const { slug } = useParams();
  const { lang, openAuthThen, notify, t } = useApp();
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentText, setCommentText] = useState('');

  usePageMeta(
    article ? `${pickLang(article.title_en, article.title_pl, lang)} — Nomady Journal` : null,
    article ? pickLang(article.excerpt_en, article.excerpt_pl, lang).slice(0, 155) : null
  );

  useEffect(() => {
    setLoading(true);
    api<{ article: Article; comments: CommentRow[] }>(`/api/journal/${slug}`)
      .then((res) => {
        setArticle(res.article);
        setComments(res.comments || []);
      })
      .catch(() => setArticle(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="pt-24 max-w-3xl mx-auto px-4 pb-20 animate-pulse space-y-6">
        <div className="h-8 w-2/3 bg-surface-muted rounded-xl" />
        <div className="h-[340px] bg-surface-muted rounded-3xl" />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="pt-28 text-center space-y-3">
        <p className="font-display font-bold text-xl">
          {lang === 'pl' ? 'Nie znaleziono artykułu' : 'Article not found'}
        </p>
        <Link to="/journal" className="text-sm font-bold underline">{t.journal.backJournal}</Link>
      </div>
    );
  }

  const handleUpvote = () => {
    openAuthThen(async () => {
      try {
        const res = await api<{ voted: boolean; count: number }>('/api/votes', {
          method: 'POST',
          body: JSON.stringify({ target_type: 'article', target_id: article.id }),
        });
        setArticle((a) => (a ? { ...a, voted: res.voted, upvotes_count: res.count } : a));
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    openAuthThen(async () => {
      try {
        const res = await api<{ comment: CommentRow }>(`/api/journal/${article.slug}/comments`, {
          method: 'POST',
          body: JSON.stringify({ content: commentText }),
        });
        setComments((prev) => [res.comment, ...prev]);
        setCommentText('');
        notify(lang === 'pl' ? 'Dodano komentarz!' : 'Note posted!');
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const bodyText = pickLang(article.body_en, article.body_pl, lang);

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <article className="max-w-3xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        <Link to="/journal" className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
          <ArrowLeft className="w-4 h-4" /> {t.journal.backJournal}
        </Link>

        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-nomad-green">
            <span>{translateJournalCategory(article.category, lang)}</span>
            <span>·</span>
            <span>{article.district}</span>
            <span>·</span>
            <span>{article.read_minutes} {t.journal.minRead}</span>
          </div>
          <h1 className="font-serif-editorial text-3xl sm:text-5xl font-semibold leading-tight">
            {pickLang(article.title_en, article.title_pl, lang)}
          </h1>
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>{lang === 'pl' ? `Autor: ${article.author_name}` : `By ${article.author_name}`}</span>
            <button
              type="button"
              onClick={handleUpvote}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-bold border ${
                article.voted ? 'bg-ink-primary text-white border-ink-primary' : 'bg-white border-surface-border'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" /> {article.upvotes_count}
            </button>
          </div>
        </header>

        <img src={article.cover_image} alt={article.title_en} className="w-full aspect-[16/10] object-cover rounded-3xl" />

        <div className="p-4 sm:p-10 rounded-3xl bg-white border border-surface-border space-y-5 text-sm sm:text-base leading-relaxed text-ink-secondary">
          {renderRichBody(bodyText)}
        </div>

        {/* Comments */}
        <section className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border space-y-5">
          <h2 className="font-display font-bold text-lg">{t.journal.comments} ({comments.length})</h2>
          <form onSubmit={handlePostComment} className="flex flex-col sm:flex-row gap-2">
            <input
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={t.journal.addComment}
              className="flex-1 min-w-0 px-4 py-2.5 rounded-full border border-surface-border text-sm"
            />
            <button type="submit" className="px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold shrink-0">
              {t.journal.postComment}
            </button>
          </form>

          <div className="space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-1.5">
                <div className="flex items-center gap-2">
                  <UserAvatar src={c.author_avatar} name={c.author_name} sizeClass="w-7 h-7 text-[10px]" />
                  <span className="text-xs font-bold">{c.author_name}</span>
                  <span className="text-[11px] text-ink-muted">· {c.author_district}</span>
                </div>
                <p className="text-sm text-ink-secondary">{c.content}</p>
              </div>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
};
