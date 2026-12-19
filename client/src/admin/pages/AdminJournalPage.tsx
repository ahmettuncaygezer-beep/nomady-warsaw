import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, ExternalLink, Eye, EyeOff, MessageSquare, Plus, Search, Star, Trash2, Upload } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../../lib/uploadValidation';
import { pickLang, translateJournalCategory } from '../../i18n/translations';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { AdminModal, EmptyState, PageHeader } from '../components/AdminUi';
import type { Article } from '../../types';

interface AdminArticle extends Article {
  comments_count?: number;
}

interface ArticleComment {
  id: number;
  content: string;
  created_at: string;
  author_name: string;
  author_email: string;
}

const JOURNAL_CATEGORIES = ['Districts', 'Circular Living', 'Relocation', 'Budget & Food', 'Student Life'];

export const AdminJournalPage: React.FC = () => {
  const { admin, lang, districts, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [pubFilter, setPubFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [form, setForm] = useState({
    title_en: '',
    title_pl: '',
    excerpt_en: '',
    excerpt_pl: '',
    body_en: '',
    body_pl: '',
    category: 'Districts',
    district: 'Śródmieście',
    author_name: '',
    read_minutes: '5',
    cover_image: '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg',
    published: true,
    featured: false,
  });

  const [commentsModal, setCommentsModal] = useState<{ article: AdminArticle; list: ArticleComment[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ articles: AdminArticle[] }>('/api/admin/articles');
      setArticles(res.articles || []);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('nomady:admin-refresh', handler);
    return () => window.removeEventListener('nomady:admin-refresh', handler);
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (pubFilter === 'published' && !a.published) return false;
      if (pubFilter === 'draft' && a.published) return false;
      if (q) {
        const hay = `${a.title_en} ${a.title_pl} ${a.district} ${a.category} ${a.author_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, search, pubFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      title_en: '',
      title_pl: '',
      excerpt_en: '',
      excerpt_pl: '',
      body_en: '',
      body_pl: '',
      category: 'Districts',
      district: districts[0]?.name || 'Śródmieście',
      author_name: admin?.name || 'Nomady Editorial',
      read_minutes: '5',
      cover_image: '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg',
      published: true,
      featured: false,
    });
    setModalOpen(true);
  };

  const openEdit = (a: AdminArticle) => {
    setEditingId(a.id);
    setForm({
      title_en: a.title_en || '',
      title_pl: a.title_pl || '',
      excerpt_en: a.excerpt_en || '',
      excerpt_pl: a.excerpt_pl || '',
      body_en: a.body_en || '',
      body_pl: a.body_pl || '',
      category: a.category || 'Districts',
      district: a.district || 'Śródmieście',
      author_name: a.author_name || '',
      read_minutes: String(a.read_minutes || 5),
      cover_image: a.cover_image || '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg',
      published: Boolean(a.published),
      featured: Boolean(a.featured),
    });
    setModalOpen(true);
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
      const res = await api<{ urls: string[] }>('/api/admin/upload', { method: 'POST', body: fd });
      if (res.urls?.[0]) {
        setForm((p) => ({ ...p, cover_image: res.urls[0] }));
        notify(isPl ? 'Okładka wgrana.' : 'Cover uploaded.');
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        title_pl: form.title_pl || form.title_en,
        excerpt_pl: form.excerpt_pl || form.excerpt_en,
        body_pl: form.body_pl || form.body_en,
        read_minutes: Math.max(1, Math.min(60, Number(form.read_minutes) || 5)),
      };
      if (editingId) {
        await api(`/api/admin/articles/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notify(isPl ? 'Artykuł zaktualizowany.' : 'Journal guide updated.');
      } else {
        await api('/api/admin/articles', { method: 'POST', body: JSON.stringify(payload) });
        notify(isPl ? 'Artykuł opublikowany.' : 'Journal guide published.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  };

  const openComments = async (a: AdminArticle) => {
    try {
      const res = await api<{ comments: ArticleComment[] }>(`/api/admin/articles/${a.id}/comments`);
      setCommentsModal({ article: a, list: res.comments || [] });
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? `Magazyn Warszawski (${articles.length})` : `Warsaw Journal CMS (${articles.length})`}
        description={
          isPl
            ? 'Twórz dwujęzyczne przewodniki po dzielnicach, zarządzaj szkicami i moderuj komentarze.'
            : 'Publish bilingual Warsaw neighborhood guides, toggle drafts, and moderate article comments.'
        }
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            {isPl ? 'Nowy poradnik' : 'New Guide'}
          </button>
        }
      />

      <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isPl ? 'Szukaj poradników...' : 'Search guides by title, district or author...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-400"
          />
        </div>
        <div className="w-40">
          <CustomSelect
            value={pubFilter}
            searchable={false}
            minMenuWidth={150}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie' : 'All guides' },
              { value: 'published', label: isPl ? 'Opublikowane' : 'Published' },
              { value: 'draft', label: isPl ? 'Szkice' : 'Drafts' },
            ]}
            onChange={setPubFilter}
          />
        </div>
      </div>

      {loading && articles.length === 0 ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title={isPl ? 'Brak poradników' : 'No matching guides'} />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <img
                  src={a.cover_image}
                  alt=""
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {pickLang(a.title_en, a.title_pl, lang)}
                  </div>
                  <div className="text-slate-500">
                    {translateJournalCategory(a.category, lang)} · {a.district} · {a.read_minutes} min · {a.author_name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {a.upvotes_count}{' '}
                    {isPl
                      ? a.upvotes_count === 1 ? 'głos' : 'głosów'
                      : a.upvotes_count === 1 ? 'upvote' : 'upvotes'}{' '}
                    · {a.comments_count ?? 0}{' '}
                    {isPl
                      ? (a.comments_count ?? 0) === 1 ? 'komentarz' : 'komentarzy'
                      : (a.comments_count ?? 0) === 1 ? 'comment' : 'comments'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openComments(a)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  {a.comments_count ?? 0}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api(`/api/admin/articles/${a.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ published: a.published ? 0 : 1 }),
                      });
                      notify(a.published ? (isPl ? 'Przeniesiono do szkiców.' : 'Moved to draft.') : (isPl ? 'Opublikowano.' : 'Published.'));
                      await load();
                    } catch (err) {
                      notify((err as Error).message, 'err');
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-bold ${
                    a.published
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {a.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {a.published ? (isPl ? 'Opublikowany' : 'Published') : (isPl ? 'Szkic' : 'Draft')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api(`/api/admin/articles/${a.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ featured: a.featured ? 0 : 1 }),
                      });
                      await load();
                    } catch (err) {
                      notify((err as Error).message, 'err');
                    }
                  }}
                  className={`p-1.5 rounded-lg border transition ${
                    a.featured
                      ? 'bg-amber-50 text-amber-600 border-amber-300'
                      : 'bg-white text-slate-400 border-slate-200 hover:text-slate-700'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${a.featured ? 'fill-amber-500' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <a
                  href={`/journal/${a.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(isPl ? `Usunąć artykuł „${a.title_en}”?` : `Delete article "${a.title_en}"?`)) return;
                    try {
                      await api(`/api/admin/articles/${a.id}`, { method: 'DELETE' });
                      notify(isPl ? 'Artykuł usunięty.' : 'Article deleted.', 'info');
                      await load();
                    } catch (err) {
                      notify((err as Error).message, 'err');
                    }
                  }}
                  className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Article Create / Edit Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? (isPl ? `Edytuj poradnik #${editingId}` : `Edit Guide #${editingId}`) : (isPl ? 'Nowy poradnik' : 'Publish New Guide')}
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button type="submit" form="admin-journal-form" disabled={saving || uploadingCover} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {saving ? '...' : editingId ? (isPl ? 'Zapisz zmiany' : 'Save Changes') : (isPl ? 'Opublikuj' : 'Publish Guide')}
            </button>
          </>
        }
      >
        <form id="admin-journal-form" onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Tytuł (EN) *' : 'Title (EN) *'}</span>
              <input required value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Tytuł (PL)' : 'Title (PL)'}</span>
              <input value={form.title_pl} onChange={(e) => setForm({ ...form, title_pl: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Zajawka (EN) *' : 'Excerpt (EN) *'}</span>
              <input required value={form.excerpt_en} onChange={(e) => setForm({ ...form, excerpt_en: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Zajawka (PL)' : 'Excerpt (PL)'}</span>
              <input value={form.excerpt_pl} onChange={(e) => setForm({ ...form, excerpt_pl: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Kategoria' : 'Category'}</span>
              <CustomSelect
                value={form.category}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={JOURNAL_CATEGORIES.map((c) => ({ value: c, label: translateJournalCategory(c, lang) }))}
                onChange={(v) => setForm({ ...form, category: v })}
              />
            </div>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Dzielnica' : 'District'}</span>
              <CustomSelect
                value={form.district}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={districts.map((d) => ({ value: d.name, label: d.name }))}
                onChange={(v) => setForm({ ...form, district: v })}
              />
            </div>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Autor' : 'Author'}</span>
              <input value={form.author_name} onChange={(e) => setForm({ ...form, author_name: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Czas czytania (min)' : 'Read Minutes'}</span>
              <input type="number" min={1} max={60} value={form.read_minutes} onChange={(e) => setForm({ ...form, read_minutes: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Treść (EN) *' : 'Body (EN) *'}</span>
              <textarea required rows={6} value={form.body_en} onChange={(e) => setForm({ ...form, body_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-[11px]" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Treść (PL)' : 'Body (PL)'}</span>
              <textarea rows={6} value={form.body_pl} onChange={(e) => setForm({ ...form, body_pl: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-[11px]" />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <img src={form.cover_image} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer font-semibold">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingCover ? '...' : (isPl ? 'Wgraj okładkę' : 'Upload Cover')}</span>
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
            </div>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'Opublikowany' : 'Published'}
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'Wyróżniony' : 'Featured'}
              </label>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* Comments Moderation Modal */}
      <AdminModal
        open={Boolean(commentsModal)}
        onClose={() => setCommentsModal(null)}
        title={commentsModal ? `${isPl ? 'Komentarze' : 'Comments'} (${commentsModal.list.length})` : ''}
        subtitle={commentsModal ? pickLang(commentsModal.article.title_en, commentsModal.article.title_pl, lang) : ''}
      >
        {commentsModal && (
          commentsModal.list.length === 0 ? (
            <p className="text-xs text-slate-500">{isPl ? 'Brak komentarzy pod tym artykułem.' : 'No comments on this article yet.'}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {commentsModal.list.map((c) => (
                <div key={c.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold text-slate-900">
                      {c.author_name} <span className="font-normal text-slate-400">({c.author_email})</span>
                    </div>
                    <p className="text-slate-600">{c.content}</p>
                    <div className="text-[10px] text-slate-400">{c.created_at}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api(`/api/admin/article-comments/${c.id}`, { method: 'DELETE' });
                        setCommentsModal((prev) =>
                          prev ? { ...prev, list: prev.list.filter((item) => item.id !== c.id) } : null
                        );
                        notify(isPl ? 'Komentarz usunięty.' : 'Comment deleted.', 'info');
                        await load();
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )
        )}
      </AdminModal>
    </div>
  );
};
