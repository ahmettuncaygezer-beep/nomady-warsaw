import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, ExternalLink, Plus, Search, Star, Trash2, Upload } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../../lib/uploadValidation';
import {
  formatMoney,
  pickLang,
  translateCategory,
  translateCondition,
  translateOrderOrListingStatus,
} from '../../i18n/translations';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { AdminModal, AdminPagination, EmptyState, PageHeader, StatusBadge } from '../components/AdminUi';
import type { Listing } from '../../types';

interface AdminListing extends Listing {
  seller_email?: string;
}

interface ListingFormState {
  title_en: string;
  title_pl: string;
  description_en: string;
  description_pl: string;
  mode: 'buy' | 'rent' | 'both';
  seller_type: 'private' | 'business';
  category: string;
  condition: string;
  price_pln: string;
  retail_price_pln: string;
  rent_daily_pln: string;
  rent_weekly_pln: string;
  rent_monthly_pln: string;
  deposit_pln: string;
  district: string;
  handover_hub: string;
  brand: string;
  dimensions: string;
  purchase_year: string;
  defects_note: string;
  tagsText: string;
  images: string[];
  fits_in_metro: boolean;
  instant_book: boolean;
  featured: boolean;
  status: string;
}

const PAGE_SIZE = 15;

export const AdminListingsPage: React.FC = () => {
  const { lang, currency, eurRate, districts, hubs, categories, conditions, refreshBadges, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [listings, setListings] = useState<AdminListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState<ListingFormState>({
    title_en: '',
    title_pl: '',
    description_en: '',
    description_pl: '',
    mode: 'buy',
    seller_type: 'private',
    category: categories[0] || 'Furniture',
    condition: conditions[1] || 'Excellent',
    price_pln: '350',
    retail_price_pln: '750',
    rent_daily_pln: '0',
    rent_weekly_pln: '0',
    rent_monthly_pln: '0',
    deposit_pln: '0',
    district: districts[0]?.name || 'Śródmieście',
    handover_hub: hubs[0]?.name || 'UW Main Campus Gate',
    brand: '',
    dimensions: '',
    purchase_year: '',
    defects_note: '',
    tagsText: '',
    images: ['/media/products/prod_01.jpg'],
    fits_in_metro: true,
    instant_book: true,
    featured: false,
    status: 'active',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ listings: AdminListing[] }>('/api/admin/listings');
      setListings(res.listings || []);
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
    return listings.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (modeFilter !== 'all' && l.mode !== modeFilter) return false;
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (districtFilter !== 'all' && l.district !== districtFilter) return false;
      if (q) {
        const hay = `${l.id} ${l.title_en} ${l.title_pl} ${l.district} ${l.seller_name} ${l.seller_email || ''} ${l.brand || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [listings, search, statusFilter, modeFilter, categoryFilter, districtFilter]);

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      title_en: '',
      title_pl: '',
      description_en: '',
      description_pl: '',
      mode: 'buy',
      seller_type: 'private',
      category: categories[0] || 'Furniture',
      condition: conditions[1] || 'Excellent',
      price_pln: '350',
      retail_price_pln: '750',
      rent_daily_pln: '25',
      rent_weekly_pln: '125',
      rent_monthly_pln: '350',
      deposit_pln: '0',
      district: districts[0]?.name || 'Śródmieście',
      handover_hub: hubs[0]?.name || 'UW Main Campus Gate',
      brand: '',
      dimensions: '',
      purchase_year: '',
      defects_note: '',
      tagsText: '',
      images: ['/media/products/prod_01.jpg'],
      fits_in_metro: true,
      instant_book: true,
      featured: false,
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEditModal = (l: AdminListing) => {
    setEditingId(l.id);
    setForm({
      title_en: l.title_en || '',
      title_pl: l.title_pl || '',
      description_en: l.description_en || '',
      description_pl: l.description_pl || '',
      mode: l.mode,
      seller_type: l.seller_type || 'private',
      category: l.category,
      condition: l.condition,
      price_pln: String(l.price_pln ?? 0),
      retail_price_pln: String(l.retail_price_pln ?? 0),
      rent_daily_pln: String(l.rent_daily_pln ?? 0),
      rent_weekly_pln: String(l.rent_weekly_pln ?? 0),
      rent_monthly_pln: String(l.rent_monthly_pln ?? 0),
      deposit_pln: String(l.deposit_pln ?? 0),
      district: l.district,
      handover_hub: l.handover_hub,
      brand: l.brand || '',
      dimensions: l.dimensions || '',
      purchase_year: l.purchase_year || '',
      defects_note: l.defects_note || '',
      tagsText: (l.tags || []).join(', '),
      images: l.images?.length ? l.images : ['/media/products/prod_01.jpg'],
      fits_in_metro: Boolean(l.fits_in_metro),
      instant_book: Boolean(l.instant_book),
      featured: Boolean(l.featured),
      status: l.status || 'active',
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    const { valid, error } = validatePhotoFiles(fileList, lang);
    if (error) notify(error, 'err');
    if (!valid.length) return;
    setUploading(true);
    try {
      const fd = new FormData();
      valid.forEach((f) => fd.append('files', f));
      const res = await api<{ urls: string[] }>('/api/admin/upload', { method: 'POST', body: fd });
      if (res.urls?.length) {
        setForm((prev) => ({
          ...prev,
          images: [...prev.images.filter((u) => !u.startsWith('/media/products/prod_01.jpg') || prev.images.length > 1), ...res.urls].slice(0, 8),
        }));
        notify(isPl ? 'Zdjęcia wgrane!' : 'Photos uploaded!');
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title_en: form.title_en,
        title_pl: form.title_pl || form.title_en,
        description_en: form.description_en,
        description_pl: form.description_pl || form.description_en,
        mode: form.mode,
        seller_type: form.seller_type,
        category: form.category,
        condition: form.condition,
        price_pln: Number(form.price_pln) || 0,
        retail_price_pln: Number(form.retail_price_pln) || 0,
        rent_daily_pln: Number(form.rent_daily_pln) || 0,
        rent_weekly_pln: Number(form.rent_weekly_pln) || 0,
        rent_monthly_pln: Number(form.rent_monthly_pln) || 0,
        deposit_pln: Number(form.deposit_pln) || 0,
        district: form.district,
        handover_hub: form.handover_hub,
        brand: form.brand,
        dimensions: form.dimensions,
        purchase_year: form.purchase_year,
        defects_note: form.defects_note,
        tags: form.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        images: form.images,
        fits_in_metro: form.fits_in_metro,
        instant_book: form.instant_book,
        featured: form.featured,
        status: form.status,
      };
      if (editingId) {
        await api(`/api/admin/listings/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notify(isPl ? 'Ogłoszenie zaktualizowane.' : 'Listing updated.');
      } else {
        await api('/api/admin/listings', { method: 'POST', body: JSON.stringify(payload) });
        notify(isPl ? 'Nowe ogłoszenie utworzone.' : 'New listing created.');
      }
      setModalOpen(false);
      await Promise.all([load(), refreshBadges()]);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? `Ogłoszenia na rynku (${listings.length})` : `Listings Inventory (${listings.length})`}
        description={
          isPl
            ? 'Twórz, edytuj, wyróżniaj, wstrzymuj i moderuj wszystkie oferty sprzedaży i wynajmu.'
            : 'Create, edit, feature, pause, and moderate every buy and rent listing across Warsaw.'
        }
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            {isPl ? 'Dodaj ogłoszenie' : 'New Listing'}
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={isPl ? 'Szukaj po tytule, ID, sprzedawcy lub dzielnicy...' : 'Search by title, ID, seller or district...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-400"
          />
        </div>
        <div className="w-44">
          <CustomSelect
            value={statusFilter}
            searchable={false}
            minMenuWidth={150}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie statusy' : 'All statuses' },
              { value: 'active', label: translateOrderOrListingStatus('active', lang) },
              { value: 'paused', label: translateOrderOrListingStatus('paused', lang) },
              { value: 'sold', label: translateOrderOrListingStatus('sold', lang) },
            ]}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-40">
          <CustomSelect
            value={modeFilter}
            searchable={false}
            minMenuWidth={140}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie tryby' : 'All modes' },
              { value: 'buy', label: translateOrderOrListingStatus('buy', lang) },
              { value: 'rent', label: translateOrderOrListingStatus('rent', lang) },
              { value: 'both', label: translateOrderOrListingStatus('both', lang) },
            ]}
            onChange={(v) => { setModeFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-48">
          <CustomSelect
            value={categoryFilter}
            searchable={false}
            minMenuWidth={170}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie kategorie' : 'All categories' },
              ...categories.map((c) => ({ value: c, label: translateCategory(c, lang) })),
            ]}
            onChange={(v) => { setCategoryFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-48">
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

      {/* Table */}
      {loading && listings.length === 0 ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isPl ? 'Brak pasujących ogłoszeń' : 'No matching listings'}
          description={isPl ? 'Zmień filtry wyszukiwania lub dodaj nowe ogłoszenie.' : 'Adjust your filters or create a new listing.'}
        />
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-3.5">{isPl ? 'Ogłoszenie' : 'Listing'}</th>
                <th className="p-3.5">{isPl ? 'Sprzedawca' : 'Seller'}</th>
                <th className="p-3.5">{isPl ? 'Tryb / Kategoria' : 'Mode / Category'}</th>
                <th className="p-3.5">{isPl ? 'Dzielnica' : 'District'}</th>
                <th className="p-3.5">{isPl ? 'Cena' : 'Price'}</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">{isPl ? 'Akcje' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5">
                    <div className="flex items-center gap-3 min-w-[220px] max-w-[280px]">
                      <img
                        src={l.images?.[0] || '/media/products/prod_01.jpg'}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {pickLang(l.title_en, l.title_pl, lang)}
                        </div>
                        <div className="text-[11px] text-slate-400">#{l.id} · {translateCondition(l.condition, lang)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-800">{l.seller_name}</div>
                    {l.seller_email && <div className="text-[11px] text-slate-400">{l.seller_email}</div>}
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold uppercase text-slate-700">{translateOrderOrListingStatus(l.mode, lang)}</div>
                    <div className="text-[11px] text-slate-500">{translateCategory(l.category, lang)}</div>
                  </td>
                  <td className="p-3.5 font-medium text-slate-700">{l.district}</td>
                  <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">
                    {l.mode === 'rent'
                      ? `${formatMoney(l.rent_daily_pln, currency, eurRate)}/d`
                      : formatMoney(l.price_pln, currency, eurRate)}
                  </td>
                  <td className="p-3.5">
                    <div className="w-28">
                      <CustomSelect
                        value={l.status}
                        searchable={false}
                        minMenuWidth={130}
                        triggerClassName="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold text-xs bg-white"
                        options={[
                          { value: 'active', label: translateOrderOrListingStatus('active', lang) },
                          { value: 'paused', label: translateOrderOrListingStatus('paused', lang) },
                          { value: 'sold', label: translateOrderOrListingStatus('sold', lang) },
                        ]}
                        onChange={async (nextStatus) => {
                          try {
                            await api(`/api/admin/listings/${l.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: nextStatus }),
                            });
                            notify(isPl ? 'Status oferty zmieniony.' : 'Listing status updated.');
                            await Promise.all([load(), refreshBadges()]);
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                      />
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        title={l.featured ? (isPl ? 'Usuń wyróżnienie' : 'Unfeature') : (isPl ? 'Wyróżnij' : 'Feature')}
                        onClick={async () => {
                          try {
                            await api(`/api/admin/listings/${l.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ featured: !l.featured }),
                            });
                            await load();
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                        className={`p-1.5 rounded-lg border transition ${
                          l.featured
                            ? 'bg-amber-50 text-amber-600 border-amber-300'
                            : 'bg-white text-slate-400 border-slate-200 hover:text-slate-700'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${l.featured ? 'fill-amber-500' : ''}`} />
                      </button>
                      <button
                        type="button"
                        title={isPl ? 'Edytuj' : 'Edit'}
                        onClick={() => openEditModal(l)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={`/listing/${l.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={isPl ? 'Otwórz w serwisie' : 'View on storefront'}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        title={isPl ? 'Usuń' : 'Delete'}
                        onClick={async () => {
                          if (!window.confirm(isPl ? `Trwale usunąć ogłoszenie „${l.title_en}”?` : `Permanently delete listing "${l.title_en}"?`)) return;
                          try {
                            await api(`/api/admin/listings/${l.id}`, { method: 'DELETE' });
                            notify(isPl ? 'Ogłoszenie usunięte.' : 'Listing deleted.', 'info');
                            await Promise.all([load(), refreshBadges()]);
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPagination page={page} pageSize={PAGE_SIZE} total={filtered.length} lang={lang} onChange={setPage} />

      {/* Create / Edit Listing Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? (isPl ? `Edytuj ogłoszenie #${editingId}` : `Edit Listing #${editingId}`) : (isPl ? 'Nowe ogłoszenie' : 'Create Listing')}
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button
              type="submit"
              form="admin-listing-form"
              disabled={saving || uploading}
              className="px-5 py-2 rounded-lg bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? '...' : editingId ? (isPl ? 'Zapisz zmiany' : 'Save Changes') : (isPl ? 'Utwórz ogłoszenie' : 'Create Listing')}
            </button>
          </>
        }
      >
        <form id="admin-listing-form" onSubmit={handleSaveListing} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Tytuł (EN) *' : 'Title (EN) *'}</span>
              <input
                required
                value={form.title_en}
                onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
              />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Tytuł (PL)' : 'Title (PL)'}</span>
              <input
                value={form.title_pl}
                onChange={(e) => setForm({ ...form, title_pl: e.target.value })}
                className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Opis (EN) *' : 'Description (EN) *'}</span>
              <textarea
                required
                rows={3}
                value={form.description_en}
                onChange={(e) => setForm({ ...form, description_en: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Opis (PL)' : 'Description (PL)'}</span>
              <textarea
                rows={3}
                value={form.description_pl}
                onChange={(e) => setForm({ ...form, description_pl: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Tryb' : 'Mode'}</span>
              <CustomSelect
                value={form.mode}
                searchable={false}
                minMenuWidth={130}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={['buy', 'rent', 'both'].map((m) => ({
                  value: m,
                  label: translateOrderOrListingStatus(m, lang),
                }))}
                onChange={(v) => setForm({ ...form, mode: v as ListingFormState['mode'] })}
              />
            </div>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Kategoria' : 'Category'}</span>
              <CustomSelect
                value={form.category}
                searchable={false}
                minMenuWidth={160}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={categories.map((c) => ({ value: c, label: translateCategory(c, lang) }))}
                onChange={(v) => setForm({ ...form, category: v })}
              />
            </div>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Stan' : 'Condition'}</span>
              <CustomSelect
                value={form.condition}
                searchable={false}
                minMenuWidth={140}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={conditions.map((c) => ({ value: c, label: translateCondition(c, lang) }))}
                onChange={(v) => setForm({ ...form, condition: v })}
              />
            </div>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">Status</span>
              <CustomSelect
                value={form.status}
                searchable={false}
                minMenuWidth={130}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={['active', 'paused', 'sold'].map((s) => ({
                  value: s,
                  label: translateOrderOrListingStatus(s, lang),
                }))}
                onChange={(v) => setForm({ ...form, status: v })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Cena zakupu (PLN)' : 'Sale Price (PLN)'}</span>
              <input type="number" min={0} value={form.price_pln} onChange={(e) => setForm({ ...form, price_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Cena sklepowa (PLN)' : 'Retail Price (PLN)'}</span>
              <input type="number" min={0} value={form.retail_price_pln} onChange={(e) => setForm({ ...form, retail_price_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Kaucja (PLN)' : 'Deposit (PLN)'}</span>
              <input type="number" min={0} value={form.deposit_pln} onChange={(e) => setForm({ ...form, deposit_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Najem / dzień' : 'Rent / day (PLN)'}</span>
              <input type="number" min={0} value={form.rent_daily_pln} onChange={(e) => setForm({ ...form, rent_daily_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Najem / tydzień' : 'Rent / week (PLN)'}</span>
              <input type="number" min={0} value={form.rent_weekly_pln} onChange={(e) => setForm({ ...form, rent_weekly_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Najem / miesiąc' : 'Rent / month (PLN)'}</span>
              <input type="number" min={0} value={form.rent_monthly_pln} onChange={(e) => setForm({ ...form, rent_monthly_pln: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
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
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Punkt odbioru' : 'Handover Hub'}</span>
              <CustomSelect
                value={form.handover_hub}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={hubs.map((h) => ({ value: h.name, label: isPl ? h.name_pl : h.name }))}
                onChange={(v) => setForm({ ...form, handover_hub: v })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Marka' : 'Brand'}</span>
              <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Wymiary' : 'Dimensions'}</span>
              <input value={form.dimensions} onChange={(e) => setForm({ ...form, dimensions: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Rok zakupu' : 'Purchase Year'}</span>
              <input value={form.purchase_year} onChange={(e) => setForm({ ...form, purchase_year: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Tagi (po przecinku)' : 'Tags (comma separated)'}</span>
              <input value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Uwagi o wadach' : 'Defects / Notes'}</span>
              <input value={form.defects_note} onChange={(e) => setForm({ ...form, defects_note: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>

          {/* Images */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">{isPl ? 'Zdjęcia oferty' : 'Listing Photos'}</span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1F6B4E] cursor-pointer font-semibold">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? (isPl ? 'Wgrywanie...' : 'Uploading...') : (isPl ? 'Dodaj zdjęcia' : 'Upload Photos')}</span>
                <input
                  type="file"
                  multiple
                  accept={PHOTO_ACCEPT_ATTR}
                  onChange={(e) => {
                    handlePhotoUpload(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {form.images.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative group">
                  <img src={url} alt="" className="w-16 h-16 rounded-lg object-cover border border-slate-200" />
                  {form.images.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, images: p.images.filter((_, i) => i !== idx) }))}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input type="checkbox" checked={form.fits_in_metro} onChange={(e) => setForm({ ...form, fits_in_metro: e.target.checked })} className="accent-[#1F6B4E]" />
              {isPl ? 'Mieści się w metrze' : 'Fits in Metro'}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input type="checkbox" checked={form.instant_book} onChange={(e) => setForm({ ...form, instant_book: e.target.checked })} className="accent-[#1F6B4E]" />
              {isPl ? 'Szybka rezerwacja' : 'Instant Book'}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="accent-[#1F6B4E]" />
              {isPl ? 'Wyróżnione na stronie głównej' : 'Featured'}
            </label>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
