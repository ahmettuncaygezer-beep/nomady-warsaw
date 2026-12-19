import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Megaphone, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { VerifyAccountModal } from './components/VerifyAccountModal';
import { CartDrawer } from './components/CartDrawer';
import { CookieBanner } from './components/CookieBanner';
import { HomePage } from './pages/HomePage';

const MarketplacePage = lazy(() => import('./pages/MarketplacePage').then((m) => ({ default: m.MarketplacePage })));
const ListingDetailPage = lazy(() => import('./pages/ListingDetailPage').then((m) => ({ default: m.ListingDetailPage })));
const SellPage = lazy(() => import('./pages/SellPage').then((m) => ({ default: m.SellPage })));
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })));
const EventsPage = lazy(() => import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })));
const EventDetailPage = lazy(() => import('./pages/EventDetailPage').then((m) => ({ default: m.EventDetailPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const JournalDetailPage = lazy(() => import('./pages/JournalDetailPage').then((m) => ({ default: m.JournalDetailPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const AdminApp = lazy(() => import('./admin/AdminApp').then((m) => ({ default: m.AdminApp })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })));

class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="pt-28 pb-24 px-4 max-w-lg mx-auto text-center space-y-4">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-nomad-green">Nomady Warsaw</div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Something went wrong</h1>
          <p className="text-sm text-ink-secondary">
            An unexpected rendering error occurred. Refresh the page or return to the homepage.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-full bg-nomad-green text-white text-xs font-bold"
            >
              Reload Page
            </button>
            <a
              href="/"
              className="px-5 py-2.5 rounded-full bg-white border border-surface-border text-xs font-bold"
            >
              Back Home
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PageLoader: React.FC = () => (
  <div className="pt-28 pb-24 max-w-6xl mx-auto px-4 animate-pulse space-y-5 min-h-[65vh]">
    <div className="h-8 w-52 rounded-xl bg-surface-muted" />
    <div className="h-64 rounded-3xl bg-white border border-surface-border" />
  </div>
);

const AdminBootLoader: React.FC = () => (
  <div className="min-h-screen bg-[#0F1115] text-white/70 flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-[#2E8B67] border-t-transparent animate-spin" />
      <span className="text-xs font-semibold tracking-[0.16em] uppercase text-white/50">Nomady Operations</span>
    </div>
  </div>
);

const RouteMeta: React.FC = () => {
  const { pathname } = useLocation();
  const { lang } = useApp();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const isPl = lang === 'pl';
    let title = 'Nomady, Warsaw international marketplace';
    let desc = isPl
      ? 'Kupuj lub wynajmuj sprawdzone biurka, monitory 4K, rowery i wyposażenie w 18 dzielnicach Warszawy.'
      : 'Arrive light, live Warsaw. Buy or rent verified desks, 4K monitors, bikes & apartment essentials across all 18 Warsaw districts.';

    if (pathname.startsWith('/marketplace')) {
      title = isPl ? 'Rynek Warszawski — Nomady' : 'Warsaw Marketplace — Nomady';
      desc = isPl
        ? 'Przeglądaj oferty kupna i wynajmu w całej Warszawie z mapą cen i bezpiecznymi punktami odbioru.'
        : 'Browse verified buy & rent listings across all 18 Warsaw districts with live price pins.';
    } else if (pathname.startsWith('/listing/')) {
      title = isPl ? 'Szczegóły ogłoszenia — Nomady' : 'Listing Details — Nomady';
    } else if (pathname.startsWith('/map')) {
      title = isPl ? 'Żywa Mapa Warszawy — Nomady' : 'Live Warsaw Map — Nomady';
      desc = isPl
        ? 'Zobacz oferty na sprzedaż i wynajem, bezpieczne punkty kampusowe oraz aktywnych sąsiadów w Warszawie.'
        : 'Explore Warsaw listings, campus handover hubs, local events, and live neighborhood presence.';
    } else if (pathname.startsWith('/events')) {
      title = isPl ? 'Wydarzenia w Warszawie — Nomady' : 'Warsaw Events — Nomady';
      desc = isPl
        ? 'Spotkania coworkingowe, wymiany sprzętu, kolacje i wydarzenia społecznościowe w Warszawie.'
        : 'Meet remote builders, students, and expats at Warsaw coworking sessions, gear swaps, and mixers.';
    } else if (pathname.startsWith('/journal')) {
      title = isPl ? 'Magazyn Warszawski — Nomady' : 'Warsaw Journal — Nomady';
      desc = isPl
        ? 'Praktyczne przewodniki po dzielnicach Warszawy, liniach metra M1/M2, kaucjach najmu i życiu studenckim.'
        : 'Field guides to Warsaw districts, Metro M1/M2 living, milk bars, and apartment setup checklists.';
    } else if (pathname.startsWith('/sell')) title = isPl ? 'Sprzedaj lub Wynajmij — Nomady' : 'Sell or Rent — Nomady';
    else if (pathname.startsWith('/dashboard')) title = isPl ? 'Paszport Nomady — Nomady' : 'Nomad Passport — Nomady';
    else if (pathname.startsWith('/messages')) title = isPl ? 'Wiadomości — Nomady' : 'Messages — Nomady';
    else if (pathname.startsWith('/u/')) title = isPl ? 'Profil członka — Nomady' : 'Member Profile — Nomady';
    else if (pathname === '/contact') {
      title = isPl ? 'Kontakt — Nomady' : 'Contact — Nomady';
      desc = isPl
        ? 'Skontaktuj się z zespołem Nomady w Warszawie — pytania, pomoc przy ogłoszeniach i współpraca.'
        : 'Get in touch with the Nomady Warsaw team for support, listing questions, and partnerships.';
    }
    else if (pathname === '/how-it-works') {
      title = isPl
        ? 'Jak to działa, Bezpieczeństwo i Niskie Opłaty — Nomady Warszawa'
        : 'How It Works, Safety & Low Fees — Nomady Warsaw';
      desc = isPl
        ? 'Sprawdź w 6 przejrzystych zakładkach, jak działa Nomady w Warszawie: kupno, wynajem, weryfikacja OTP, punkty odbioru, poradnik przeprowadzkowy, niskie opłaty i FAQ.'
        : 'Explore how Nomady Warsaw works across 6 interactive tabs: 4-step flow, buying & renting, OTP verification & 6 campus hubs, move-in guide, low transparent fees, and FAQ.';
    }
    else if (pathname === '/terms') title = isPl ? 'Regulamin — Nomady' : 'Terms & Conditions — Nomady';
    else if (pathname === '/privacy') title = isPl ? 'Polityka Prywatności (RODO) — Nomady' : 'Privacy Policy (RODO) — Nomady';
    else if (pathname === '/cookies') title = isPl ? 'Polityka Cookies — Nomady' : 'Cookie Policy — Nomady';
    else if (pathname === '/refunds') title = isPl ? 'Zwroty i reklamacje — Nomady' : 'Withdrawals & Claims — Nomady';
    else if (pathname === '/dsa') title = isPl ? 'Zgłoszenia DSA — Nomady' : 'DSA Notice — Nomady';
    else if (pathname === '/accessibility') title = isPl ? 'Dostępność (EAA) — Nomady' : 'Accessibility — Nomady';

    document.title = title;
    let metaDesc = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.content = desc;
  }, [pathname, lang]);

  return null;
};

const AnnouncementBanner: React.FC = () => {
  const { siteSettings, lang } = useApp();
  const [dismissed, setDismissed] = useState(false);

  if (!siteSettings?.announcement_enabled || dismissed) return null;
  const text = lang === 'pl' ? (siteSettings.announcement_pl || siteSettings.announcement_en) : (siteSettings.announcement_en || siteSettings.announcement_pl);
  if (!text?.trim()) return null;

  return (
    <div className="mt-14 sm:mt-16 -mb-14 sm:-mb-16 relative z-30 bg-cinema-bg text-white border-b border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 font-semibold min-w-0">
          <Megaphone className="w-3.5 h-3.5 text-nomad-amber shrink-0" />
          <span className="truncate">{text}</span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={lang === 'pl' ? 'Zamknij ogłoszenie' : 'Dismiss announcement'}
          className="text-white/60 hover:text-white p-0.5 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

const NotFoundPage: React.FC = () => {
  const { lang } = useApp();
  return (
    <div className="pt-28 pb-24 px-4 max-w-xl mx-auto text-center space-y-5">
      <div className="text-xs font-bold uppercase tracking-[0.18em] text-nomad-green">404</div>
      <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
        {lang === 'pl' ? 'Nie znaleziono strony' : 'Page not found'}
      </h1>
      <p className="text-sm text-ink-secondary">
        {lang === 'pl'
          ? 'Ten adres w Warszawie już nie istnieje lub został przeniesiony.'
          : 'This Warsaw page has moved or no longer exists.'}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/" className="px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold">
          {lang === 'pl' ? 'Strona główna' : 'Back Home'}
        </Link>
        <Link to="/marketplace" className="px-5 py-2.5 rounded-full bg-white border border-surface-border text-xs font-bold">
          {lang === 'pl' ? 'Przeglądaj oferty' : 'Explore Marketplace'}
        </Link>
      </div>
    </div>
  );
};

const AppFooterShell: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/messages')) return null;
  return <Footer />;
};

const PublicSiteShell: React.FC = () => (
  <AppProvider>
    <RouteMeta />
    <Navbar />
    <AnnouncementBanner />
    <main id="main-content" className="min-h-screen">
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/listing/:id" element={<ListingDetailPage />} />
            <Route path="/sell" element={<SellPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/journal/:slug" element={<JournalDetailPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/login" element={<AuthPage initialTab="login" />} />
            <Route path="/register" element={<AuthPage initialTab="register" />} />
            <Route path="/u/:id" element={<ProfilePage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/terms" element={<LegalPage topic="terms" />} />
            <Route path="/privacy" element={<LegalPage topic="privacy" />} />
            <Route path="/cookies" element={<LegalPage topic="cookies" />} />
            <Route path="/refunds" element={<LegalPage topic="refunds" />} />
            <Route path="/dsa" element={<LegalPage topic="dsa" />} />
            <Route path="/accessibility" element={<LegalPage topic="accessibility" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </main>
    <AppFooterShell />
    <AuthModal />
    <VerifyAccountModal />
    <CartDrawer />
    <CookieBanner />
  </AppProvider>
);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <ErrorBoundary>
              <Suspense fallback={<AdminBootLoader />}>
                <AdminApp />
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route path="/*" element={<PublicSiteShell />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
