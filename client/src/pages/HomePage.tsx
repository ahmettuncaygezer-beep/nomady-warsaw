import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Briefcase,
  Bike,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Lamp,
  LayoutGrid,
  MapPin,
  Monitor,
  Pause,
  Play,
  PlusCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sofa,
  TrainFront,
  TrendingDown,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  pickLang,
  translateCategory,
  translateEventCategory,
  translateJournalCategory,
} from '../i18n/translations';
import { ListingCard } from '../components/ListingCard';
import { UserAvatar } from '../components/UserAvatar';
import { CustomSelect } from '../components/ui/CustomSelect';
import { LiveNomadMarker, WarsawMap } from '../components/WarsawMap';
import type { Article, HandoverHub, Listing, NomadyEvent } from '../types';

const HOME_CATEGORIES = [
  { id: 'all', labelEn: 'All', labelPl: 'Wszystko', icon: LayoutGrid },
  { id: 'Study & Office', labelEn: 'Study & Office', labelPl: 'Biuro i nauka', icon: Briefcase },
  { id: 'Electronics', labelEn: 'Electronics', labelPl: 'Elektronika', icon: Monitor },
  { id: 'Furniture', labelEn: 'Furniture', labelPl: 'Meble', icon: Sofa },
  { id: 'Mobility', labelEn: 'Bikes', labelPl: 'Rowery', icon: Bike },
  { id: 'Bedroom & Sleep', labelEn: 'Bedroom', labelPl: 'Sypialnia', icon: BedDouble },
  { id: 'Kitchen & Dining', labelEn: 'Kitchen', labelPl: 'Kuchnia', icon: UtensilsCrossed },
  { id: 'Décor & Small Items', labelEn: 'Décor', labelPl: 'Dekoracje', icon: Lamp },
] as const;

export const HomePage: React.FC = () => {
  const { user, lang, districts, siteSettings, openAuthThen, notify, t } = useApp();
  const navigate = useNavigate();

  const mapSectionRef = useRef<HTMLElement | null>(null);
  const rentalsScrollRef = useRef<HTMLDivElement | null>(null);
  const heroTouchStartX = useRef<number | null>(null);

  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [scenePlateB, setScenePlateB] = useState(false);
  const [heroScenePaused, setHeroScenePaused] = useState(false);

  const [mapMounted, setMapMounted] = useState(false);

  // Search Pill State
  const [searchMode, setSearchMode] = useState<'all' | 'buy' | 'rent' | 'events'>('all');
  const [searchDistrict, setSearchDistrict] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSearchOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileSearchOpen]);

  // Instant Discovery Filters
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [fitsInMetroOnly, setFitsInMetroOnly] = useState(false);
  const [commerceMode, setCommerceMode] = useState<'all' | 'buy' | 'rent'>('all');

  // Live Commerce & Map Data
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [totalListingsCount, setTotalListingsCount] = useState<number>(0);
  const [nomads, setNomads] = useState<LiveNomadMarker[]>([]);
  const [events, setEvents] = useState<NomadyEvent[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [mapHubs, setMapHubs] = useState<HandoverHub[]>([]);

  useEffect(() => {
    setListingsLoading(true);
    Promise.allSettled([
      api<{ listings: Listing[]; totalActiveCount?: number }>('/api/listings?limit=24'),
      api<{ events: NomadyEvent[] }>('/api/events?when=upcoming'),
      api<{ articles: Article[] }>('/api/journal'),
      api<{ listings: Listing[]; nomads: LiveNomadMarker[]; events: NomadyEvent[]; hubs: HandoverHub[] }>('/api/map'),
    ])
      .then(([lRes, eRes, aRes, mRes]) => {
        if (lRes.status === 'fulfilled') {
          setListings(lRes.value.listings || []);
          setTotalListingsCount(lRes.value.totalActiveCount || (lRes.value.listings || []).length);
        }
        if (eRes.status === 'fulfilled') setEvents((eRes.value.events || []).slice(0, 3));
        if (aRes.status === 'fulfilled') setArticles((aRes.value.articles || []).slice(0, 3));
        if (mRes.status === 'fulfilled') {
          setNomads(mRes.value.nomads || []);
          setMapHubs(mRes.value.hubs || []);
        }
      })
      .finally(() => setListingsLoading(false));
  }, []);

  // Lazy-mount embedded map section when scrolled into view
  useEffect(() => {
    if (!mapSectionRef.current) return;
    const mapObs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMapMounted(true);
          mapObs.disconnect();
        }
      },
      { rootMargin: '220px 0px 80px 0px', threshold: 0.05 }
    );
    mapObs.observe(mapSectionRef.current);
    return () => mapObs.disconnect();
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === 'events') {
      const evParams = new URLSearchParams();
      if (searchDistrict !== 'all') evParams.set('district', searchDistrict);
      if (searchQuery.trim()) evParams.set('q', searchQuery.trim());
      navigate(`/events${evParams.toString() ? `?${evParams.toString()}` : ''}`);
      return;
    }
    const params = new URLSearchParams();
    if (searchMode !== 'all') params.set('mode', searchMode);
    if (searchDistrict !== 'all') params.set('district', searchDistrict);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (activeCategory !== 'all') params.set('category', activeCategory);
    if (fitsInMetroOnly) params.set('fitsInMetro', '1');
    navigate(`/marketplace${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleTopModeSelect = (m: 'all' | 'buy' | 'rent' | 'events') => {
    setSearchMode(m);
    if (m === 'all' || m === 'buy' || m === 'rent') {
      setCommerceMode(m);
    }
  };

  const resetHomeFilters = () => {
    setActiveCategory('all');
    setFitsInMetroOnly(false);
    setCommerceMode('all');
    setSearchMode('all');
  };

  const filteredListings = useMemo(() => {
    return listings.filter((l) => {
      if (activeCategory !== 'all' && l.category !== activeCategory) return false;
      if (fitsInMetroOnly && !l.fits_in_metro) return false;
      if (commerceMode === 'buy' && l.mode !== 'buy' && l.mode !== 'both') return false;
      if (commerceMode === 'rent' && l.mode !== 'rent' && l.mode !== 'both') return false;
      return true;
    });
  }, [listings, activeCategory, fitsInMetroOnly, commerceMode]);

  const hasActiveFilter = activeCategory !== 'all' || fitsInMetroOnly || commerceMode !== 'all';

  const section3Listings = useMemo(() => {
    if (hasActiveFilter) return filteredListings;
    const buyListings = filteredListings.filter((l) => l.mode === 'buy');
    const others = filteredListings.filter((l) => l.mode === 'rent' || l.mode === 'both');
    return [...buyListings, ...others];
  }, [filteredListings, hasActiveFilter]);

  const rentalListings = useMemo(() => {
    const allRentals = listings.filter((l) => l.mode === 'rent' || l.mode === 'both');
    const shownIds = new Set(section3Listings.slice(0, 8).map((l) => l.id));
    const distinct = allRentals.filter((l) => !shownIds.has(l.id));
    return distinct.length > 0 ? distinct : allRentals;
  }, [listings, section3Listings]);

  const mapListings = useMemo(() => listings.slice(0, 8), [listings]);

  const heroScenes = useMemo(() => {
    const chs = siteSettings?.chapters || [];
    const presets = [
      {
        plateA: '/media/scenes/ch1_a',
        plateB: '/media/scenes/ch1_b',
        eyebrow_en: '01 · Arrival',
        eyebrow_pl: '01 · Przyjazd',
        title_en: 'Furnish Your Flat in 48 Hours.',
        title_pl: 'Urządź mieszkanie w 48 godzin.',
        body_en: 'Land with a carry-on and pick up verified desks, chairs & bikes nearby.',
        body_pl: 'Przyleć z bagażem podręcznym i odbierz sprawdzone biurka oraz rowery w okolicy.',
        cta_en: 'Explore Marketplace',
        cta_pl: 'Przeglądaj oferty',
        href: '/marketplace',
      },
      {
        plateA: '/media/scenes/ch2_a',
        plateB: '/media/scenes/ch2_b',
        eyebrow_en: '02 · Buy Direct',
        eyebrow_pl: '02 · Zakup bezpośredni',
        title_en: 'Thoughtful Pieces. Half the Retail.',
        title_pl: 'Sprawdzone meble. Pół ceny sklepowej.',
        body_en: 'Solid oak desks, beds & kitchen sets right on your Warsaw Metro line.',
        body_pl: 'Dębowe biurka, łóżka i wyposażenie tuż przy linii metra M1 i M2.',
        cta_en: 'Browse For Sale',
        cta_pl: 'Zobacz na sprzedaż',
        href: '/marketplace?mode=buy',
      },
      {
        plateA: '/media/scenes/ch3_a',
        plateB: '/media/scenes/ch3_b',
        eyebrow_en: '03 · Flexible Rentals',
        eyebrow_pl: '03 · Elastyczny wynajem',
        title_en: 'Rent Only While You Stay.',
        title_pl: 'Wynajmuj na czas pobytu.',
        body_en: '4K USB-C monitors, ergonomic chairs & city bikes by day, week or month.',
        body_pl: 'Monitory 4K, fotele ergonomiczne i rowery na dni, tygodnie lub miesiące.',
        cta_en: 'Explore Rentals',
        cta_pl: 'Odkryj wynajem',
        href: '/marketplace?mode=rent',
      },
      {
        plateA: '/media/scenes/ch4_a',
        plateB: '/media/scenes/ch4_b',
        eyebrow_en: '04 · Live Map',
        eyebrow_pl: '04 · Mapa dzielnic',
        title_en: 'See Who Is Nearby Today.',
        title_pl: 'Zobacz, kto jest dziś w okolicy.',
        body_en: 'Connect across Mokotów, Powiśle & Śródmieście with safe campus hubs.',
        body_pl: 'Poznaj sąsiadów na Mokotowie, Powiślu i w Śródmieściu oraz punkty odbioru.',
        cta_en: 'Open Live Map',
        cta_pl: 'Otwórz mapę',
        href: '/map',
      },
    ];
    return presets.map((p, idx) => {
      const ch = chs[idx];
      return {
        plateA: p.plateA,
        plateB: p.plateB,
        eyebrow: pickLang(ch?.eyebrow_en || p.eyebrow_en, ch?.eyebrow_pl || p.eyebrow_pl, lang),
        title: pickLang(ch?.title_en || p.title_en, ch?.title_pl || p.title_pl, lang),
        body: pickLang(ch?.body_en || p.body_en, ch?.body_pl || p.body_pl, lang),
        cta: pickLang(ch?.cta_en || p.cta_en, ch?.cta_pl || p.cta_pl, lang),
        href: ch?.href || p.href,
      };
    });
  }, [siteSettings?.chapters, lang]);

  useEffect(() => {
    setScenePlateB(false);
    if (heroScenePaused) return;
    const timer = setInterval(() => {
      setScenePlateB((prev) => !prev);
    }, 5500);
    return () => clearInterval(timer);
  }, [activeSceneIdx, heroScenePaused]);

  const activeScene = heroScenes[activeSceneIdx] || heroScenes[0];

  const heroEyebrow = pickLang(
    siteSettings?.hero_eyebrow_en || 'Warsaw · Furnish, Rent & Meet Locally',
    siteSettings?.hero_eyebrow_pl || 'Warszawa · Meble, Wynajem i Spotkania',
    lang
  );
  const heroHeadline = pickLang(
    siteSettings?.hero_title_en || 'Arrive Light. Live Warsaw.',
    siteSettings?.hero_title_pl || 'Przyjedź lekko. Żyj w Warszawie.',
    lang
  );
  const heroSubtitle = pickLang(
    siteSettings?.hero_subtitle_en ||
      'Buy or rent verified desks, monitors, bikes & apartment essentials across all 18 Warsaw districts — with neighborhood presence.',
    siteSettings?.hero_subtitle_pl ||
      'Kupuj lub wynajmuj sprawdzone biurka, monitory, rowery i wyposażenie w 18 dzielnicach Warszawy.',
    lang
  );
  const dotSplitIdx = heroHeadline.indexOf('.');
  const hasSplitHeadline = dotSplitIdx > 0 && dotSplitIdx < heroHeadline.length - 1;
  const headlineLead = hasSplitHeadline ? heroHeadline.slice(0, dotSplitIdx + 1) : heroHeadline;
  const headlineAccent = hasSplitHeadline ? heroHeadline.slice(dotSplitIdx + 1).trim() : '';

  const toggleHeroScene = () => {
    setHeroScenePaused((p) => !p);
  };

  const onHeroTouchStart = (e: React.TouchEvent) => {
    heroTouchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const onHeroTouchEnd = (e: React.TouchEvent) => {
    if (heroTouchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? heroTouchStartX.current) - heroTouchStartX.current;
    heroTouchStartX.current = null;
    if (Math.abs(dx) > 40) {
      setScenePlateB(false);
      setActiveSceneIdx((idx) => (dx < 0 ? (idx + 1) % heroScenes.length : (idx - 1 + heroScenes.length) % heroScenes.length));
    }
  };

  const activeFindsCount = totalListingsCount || listings.length;
  const livePillText =
    nomads.length > 0
      ? `${nomads.length} ${lang === 'pl' ? 'na żywo' : 'live'}`
      : lang === 'pl'
        ? 'Mapa · 6 punktów'
        : 'Live Map · 6 hubs';

  const entryPillars = useMemo(
    () => [
      {
        title: lang === 'pl' ? 'Kupuj taniej' : 'Buy Direct',
        subtitle: lang === 'pl' ? '50–70% taniej niż w sklepie' : 'Save 50–70% vs retail',
        icon: ShoppingBag,
        iconBoxClass: 'bg-nomad-green/10 text-nomad-green',
        to: '/marketplace?mode=buy',
      },
      {
        title: lang === 'pl' ? 'Wynajmuj' : 'Rent Flexibly',
        subtitle: lang === 'pl' ? 'Na dni, tygodnie lub miesiąc' : 'Day, week or month',
        icon: Calendar,
        iconBoxClass: 'bg-nomad-amber/12 text-nomad-amber',
        to: '/marketplace?mode=rent',
      },
      {
        title: lang === 'pl' ? 'Żywa mapa' : 'Live City Map',
        subtitle:
          lang === 'pl'
            ? `${nomads.length > 0 ? `${nomads.length} online · ` : ''}6 punktów metra`
            : `${nomads.length > 0 ? `${nomads.length} live · ` : ''}6 Metro hubs`,
        icon: MapPin,
        iconBoxClass: 'bg-nomad-emerald/10 text-nomad-emerald',
        to: '/map',
      },
      {
        title: lang === 'pl' ? 'Wydarzenia' : 'Local Events',
        subtitle: lang === 'pl' ? 'Spotkania i poradniki' : 'Meetups & local tips',
        icon: Compass,
        iconBoxClass: 'bg-[#181614]/[0.07] text-[#181614]',
        to: '/events',
      },
    ],
    [lang, nomads.length]
  );

  const scrollRentals = (dir: -1 | 1) => {
    const el = rentalsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.78, 720), behavior: 'smooth' });
  };

  const marketplaceFilterHref = useMemo(() => {
    const params = new URLSearchParams();
    if (commerceMode !== 'all') params.set('mode', commerceMode);
    if (activeCategory !== 'all') params.set('category', activeCategory);
    if (fitsInMetroOnly) params.set('fitsInMetro', '1');
    return `/marketplace${params.toString() ? `?${params.toString()}` : ''}`;
  }, [commerceMode, activeCategory, fitsInMetroOnly]);

  const activeCategoryLabel =
    activeCategory === 'all'
      ? lang === 'pl'
        ? 'Popularne w Warszawie'
        : 'Popular in Warsaw'
      : translateCategory(activeCategory, lang);

  const renderHeroModeTabs = () => (
    <div className="flex items-center gap-4 sm:gap-5 px-1 overflow-x-auto no-scrollbar">
      {(['all', 'buy', 'rent', 'events'] as const).map((m) => {
        const active = searchMode === m;
        const label =
          m === 'all'
            ? t.home.modeAll
            : m === 'buy'
              ? t.home.modeBuy
              : m === 'rent'
                ? t.home.modeRent
                : t.home.modeEvents;
        return (
          <button
            key={m}
            type="button"
            onClick={() => handleTopModeSelect(m)}
            className={`relative pb-1.5 text-xs sm:text-sm transition ${
              active ? 'text-[#181614] font-bold' : 'text-[#6A6A6A] font-medium hover:text-[#181614]'
            }`}
          >
            {label}
            {active && <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-nomad-green" />}
          </button>
        );
      })}
    </div>
  );

  const renderHeroSearchForm = (districtWidthClass: string) => (
    <form
      onSubmit={handleHeroSearch}
      className="bg-white rounded-3xl sm:rounded-full border border-[#E2DCD2] shadow-[0_12px_34px_-12px_rgba(24,22,20,0.12)] hover:shadow-[0_16px_40px_-14px_rgba(24,22,20,0.18)] transition-shadow p-1.5 sm:p-2"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
        <label className="flex-1 min-w-0 px-3 xl:px-4 py-1 rounded-2xl sm:rounded-full hover:bg-[#F7F4EE] transition cursor-text">
          <span className="block text-[10px] sm:text-[10.5px] font-bold uppercase tracking-wider text-[#181614]">
            {lang === 'pl' ? 'Czego szukasz' : 'What'}
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.home.searchPlaceholder}
            className="w-full bg-transparent text-sm text-[#181614] placeholder:text-[#78716C] focus:outline-none truncate"
          />
        </label>

        <span className="hidden sm:block w-px h-8 bg-[#EAE5DC] shrink-0" />

        <div className={`${districtWidthClass} px-3 xl:px-4 py-1 rounded-2xl sm:rounded-full hover:bg-[#F7F4EE] transition`}>
          <span className="block text-[10px] sm:text-[10.5px] font-bold uppercase tracking-wider text-[#181614]">
            {lang === 'pl' ? 'Dzielnica' : 'District'}
          </span>
          <CustomSelect
            value={searchDistrict}
            onChange={setSearchDistrict}
            ariaLabel={t.home.allDistricts}
            searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
            minMenuWidth={260}
            triggerClassName="w-full py-0.5 bg-transparent text-sm text-[#181614] font-medium border-0 focus:ring-0"
            options={[
              { value: 'all', label: t.home.allDistricts },
              ...districts.map((d) => ({
                value: d.name,
                label: d.name,
                description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
              })),
            ]}
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 h-10 sm:h-12 px-4 xl:px-6 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-sm font-semibold whitespace-nowrap transition shrink-0 sm:ml-1"
        >
          <Search className="w-4 h-4" />
          <span>{t.home.searchBtn}</span>
        </button>
      </div>
    </form>
  );

  const renderCommunityRow = () => (
    <div className="rounded-2xl bg-[#EDF4F0]/80 border border-[#D5E4DC] px-3.5 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 xl:gap-3.5 text-[#57534E] min-w-0">
        <span className="font-semibold text-[#181614] whitespace-nowrap">
          {activeFindsCount > 0 ? (
            <>
              {activeFindsCount}{' '}
              <span className="font-normal text-[#57534E]">
                {lang === 'pl' ? 'aktywnych ofert' : 'active Warsaw finds'}
              </span>
            </>
          ) : (
            <span className="font-normal text-[#57534E]">
              {lang === 'pl' ? '18 dzielnic Warszawy' : '18 Warsaw districts'}
            </span>
          )}
        </span>

        <Link
          to="/map"
          className="inline-flex items-center gap-2 hover:text-[#181614] transition whitespace-nowrap"
        >
          {nomads.length > 0 && (
            <span className="flex lg:hidden xl:flex -space-x-2 shrink-0">
              {nomads.slice(0, 3).map((n) => (
                <UserAvatar
                  key={n.id}
                  src={n.avatar_url}
                  name={n.name}
                  sizeClass="w-6 h-6 text-[9px] ring-2 ring-[#EDF4F0]"
                />
              ))}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-[#181614]">
            <span className="w-1.5 h-1.5 rounded-full bg-nomad-emerald shrink-0" />
            {nomads.length > 0
              ? `${nomads.length} ${lang === 'pl' ? 'nomadów online' : 'nomads live nearby'}`
              : lang === 'pl'
                ? 'Żywa mapa · 6 punktów odbioru'
                : 'Live Map · 6 Metro hubs'}
          </span>
        </Link>
      </div>

      <Link
        to="/sell"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181614] hover:bg-nomad-green text-white text-xs font-bold whitespace-nowrap shrink-0 transition shadow-sm"
      >
        <span>{lang === 'pl' ? 'Wystaw przedmiot' : 'List an item'}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );

  return (
    <div className="bg-white text-[#181614] pt-14 sm:pt-16 mobile-bottom-pad">
      {/* MOBILE EDITORIAL ENTRY SCREEN (< md): Clean Editorial Copy + Unobstructed Photo Slideshow + Search & Pillars */}
      <section className="md:hidden relative bg-gradient-to-b from-[#EFF5F1] via-[#F9FBF9] to-white border-b border-[#DCE7E0] pb-3.5">
        {/* A. Clean Editorial Copy Header Above the Photo */}
        <div className="px-3.5 pt-3 pb-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.11em] text-[#57534E] min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-nomad-green shrink-0" />
              <span className="truncate">{lang === 'pl' ? 'Warszawa · Rynek i Wynajem' : 'Warsaw · Buy, Rent & Meet'}</span>
            </div>

            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nomad-emerald/10 text-nomad-emerald text-[10.5px] font-bold shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-nomad-emerald shrink-0" />
              <span>{livePillText}</span>
            </Link>
          </div>

          <h1 className="font-display text-[clamp(1.55rem,6.8vw,2rem)] leading-[1.08] tracking-[-0.03em] font-bold text-[#181614]">
            {headlineLead}
            {headlineAccent && (
              <span className="block font-serif-editorial italic font-normal text-nomad-green">
                {headlineAccent}
              </span>
            )}
          </h1>

          <p className="text-[13px] text-[#57534E] leading-snug line-clamp-2 min-h-[2.25rem]">
            {heroSubtitle}
          </p>
        </div>

        {/* B. Bright, Unobstructed Framed Warsaw Photo Slideshow */}
        <div className="px-3.5">
          <div
            onTouchStart={onHeroTouchStart}
            onTouchEnd={onHeroTouchEnd}
            className="relative aspect-[16/9] min-h-[185px] rounded-[24px] overflow-hidden bg-cinema-bg border border-[#E2DCD2] shadow-[0_18px_40px_-18px_rgba(24,22,20,0.28)] flex flex-col justify-between"
          >
            <div className="absolute inset-0 pointer-events-none">
              <picture className="block w-full h-full">
                <source srcSet={`${activeScene.plateA}.webp`} type="image/webp" />
                <img
                  src={`${activeScene.plateA}.jpg`}
                  alt={activeScene.title}
                  className="w-full h-full object-cover"
                />
              </picture>
              <picture
                className={`absolute inset-0 block w-full h-full transition-opacity duration-1000 ease-in-out ${
                  scenePlateB ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <source srcSet={`${activeScene.plateB}.webp`} type="image/webp" />
                <img
                  src={`${activeScene.plateB}.jpg`}
                  alt={activeScene.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </picture>
            </div>

            <div className="absolute inset-0 bg-gradient-to-t from-cinema-bg/80 via-cinema-bg/15 to-transparent pointer-events-none" />

            {/* Minimal Top Overlay */}
            <div className="relative z-10 px-3 pt-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141311]/45 backdrop-blur-md border border-white/15 text-[10.5px] font-semibold text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-nomad-amber shrink-0" />
                <span>52.23° N · {activeScene.eyebrow}</span>
              </span>

              <button
                type="button"
                onClick={toggleHeroScene}
                aria-label={heroScenePaused ? 'Resume scene slideshow' : 'Pause scene slideshow'}
                className="w-8 h-8 rounded-full bg-[#141311]/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shrink-0"
              >
                {heroScenePaused ? <Play className="w-3 h-3 ml-0.5" /> : <Pause className="w-3 h-3" />}
              </button>
            </div>

            {/* Minimal Single-Row Bottom Overlay */}
            <div className="relative z-10 px-3.5 pb-3 pt-6 flex items-end justify-between gap-3">
              <Link
                to={activeScene.href}
                className="group inline-flex items-center gap-1.5 text-white min-w-0"
              >
                <span className="font-display text-[12.5px] sm:text-[15px] font-bold leading-tight truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                  {activeScene.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 text-white/90" />
              </Link>

              <div
                role="tablist"
                aria-label={lang === 'pl' ? 'Sceny Warszawy' : 'Warsaw Story Chapters'}
                className="px-2 py-1.5 rounded-full bg-[#141311]/45 backdrop-blur-md border border-white/15 flex items-center gap-1.5 shrink-0"
              >
                {heroScenes.map((sc, idx) => {
                  const isCur = idx === activeSceneIdx;
                  return (
                    <button
                      key={sc.plateA}
                      type="button"
                      role="tab"
                      aria-selected={isCur}
                      aria-label={sc.title}
                      onClick={() => setActiveSceneIdx(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        isCur ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* C. Clean Search Bar & Dual CTA Row Below the Photo */}
        <div className="px-3.5 mt-2.5">
          <div className="rounded-2xl bg-white border border-[#E2DCD2] shadow-[0_10px_28px_-12px_rgba(24,22,20,0.14)] p-1.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
            >
              <span className="w-10 h-10 rounded-xl bg-nomad-green text-white flex items-center justify-center shrink-0 shadow-sm">
                <Search className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-[#181614] truncate leading-tight">
                  {searchQuery.trim()
                    ? searchQuery
                    : lang === 'pl'
                      ? 'Szukaj w Warszawie...'
                      : 'Search Warsaw finds...'}
                </div>
                <div className="text-[11px] text-[#717171] truncate leading-tight mt-0.5">
                  {searchDistrict !== 'all'
                    ? `${searchDistrict} · ${
                        activeFindsCount > 0
                          ? `${activeFindsCount} ${lang === 'pl' ? 'ofert' : 'finds'}`
                          : lang === 'pl'
                            ? 'Kup lub Wynajmij'
                            : 'Buy or Rent'
                      }`
                    : activeFindsCount > 0
                      ? `${activeFindsCount} ${lang === 'pl' ? 'ofert · 18 dzielnic' : 'finds · 18 Warsaw districts'}`
                      : lang === 'pl'
                        ? '18 dzielnic Warszawy · Kup lub Wynajmij'
                        : '18 Warsaw districts · Buy or Rent'}
                </div>
              </div>
            </button>

            <Link
              to={marketplaceFilterHref}
              aria-label={t.market.filters}
              className="w-10 h-10 rounded-xl border border-[#E5E0D7] bg-[#FAF9F6] text-[#181614] flex items-center justify-center shrink-0 active:scale-95 transition"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="px-3.5 mt-2 grid grid-cols-2 gap-2">
          <Link
            to="/marketplace"
            className="py-2 px-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-[11.5px] sm:text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
          >
            <span>{lang === 'pl' ? 'Przeglądaj' : 'Explore'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </Link>
          <Link
            to="/sell"
            className="py-2 px-2.5 rounded-full bg-white border border-[#DDD5C9] hover:border-[#181614] text-[#181614] text-[11.5px] sm:text-xs font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
          >
            <PlusCircle className="w-3.5 h-3.5 text-nomad-green shrink-0" />
            <span>{lang === 'pl' ? 'Wystaw rzecz' : 'List an item'}</span>
          </Link>
        </div>

        {/* C. 2x2 Quick-Intent Pillar Cards */}
        <div className="px-3.5 mt-2 grid grid-cols-2 gap-2">
          {entryPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Link
                key={pillar.to}
                to={pillar.to}
                className="rounded-2xl bg-white border border-[#EAE5DC] p-2.5 shadow-[0_2px_10px_rgba(24,22,20,0.03)] hover:border-[#D6CFC3] active:scale-[0.98] transition flex items-start gap-2.5"
              >
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${pillar.iconBoxClass}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#181614] leading-tight truncate">
                    {pillar.title}
                  </div>
                  <div className="text-[11px] text-[#6A6A6A] leading-snug mt-0.5 line-clamp-2 min-h-[1.875rem]">
                    {pillar.subtitle}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* D. Compact Trust & Community Proof Bar */}
        <div className="px-3.5 mt-2">
          <div className="rounded-2xl bg-[#EDF4F0]/80 border border-[#D5E4DC] px-3.5 py-2 flex items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {nomads.length > 0 && (
                <span className="flex -space-x-2 shrink-0">
                  {nomads.slice(0, 3).map((n) => (
                    <UserAvatar
                      key={n.id}
                      src={n.avatar_url}
                      name={n.name}
                      sizeClass="w-6 h-6 text-[9px] ring-2 ring-[#EDF4F0]"
                    />
                  ))}
                </span>
              )}
              <span className="text-[11.5px] font-medium text-[#3F3B36] truncate">
                {activeFindsCount > 0
                  ? `${activeFindsCount} ${lang === 'pl' ? 'ofert' : 'active finds'}`
                  : lang === 'pl'
                    ? '18 dzielnic'
                    : '18 districts'}{' '}
                · {lang === 'pl' ? 'Metro' : 'Metro'}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 font-bold text-[11px] text-nomad-emerald shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'pl' ? 'Zweryfikowane' : 'Verified'}</span>
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 1 — WARM EDITORIAL + VIDEO HERO (Tablet & Desktop md+) */}
      <section className="hidden md:block relative bg-gradient-to-b from-[#EFF5F1] via-[#F9FBF9] to-white border-b border-[#DCE7E0]">
        <div className="max-w-[1440px] mx-auto px-5 md:px-6 lg:px-10 pt-4 pb-5 lg:pt-5 lg:pb-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-8 xl:gap-10 items-stretch">
            {/* Left Column: Editorial Typography & Tablet/Desktop Actions */}
            <div className="md:col-span-7 lg:col-span-6 flex flex-col justify-between gap-3.5 xl:gap-4 py-0.5 lg:py-1">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-[#E6DFD3] shadow-[0_2px_8px_rgba(24,22,20,0.04)] text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-[#57534E] w-fit">
                  <span className="w-1.5 h-1.5 rounded-full bg-nomad-green shrink-0" />
                  <span>{heroEyebrow}</span>
                </div>

                <h1 className="font-display text-[clamp(1.75rem,2.85vw,2.95rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[#181614]">
                  {headlineLead}
                  {headlineAccent && (
                    <span className="block font-serif-editorial italic font-normal text-nomad-green">
                      {headlineAccent}
                    </span>
                  )}
                </h1>

                <p className="text-[13.5px] xl:text-[14.5px] text-[#57534E] leading-snug max-w-xl md:min-h-[3.75rem] xl:min-h-[2.6rem]">
                  {heroSubtitle}
                </p>
              </div>

              {/* Tablet-only Primary CTA + Clarity Chips */}
              <div className="flex flex-col gap-3.5 lg:hidden">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    to="/marketplace"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shadow-sm transition"
                  >
                    <span>{lang === 'pl' ? 'Przeglądaj oferty' : 'Explore Marketplace'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/sell"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#D8D0C3] hover:border-[#181614] text-[#181614] text-xs font-bold transition"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-nomad-green" />
                    <span>{lang === 'pl' ? 'Wystaw przedmiot' : 'List an item'}</span>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#57534E]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald" />
                    {lang === 'pl' ? 'Bezpieczny odbiór' : 'Safe handover'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <TrendingDown className="w-3.5 h-3.5 text-nomad-green" />
                    {lang === 'pl' ? '50–70% taniej niż w sklepie' : '50–70% vs retail'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <TrainFront className="w-3.5 h-3.5 text-nomad-amber" />
                    {lang === 'pl' ? 'Odbiór przy metrze M1 i M2' : 'Metro M1 & M2 pickup'}
                  </span>
                </div>
              </div>

              {/* Desktop-only Integrated Search Controls, Value Bento Strip & Live Community Row */}
              <div className="hidden lg:flex lg:flex-col lg:gap-3">
                <div className="space-y-2">
                  {renderHeroModeTabs()}
                  {renderHeroSearchForm('sm:w-44 lg:w-[192px] xl:w-52')}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-[#78716C] mr-0.5">
                      {lang === 'pl' ? 'Popularne:' : 'Popular:'}
                    </span>
                    {[
                      { labelEn: 'Oak desk', labelPl: 'Biurko dębowe', q: 'desk' },
                      { labelEn: '4K monitor', labelPl: 'Monitor 4K', q: 'monitor' },
                      { labelEn: 'City bike', labelPl: 'Rower miejski', q: 'bike' },
                    ].map((chip) => (
                      <Link
                        key={chip.q}
                        to={`/marketplace?q=${encodeURIComponent(chip.q)}`}
                        className="px-2.5 py-1 rounded-full bg-white/85 border border-[#E6DFD3] hover:border-[#181614] text-[11.5px] font-medium text-[#3F3B36] transition"
                      >
                        {lang === 'pl' ? chip.labelPl : chip.labelEn}
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3-Column Modern Value Bento Strip */}
                <div className="grid grid-cols-3 gap-2.5">
                  {entryPillars.slice(0, 3).map((pillar) => {
                    const Icon = pillar.icon;
                    return (
                      <Link
                        key={pillar.to}
                        to={pillar.to}
                        className="group rounded-2xl bg-white/90 border border-[#E6DFD3] hover:border-[#CFC6B8] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(24,22,20,0.16)] p-2.5 xl:p-3 transition-all flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${pillar.iconBoxClass}`}>
                            <Icon className="w-4 h-4" />
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#A8A095] group-hover:text-[#181614] group-hover:translate-x-0.5 transition" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#181614] leading-tight truncate">
                            {pillar.title}
                          </div>
                          <div className="text-[11px] xl:text-[11.5px] text-[#6A6A6A] leading-snug mt-0.5 line-clamp-2 min-h-[1.95rem]">
                            {pillar.subtitle}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {renderCommunityRow()}
              </div>
            </div>

            {/* Right Column: Framed Architectural Editorial Scene Showcase */}
            <div className="md:col-span-5 lg:col-span-6">
              <div
                onTouchStart={onHeroTouchStart}
                onTouchEnd={onHeroTouchEnd}
                className="relative h-full min-h-[280px] md:min-h-[300px] lg:min-h-[410px] xl:min-h-[430px] rounded-[24px] lg:rounded-[28px] overflow-hidden bg-cinema-bg border border-[#E2DCD2] shadow-[0_24px_56px_-22px_rgba(24,22,20,0.28)]"
              >
                <div className="absolute inset-0 pointer-events-none">
                  <picture className="block w-full h-full">
                    <source srcSet={`${activeScene.plateA}.webp`} type="image/webp" />
                    <img
                      src={`${activeScene.plateA}.jpg`}
                      alt={activeScene.title}
                      className="w-full h-full object-cover"
                    />
                  </picture>
                  <picture
                    className={`absolute inset-0 block w-full h-full transition-opacity duration-1000 ease-in-out ${
                      scenePlateB ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <source srcSet={`${activeScene.plateB}.webp`} type="image/webp" />
                    <img
                      src={`${activeScene.plateB}.jpg`}
                      alt={activeScene.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                </div>

                <div className="absolute inset-0 bg-gradient-to-t from-cinema-bg/80 via-cinema-bg/15 to-transparent pointer-events-none" />

                {/* Top Overlay Controls */}
                <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#141311]/50 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white/95">
                    <span className="w-1.5 h-1.5 rounded-full bg-nomad-amber" />
                    52.23° N · {activeScene.eyebrow}
                  </span>

                  <button
                    type="button"
                    onClick={toggleHeroScene}
                    aria-label={heroScenePaused ? 'Resume scene slideshow' : 'Pause scene slideshow'}
                    className="w-9 h-9 rounded-full bg-[#141311]/50 hover:bg-[#141311]/80 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition"
                  >
                    {heroScenePaused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Bottom Overlay Caption + Chapter Switcher */}
                <div className="absolute bottom-4 inset-x-4 sm:bottom-6 sm:inset-x-6 flex flex-col xl:flex-row xl:items-end justify-between gap-3 lg:gap-4">
                  <div className="space-y-2 max-w-md min-w-0 text-white">
                    <Link to={activeScene.href} className="inline-flex items-center gap-1.5 min-w-0 max-w-full group">
                      <h2 className="font-display text-[15px] lg:text-2xl font-bold leading-tight tracking-tight truncate lg:whitespace-normal drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] group-hover:underline underline-offset-2">
                        {activeScene.title}
                      </h2>
                      <ArrowRight className="w-4 h-4 shrink-0 lg:hidden text-white/90" />
                    </Link>
                    <p className="hidden lg:block text-xs sm:text-[13px] text-white/80 leading-relaxed line-clamp-2">
                      {activeScene.body}
                    </p>
                    <div className="hidden lg:block pt-1">
                      <Link
                        to={activeScene.href}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F7F4EE] text-[#181614] text-xs font-bold transition shadow-sm"
                      >
                        <span>{activeScene.cta}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* 4 Numbered Scene Pills */}
                  <div
                    role="tablist"
                    aria-label={lang === 'pl' ? 'Sceny Warszawy' : 'Warsaw Story Chapters'}
                    className="flex items-center gap-1.5 p-1 rounded-full bg-[#141311]/55 backdrop-blur-md border border-white/15 self-start xl:self-end shrink-0"
                  >
                    {heroScenes.map((sc, idx) => {
                      const isCur = idx === activeSceneIdx;
                      return (
                        <button
                          key={sc.plateA}
                          type="button"
                          role="tab"
                          aria-selected={isCur}
                          onClick={() => setActiveSceneIdx(idx)}
                          className={`px-2.5 lg:px-3 py-1 lg:py-1.5 rounded-full font-mono text-[11px] font-bold transition ${
                            isCur
                              ? 'bg-white text-[#181614] shadow-sm'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          0{idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Tablet-only Full-Width Search, 4-Pillar Strip & Community Row */}
            <div className="hidden md:block lg:hidden md:col-span-12 space-y-4 pt-1">
              <div className="space-y-2">
                {renderHeroModeTabs()}
                {renderHeroSearchForm('sm:w-52')}
              </div>

              <div className="grid grid-cols-4 gap-3">
                {entryPillars.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <Link
                      key={pillar.to}
                      to={pillar.to}
                      className="rounded-2xl bg-white border border-[#EAE5DC] p-3 shadow-[0_2px_10px_rgba(24,22,20,0.03)] hover:border-[#CFC7B9] transition flex items-start gap-2"
                    >
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${pillar.iconBoxClass}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#181614] leading-tight truncate">
                          {pillar.title}
                        </div>
                        <div className="text-[11px] text-[#6A6A6A] leading-snug mt-0.5 line-clamp-2 min-h-[1.95rem]">
                          {pillar.subtitle}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {renderCommunityRow()}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 — STICKY AIRBNB CATEGORY ICON BAR */}
      <div className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-sm border-b border-[#EBEBEB]">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex-1 min-w-0 flex items-center gap-4 sm:gap-5 lg:gap-7 overflow-x-auto no-scrollbar tablet-scroll-fade pr-6">
            {HOME_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`flex flex-col items-center gap-1 sm:gap-1.5 py-2.5 sm:py-3 border-b-2 transition shrink-0 ${
                    active
                      ? 'border-[#222222] text-[#222222]'
                      : 'border-transparent text-[#6A6A6A] hover:text-[#222222] hover:border-[#DDDDDD]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5 stroke-[1.6]" />
                  <span className="text-[11px] sm:text-[12px] font-medium whitespace-nowrap">
                    {lang === 'pl' ? cat.labelPl : cat.labelEn}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
              type="button"
              onClick={() => setFitsInMetroOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition ${
                fitsInMetroOnly
                  ? 'border-[#222222] bg-[#F7F7F7] text-[#222222]'
                  : 'border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
              }`}
            >
              <TrainFront className="w-3.5 h-3.5 shrink-0" />
              {t.market.fitsMetro}
            </button>

            <Link
              to={marketplaceFilterHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DDDDDD] hover:border-[#222222] bg-white text-xs font-semibold text-[#222222] whitespace-nowrap transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              {t.market.filters}
            </Link>
          </div>
        </div>
      </div>

      {/* SECTION 3 — IMMEDIATE ABOVE-THE-FOLD PRIMARY LISTINGS GRID */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 pt-3.5 sm:pt-7 pb-8 sm:pb-12">
        <div className="flex flex-row items-center justify-between gap-3 mb-3.5 sm:mb-6">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h2 className="text-[17px] sm:text-[22px] font-semibold tracking-tight text-[#222222]">
              {activeCategoryLabel}
            </h2>
            {!listingsLoading && (
              <span className="text-xs font-medium text-[#6A6A6A]">
                {filteredListings.length}{' '}
                {lang === 'pl' ? 'ogłoszeń' : filteredListings.length === 1 ? 'listing' : 'listings'}
              </span>
            )}
          </div>

          <Link
            to={marketplaceFilterHref}
            className="md:hidden text-xs font-semibold text-[#222222] inline-flex items-center gap-1 shrink-0"
          >
            {t.home.viewAll}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <div className="hidden md:flex items-center gap-1.5 flex-wrap">
            {(['all', 'buy', 'rent'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setCommerceMode(m)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                  commerceMode === m
                    ? 'bg-[#222222] text-white border-[#222222]'
                    : 'bg-white text-[#6A6A6A] border-[#DDDDDD] hover:border-[#222222] hover:text-[#222222]'
                }`}
              >
                {m === 'all' ? t.home.modeAll : m === 'buy' ? t.home.modeBuy : t.home.modeRent}
              </button>
            ))}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetHomeFilters}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#6A6A6A] hover:text-[#222222] underline underline-offset-2"
              >
                {t.market.clearFilters}
              </button>
            )}

            <Link
              to={marketplaceFilterHref}
              className="ml-1 text-xs font-semibold text-[#222222] hover:underline underline-offset-2 inline-flex items-center gap-1"
            >
              {t.home.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Mobile Quick Feed Filter Pills */}
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3.5">
          {(['all', 'buy', 'rent'] as const).map((m) => {
            const active = commerceMode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setCommerceMode(m)}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0 transition ${
                  active ? 'bg-[#181614] text-white' : 'bg-[#F5F3EE] text-[#4A4642]'
                }`}
              >
                {m === 'all' ? t.home.modeAll : m === 'buy' ? t.home.modeBuy : t.home.modeRent}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setFitsInMetroOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0 transition ${
              fitsInMetroOnly ? 'bg-nomad-green text-white' : 'bg-[#F5F3EE] text-[#4A4642]'
            }`}
          >
            <TrainFront className="w-3 h-3" />
            <span>{t.market.fitsMetro}</span>
          </button>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetHomeFilters}
              className="px-2.5 py-1.5 rounded-full text-[11.5px] font-semibold text-[#6A6A6A] underline underline-offset-2 shrink-0"
            >
              {t.market.clearFilters}
            </button>
          )}
        </div>

        {listingsLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-x-6 sm:gap-y-8">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="space-y-2 animate-pulse">
                <div className="aspect-square sm:aspect-[4/3] rounded-xl sm:rounded-2xl bg-[#F2F2F2]" />
                <div className="h-4 w-3/4 rounded bg-[#F2F2F2]" />
                <div className="h-3.5 w-1/2 rounded bg-[#F2F2F2]" />
                <div className="h-4 w-1/3 rounded bg-[#F2F2F2]" />
              </div>
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="py-14 px-6 text-center rounded-2xl border border-[#EBEBEB] bg-[#FAFAFA] space-y-3">
            <p className="text-sm font-medium text-[#222222]">{t.market.noResults}</p>
            <button
              type="button"
              onClick={resetHomeFilters}
              className="px-5 py-2.5 rounded-xl bg-[#222222] hover:bg-black text-white text-xs font-semibold transition"
            >
              {t.market.clearFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-x-6 sm:gap-y-8">
            {section3Listings.slice(0, 8).map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}

        <div className="mt-6 sm:mt-10 flex justify-center">
          <Link
            to={marketplaceFilterHref}
            className="px-6 py-2.5 sm:py-3 rounded-full sm:rounded-xl border border-[#222222] text-xs sm:text-sm font-semibold text-[#222222] hover:bg-[#F7F7F7] transition"
          >
            {lang === 'pl'
              ? `Pokaż wszystkie oferty (${totalListingsCount || listings.length})`
              : `Show all ${totalListingsCount || listings.length} listings`}
          </Link>
        </div>
      </section>

      {/* SECTION 4 — DOLAP-STYLE CURATED COLLECTION & SELLER STRIP */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 pb-10 sm:pb-12">
        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 -mx-3.5 px-3.5 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-5">
          <Link
            to="/marketplace?mode=rent"
            className="group relative w-[78vw] sm:w-[320px] md:w-auto shrink-0 snap-start h-[196px] sm:h-[220px] rounded-2xl overflow-hidden bg-[#F2F2F2]"
          >
            <img
              src="/media/products/prod_03.jpg"
              alt={lang === 'pl' ? 'Wynajem sprzętu na pobyt' : 'Rent for your stay'}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            <div className="absolute inset-x-5 bottom-5 text-white space-y-1">
              <h2 className="text-lg font-semibold leading-snug">
                {lang === 'pl' ? 'Wynajmij na swój pobyt' : 'Rent for your stay'}
              </h2>
              <p className="text-xs text-white/85 leading-relaxed">
                {lang === 'pl'
                  ? 'Monitory 4K, ergonomiczne fotele i rowery na dni lub miesiące'
                  : '4K monitors, ergonomic chairs & bikes by the day or month'}
              </p>
            </div>
          </Link>

          <Link
            to="/marketplace?mode=buy"
            className="group relative w-[78vw] sm:w-[320px] md:w-auto shrink-0 snap-start h-[196px] sm:h-[220px] rounded-2xl overflow-hidden bg-[#F2F2F2]"
          >
            <img
              src="/media/journal/furnishing-student-flat-warsaw.jpg"
              alt={lang === 'pl' ? 'Urządź pokój 50-70% taniej' : 'Furnish a room, 50–70% less'}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            <div className="absolute inset-x-5 bottom-5 text-white space-y-1">
              <h2 className="text-lg font-semibold leading-snug">
                {lang === 'pl' ? 'Urządź pokój 50–70% taniej' : 'Furnish a room, 50–70% less'}
              </h2>
              <p className="text-xs text-white/85 leading-relaxed">
                {lang === 'pl'
                  ? 'Sprawdzone wyposażenie z drugiej ręki przy liniach metra M1 i M2'
                  : 'Verified second-hand essentials along Metro M1 & M2'}
              </p>
            </div>
          </Link>

          <div className="w-[78vw] sm:w-[320px] md:w-auto shrink-0 snap-start h-[196px] sm:h-[220px] rounded-2xl bg-[#F6F4EF] border border-[#E6E2DA] p-5 sm:p-6 flex flex-col justify-between">
            <div className="space-y-2">
              <h2 className="text-lg font-semibold text-[#222222] leading-snug">
                {lang === 'pl' ? 'Wyjeżdżasz z Warszawy lub robisz porządki?' : 'Leaving Warsaw or clearing space?'}
              </h2>
              <p className="text-xs text-[#6A6A6A] leading-relaxed">
                {lang === 'pl'
                  ? 'Wystaw biurko, monitor lub rower w 60 sekund i przekaż przy metrze.'
                  : 'List desks, monitors or bikes in 60s and meet near Metro.'}
              </p>
            </div>
            <div>
              <Link
                to="/sell"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#222222] hover:bg-black text-white text-xs font-semibold transition"
              >
                {t.nav.startListing}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5 — AIRBNB HORIZONTAL SHELF: FLEXIBLE RENTALS */}
      {rentalListings.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 border-t border-[#EBEBEB]">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <Link
                to="/marketplace?mode=rent"
                className="inline-flex items-center gap-1 text-xl sm:text-[22px] font-semibold tracking-tight text-[#222222] hover:underline underline-offset-4"
              >
                {lang === 'pl' ? 'Dostępne do wynajęcia w Warszawie' : 'Available to rent in Warsaw'}
                <ChevronRight className="w-5 h-5" />
              </Link>
              <p className="text-sm text-[#6A6A6A] mt-0.5">
                {lang === 'pl'
                  ? 'Elastyczny wynajem dzienny, tygodniowy i miesięczny bez zbędnych formalności.'
                  : 'Flexible daily, weekly & monthly rentals with transparent pricing.'}
              </p>
            </div>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollRentals(-1)}
                aria-label={lang === 'pl' ? 'Przewiń w lewo' : 'Scroll left'}
                className="w-8 h-8 rounded-full border border-[#DDDDDD] hover:border-[#222222] flex items-center justify-center text-[#222222] transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRentals(1)}
                aria-label={lang === 'pl' ? 'Przewiń w prawo' : 'Scroll right'}
                className="w-8 h-8 rounded-full border border-[#DDDDDD] hover:border-[#222222] flex items-center justify-center text-[#222222] transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={rentalsScrollRef}
            className="flex gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {rentalListings.map((l) => (
              <div key={l.id} className="w-[56vw] sm:w-[270px] lg:w-[285px] shrink-0 snap-start">
                <ListingCard listing={l} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 6 — EXPLORE WARSAW NEIGHBORHOODS & LIVE MAP */}
      <section ref={mapSectionRef} className="bg-[#F7F7F7] border-y border-[#EBEBEB] py-10 sm:py-14">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#6A6A6A]">
                {lang === 'pl' ? 'Warszawa · 18 dzielnic' : 'Warsaw · 18 Districts'}
              </div>
              <h2 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#222222]">
                {lang === 'pl' ? 'Odkrywaj według dzielnicy' : 'Explore by neighborhood'}
              </h2>
              <p className="text-sm text-[#6A6A6A] leading-relaxed">
                {lang === 'pl'
                  ? 'Przeglądaj oferty w okolicy i spotykaj się w 6 bezpiecznych punktach odbioru przy kampusach oraz stacjach metra.'
                  : 'Browse neighborhood listings and meet at 6 Safe Campus Handover Hubs across Warsaw Metro interchanges.'}
              </p>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
              {districts.slice(0, 8).map((d) => (
                <Link
                  key={d.name}
                  to={`/marketplace?district=${encodeURIComponent(d.name)}`}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#DDDDDD] hover:border-nomad-green hover:text-nomad-green text-xs font-medium text-[#222222] transition shrink-0"
                >
                  {d.name}
                </Link>
              ))}
              {districts.length > 8 && (
                <Link
                  to="/marketplace"
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#DDDDDD] hover:border-[#222222] text-xs font-medium text-[#6A6A6A] hover:text-[#222222] transition shrink-0"
                >
                  +{districts.length - 8} {lang === 'pl' ? 'więcej' : 'more'}
                </Link>
              )}
            </div>

            {/* Quiet Live Presence Row */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5E5]">
              <div className="flex items-center gap-3">
                {nomads.length > 0 && (
                  <div className="flex -space-x-2">
                    {nomads.slice(0, 3).map((n) => (
                      <UserAvatar
                        key={n.id}
                        src={n.avatar_url}
                        name={n.name}
                        sizeClass="w-8 h-8 text-[10px] ring-2 ring-[#F7F7F7]"
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#222222]">
                  <span className="w-2 h-2 rounded-full bg-nomad-emerald shrink-0" />
                  <span>
                    {nomads.length}{' '}
                    {lang === 'pl' ? 'nomadów aktywnych na mapie' : 'nomads active on the map'}
                  </span>
                </div>
              </div>

              <Link
                to="/map"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#222222] hover:underline underline-offset-4"
              >
                {lang === 'pl' ? 'Otwórz żywą mapę' : 'Open Live Map'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 h-[280px] sm:h-[420px] rounded-2xl overflow-hidden border border-[#E2E2E2] bg-[#EAE6DF]">
            {mapMounted && (
              <WarsawMap
                listings={mapListings}
                nomads={nomads}
                events={events}
                hubs={mapHubs}
                currentUserId={user?.id ?? null}
                zoom={12}
                onSelectListing={(id) => navigate(`/listing/${id}`)}
                onRsvpEvent={(id) => navigate(`/events/${id}`)}
                onMessageNomad={(nomad) => {
                  openAuthThen(async (loggedInUser) => {
                    if (loggedInUser.id === nomad.id) {
                      navigate('/dashboard');
                      return;
                    }
                    try {
                      const res = await api<{ conversation: { id: number } }>('/api/messages/conversations', {
                        method: 'POST',
                        body: JSON.stringify({
                          peer_id: nomad.id,
                        }),
                      });
                      navigate(`/messages?c=${res.conversation.id}`);
                    } catch (err) {
                      notify((err as Error).message, 'err');
                    }
                  });
                }}
              />
            )}
          </div>
        </div>
      </section>

      {/* SECTION 7 — COMMUNITY EVENTS & WARSAW JOURNAL */}
      <section className="bg-white py-10 sm:py-14">
        <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 space-y-10 sm:space-y-14">
          {/* Upcoming Events */}
          {events.length > 0 && (
            <div className="space-y-5 sm:space-y-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[#222222]">
                    {t.home.eventsTitle}
                  </h2>
                  <p className="text-sm text-[#6A6A6A] mt-0.5">{t.home.eventsSubtitle}</p>
                </div>
                <Link
                  to="/events"
                  className="text-xs font-semibold text-[#222222] hover:underline underline-offset-4 shrink-0 inline-flex items-center gap-1"
                >
                  {t.home.viewAll}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 -mx-3.5 px-3.5 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-6">
                {events.map((ev) => (
                  <Link key={ev.id} to={`/events/${ev.id}`} className="group block space-y-2.5 w-[78vw] sm:w-[310px] md:w-auto shrink-0 snap-start">
                    <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#F2F2F2]">
                      <img
                        src={ev.cover_image}
                        alt={pickLang(ev.title_en, ev.title_pl, lang)}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#222222] text-[11px] font-semibold shadow-sm">
                        {translateEventCategory(ev.category, lang)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-nomad-green flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(ev.start_at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      <h3 className="text-[15px] font-semibold text-[#222222] leading-snug line-clamp-2 min-h-[2.6rem] group-hover:underline underline-offset-2">
                        {pickLang(ev.title_en, ev.title_pl, lang)}
                      </h3>
                      <div className="text-[13px] text-[#6A6A6A]">
                        {ev.district} · {ev.rsvp_count}/{ev.capacity} {t.events.going}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Warsaw Journal */}
          {articles.length > 0 && (
            <div className="border-t border-[#EBEBEB] pt-12 space-y-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[#222222]">
                    {t.home.journalTitle}
                  </h2>
                  <p className="text-sm text-[#6A6A6A] mt-0.5">{t.home.journalSubtitle}</p>
                </div>
                <Link
                  to="/journal"
                  className="text-xs font-semibold text-[#222222] hover:underline underline-offset-4 shrink-0 inline-flex items-center gap-1"
                >
                  {t.home.viewAll}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 -mx-3.5 px-3.5 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-6">
                {articles.map((art) => (
                  <Link key={art.id} to={`/journal/${art.slug}`} className="group block space-y-2.5 w-[78vw] sm:w-[310px] md:w-auto shrink-0 snap-start">
                    <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#F2F2F2]">
                      <img
                        src={art.cover_image}
                        alt={pickLang(art.title_en, art.title_pl, lang)}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs font-medium text-[#6A6A6A]">
                        {translateJournalCategory(art.category, lang)} · {art.read_minutes} {t.journal.minRead}
                      </div>
                      <h3 className="font-serif-editorial text-[19px] font-semibold text-[#222222] leading-snug line-clamp-2 min-h-[3.1rem] group-hover:underline underline-offset-2">
                        {pickLang(art.title_en, art.title_pl, lang)}
                      </h3>
                      <p className="text-[13px] text-[#6A6A6A] line-clamp-2 min-h-[2.5rem] leading-relaxed">
                        {pickLang(art.excerpt_en, art.excerpt_pl, lang)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 8 — QUIET BUYER / SELLER TRUST STRIP */}
      <section className="bg-[#F7F7F7] border-t border-[#EBEBEB] py-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              icon: ShieldCheck,
              title: lang === 'pl' ? 'Bezpieczny odbiór i rejestr' : 'Handover Record & Safe Pickup',
              desc:
                lang === 'pl'
                  ? 'Sprawdź przedmiot osobiście przy odbiorze i potwierdź przekazanie przed wypłatą.'
                  : 'Inspect items in person at pickup and confirm handover before payout.',
            },
            {
              icon: TrendingDown,
              title: lang === 'pl' ? '50–70% taniej niż w sklepie' : '50–70% Below Retail Prices',
              desc:
                lang === 'pl'
                  ? 'Sprawdzone biurka, monitory 4K i rowery gotowe od ręki przy metrze M1 i M2.'
                  : 'Verified desks, 4K monitors & city bikes ready along Metro M1 & M2.',
            },
            {
              icon: MapPin,
              title: lang === 'pl' ? '6 punktów przy kampusach' : '6 Safe Campus Handover Hubs',
              desc:
                lang === 'pl'
                  ? 'Dzienne wymiany przy UW, Politechnice, SGH, Świętokrzyskiej, SWPS oraz SGGW.'
                  : 'Daylight exchanges at UW, Politechnika, SGH, Świętokrzyska, SWPS & SGGW.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-nomad-greenSoft text-nomad-green flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 stroke-[1.75]" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-[15px] font-semibold text-[#222222]">{item.title}</h3>
                  <p className="text-[13.5px] text-[#6A6A6A] leading-relaxed min-h-[3.85rem] md:min-h-[2.75rem]">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* MOBILE FULL-SCREEN / BOTTOM-SHEET SEARCH MODAL */}
      {mobileSearchOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setMobileSearchOpen(false)}
            className="md:hidden fixed inset-0 z-[120] bg-black/55 backdrop-blur-[2px] flex items-end"
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Wyszukiwarka Warszawy' : 'Search Warsaw'}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                setMobileSearchOpen(false);
                handleHeroSearch(e);
              }}
              className="w-full rounded-t-[28px] bg-white text-[#181614] shadow-cinema flex flex-col max-h-[90vh] overflow-hidden"
            >
              <div className="w-10 h-1 rounded-full bg-[#DDD6CB] mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-3.5 border-b border-[#EFECE6] flex items-center justify-between shrink-0">
                <h3 className="font-display font-bold text-lg">
                  {lang === 'pl' ? 'Szukaj w Warszawie' : 'Search Warsaw'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(false)}
                  aria-label="Close search"
                  className="w-8 h-8 rounded-full bg-[#F4F1EA] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5 flex-1">
                {/* Mode Segmented Switcher */}
                <div className="grid grid-cols-4 p-1 rounded-2xl bg-[#F4F1EA] gap-1">
                  {(['all', 'buy', 'rent', 'events'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleTopModeSelect(m)}
                      className={`py-2 rounded-xl text-xs font-bold transition ${
                        searchMode === m ? 'bg-white text-[#181614] shadow-sm' : 'text-[#6A6A6A]'
                      }`}
                    >
                      {m === 'all'
                        ? t.home.modeAll
                        : m === 'buy'
                          ? t.home.modeBuy
                          : m === 'rent'
                            ? t.home.modeRent
                            : t.home.modeEvents}
                    </button>
                  ))}
                </div>

                {/* Search Input */}
                <div className="h-12 px-4 rounded-2xl border border-[#DDD6CB] bg-[#FAF9F6] flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-nomad-green focus-within:bg-white">
                  <Search className="w-4 h-4 text-[#181614] shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.home.searchPlaceholder}
                    className="flex-1 min-w-0 bg-transparent text-base text-[#181614] placeholder:text-[#78716C] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search query"
                      className="text-ink-muted p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Trending Quick-Search Chips */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A6A6A]">
                    {lang === 'pl' ? 'Popularne wyszukiwania' : 'Trending in Warsaw'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { labelEn: 'Oak desk', labelPl: 'Biurko dębowe', q: 'desk' },
                      { labelEn: '4K monitor', labelPl: 'Monitor 4K', q: 'monitor' },
                      { labelEn: 'City bike', labelPl: 'Rower miejski', q: 'bike' },
                      { labelEn: 'Espresso', labelPl: 'Ekspres', q: 'espresso' },
                    ].map((chip) => (
                      <button
                        key={chip.q}
                        type="button"
                        onClick={() => {
                          setSearchQuery(chip.q);
                        }}
                        className="px-3.5 py-1.5 rounded-full border border-[#E5E0D7] bg-white text-xs font-semibold hover:border-[#181614]"
                      >
                        {lang === 'pl' ? chip.labelPl : chip.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* District Chips */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A6A6A]">
                    {lang === 'pl' ? 'Dzielnica' : 'District'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSearchDistrict('all')}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        searchDistrict === 'all'
                          ? 'bg-[#181614] text-white border-[#181614]'
                          : 'bg-white border-[#E5E0D7] text-[#4A4642]'
                      }`}
                    >
                      {t.home.allDistricts}
                    </button>
                    {districts.map((d) => (
                      <button
                        key={d.name}
                        type="button"
                        onClick={() => setSearchDistrict(d.name)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                          searchDistrict === d.name
                            ? 'bg-[#181614] text-white border-[#181614]'
                            : 'bg-white border-[#E5E0D7] text-[#4A4642]'
                        }`}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#EFECE6] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchDistrict('all');
                    setSearchMode('all');
                  }}
                  className="text-xs font-bold underline text-[#6A6A6A]"
                >
                  {t.market.clearFilters}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-sm font-bold"
                >
                  <Search className="w-4 h-4" />
                  <span>{t.home.searchBtn}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
