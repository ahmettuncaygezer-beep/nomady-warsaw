import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Lock, RotateCcw, Search, Send } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { formatMoney, pickLang, translateOrderOrListingStatus } from '../../i18n/translations';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { AdminModal, AdminPagination, EmptyState, PageHeader, StatusBadge } from '../components/AdminUi';

interface AdminOrder {
  id: number;
  order_code: string;
  listing_id: number;
  order_type: string;
  rent_start?: string;
  rent_end?: string;
  quantity: number;
  unit_price_pln: number;
  delivery_fee_pln?: number;
  deposit_pln: number;
  service_fee_pln: number;
  total_pln: number;
  seller_payout_pln?: number;
  payment_method: string;
  payment_provider: string;
  payment_status: string;
  payout_status?: string;
  stripe_payment_intent_id?: string;
  stripe_charge_id?: string;
  stripe_transfer_id?: string;
  stripe_refund_id?: string;
  refund_amount_pln?: number;
  escrow_release_error?: string;
  delivery_method: string;
  handover_spot: string;
  status: string;
  created_at: string;
  title_en: string;
  title_pl?: string;
  listing_district?: string;
  buyer_name: string;
  buyer_email?: string;
  seller_name: string;
  seller_email?: string;
  seller_stripe_ready?: number | boolean;
  seller_stripe_account_id?: string;
}

interface AdminLedgerEntry {
  id: number;
  event_type: string;
  amount_pln: number;
  currency: string;
  provider: string;
  provider_ref: string;
  note: string;
  created_at: string;
}

const PAGE_SIZE = 15;

export const AdminOrdersPage: React.FC = () => {
  const { lang, currency, eurRate, refreshBadges, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [editStatus, setEditStatus] = useState('');
  const [editPayStatus, setEditPayStatus] = useState('');
  const [editSpot, setEditSpot] = useState('');
  const [saving, setSaving] = useState(false);
  const [escrowBusy, setEscrowBusy] = useState(false);
  const [ledger, setLedger] = useState<AdminLedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ orders: AdminOrder[] }>('/api/admin/orders');
      setOrders(res.orders || []);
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
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (typeFilter !== 'all' && o.order_type !== typeFilter) return false;
      if (q) {
        const hay = `${o.order_code} ${o.title_en} ${o.title_pl || ''} ${o.buyer_name} ${o.seller_name} ${o.buyer_email || ''} ${o.seller_email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter, typeFilter]);

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const loadLedger = async (orderId: number) => {
    setLedgerLoading(true);
    try {
      const res = await api<{ entries: AdminLedgerEntry[] }>(`/api/admin/orders/${orderId}/ledger`);
      setLedger(res.entries || []);
    } catch {
      setLedger([]);
    } finally {
      setLedgerLoading(false);
    }
  };

  const openInspector = (o: AdminOrder) => {
    setSelected(o);
    setEditStatus(o.status);
    setEditPayStatus(o.payment_status || 'pending');
    setEditSpot(o.handover_spot || '');
    loadLedger(o.id);
  };

  const handleReleasePayout = async () => {
    if (!selected) return;
    setEscrowBusy(true);
    try {
      const res = await api<{ ok: boolean; status: string; transferId?: string; order: AdminOrder }>(
        `/api/admin/orders/${selected.id}/release-payout`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      notify(
        res.status === 'awaiting_seller_onboarding'
          ? isPl
            ? 'Sprzedawca nie połączył konta wypłat — oznaczono jako oczekujące.'
            : 'Seller not onboarded yet — marked awaiting seller onboarding.'
          : isPl
            ? 'Środki zostały przekazane sprzedawcy!'
            : 'Escrow payout released to seller!'
      );
      const updatedOrder = { ...selected, ...res.order };
      setSelected(updatedOrder);
      setEditStatus(updatedOrder.status);
      setEditPayStatus(updatedOrder.payment_status);
      await Promise.all([load(), refreshBadges(), loadLedger(selected.id)]);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setEscrowBusy(false);
    }
  };

  const handleRefundBuyer = async () => {
    if (!selected) return;
    setEscrowBusy(true);
    try {
      const res = await api<{ ok: boolean; refundId?: string; refundAmountPln: number; order: AdminOrder }>(
        `/api/admin/orders/${selected.id}/refund`,
        { method: 'POST', body: JSON.stringify({ note: 'Admin escrow refund via Orders Inspector' }) }
      );
      notify(
        isPl
          ? `Zlecono zwrot ${formatMoney(res.refundAmountPln || 0, currency, eurRate)} dla kupującego.`
          : `Refunded ${formatMoney(res.refundAmountPln || 0, currency, eurRate)} back to buyer.`
      );
      const updatedOrder = { ...selected, ...res.order };
      setSelected(updatedOrder);
      setEditStatus(updatedOrder.status);
      setEditPayStatus(updatedOrder.payment_status);
      await Promise.all([load(), refreshBadges(), loadLedger(selected.id)]);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setEscrowBusy(false);
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await api(`/api/admin/orders/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          payment_status: editPayStatus,
          handover_spot: editSpot,
        }),
      });
      notify(isPl ? 'Zamówienie zaktualizowane.' : 'Order updated.');
      setSelected(null);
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
        title={isPl ? `Zamówienia i Przekazania (${orders.length})` : `Orders & Handovers (${orders.length})`}
        description={
          isPl
            ? 'Monitoruj statusy płatności, terminy najmu, miejsca odbioru i spory 48h.'
            : 'Track escrow payment statuses, rental dates, handover spots, and 48h disputes.'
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
            placeholder={isPl ? 'Szukaj po kodzie, przedmiocie, kupującym lub sprzedawcy...' : 'Search by order code, item, buyer or seller...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-400"
          />
        </div>
        <div className="w-40">
          <CustomSelect
            value={statusFilter}
            searchable={false}
            minMenuWidth={160}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie statusy' : 'All statuses' },
              ...['pending', 'confirmed', 'active', 'completed', 'cancelled', 'disputed'].map((s) => ({
                value: s,
                label: translateOrderOrListingStatus(s, lang),
              })),
            ]}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-36">
          <CustomSelect
            value={typeFilter}
            searchable={false}
            minMenuWidth={140}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie typy' : 'All types' },
              { value: 'buy', label: translateOrderOrListingStatus('buy', lang) },
              { value: 'rent', label: translateOrderOrListingStatus('rent', lang) },
            ]}
            onChange={(v) => { setTypeFilter(v); setPage(1); }}
          />
        </div>
      </div>

      {loading && orders.length === 0 ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title={isPl ? 'Brak zamówień' : 'No orders found'} />
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-3">{isPl ? 'Kod' : 'Code'}</th>
                <th className="p-3">{isPl ? 'Przedmiot' : 'Item'}</th>
                <th className="p-3">{isPl ? 'Kupujący → Sprzedawca' : 'Buyer → Seller'}</th>
                <th className="p-3">{isPl ? 'Suma' : 'Total'}</th>
                <th className="p-3">{isPl ? 'Płatność' : 'Payment'}</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">{isPl ? 'Szczegóły' : 'Inspect'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70">
                  <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    <div>{o.order_code}</div>
                    <div className="text-[10px] font-sans uppercase text-slate-400">{o.order_type}</div>
                  </td>
                  <td className="p-3 max-w-[190px]">
                    <div className="font-semibold text-slate-900 truncate">
                      {pickLang(o.title_en, o.title_pl || o.title_en, lang)}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{o.handover_spot || o.listing_district}</div>
                  </td>
                  <td className="p-3 text-slate-700 max-w-[180px]">
                    <div className="font-medium truncate">{o.buyer_name} → {o.seller_name}</div>
                    <div className="text-[11px] text-slate-400">{String(o.created_at).slice(0, 16)}</div>
                  </td>
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                    {formatMoney(o.total_pln, currency, eurRate)}
                  </td>
                  <td className="p-3">
                    <span className="inline-flex flex-col items-start gap-1">
                      <StatusBadge
                        status={o.payment_status || 'pending'}
                        label={translateOrderOrListingStatus(o.payment_status || 'pending', lang)}
                      />
                      {o.payout_status &&
                        !['cash_direct', 'not_funded'].includes(o.payout_status) &&
                        !(o.payment_status === 'held_awaiting_seller_payout' && o.payout_status === 'awaiting_seller_onboarding') &&
                        !(o.payment_status === 'released_to_seller' && o.payout_status === 'released') &&
                        !(o.payment_status === 'cancelled' && o.payout_status === 'cancelled') &&
                        !(o.payment_status === 'refunded' && o.payout_status === 'refunded') && (
                        <StatusBadge
                          status={o.payout_status}
                          label={translateOrderOrListingStatus(o.payout_status, lang)}
                        />
                      )}
                      {Number(o.seller_payout_pln || 0) > 0 && (
                        <span className="text-[10px] text-slate-500 font-semibold whitespace-nowrap">
                          {isPl ? 'Wypłata:' : 'Seller:'} {formatMoney(o.seller_payout_pln || 0, currency, eurRate)}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="w-32">
                      <CustomSelect
                        value={o.status}
                        searchable={false}
                        minMenuWidth={150}
                        triggerClassName="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold text-xs bg-white"
                        options={['pending', 'confirmed', 'active', 'completed', 'cancelled', 'disputed']
                          .filter(
                            (s) =>
                              !(
                                ['held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held', 'partially_refunded', 'refund_required'].includes(
                                  o.payment_status
                                ) && (s === 'completed' || s === 'cancelled')
                              ) || s === o.status
                          )
                          .map((s) => ({
                            value: s,
                            label: translateOrderOrListingStatus(s, lang),
                          }))}
                        onChange={async (nextStatus) => {
                          try {
                            await api(`/api/admin/orders/${o.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: nextStatus }),
                            });
                            notify(isPl ? 'Status zamówienia zaktualizowany.' : 'Order status updated.');
                            await Promise.all([load(), refreshBadges()]);
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                      />
                    </div>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openInspector(o)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isPl ? 'Otwórz' : 'Inspect'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPagination page={page} pageSize={PAGE_SIZE} total={filtered.length} lang={lang} onChange={setPage} />

      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.order_code} · ${pickLang(selected.title_en, selected.title_pl || selected.title_en, lang)}` : ''}
        subtitle={selected ? `${selected.buyer_name} (${selected.buyer_email || ''}) → ${selected.seller_name} (${selected.seller_email || ''})` : ''}
        footer={
          <>
            <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Zamknij' : 'Close'}
            </button>
            <button type="submit" form="admin-order-form" disabled={saving} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {saving ? '...' : (isPl ? 'Zapisz zmiany' : 'Save Order')}
            </button>
          </>
        }
      >
        {selected && (
          <form id="admin-order-form" onSubmit={handleSaveOrder} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-slate-400">{isPl ? 'Cena jedn.' : 'Unit Price'}</div>
                <div className="font-bold text-slate-900 mt-0.5">{formatMoney(selected.unit_price_pln, currency, eurRate)}</div>
              </div>
              <div>
                <div className="text-slate-400">{isPl ? 'Wypłata sprz.' : 'Seller Payout'}</div>
                <div className="font-bold text-emerald-700 mt-0.5">
                  {formatMoney(selected.seller_payout_pln ?? (selected.unit_price_pln + (selected.delivery_fee_pln || 0)), currency, eurRate)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">{isPl ? 'Kaucja' : 'Deposit'}</div>
                <div className="font-bold text-slate-900 mt-0.5">{formatMoney(selected.deposit_pln, currency, eurRate)}</div>
              </div>
              <div>
                <div className="text-slate-400">{isPl ? 'Opłata serwis.' : 'Service Fee'}</div>
                <div className="font-bold text-slate-900 mt-0.5">{formatMoney(selected.service_fee_pln, currency, eurRate)}</div>
              </div>
              <div>
                <div className="text-slate-400">{isPl ? 'Suma' : 'Total'}</div>
                <div className="font-extrabold text-[#1F6B4E] mt-0.5">{formatMoney(selected.total_pln, currency, eurRate)}</div>
              </div>
            </div>

            {selected.rent_start && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900">
                {isPl ? 'Okres wynajmu:' : 'Rental Period:'} <strong>{selected.rent_start} → {selected.rent_end}</strong>
              </div>
            )}

            {/* Escrow Controls & Stripe Refs */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <Lock className="w-3.5 h-3.5 text-[#1F6B4E]" />
                  {isPl ? 'Zarządzanie Escrow i Wypłatą' : 'Escrow & Seller Payout Controls'}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    status={selected.payment_status || 'pending'}
                    label={translateOrderOrListingStatus(selected.payment_status || 'pending', lang)}
                  />
                  {selected.payout_status && (
                    <StatusBadge
                      status={selected.payout_status}
                      label={translateOrderOrListingStatus(selected.payout_status, lang)}
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 font-mono">
                <div>{isPl ? 'Konto wypłat sprzedawcy:' : 'Seller Stripe Ready:'} <span className="font-sans font-bold text-slate-800">{selected.seller_stripe_ready ? (isPl ? 'Tak' : 'Yes') : (isPl ? 'Nie' : 'No')}</span></div>
                {selected.stripe_payment_intent_id && <div className="truncate">{isPl ? 'Płatność:' : 'PI:'} {selected.stripe_payment_intent_id}</div>}
                {selected.stripe_charge_id && <div className="truncate">{isPl ? 'Obciążenie:' : 'Charge:'} {selected.stripe_charge_id}</div>}
                {selected.stripe_transfer_id && <div className="truncate text-emerald-700">{isPl ? 'Przelew:' : 'Transfer:'} {selected.stripe_transfer_id}</div>}
                {selected.stripe_refund_id && <div className="truncate text-purple-700">{isPl ? 'Zwrot:' : 'Refund:'} {selected.stripe_refund_id} ({formatMoney(selected.refund_amount_pln || 0, currency, eurRate)})</div>}
              </div>

              {selected.escrow_release_error && (
                <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                  {selected.escrow_release_error}
                </div>
              )}

              {['held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held'].includes(selected.payment_status) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={escrowBusy || selected.payout_status === 'released'}
                    onClick={handleReleasePayout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1F6B4E] hover:bg-[#16523B] text-white font-bold text-xs disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {escrowBusy ? '...' : (isPl ? 'Wypłać środki sprzedawcy' : 'Release Payout to Seller')}
                  </button>
                  <button
                    type="button"
                    disabled={escrowBusy}
                    onClick={handleRefundBuyer}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {escrowBusy ? '...' : (isPl ? 'Zwróć całość kupującemu' : 'Refund Buyer')}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Status zamówienia' : 'Order Status'}</span>
                <CustomSelect
                  value={editStatus}
                  searchable={false}
                  triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                  options={['pending', 'confirmed', 'active', 'completed', 'cancelled', 'disputed'].map((s) => ({
                    value: s,
                    label: translateOrderOrListingStatus(s, lang),
                  }))}
                  onChange={setEditStatus}
                />
              </div>
              <div className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Status płatności' : 'Payment Status'}</span>
                <CustomSelect
                  value={editPayStatus}
                  searchable={false}
                  triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                  options={[
                    'awaiting_payment',
                    'held_in_escrow',
                    'held_awaiting_seller_payout',
                    'released_to_seller',
                    'disputed_held',
                    'partially_refunded',
                    'refund_required',
                    'pay_on_handover',
                    'pending',
                    'paid',
                    'refunded',
                    'cancelled',
                  ].map((s) => ({
                    value: s,
                    label: translateOrderOrListingStatus(s, lang),
                  }))}
                  onChange={setEditPayStatus}
                />
              </div>
            </div>
            {['held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held', 'partially_refunded', 'refund_required'].includes(selected.payment_status) && (
              <div className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                {isPl
                  ? 'Środki są w depozycie Escrow — aby zakończyć lub anulować, użyj przycisków „Wypłać” lub „Zwróć całość” powyżej.'
                  : 'Funds are held in Escrow — use "Release Payout" or "Refund Buyer" above to finalize or cancel safely.'}
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">{isPl ? 'Miejsce przekazania' : 'Handover Spot'}</span>
              <input
                value={editSpot}
                onChange={(e) => setEditSpot(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>

            {/* Escrow Audit Log */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-bold text-[11px] uppercase tracking-wider text-slate-500">
                {isPl ? 'Dziennik zdarzeń Escrow' : 'Escrow Audit Ledger'}
              </div>
              {ledgerLoading ? (
                <div className="text-slate-400">...</div>
              ) : ledger.length === 0 ? (
                <div className="text-slate-400">{isPl ? 'Brak zdarzeń.' : 'No escrow ledger events recorded.'}</div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {ledger.map((ev) => (
                    <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-200/70 last:border-0">
                      <div>
                        <span className="font-bold text-slate-800">{ev.event_type}</span>
                        {ev.note && <span className="text-slate-500 ml-1.5">{ev.note}</span>}
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        {ev.amount_pln > 0 ? `${formatMoney(ev.amount_pln, currency, eurRate)} · ` : ''}
                        {ev.provider_ref || ev.provider} · {String(ev.created_at).slice(0, 19)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
};
