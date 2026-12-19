import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calendar,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useAdmin } from './AdminContext';
import { NomadyLogo } from '../components/NomadyLogo';
import { UserAvatar } from '../components/UserAvatar';

interface NavEntry {
  to: string;
  end?: boolean;
  labelEn: string;
  labelPl: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeTone?: 'rose' | 'amber';
}

export const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { admin, lang, setLang, currency, setCurrency, badges, refreshBadges, refreshConfig, logout, notify } = useAdmin();
  const isPl = lang === 'pl';
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  const navGroups: Array<{ titleEn: string; titlePl: string; items: NavEntry[] }> = [
    {
      titleEn: 'Overview',
      titlePl: 'Przegląd',
      items: [
        { to: '/admin', end: true, labelEn: 'Dashboard & KPIs', labelPl: 'Pulpit i KPI', icon: LayoutDashboard },
      ],
    },
    {
      titleEn: 'Commerce & Content',
      titlePl: 'Rynek i Treści',
      items: [
        { to: '/admin/listings', labelEn: 'Listings Inventory', labelPl: 'Ogłoszenia', icon: Store },
        {
          to: '/admin/orders',
          labelEn: 'Orders & Handovers',
          labelPl: 'Zamówienia',
          icon: Package,
          badge: badges.pendingOrders,
          badgeTone: 'amber',
        },
        { to: '/admin/users', labelEn: 'Users & Verification', labelPl: 'Użytkownicy', icon: Users },
        { to: '/admin/events', labelEn: 'Events & RSVPs', labelPl: 'Wydarzenia', icon: Calendar },
        { to: '/admin/journal', labelEn: 'Warsaw Journal', labelPl: 'Magazyn', icon: BookOpen },
        { to: '/admin/polls', labelEn: 'Community Polls', labelPl: 'Ankiety', icon: BarChart3 },
      ],
    },
    {
      titleEn: 'Trust & Control',
      titlePl: 'Moderacja i System',
      items: [
        {
          to: '/admin/moderation',
          labelEn: 'Moderation & DSA',
          labelPl: 'Moderacja i DSA',
          icon: ShieldAlert,
          badge: badges.openAlerts,
          badgeTone: 'rose',
        },
        { to: '/admin/cms', labelEn: 'Site CMS & Hubs', labelPl: 'CMS i Punkty', icon: Sliders },
        { to: '/admin/system', labelEn: 'System & Security', labelPl: 'System i Kopie', icon: Activity },
      ],
    },
  ];

  const allItems = navGroups.flatMap((g) => g.items);
  const activeEntry =
    allItems.find((it) => (it.end ? location.pathname === it.to : location.pathname.startsWith(it.to))) || allItems[0];

  const handleGlobalRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshConfig(), refreshBadges()]);
      window.dispatchEvent(new CustomEvent('nomady:admin-refresh'));
      notify(isPl ? 'Dane odświeżone.' : 'Console data refreshed.', 'info');
    } finally {
      setRefreshing(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#121419] text-slate-200 select-none">
      <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <NomadyLogo darkText={false} compact />
          <div className="min-w-0 leading-tight">
            <div className="font-display font-extrabold text-sm tracking-tight text-white truncate">NOMADY OPS</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45 truncate">
              Warsaw Admin
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.titleEn} className="space-y-1">
            <div className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40 mb-1.5">
              {isPl ? group.titlePl : group.titleEn}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#1F6B4E] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{isPl ? item.labelPl : item.labelEn}</span>
                  </span>
                  {item.badge ? (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        item.badgeTone === 'rose'
                          ? 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                          : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        ))}
      </div>

      <div className="p-3.5 border-t border-white/10 space-y-2.5 bg-[#0E1014] shrink-0">
        {admin && (
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <UserAvatar src={admin.avatar_url} name={admin.name} sizeClass="w-8 h-8 text-[11px]" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{admin.name}</div>
              <div className="text-[11px] text-white/50 truncate">{admin.email}</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-slate-200 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{isPl ? 'Serwis' : 'Live Site'}</span>
          </a>
          <button
            type="button"
            onClick={logout}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-[11px] font-semibold text-red-200 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isPl ? 'Wyloguj' : 'Sign Out'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-slate-900 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800/40 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden fixed inset-0 z-[130] bg-black/60 backdrop-blur-xs flex"
        >
          <aside onClick={(e) => e.stopPropagation()} className="w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Operations Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Nomady Warsaw / Admin
              </div>
              <div className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                {isPl ? activeEntry.labelPl : activeEntry.labelEn}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'pl' : 'en')}
                className="px-2.5 py-1 rounded-md hover:bg-white uppercase transition"
                title="Switch Language"
              >
                {lang}
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'PLN' ? 'EUR' : 'PLN')}
                className="px-2.5 py-1 rounded-md hover:bg-white transition"
                title="Switch Display Currency"
              >
                {currency}
              </button>
            </div>

            <button
              type="button"
              onClick={handleGlobalRefresh}
              disabled={refreshing}
              title={isPl ? 'Odśwież dane' : 'Refresh console'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isPl ? 'Odśwież' : 'Refresh'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};
