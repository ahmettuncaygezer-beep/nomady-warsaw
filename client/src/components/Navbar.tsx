import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Compass,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Plus,
  PlusCircle,
  ShoppingBag,
  Store,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NomadyLogo } from './NomadyLogo';
import { UserAvatar } from './UserAvatar';

export const Navbar: React.FC = () => {
  const {
    user,
    lang,
    setLang,
    currency,
    setCurrency,
    motionMode,
    setMotionMode,
    cart,
    setCartOpen,
    unreadCount,
    setAuthModalOpen,
    openAuthThen,
    logout,
    t,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuWrapRef.current?.contains(target) || mobileDrawerRef.current?.contains(target)) {
        return;
      }
      setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const navLinks = [
    { to: '/marketplace', label: t.nav.marketplace },
    { to: '/map', label: t.nav.map },
    { to: '/events', label: t.nav.events },
    { to: '/journal', label: t.nav.journal },
    { to: '/contact', label: t.nav.contact },
  ];

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#EBEBEB] text-ink-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-full focus:bg-ink-primary focus:text-white focus:text-xs focus:font-bold focus:shadow-lg"
        >
          {lang === 'pl' ? 'Przejdź do treści' : 'Skip to main content'}
        </a>
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-4 lg:px-10 h-14 sm:h-16 flex items-center justify-between gap-2 lg:gap-4">
          <Link to="/" className="shrink-0 origin-left scale-95 sm:scale-100">
            <NomadyLogo darkText />
          </Link>

          {/* Desktop & Tablet Center Nav */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1">
            {navLinks.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative px-2 lg:px-3.5 py-2 rounded-full text-xs lg:text-sm whitespace-nowrap transition ${
                    active
                      ? 'text-[#222222] font-semibold'
                      : 'text-[#6A6A6A] font-medium hover:text-[#222222] hover:bg-[#F7F7F7]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-3 lg:inset-x-4 -bottom-[11px] h-[2px] rounded-full bg-nomad-green" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Utility Cluster */}
          <div className="flex items-center gap-1 lg:gap-2 shrink-0">
            <Link
              to="/sell"
              className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold text-[#222222] hover:bg-[#F7F7F7] whitespace-nowrap transition"
            >
              <PlusCircle className="w-4 h-4 text-nomad-green" />
              {t.nav.sellRent}
            </Link>

            <div className="hidden sm:flex items-center rounded-full p-0.5 text-xs font-semibold border border-[#DDDDDD] bg-white text-[#222222]">
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'pl' : 'en')}
                className="px-2 lg:px-2.5 py-1 rounded-full hover:bg-[#F7F7F7] uppercase transition"
                title="Switch Language (EN / PL)"
              >
                {lang.toUpperCase()}
              </button>
              <span className="text-[#DDDDDD]">|</span>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'PLN' ? 'EUR' : 'PLN')}
                className="px-2 lg:px-2.5 py-1 rounded-full hover:bg-[#F7F7F7] transition"
                title="Switch Currency (PLN / EUR)"
              >
                {currency}
              </button>
            </div>

            {/* Mobile quick Live Map button (1-tap access without bottom-nav clutter) */}
            <Link
              to="/map"
              aria-label={t.nav.map}
              className={`md:hidden relative w-10 h-10 rounded-full flex items-center justify-center transition ${
                location.pathname.startsWith('/map')
                  ? 'bg-nomad-emerald/10 text-nomad-emerald'
                  : 'text-[#222222] hover:bg-[#F7F7F7]'
              }`}
            >
              <MapPin className="w-[18px] h-[18px]" />
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-nomad-emerald" />
            </Link>

            {user && (
              <Link
                to="/messages"
                aria-label={t.nav.messages}
                className="hidden md:flex relative w-9 h-9 rounded-full items-center justify-center text-[#222222] hover:bg-[#F7F7F7] transition"
              >
                <MessageSquare className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-nomad-green text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open cart"
              className="relative w-10 h-10 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[#222222] hover:bg-[#F7F7F7] transition"
            >
              <ShoppingBag className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
              {cart.length > 0 && (
                <span className="absolute top-0.5 right-0.5 sm:-top-0.5 sm:-right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-nomad-green text-white text-[10px] font-bold flex items-center justify-center">
                  {cart.length}
                </span>
              )}
            </button>

            {/* Mobile sleek icon-only trigger + Desktop/Tablet Airbnb-style pill */}
            <div ref={menuWrapRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-label="Account menu"
                aria-expanded={userMenuOpen}
                className="flex items-center gap-2 sm:gap-2.5 p-1 md:pl-2.5 md:pr-1 lg:pl-3 lg:pr-1.5 md:py-1 rounded-full border-0 md:border md:border-[#DDDDDD] bg-transparent md:bg-white hover:bg-[#F7F7F7] md:hover:shadow-[0_2px_8px_rgba(0,0,0,0.12)] transition"
              >
                <Menu className="hidden md:block w-4 h-4 text-[#222222]" />
                {user ? (
                  <UserAvatar src={user.avatar_url} name={user.name} sizeClass="w-8 h-8 md:w-7 md:h-7 text-[11px] md:text-[10px] ring-1 ring-black/10 md:ring-0" />
                ) : (
                  <span className="w-8 h-8 md:w-7 md:h-7 rounded-full bg-[#222222] md:bg-[#717171] text-white flex items-center justify-center">
                    <UserIcon className="w-4 h-4 md:w-3.5 md:h-3.5" />
                  </span>
                )}
                {unreadCount > 0 && (
                  <span className="hidden md:inline-block w-2 h-2 rounded-full bg-nomad-green -ml-1 mr-1" />
                )}
              </button>

              {/* Desktop Popover Menu (md+) */}
              {userMenuOpen && (
                <div className="hidden md:block absolute right-0 mt-2.5 w-72 rounded-2xl bg-white text-[#222222] shadow-[0_6px_24px_rgba(0,0,0,0.12)] border border-[#EBEBEB] overflow-hidden z-[60]">
                  <div className="p-4 bg-[#FAFAFA] border-b border-[#EBEBEB]">
                    {user ? (
                      <div className="flex items-center gap-3">
                        <UserAvatar src={user.avatar_url} name={user.name} sizeClass="w-10 h-10 text-xs" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{user.name}</div>
                          <div className="text-xs text-[#6A6A6A] truncate">{user.email}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            setAuthModalOpen(true, 'login');
                          }}
                          className="py-2.5 rounded-xl bg-nomad-green hover:bg-nomad-greenDark text-white font-semibold text-xs transition"
                        >
                          {t.nav.signIn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            setAuthModalOpen(true, 'register');
                          }}
                          className="py-2.5 rounded-xl bg-white border border-[#DDDDDD] hover:border-[#222222] text-[#222222] font-semibold text-xs transition"
                        >
                          {t.auth.registerTab}
                        </button>
                      </div>
                    )}
                  </div>

                  <Link
                    to="/sell"
                    onClick={() => setUserMenuOpen(false)}
                    className="block m-3 p-3 rounded-xl bg-[#F6F4EF] border border-[#E6E2DA] hover:border-[#D4CEC3] transition"
                  >
                    <div className="text-xs font-semibold text-[#222222]">{t.nav.hostTitle}</div>
                    <div className="text-[11px] text-[#6A6A6A] mt-0.5 leading-snug">{t.nav.hostDesc}</div>
                  </Link>

                  <div className="px-2 pb-2 space-y-0.5 text-sm">
                    <div className="md:hidden pb-1.5 mb-1.5 border-b border-[#EBEBEB] space-y-0.5">
                      {navLinks.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#F7F7F7] font-medium text-[#222222]"
                        >
                          {item.to === '/marketplace' && <Store className="w-4 h-4 text-[#6A6A6A]" />}
                          {item.to === '/map' && <MapPin className="w-4 h-4 text-[#6A6A6A]" />}
                          {item.to === '/events' && <Calendar className="w-4 h-4 text-[#6A6A6A]" />}
                          {item.to === '/journal' && <BookOpen className="w-4 h-4 text-[#6A6A6A]" />}
                          {item.to === '/contact' && <Mail className="w-4 h-4 text-[#6A6A6A]" />}
                          {item.label}
                        </Link>
                      ))}
                    </div>

                    <Link
                      to="/dashboard"
                      onClick={(e) => {
                        setUserMenuOpen(false);
                        if (!user) {
                          e.preventDefault();
                          openAuthThen(() => navigate('/dashboard'));
                        }
                      }}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#F7F7F7] font-medium"
                    >
                      <LayoutDashboard className="w-4 h-4 text-[#6A6A6A]" />
                      {t.nav.dashboard}
                    </Link>

                    <Link
                      to="/messages"
                      onClick={(e) => {
                        setUserMenuOpen(false);
                        if (!user) {
                          e.preventDefault();
                          openAuthThen(() => navigate('/messages'));
                        }
                      }}
                      className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F7F7F7] font-medium"
                    >
                      <span className="flex items-center gap-2.5">
                        <MessageSquare className="w-4 h-4 text-[#6A6A6A]" />
                        {t.nav.messages}
                      </span>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-nomad-green text-white text-[10px] font-bold">
                          {unreadCount}
                        </span>
                      )}
                    </Link>

                    <div className="pt-2 mt-2 border-t border-[#EBEBEB] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] font-semibold text-[#6A6A6A]">{t.nav.motionLabel}</span>
                      <button
                        type="button"
                        onClick={() => setMotionMode(motionMode === 'hifi' ? 'lofi' : 'hifi')}
                        className="px-2.5 py-1 rounded-full border border-[#DDDDDD] font-medium text-[#222222] hover:border-[#222222] transition"
                      >
                        {motionMode === 'hifi' ? 'Hi-Fi' : 'Lo-Fi'}
                      </button>
                    </div>

                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-red-50 text-red-600 font-medium text-left"
                      >
                        <LogOut className="w-4 h-4" />
                        {t.nav.signOut}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Portaled Native Mobile Slide-Over Menu Sheet (< md) */}
      {userMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setUserMenuOpen(false)}
            className="md:hidden fixed inset-0 z-[115] bg-black/50 backdrop-blur-sm flex justify-end"
          >
            <div
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Menu Nomady' : 'Nomady Menu'}
              onClick={(e) => e.stopPropagation()}
              className="w-[86vw] max-w-[340px] h-full bg-white text-[#222222] shadow-cinema flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#EBEBEB] bg-[#FAFAFA] shrink-0">
                <span className="font-display font-bold text-base tracking-tight">
                  {lang === 'pl' ? 'Menu Nomady' : 'Nomady Menu'}
                </span>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-full bg-[#F2F2F2] hover:bg-[#E5E5E5] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {user ? (
                  <div className="p-3.5 rounded-2xl bg-[#F7F4EE] border border-[#E6E2DA] flex items-center gap-3">
                    <UserAvatar src={user.avatar_url} name={user.name} sizeClass="w-11 h-11 text-sm" />
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{user.name}</div>
                      <div className="text-xs text-[#6A6A6A] truncate">{user.email}</div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setAuthModalOpen(true, 'login');
                      }}
                      className="py-3 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-xs transition"
                    >
                      {t.nav.signIn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setAuthModalOpen(true, 'register');
                      }}
                      className="py-3 rounded-2xl bg-white border border-[#DDDDDD] text-[#222222] font-bold text-xs transition"
                    >
                      {t.auth.registerTab}
                    </button>
                  </div>
                )}

                <Link
                  to="/sell"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-ink-primary text-white"
                >
                  <span className="w-9 h-9 rounded-xl bg-nomad-green flex items-center justify-center shrink-0">
                    <PlusCircle className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{t.nav.hostTitle}</div>
                    <div className="text-[11px] text-white/75 mt-0.5 leading-snug">{t.nav.hostDesc}</div>
                  </div>
                </Link>

                <div className="space-y-1 text-sm">
                  {[
                    { to: '/', label: t.nav.explore, icon: Compass },
                    { to: '/marketplace', label: t.nav.marketplace, icon: Store },
                    { to: '/map', label: t.nav.map, icon: MapPin },
                    { to: '/events', label: t.nav.events, icon: Calendar },
                    { to: '/journal', label: t.nav.journal, icon: BookOpen },
                    { to: '/contact', label: t.nav.contact, icon: Mail },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setUserMenuOpen(false)}
                        className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl font-semibold transition ${
                          active ? 'bg-nomad-green/10 text-nomad-green' : 'text-[#222222] hover:bg-[#F7F7F7]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}

                  <div className="my-2 border-t border-[#EBEBEB]" />

                  <Link
                    to="/dashboard"
                    onClick={(e) => {
                      setUserMenuOpen(false);
                      if (!user) {
                        e.preventDefault();
                        openAuthThen(() => navigate('/dashboard'));
                      }
                    }}
                    className="flex items-center gap-3 px-3.5 py-3 rounded-2xl font-semibold text-[#222222] hover:bg-[#F7F7F7]"
                  >
                    <LayoutDashboard className="w-4 h-4 text-[#6A6A6A]" />
                    <span>{t.nav.dashboard}</span>
                  </Link>

                  <Link
                    to="/messages"
                    onClick={(e) => {
                      setUserMenuOpen(false);
                      if (!user) {
                        e.preventDefault();
                        openAuthThen(() => navigate('/messages'));
                      }
                    }}
                    className="flex items-center justify-between px-3.5 py-3 rounded-2xl font-semibold text-[#222222] hover:bg-[#F7F7F7]"
                  >
                    <span className="flex items-center gap-3">
                      <MessageSquare className="w-4 h-4 text-[#6A6A6A]" />
                      <span>{t.nav.messages}</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-nomad-green text-white text-[10px] font-bold">
                        {unreadCount}
                      </span>
                    )}
                  </Link>
                </div>
              </div>

              <div className="p-4 border-t border-[#EBEBEB] bg-[#FAFAFA] space-y-3 safe-bottom shrink-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLang(lang === 'en' ? 'pl' : 'en')}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#DDDDDD] font-bold uppercase"
                    >
                      {lang}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrency(currency === 'PLN' ? 'EUR' : 'PLN')}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#DDDDDD] font-bold"
                    >
                      {currency}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMotionMode(motionMode === 'hifi' ? 'lofi' : 'hifi')}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#DDDDDD] font-semibold text-[#6A6A6A]"
                  >
                    {motionMode === 'hifi' ? 'Hi-Fi' : 'Lo-Fi'}
                  </button>
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-red-50 text-red-600 font-bold text-xs"
                  >
                    <LogOut className="w-4 h-4" />
                    {t.nav.signOut}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Persistent Native Flush Mobile Bottom Tab Bar */}
      <nav
        aria-label={lang === 'pl' ? 'Nawigacja mobilna' : 'Mobile navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-2xl border-t border-[#EAE6DF] shadow-[0_-2px_16px_rgba(24,22,20,0.05)] px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-center"
      >
        {[
          { to: '/', label: lang === 'pl' ? 'Start' : 'Home', icon: Compass, isCenter: false },
          { to: '/marketplace', label: lang === 'pl' ? 'Rynek' : 'Market', icon: Store, isCenter: false },
          { to: '/sell', label: lang === 'pl' ? 'Wystaw' : 'Sell', icon: Plus, isCenter: true },
          { to: '/messages', label: lang === 'pl' ? 'Czat' : 'Inbox', icon: MessageSquare, badge: unreadCount, isCenter: false },
          { to: '/dashboard', label: lang === 'pl' ? 'Profil' : 'Passport', icon: LayoutDashboard, isCenter: false },
        ].map((item) => {
          const Icon = item.icon;
          const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
          if (item.isCenter) {
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className="flex flex-col items-center justify-center py-0.5 text-center"
              >
                  <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center shadow-[0_3px_10px_rgba(31,107,78,0.28)] transition-transform active:scale-95 ${
                    active ? 'bg-ink-primary text-white' : 'bg-nomad-green text-white'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] stroke-[2.4]" />
                </span>
                <span className={`text-[10px] mt-0.5 font-bold ${active ? 'text-ink-primary' : 'text-nomad-green'}`}>
                  {item.label}
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center py-0.5 text-center"
            >
              <span
                className={`relative px-3 py-1 rounded-full transition ${
                  active ? 'bg-nomad-green/12 text-nomad-green' : 'text-[#6A6A6A]'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
                {item.badge ? (
                  <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-nomad-green text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </span>
              <span
                className={`text-[10px] mt-0.5 truncate max-w-[64px] ${
                  active ? 'text-nomad-green font-bold' : 'text-[#6A6A6A] font-semibold'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
};
