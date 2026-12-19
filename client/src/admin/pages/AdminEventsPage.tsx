import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, ExternalLink, Plus, Search, Star, Trash2, Upload, Users } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../../lib/uploadValidation';
import { formatMoney, pickLang, translateEventCategory } from '../../i18n/translations';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { UserAvatar } from '../../components/UserAvatar';
import { AdminModal, AdminPagination, EmptyState, PageHeader } from '../components/AdminUi';
import type { NomadyEvent } from '../../types';

interface Attendee {
  user_id: number;
  ticket_code: string;
  status: string;
  created_at: string;
  name: string;
  email: string;
  avatar_url?: string;
  verified: number | boolean;
}

const EVENT_CATEGORIES = ['Rooftop Party', 'Gear Swap', 'Coworking', 'Social Mixer', 'Outdoor'];
const PAGE_SIZE = 15;
const defaultEventLocal = (hours = 18, mins = 30) => {
  const d = new Date(Date.now() + 7 * 86400000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(hours)}:${p(mins)}`;
};

export const AdminEventsPage: React.FC = () => {
  const { lang, currency, eurRate, districts, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [events, setEvents] = useState<NomadyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [form, setForm] = useState({
    title_en: '',
    title_pl: '',
    description_en: '',
    description_pl: '',
    category: 'Social Mixer',
    district: 'Śródmieście',
    venue: '',
    address: '',
    start_at: defaultEventLocal(18, 30),
    end_at: defaultEventLocal(22, 0),
    capacity: '40',
    price_pln: '0',
    cover_image: '/media/events/ev_01.jpg',
    featured: false,
    status: 'active',
  });

  const [attendeesModal, setAttendeesModal] = useState<{ event: NomadyEvent; list: Attendee[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ events: NomadyEvent[] }>('/api/admin/events');
      setEvents(res.events || []);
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
    return events.filter((ev) => {
      if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
      if (districtFilter !== 'all' && ev.district !== districtFilter) return false;
      if (q) {
        const hay = `${ev.title_en} ${ev.title_pl} ${ev.district} ${ev.venue} ${ev.organizer_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, statusFilter, districtFilter]);

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      title_en: '',
      title_pl: '',
      description_en: '',
      description_pl: '',
      category: 'Social Mixer',
      district: districts[0]?.name || 'Śródmieście',
      venue: '',
      address: '',
      start_at: '2026-12-27T18:30',
      end_at: '2026-12-27T22:00',
      capacity: '40',
      price_pln: '0',
      cover_image: '/media/events/ev_01.jpg',
      featured: false,
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: NomadyEvent) => {
    setEditingId(ev.id);
    setForm({
      title_en: ev.title_en || '',
      title_pl: ev.title_pl || '',
      description_en: ev.description_en || '',
      description_pl: ev.description_pl || '',
      category: ev.category || 'Social Mixer',
      district: ev.district || 'Śródmieście',
      venue: ev.venue || '',
      address: ev.address || '',
      start_at: String(ev.start_at || '').slice(0, 16),
      end_at: String(ev.end_at || '').slice(0, 16),
      capacity: String(ev.capacity || 40),
      price_pln: String(ev.price_pln || 0),
      cover_image: ev.cover_image || '/media/events/ev_01.jpg',
      featured: Boolean(ev.featured),
      status: ev.status || 'active',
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
        description_pl: form.description_pl || form.description_en,
        capacity: Number(form.capacity) || 40,
        price_pln: Number(form.price_pln) || 0,
      };
      if (editingId) {
        await api(`/api/admin/events/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notify(isPl ? 'Wydarzenie zaktualizowane.' : 'Event updated.');
      } else {
        await api('/api/admin/events', { method: 'POST', body: JSON.stringify(payload) });
        notify(isPl ? 'Wydarzenie utworzone.' : 'Event published.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  };

  const openAttendees = async (ev: NomadyEvent) => {
    try {
      const res = await api<{ attendees: Attendee[] }>(`/api/admin/events/${ev.id}/attendees`);
      setAttendeesModal({ event: ev, list: res.attendees || [] });
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? `Wydarzenia i Spotkania (${events.length})` : `Events & RSVPs (${events.length})`}
        description={
          isPl
            ? 'Twórz wydarzenia społecznościowe, edytuj harmonogramy i przeglądaj listy uczestników.'
            : 'Create community gatherings, manage schedules, feature events, and inspect RSVP guest lists.'
        }
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            {isPl ? 'Nowe wydarzenie' : 'New Event'}
          </button>
        }
      />

      <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={isPl ? 'Szukaj po tytule, dzielnicy lub miejscu...' : 'Search by title, district, venue or organizer...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-400"
          />
        </div>
        <div className="w-36">
          <CustomSelect
            value={statusFilter}
            searchable={false}
            minMenuWidth={140}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie' : 'All statuses' },
              { value: 'active', label: isPl ? 'Aktywne' : 'Active' },
              { value: 'completed', label: isPl ? 'Zakończone' : 'Completed' },
              { value: 'cancelled', label: isPl ? 'Odwołane' : 'Cancelled' },
            ]}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-44">
          <CustomSelect
            value={districtFilter}
            minMenuWidth={170}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie dzielnice' : 'All districts' },
              ...districts.map((d) => ({ value: d.name, label: d.name })),
            ]}
            onChange={(v) => { setDistrictFilter(v); setPage(1); }}
          />
        </div>
      </div>

      {loading && events.length === 0 ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title={isPl ? 'Brak wydarzeń' : 'No matching events'} />
      ) : (
        <div className="space-y-2.5">
          {paged.map((ev) => (
            <div
              key={ev.id}
              className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <img
                  src={ev.cover_image || '/media/events/ev_01.jpg'}
                  alt=""
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {pickLang(ev.title_en, ev.title_pl, lang)}
                  </div>
                  <div className="text-slate-500 truncate">
                    {translateEventCategory(ev.category, lang)} · {ev.district} · {ev.venue}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {String(ev.start_at).replace('T', ' ').slice(0, 16)} · {ev.price_pln > 0 ? formatMoney(ev.price_pln, currency, eurRate) : (isPl ? 'Bezpłatne' : 'Free')} ·{' '}
                    <span className="font-semibold text-slate-600">{ev.rsvp_count}/{ev.capacity} RSVP</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAttendees(ev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700"
                >
                  <Users className="w-3.5 h-3.5" />
                  {ev.rsvp_count} RSVP
                </button>
                <div className="w-28">
                  <CustomSelect
                    value={ev.status || 'active'}
                    searchable={false}
                    minMenuWidth={130}
                    triggerClassName="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold text-xs bg-white"
                    options={[
                      { value: 'active', label: isPl ? 'Aktywne' : 'Active' },
                      { value: 'completed', label: isPl ? 'Zakończone' : 'Completed' },
                      { value: 'cancelled', label: isPl ? 'Odwołane' : 'Cancelled' },
                    ]}
                    onChange={async (nextStatus) => {
                      try {
                        await api(`/api/admin/events/${ev.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: nextStatus }),
                        });
                        notify(isPl ? 'Status wydarzenia zmieniony.' : 'Event status updated.');
                        await load();
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  aria-label={isPl ? 'Wyróżnij wydarzenie' : 'Toggle featured event'}
                  onClick={async () => {
                    try {
                      await api(`/api/admin/events/${ev.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ featured: !ev.featured }),
                      });
                      await load();
                    } catch (err) {
                      notify((err as Error).message, 'err');
                    }
                  }}
                  className={`p-1.5 rounded-lg border transition ${
                    ev.featured
                      ? 'bg-amber-50 text-amber-600 border-amber-300'
                      : 'bg-white text-slate-400 border-slate-200 hover:text-slate-700'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${ev.featured ? 'fill-amber-500' : ''}`} />
                </button>
                <button
                  type="button"
                  aria-label={isPl ? 'Edytuj wydarzenie' : 'Edit event'}
                  onClick={() => openEdit(ev)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <a
                  href={`/events/${ev.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={isPl ? 'Otwórz stronę wydarzenia' : 'Open event page'}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  aria-label={isPl ? 'Usuń wydarzenie' : 'Delete event'}
                  onClick={async () => {
                    if (!window.confirm(isPl ? `Usunąć wydarzenie „${ev.title_en}”?` : `Delete event "${ev.title_en}"?`)) return;
                    try {
                      await api(`/api/admin/events/${ev.id}`, { method: 'DELETE' });
                      notify(isPl ? 'Wydarzenie usunięte.' : 'Event deleted.', 'info');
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

      <AdminPagination page={page} pageSize={PAGE_SIZE} total={filtered.length} lang={lang} onChange={setPage} />

      {/* Event Create / Edit Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? (isPl ? `Edytuj wydarzenie #${editingId}` : `Edit Event #${editingId}`) : (isPl ? 'Nowe wydarzenie' : 'Create Event')}
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button type="submit" form="admin-event-form" disabled={saving || uploadingCover} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {saving ? '...' : editingId ? (isPl ? 'Zapisz zmiany' : 'Save Changes') : (isPl ? 'Opublikuj' : 'Publish Event')}
            </button>
          </>
        }
      >
        <form id="admin-event-form" onSubmit={handleSave} className="space-y-4 text-xs">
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
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Opis (EN) *' : 'Description (EN) *'}</span>
              <textarea required rows={3} value={form.description_en} onChange={(e) => setForm({ ...form, description_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Opis (PL)' : 'Description (PL)'}</span>
              <textarea rows={3} value={form.description_pl} onChange={(e) => setForm({ ...form, description_pl: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Kategoria' : 'Category'}</span>
              <CustomSelect
                value={form.category}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={EVENT_CATEGORIES.map((c) => ({ value: c, label: translateEventCategory(c, lang) }))}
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
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">Status</span>
              <CustomSelect
                value={form.status}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={[
                  { value: 'active', label: isPl ? 'Aktywne' : 'Active' },
                  { value: 'completed', label: isPl ? 'Zakończone' : 'Completed' },
                  { value: 'cancelled', label: isPl ? 'Odwołane' : 'Cancelled' },
                ]}
                onChange={(v) => setForm({ ...form, status: v })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Miejsce (Venue) *' : 'Venue *'}</span>
              <input required value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Adres *' : 'Address *'}</span>
              <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Start' : 'Start At'}</span>
              <input type="datetime-local" required value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Koniec' : 'End At'}</span>
              <input type="datetime-local" required value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Limit miejsc' : 'Capacity'}</span>
              <input type="number" min={5} max={500} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Cena (PLN)' : 'Price (PLN)'}</span>
              <input type="number" min={0} value={form.price_pln} onChange={(e) => setForm({ ...form, price_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <img src={form.cover_image} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer font-semibold">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingCover ? '...' : (isPl ? 'Zmień okładkę' : 'Upload Cover')}</span>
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
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="accent-[#1F6B4E]" />
              {isPl ? 'Wyróżnione' : 'Featured Event'}
            </label>
          </div>
        </form>
      </AdminModal>

      {/* Attendees Modal */}
      <AdminModal
        open={Boolean(attendeesModal)}
        onClose={() => setAttendeesModal(null)}
        title={attendeesModal ? `${isPl ? 'Lista uczestników' : 'RSVP Guest List'} (${attendeesModal.list.length})` : ''}
        subtitle={attendeesModal ? pickLang(attendeesModal.event.title_en, attendeesModal.event.title_pl, lang) : ''}
      >
        {attendeesModal && (
          attendeesModal.list.length === 0 ? (
            <p className="text-xs text-slate-500">{isPl ? 'Brak zapisanych osób.' : 'No RSVPs yet.'}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {attendeesModal.list.map((a) => (
                <div key={a.user_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar src={a.avatar_url} name={a.name} sizeClass="w-8 h-8 text-[10px]" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{a.name}</div>
                      <div className="text-slate-400 truncate">{a.email}</div>
                    </div>
                  </div>
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                    {a.ticket_code}
                  </span>
                </div>
              ))}
            </div>
          )
        )}
      </AdminModal>
    </div>
  );
};
