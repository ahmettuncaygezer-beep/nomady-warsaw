import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Currency, HandoverHub, Lang, SiteSettings, User, WarsawDistrict } from '../types';

interface AdminToast {
  id: number;
  message: string;
  tone: 'ok' | 'err' | 'info';
}

export interface AdminBadges {
  openAlerts: number;
  pendingOrders: number;
  blocked24h: number;
}

interface AdminContextValue {
  admin: User | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
  lang: Lang;
  setLang: (l: Lang) => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  siteSettings: SiteSettings | null;
  districts: WarsawDistrict[];
  hubs: HandoverHub[];
  categories: string[];
  conditions: string[];
  eurRate: number;
  refreshConfig: () => Promise<void>;
  badges: AdminBadges;
  refreshBadges: () => Promise<void>;
  notify: (message: string, tone?: 'ok' | 'err' | 'info') => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [admin, setAdmin] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('nomady_admin_lang') || localStorage.getItem('nomady_lang');
    return saved === 'pl' ? 'pl' : 'en';
  });
  const [currency, setCurrencyState] = useState<Currency>(() => {
    const saved = localStorage.getItem('nomady_admin_currency') || localStorage.getItem('nomady_currency');
    return saved === 'EUR' ? 'EUR' : 'PLN';
  });
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [districts, setDistricts] = useState<WarsawDistrict[]>([]);
  const [hubs, setHubs] = useState<HandoverHub[]>([]);
  const [categories, setCategories] = useState<string[]>([
    'Study & Office',
    'Furniture',
    'Electronics',
    'Kitchen & Dining',
    'Mobility',
    'Bedroom & Sleep',
    'Décor & Small Items',
  ]);
  const [conditions, setConditions] = useState<string[]>(['Like New', 'Excellent', 'Very Good', 'Good', 'Fair']);
  const [badges, setBadges] = useState<AdminBadges>({ openAlerts: 0, pendingOrders: 0, blocked24h: 0 });
  const [toasts, setToasts] = useState<AdminToast[]>([]);

  const notify = useCallback((message: string, tone: 'ok' | 'err' | 'info' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem('nomady_admin_lang', next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    localStorage.setItem('nomady_admin_currency', next);
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const res = await api<{
        settings: SiteSettings;
        districts: WarsawDistrict[];
        hubs: HandoverHub[];
        categories?: string[];
        conditions?: string[];
      }>('/api/admin/site-settings');
      setSiteSettings(res.settings);
      setDistricts(res.districts || []);
      setHubs(res.hubs || []);
      if (res.categories?.length) setCategories(res.categories);
      if (res.conditions?.length) setConditions(res.conditions);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshBadges = useCallback(async () => {
    try {
      const res = await api<{ kpis: Record<string, number> }>('/api/admin/overview');
      setBadges({
        openAlerts: Number(res.kpis?.openReports || 0),
        pendingOrders: Number(res.kpis?.pendingOrders || 0) + Number(res.kpis?.disputedOrders || 0),
        blocked24h: Number(res.kpis?.blockedAttempts24h || 0),
      });
    } catch {
      // ignore
    }
  }, []);

  const refreshAdmin = useCallback(async () => {
    try {
      const res = await api<{ admin: User | null }>('/api/admin/auth/me');
      setAdmin(res.admin || null);
      if (res.admin) {
        await Promise.all([refreshConfig(), refreshBadges()]);
      }
    } catch {
      setAdmin(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshConfig, refreshBadges]);

  useEffect(() => {
    refreshAdmin();
  }, [refreshAdmin]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<{ admin: User }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAdmin(res.admin);
      await Promise.all([refreshConfig(), refreshBadges()]);
      return res.admin;
    },
    [refreshConfig, refreshBadges]
  );

  const logout = useCallback(async () => {
    try {
      await api('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // clear local state even if request fails
    } finally {
      setAdmin(null);
      setBadges({ openAlerts: 0, pendingOrders: 0, blocked24h: 0 });
    }
  }, []);

  const eurRate = siteSettings?.eur_rate || 4.3;

  return (
    <AdminContext.Provider
      value={{
        admin,
        authLoading,
        login,
        logout,
        refreshAdmin,
        lang,
        setLang,
        currency,
        setCurrency,
        siteSettings,
        districts,
        hubs,
        categories,
        conditions,
        eurRate,
        refreshConfig,
        badges,
        refreshBadges,
        notify,
      }}
    >
      {children}
      {/* Dedicated Admin Toast Stack */}
      <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto px-4 py-3 rounded-xl text-xs font-semibold shadow-xl border backdrop-blur-md transition-all ${
              toast.tone === 'err'
                ? 'bg-[#2A1215] text-red-100 border-red-500/40'
                : toast.tone === 'info'
                  ? 'bg-[#171A21] text-slate-100 border-white/15'
                  : 'bg-[#121419] text-white border-[#2D6A4F]/60'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </AdminContext.Provider>
  );
};

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
