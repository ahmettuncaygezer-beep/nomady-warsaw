import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  MapPin,
  Package,
  ShieldAlert,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { formatMoney, pickLang, translateCategory, translateOrderOrListingStatus } from '../../i18n/translations';
import { PageHeader, StatCard, StatusBadge } from '../components/AdminUi';

interface OverviewResponse {
  kpis: Record<string, number>;
  byDistrict: Array<{ district: string; count: number }>;
  byCategory: Array<{ category: string; count: number }>;
  monthlySeries: Array<{ month: string; buy: number; rent: number }>;
  recentOrders: Array<{
    id: number;
    order_code: string;
    order_type: string;
    total_pln: number;
    status: string;
    payment_status: string;
    created_at: string;
    title_en: string;
    title_pl: string;
    buyer_name: string;
    seller_name: string;
  }>;
  recentUsers: Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    verified: boolean;
    status: string;
    current_district: string;
    created_at: string;
  }>;
  recentModeration: Array<{
    id: number;
    action_type: string;
    violation_type: string;
    detail: string;
    created_at: string;
  }>;
}

export const AdminOverviewPage: React.FC = () => {
  const { lang, currency, eurRate, notify } = useAdmin();
  const isPl = lang === 'pl';
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<OverviewResponse>('/api/admin/overview');
      setData(res);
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

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 w-64 rounded-xl bg-slate-200" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;
  const k = data.kpis;
  const maxCategoryCount = Math.max(1, ...(data.byCategory || []).map((c) => c.count));

  return (
    <div className="space-y-6">
      <PageHeader
        title={isPl ? 'Centrum Operacyjne Warszawy' : 'Warsaw Operations Overview'}
        description={
          isPl
            ? 'Przegląd przychodów, zasobów, aktywności użytkowników oraz alertów zaufania w czasie rzeczywistym.'
            : 'Real-time marketplace volume, inventory health, community activity, and trust operations.'
        }
      />

      {/* 9 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
        <StatCard
          label={isPl ? 'Wolumen GMV' : 'GMV Total'}
          value={formatMoney(k.gmvTotal || 0, currency, eurRate)}
          hint={`${k.totalOrders || 0} ${isPl ? 'zamówień' : 'orders'} · ${isPl ? 'Escrow' : 'Escrow'}: ${formatMoney(k.escrowHeldPln || 0, currency, eurRate)} (${k.escrowHeldCount || 0})`}
          icon={TrendingUp}
          accent="green"
        />
        <StatCard
          label={isPl ? 'Środki w Escrow' : 'Escrow & Payouts'}
          value={formatMoney(k.escrowHeldPln || 0, currency, eurRate)}
          hint={`${isPl ? 'Wypłacono' : 'Released'}: ${formatMoney(k.payoutsReleasedPln || 0, currency, eurRate)}${(k.awaitingOnboardingPln || 0) > 0 ? ` · ${isPl ? 'Czeka' : 'Wait'}: ${formatMoney(k.awaitingOnboardingPln || 0, currency, eurRate)}` : ''}`}
          icon={Package}
          accent="emerald"
        />
        <StatCard
          label={isPl ? 'Aktywne oferty' : 'Active Listings'}
          value={k.activeListings || 0}
          hint={`${k.pausedListings || 0} ${isPl ? 'wstrz.' : 'paused'} · ${k.soldListings || 0} ${isPl ? 'sprzed.' : 'sold'}`}
          icon={Store}
          accent="emerald"
        />
        <StatCard
          label={isPl ? 'Zamówienia oczekujące' : 'Pending / Disputed'}
          value={(k.pendingOrders || 0) + (k.disputedOrders || 0)}
          hint={`${k.pendingOrders || 0} ${isPl ? 'oczekuje' : 'pending'} · ${k.disputedOrders || 0} ${isPl ? 'spornych' : 'disputed'}`}
          icon={Package}
          accent="amber"
        />
        <StatCard
          label={isPl ? 'Użytkownicy' : 'Members'}
          value={k.totalUsers || 0}
          hint={`${k.verifiedUsers || 0} ${isPl ? 'zweryf.' : 'verified'} · ${k.suspendedUsers || 0} ${isPl ? 'zawiesz.' : 'suspended'}`}
          icon={Users}
        />
        <StatCard
          label={isPl ? 'Nomadzi na mapie' : 'Nomads Live'}
          value={k.activeNomads || 0}
          hint={isPl ? 'Udostępniona lokalizacja' : 'Sharing district pin'}
          icon={MapPin}
          accent="emerald"
        />
        <StatCard
          label={isPl ? 'Nadchodzące wydarzenia' : 'Upcoming Events'}
          value={k.upcomingEvents || 0}
          hint={`${k.totalEvents || 0} ${isPl ? 'łącznie' : 'total events'}`}
          icon={Calendar}
        />
        <StatCard
          label={isPl ? 'Poradniki i Ankiety' : 'Journal & Polls'}
          value={`${k.publishedArticles || 0} / ${k.activePolls || 0}`}
          hint={`${k.totalArticles || 0} ${isPl ? 'artykułów' : 'articles total'}`}
          icon={BookOpen}
        />
        <StatCard
          label={isPl ? 'Otwarte zgłoszenia / DSA' : 'Open Reports & DSA'}
          value={k.openReports || 0}
          hint={`${k.blockedAttempts24h || 0} ${isPl ? 'blokad w 24h' : 'blocked in 24h'}`}
          icon={ShieldAlert}
          accent="rose"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 p-5 rounded-xl bg-white border border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm text-slate-900">
              {isPl ? 'Wolumen Zakup vs Wynajem (PLN)' : 'Buy vs Rent Volume (PLN)'}
            </h2>
            <span className="text-[11px] font-semibold text-slate-400">6M</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" fontSize={11} stroke="#64748B" />
                <YAxis fontSize={11} stroke="#64748B" />
                <Tooltip />
                <Area
                  isAnimationActive={false}
                  name={isPl ? 'Zakup' : 'Buy'}
                  type="monotone"
                  dataKey="buy"
                  stroke="#1F6B4E"
                  fill="#1F6B4E"
                  fillOpacity={0.18}
                />
                <Area
                  isAnimationActive={false}
                  name={isPl ? 'Wynajem' : 'Rent'}
                  type="monotone"
                  dataKey="rent"
                  stroke="#B58342"
                  fill="#B58342"
                  fillOpacity={0.18}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 p-5 rounded-xl bg-white border border-slate-200 space-y-4">
          <h2 className="font-display font-bold text-sm text-slate-900">
            {isPl ? 'Aktywne oferty według dzielnic' : 'Active Listings by District'}
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byDistrict} margin={{ bottom: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="district" fontSize={10} interval={0} angle={-25} textAnchor="end" height={52} stroke="#64748B" />
                <YAxis fontSize={11} allowDecimals={false} stroke="#64748B" />
                <Tooltip />
                <Bar
                  isAnimationActive={false}
                  name={isPl ? 'Oferty' : 'Listings'}
                  dataKey="count"
                  fill="#121419"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Breakdown + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Category Distribution */}
        <div className="xl:col-span-4 p-5 rounded-xl bg-white border border-slate-200 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-slate-900">
              {isPl ? 'Kategorie ofert' : 'Inventory by Category'}
            </h2>
            <Link to="/admin/listings" className="text-xs font-semibold text-[#1F6B4E] hover:underline inline-flex items-center gap-1">
              {isPl ? 'Zarządzaj' : 'Manage'} <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.byCategory.map((c) => {
              const pct = Math.round((c.count / maxCategoryCount) * 100);
              return (
                <div key={c.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{translateCategory(c.category, lang)}</span>
                    <span className="font-bold text-slate-900">{c.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#1F6B4E]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Orders */}
        <div className="xl:col-span-8 p-5 rounded-xl bg-white border border-slate-200 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-slate-900">
              {isPl ? 'Ostatnie zamówienia' : 'Recent Orders'}
            </h2>
            <Link to="/admin/orders" className="text-xs font-semibold text-[#1F6B4E] hover:underline inline-flex items-center gap-1">
              {isPl ? 'Wszystkie zamówienia' : 'All Orders'} <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-100">
                <tr>
                  <th className="py-2 pr-3">{isPl ? 'Kod' : 'Code'}</th>
                  <th className="py-2 pr-3">{isPl ? 'Przedmiot' : 'Item'}</th>
                  <th className="py-2 pr-3">{isPl ? 'Strony' : 'Parties'}</th>
                  <th className="py-2 pr-3">{isPl ? 'Kwota' : 'Total'}</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">{o.order_code}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-700 max-w-[200px] truncate">
                      {pickLang(o.title_en, o.title_pl || o.title_en, lang)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500">
                      {o.buyer_name} → {o.seller_name}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">
                      {formatMoney(o.total_pln, currency, eurRate)}
                    </td>
                    <td className="py-2.5">
                      <StatusBadge status={o.status} label={translateOrderOrListingStatus(o.status, lang)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Members + Recent Safety Events */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-slate-900">
              {isPl ? 'Nowi użytkownicy' : 'Newest Members'}
            </h2>
            <Link to="/admin/users" className="text-xs font-semibold text-[#1F6B4E] hover:underline inline-flex items-center gap-1">
              {isPl ? 'Zarządzaj' : 'Directory'} <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentUsers.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{u.name}</div>
                  <div className="text-slate-500 truncate">{u.email} · {u.current_district}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <StatusBadge status={u.role} />
                  {u.verified && <StatusBadge status="verified" label={isPl ? 'Zweryf.' : 'Verified'} />}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#1F6B4E]" />
              {isPl ? 'Ostatnie zdarzenia bezpieczeństwa' : 'Recent Trust & Safety Events'}
            </h2>
            <Link to="/admin/moderation" className="text-xs font-semibold text-[#1F6B4E] hover:underline inline-flex items-center gap-1">
              {isPl ? 'Moderacja' : 'Open Queue'} <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {data.recentModeration.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              {isPl ? 'Brak ostatnich incydentów moderacji.' : 'No recent automated moderation blocks.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentModeration.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-rose-600">{m.violation_type} · <span className="text-slate-800">{m.action_type}</span></div>
                    <div className="text-slate-500 truncate">{m.detail}</div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{String(m.created_at).slice(0, 16)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
