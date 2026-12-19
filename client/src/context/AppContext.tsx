import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { CartItem, Currency, HandoverHub, Lang, PaymentConfig, SiteSettings, User, WarsawDistrict } from '../types';
import { api } from '../lib/api';
import { dict } from '../i18n/translations';

interface Toast {
  id: number;
  message: string;
  tone?: 'ok' | 'err' | 'info';
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  refreshMe: () => Promise<void>;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (typeof dict)['en'];
  currency: Currency;
  setCurrency: (c: Currency) => void;
  cart: CartItem[];
  addToCart: (item: CartItem, openDrawer?: boolean) => void;
  removeFromCart: (listingId: number) => void;
  clearCart: () => void;
  wishlistIds: number[];
  toggleWishlist: (listingId: number) => Promise<void>;
  unreadCount: number;
  refreshUnread: () => Promise<void>;
  siteSettings: SiteSettings | null;
  stripeConfigured: boolean;
  paymentConfig: PaymentConfig;
  districts: WarsawDistrict[];
  hubs: HandoverHub[];
  refreshSiteSettings: () => Promise<void>;
  authModalOpen: boolean;
  authInitialTab: 'login' | 'register';
  setAuthModalOpen: (open: boolean, tab?: 'login' | 'register') => void;
  openAuthThen: (cb?: (u: User) => void) => void;
  verifyModalOpen: boolean;
  verifyReason: string;
  verifyInitialTab: 'email' | 'sms';
  setVerifyModalOpen: (open: boolean, reason?: string, tab?: 'email' | 'sms') => void;
  completeVerification: (updatedUser: User) => void;
  openVerifiedThen: (cb?: () => void, reason?: string) => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  notify: (message: string, tone?: 'ok' | 'err' | 'info') => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('nomady_lang');
    return saved === 'pl' ? 'pl' : 'en';
  });
  const [currency, setCurrencyState] = useState<Currency>(() => {
    const saved = localStorage.getItem('nomady_currency');
    return saved === 'EUR' ? 'EUR' : 'PLN';
  });
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('nomady_cart');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>({
    stripeConfigured: false,
    stripeMode: 'demo',
    demoEscrowEnabled: true,
    webhookConfigured: false,
  });
  const [districts, setDistricts] = useState<WarsawDistrict[]>([]);
  const [hubs, setHubs] = useState<HandoverHub[]>([]);
  const [authModalOpen, setAuthModalOpenRaw] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');
  const [pendingAuthCb, setPendingAuthCb] = useState<((u: User) => void) | null>(null);
  const [verifyModalOpen, setVerifyModalOpenRaw] = useState(false);
  const [verifyReason, setVerifyReason] = useState('');
  const [verifyInitialTab, setVerifyInitialTab] = useState<'email' | 'sms'>('email');
  const [pendingVerifyCb, setPendingVerifyCb] = useState<(() => void) | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, tone: 'ok' | 'err' | 'info' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3600);
  }, []);

  const setAuthModalOpen = useCallback(
    (open: boolean, tab?: 'login' | 'register') => {
      if (tab) setAuthInitialTab(tab);
      setAuthModalOpenRaw(open);
      if (!open && !user) {
        setPendingAuthCb(null);
      }
    },
    [user]
  );

  const setVerifyModalOpen = useCallback((open: boolean, reason?: string, tab?: 'email' | 'sms') => {
    if (reason !== undefined) setVerifyReason(reason);
    if (tab !== undefined) setVerifyInitialTab(tab);
    else if (open) setVerifyInitialTab('email');
    setVerifyModalOpenRaw(open);
    if (!open) {
      setPendingVerifyCb(null);
    }
  }, []);

  const completeVerification = useCallback((updatedUser: User) => {
    setUser(updatedUser);
    setVerifyModalOpenRaw(false);
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem('nomady_lang', l);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setCurrency = (c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem('nomady_currency', c);
  };

  const refreshSiteSettings = useCallback(async () => {
    try {
      const data = await api<{
        settings: SiteSettings;
        districts: WarsawDistrict[];
        hubs: HandoverHub[];
        payments?: PaymentConfig;
      }>('/api/site-settings');
      setSiteSettings(data.settings);
      setStripeConfigured(Boolean(data.payments?.stripeConfigured));
      if (data.payments) {
        setPaymentConfig(data.payments);
      }
      setDistricts(data.districts || []);
      setHubs(data.hubs || []);
    } catch {
      // fallback silently
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await api<{ unread: number }>('/api/messages/unread-count');
      setUnreadCount(res.unread || 0);
    } catch {
      // ignore
    }
  }, [user]);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api<{ user: User | null }>('/api/auth/me');
      if (res.user) {
        setUser(res.user);
        try {
          const wl = await api<{ listingIds: number[] }>('/api/wishlists');
          setWishlistIds(wl.listingIds || []);
        } catch {
          setWishlistIds([]);
        }
      } else {
        setUser(null);
        setWishlistIds([]);
      }
    } catch {
      setUser(null);
      setWishlistIds([]);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSiteSettings();
    refreshMe();
  }, [refreshSiteSettings, refreshMe]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const gAuth = params.get('google_auth');
    const gLinked = params.get('google_linked');
    const gErr = params.get('google_error');
    const path = window.location.pathname;
    const onAuthPage = path === '/login' || path === '/register';

    if (!gAuth && !gLinked && !(gErr && !onAuthPage)) return;

    const isPl = (localStorage.getItem('nomady_lang') || lang) === 'pl';
    if (gAuth === 'welcome') {
      notify(
        isPl
          ? 'Witamy w Nomady! Konto Google zostało utworzone i zweryfikowane.'
          : 'Welcome to Nomady! Your Google account is created and verified.'
      );
    } else if (gAuth === 'ok') {
      notify(isPl ? 'Zalogowano przez Google!' : 'Signed in with Google!');
    } else if (gLinked === '1') {
      notify(isPl ? 'Konto Google zostało połączone.' : 'Google account connected.');
    } else if (gErr && !onAuthPage) {
      const errMap: Record<string, string> = {
        cancelled: isPl ? 'Logowanie Google zostało anulowane.' : 'Google sign-in was cancelled.',
        already_linked: isPl
          ? 'To konto Google jest już połączone z innym kontem Nomady.'
          : 'This Google account is already linked to another Nomady account.',
        failed: isPl ? 'Nie udało się połączyć konta Google.' : 'Could not connect Google account.',
      };
      notify(errMap[gErr] || (isPl ? 'Błąd połączenia z Google.' : 'Google connection failed.'), 'err');
    }

    params.delete('google_auth');
    params.delete('google_linked');
    if (!onAuthPage) params.delete('google_error');
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }, [lang, notify]);

  useEffect(() => {
    refreshUnread();
    if (!user) return;
    const poll = () => {
      if (document.visibilityState === 'visible') refreshUnread();
    };
    const timer = setInterval(poll, 8000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [user, refreshUnread]);

  useEffect(() => {
    localStorage.setItem('nomady_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (user && pendingAuthCb) {
      const cb = pendingAuthCb;
      setPendingAuthCb(null);
      cb(user);
    }
  }, [user, pendingAuthCb]);

  useEffect(() => {
    if (user && (user.verified || user.role === 'admin') && pendingVerifyCb) {
      const cb = pendingVerifyCb;
      setPendingVerifyCb(null);
      setVerifyModalOpenRaw(false);
      cb();
    }
  }, [user, pendingVerifyCb]);

  const openAuthThen = (cb?: (u: User) => void) => {
    if (user) {
      cb?.(user);
      return;
    }
    if (cb) setPendingAuthCb(() => (loggedInUser: User) => cb(loggedInUser));
    setAuthInitialTab('login');
    setAuthModalOpenRaw(true);
  };

  const openVerifiedThen = (cb?: () => void, reason?: string) => {
    if (user) {
      if (user.verified || user.role === 'admin') {
        cb?.();
        return;
      }
      if (cb) setPendingVerifyCb(() => cb);
      setVerifyReason(reason || '');
      setVerifyModalOpenRaw(true);
      return;
    }
    setPendingAuthCb(() => (loggedInUser: User) => {
      if (loggedInUser.verified || loggedInUser.role === 'admin') {
        cb?.();
      } else {
        if (cb) setPendingVerifyCb(() => cb);
        setVerifyReason(reason || '');
        setVerifyModalOpenRaw(true);
      }
    });
    setAuthInitialTab('login');
    setAuthModalOpenRaw(true);
  };

  const addToCart = (item: CartItem, openDrawer = true) => {
    setCart((prev) => {
      const filtered = prev.filter((x) => x.listing.id !== item.listing.id);
      return [...filtered, item];
    });
    notify(lang === 'pl' ? 'Dodano do koszyka' : 'Added to your Nomady cart');
    if (openDrawer) setCartOpen(true);
  };

  const removeFromCart = (listingId: number) => {
    setCart((prev) => prev.filter((x) => x.listing.id !== listingId));
  };

  const clearCart = () => setCart([]);

  const performToggleWishlist = useCallback(
    async (listingId: number) => {
      try {
        const res = await api<{ saved: boolean }>('/api/wishlists/toggle', {
          method: 'POST',
          body: JSON.stringify({ listing_id: listingId }),
        });
        setWishlistIds((prev) => (res.saved ? [...new Set([...prev, listingId])] : prev.filter((id) => id !== listingId)));
        notify(
          res.saved
            ? lang === 'pl'
              ? 'Zapisano w ulubionych'
              : 'Saved to Wishlist'
            : lang === 'pl'
              ? 'Usunięto z ulubionych'
              : 'Removed from Wishlist',
          'info'
        );
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    },
    [lang, notify]
  );

  const toggleWishlist = async (listingId: number) => {
    if (!user) {
      openAuthThen(() => performToggleWishlist(listingId));
      return;
    }
    await performToggleWishlist(listingId);
  };

  const logout = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local auth state even if network request fails
    } finally {
      setUser(null);
      setWishlistIds([]);
      setUnreadCount(0);
      setCart([]);
      localStorage.removeItem('nomady_cart');
      setPendingAuthCb(null);
      setPendingVerifyCb(null);
      setVerifyModalOpenRaw(false);
      notify(lang === 'pl' ? 'Wylogowano' : 'Signed out', 'info');
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        setUser,
        refreshMe,
        lang,
        setLang,
        t: dict[lang] as (typeof dict)['en'],
        currency,
        setCurrency,
        cart,
        addToCart,
        removeFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        unreadCount,
        refreshUnread,
        siteSettings,
        stripeConfigured,
        paymentConfig,
        districts,
        hubs,
        refreshSiteSettings,
        authModalOpen,
        authInitialTab,
        setAuthModalOpen,
        openAuthThen,
        verifyModalOpen,
        verifyReason,
        verifyInitialTab,
        setVerifyModalOpen,
        completeVerification,
        openVerifiedThen,
        cartOpen,
        setCartOpen,
        notify,
        logout,
      }}
    >
      {children}
      {/* Toast Notification Stack */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-[82px] md:bottom-6 left-4 right-4 sm:left-auto sm:right-4 z-[150] flex flex-col gap-2 pointer-events-none sm:max-w-sm"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto px-4 py-3 rounded-2xl text-sm font-medium shadow-cinema border transition-all ${
              toast.tone === 'err'
                ? 'bg-red-950/95 text-red-100 border-red-500/40'
                : toast.tone === 'info'
                  ? 'bg-cinema-bg/95 text-white border-white/15'
                  : 'bg-ink-primary/95 text-white border-nomad-emerald/40'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
