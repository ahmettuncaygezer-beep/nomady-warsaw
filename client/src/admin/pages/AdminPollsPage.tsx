import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { pickLang } from '../../i18n/translations';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { AdminModal, EmptyState, PageHeader, StatusBadge } from '../components/AdminUi';

interface PollOption {
  id: string;
  label_en: string;
  label_pl: string;
  votes: number;
}

interface PollItem {
  id: number;
  scope: 'events' | 'journal' | 'marketplace';
  question_en: string;
  question_pl: string;
  options: PollOption[];
  active: boolean;
  created_at: string;
}

export const AdminPollsPage: React.FC = () => {
  const { lang, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [polls, setPolls] = useState<PollItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [scope, setScope] = useState<'events' | 'journal' | 'marketplace'>('events');
  const [questionEn, setQuestionEn] = useState('');
  const [questionPl, setQuestionPl] = useState('');
  const [active, setActive] = useState(true);
  const [options, setOptions] = useState<PollOption[]>([
    { id: 'opt-1', label_en: '', label_pl: '', votes: 0 },
    { id: 'opt-2', label_en: '', label_pl: '', votes: 0 },
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ polls: PollItem[] }>('/api/admin/polls');
      setPolls(res.polls || []);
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

  const openCreate = () => {
    setEditingId(null);
    setScope('events');
    setQuestionEn('');
    setQuestionPl('');
    setActive(true);
    setOptions([
      { id: 'opt-1', label_en: '', label_pl: '', votes: 0 },
      { id: 'opt-2', label_en: '', label_pl: '', votes: 0 },
    ]);
    setModalOpen(true);
  };

  const openEdit = (p: PollItem) => {
    setEditingId(p.id);
    setScope(p.scope);
    setQuestionEn(p.question_en);
    setQuestionPl(p.question_pl);
    setActive(Boolean(p.active));
    setOptions(p.options.map((o) => ({ ...o })));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        scope,
        question_en: questionEn,
        question_pl: questionPl || questionEn,
        active,
        options,
      };
      if (editingId) {
        await api(`/api/admin/polls/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notify(isPl ? 'Ankieta zaktualizowana.' : 'Poll updated.');
      } else {
        await api('/api/admin/polls', { method: 'POST', body: JSON.stringify(payload) });
        notify(isPl ? 'Ankieta utworzona.' : 'Poll created.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? `Ankiety Społeczności (${polls.length})` : `Community Polls (${polls.length})`}
        description={
          isPl
            ? 'Twórz i edytuj głosowania w sekcjach Wydarzenia oraz Magazyn Warszawski.'
            : 'Manage live community votes displayed across Warsaw Events and Journal.'
        }
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            {isPl ? 'Nowa ankieta' : 'New Poll'}
          </button>
        }
      />

      {loading && polls.length === 0 ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : polls.length === 0 ? (
        <EmptyState title={isPl ? 'Brak ankiet' : 'No polls created yet'} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {polls.map((p) => {
            const totalVotes = Math.max(1, p.options.reduce((sum, o) => sum + (Number(o.votes) || 0), 0));
            return (
              <div key={p.id} className="p-5 rounded-xl bg-white border border-slate-200 space-y-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={p.active ? 'active' : 'draft'} label={p.active ? (isPl ? 'Aktywna' : 'Active') : (isPl ? 'Ukryta' : 'Inactive')} />
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold uppercase text-[10px] leading-none">
                        {p.scope}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-sm text-slate-900">
                      {pickLang(p.question_en, p.question_pl, lang)}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api(`/api/admin/polls/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ active: !p.active }),
                          });
                          await load();
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                    >
                      {p.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(isPl ? 'Usunąć tę ankietę?' : 'Delete this poll?')) return;
                        try {
                          await api(`/api/admin/polls/${p.id}`, { method: 'DELETE' });
                          notify(isPl ? 'Ankieta usunięta.' : 'Poll deleted.', 'info');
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

                <div className="space-y-2">
                  {p.options.map((opt) => {
                    const pct = Math.round(((Number(opt.votes) || 0) / totalVotes) * 100);
                    return (
                      <div key={opt.id} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-700">{pickLang(opt.label_en, opt.label_pl, lang)}</span>
                          <span className="font-bold text-slate-900">{opt.votes} ({pct}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-[#2D6A4F]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? (isPl ? `Edytuj ankietę #${editingId}` : `Edit Poll #${editingId}`) : (isPl ? 'Nowa ankieta' : 'Create Community Poll')}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button type="submit" form="admin-poll-form" disabled={saving} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {saving ? '...' : (isPl ? 'Zapisz ankietę' : 'Save Poll')}
            </button>
          </>
        }
      >
        <form id="admin-poll-form" onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 block">{isPl ? 'Sekcja (Scope)' : 'Scope'}</span>
              <CustomSelect
                value={scope}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={[
                  { value: 'events', label: 'events' },
                  { value: 'journal', label: 'journal' },
                  { value: 'marketplace', label: 'marketplace' },
                ]}
                onChange={(v) => setScope(v as 'events' | 'journal' | 'marketplace')}
              />
            </div>
            <label className="h-[34px] px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-[#1F6B4E]" />
              {isPl ? 'Aktywna w serwisie' : 'Active on storefront'}
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{isPl ? 'Pytanie (EN) *' : 'Question (EN) *'}</span>
            <input required value={questionEn} onChange={(e) => setQuestionEn(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{isPl ? 'Pytanie (PL)' : 'Question (PL)'}</span>
            <input value={questionPl} onChange={(e) => setQuestionPl(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          </label>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">{isPl ? 'Opcje odpowiedzi' : 'Poll Options'}</span>
              <button
                type="button"
                onClick={() =>
                  setOptions((prev) => [
                    ...prev,
                    { id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label_en: '', label_pl: '', votes: 0 },
                  ])
                }
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
              >
                + {isPl ? 'Dodaj opcję' : 'Add Option'}
              </button>
            </div>
            {options.map((o, idx) => (
              <div key={o.id} className="flex items-center gap-2">
                <input
                  required
                  value={o.label_en}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = { ...o, label_en: e.target.value };
                    setOptions(next);
                  }}
                  placeholder={`Option ${idx + 1} (EN)`}
                  className="flex-1 min-w-0 h-[34px] px-2.5 rounded-lg border border-slate-200"
                />
                <input
                  value={o.label_pl}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = { ...o, label_pl: e.target.value };
                    setOptions(next);
                  }}
                  placeholder={`Opcja ${idx + 1} (PL)`}
                  className="flex-1 min-w-0 h-[34px] px-2.5 rounded-lg border border-slate-200"
                />
                <input
                  type="number"
                  min={0}
                  value={o.votes}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = { ...o, votes: Number(e.target.value) || 0 };
                    setOptions(next);
                  }}
                  title="Votes"
                  className="w-20 shrink-0 h-[34px] px-2 rounded-lg border border-slate-200 text-center tabular-nums"
                />
                <button
                  type="button"
                  disabled={options.length <= 2}
                  onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
