import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  Bike,
  Coffee,
  Compass,
  Gift,
  Lamp,
  Laptop,
  List,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrainFront,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { formatMoney, translateCondition } from '../i18n/translations';
import { ListingCard } from '../components/ListingCard';
import { WarsawMap } from '../components/WarsawMap';
import { CustomSelect } from '../components/ui/CustomSelect';
import type { Listing } from '../types';

const CATEGORIES = [
  { id: 'all', labelEn: 'All Items', labelPl: 'Wszystko', icon: Compass },
  { id: 'Study & Office', labelEn: 'Study & Office', labelPl: 'Biuro i nauka', icon: Laptop },
  { id: 'Furniture', labelEn: 'Furniture', labelPl: 'Meble', icon: Armchair },
  { id: 'Electronics', labelEn: 'Electronics', labelPl: 'Elektronika', icon: Laptop },
  { id: 'Kitchen & Dining', labelEn: 'Kitchen', labelPl: 'Kuchnia', icon: Coffee },
  { id: 'Mobility', labelEn: 'Mobility', labelPl: 'Rowery i ruch', icon: Bike },
  { id: 'Bedroom & Sleep', labelEn: 'Bedroom', labelPl: 'Sypialnia', icon: Lamp },
  { id: 'Décor & Small Items', labelEn: 'Décor', labelPl: 'Dekoracje', icon: Gift },
];

export const MarketplacePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { lang, currency, siteSettings, districts, hubs, t } = useApp();
  const eurRate = siteSettings?.eur_rate || 4.3;

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [debouncedQ, setDebouncedQ] = useState(searchParams.get('q') || '');
  const normalizeMode = (raw: string | null) =>
    raw === 'buy' || raw === 'rent' || raw === 'both' ? raw : 'all';
  const [mode, setMode] = useState(normalizeMode(searchParams.get('mode')));
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [district, setDistrict] = useState(searchParams.get('district') || 'all');
  const [fitsInMetro, setFitsInMetro] = useState(searchParams.get('fitsInMetro') === '1');
  const [instantBook, setInstantBook] = useState(searchParams.get('instantBook') === '1');
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verifiedOnly') === '1');
  const [maxPrice, setMaxPrice] = useState<number>(() => {
    const raw = Number(searchParams.get('maxPrice'));
    const initMode = searchParams.get('mode') || 'all';
    const maxB = initMode === 'rent' ? 150 : 2500;
    return Number.isFinite(raw) && raw > 0 ? Math.min(raw, maxB) : maxB;
  });
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState<number>(maxPrice);
  const [condition, setCondition] = useState(searchParams.get('condition') || 'all');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const prevModeRef = useRef(mode);

  const priceMaxBound = mode === 'rent' ? 150 : 2500;
  const priceMinBound = mode === 'rent' ? 10 : 50;
  const priceStep = mode === 'rent' ? 5 : 50;

  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [mobileShowMap, setMobileShowMap] = useState(false);
  const [fullMap, setFullMap] = useState(false);

  // Sync external URL changes (e.g. Navbar/Home search or browser Back/Forward)
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    const urlMode = normalizeMode(searchParams.get('mode'));
    const urlCat = searchParams.get('category') || 'all';
    const urlDist = searchParams.get('district') || 'all';
    const urlMetro = searchParams.get('fitsInMetro') === '1';
    const urlInstant = searchParams.get('instantBook') === '1';
    const urlVerified = searchParams.get('verifiedOnly') === '1';
    const urlCond = searchParams.get('condition') || 'all';
    const urlSort = searchParams.get('sort') || 'featured';
    const maxB = urlMode === 'rent' ? 150 : 2500;
    const rawMaxP = Number(searchParams.get('maxPrice'));
    const urlMaxP = Number.isFinite(rawMaxP) && rawMaxP > 0 ? Math.min(rawMaxP, maxB) : maxB;

    if (urlQ !== q) { setQ(urlQ); setDebouncedQ(urlQ); }
    if (urlMode !== mode) { prevModeRef.current = urlMode; setMode(urlMode); }
    if (urlCat !== category) setCategory(urlCat);
    if (urlDist !== district) setDistrict(urlDist);
    if (urlMetro !== fitsInMetro) setFitsInMetro(urlMetro);
    if (urlInstant !== instantBook) setInstantBook(urlInstant);
    if (urlVerified !== verifiedOnly) setVerifiedOnly(urlVerified);
    if (urlCond !== condition) setCondition(urlCond);
    if (urlSort !== sort) setSort(urlSort);
    if (urlMaxP !== maxPrice) { setMaxPrice(urlMaxP); setDebouncedMaxPrice(urlMaxP); }
  }, [searchParams]);

  // Adjust price slider scale cleanly when switching between Rent (/day) and Buy/All
  useEffect(() => {
    const prev = prevModeRef.current;
    if (prev !== mode) {
      prevModeRef.current = mode;
      if (mode === 'rent' && prev !== 'rent') {
        setMaxPrice(150);
        setDebouncedMaxPrice(150);
      } else if (mode !== 'rent' && prev === 'rent') {
        setMaxPrice(2500);
        setDebouncedMaxPrice(2500);
      }
    }
  }, [mode]);

  // Debounce free-text search and price slider to avoid request storms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(q);
      setDebouncedMaxPrice(maxPrice);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [q, maxPrice]);

  // Keep URL query params synchronized with active filters without redirect loops
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedQ.trim()) next.set('q', debouncedQ.trim());
    if (mode !== 'all') next.set('mode', mode);
    if (category !== 'all') next.set('category', category);
    if (district !== 'all') next.set('district', district);
    if (condition !== 'all') next.set('condition', condition);
    if (debouncedMaxPrice < priceMaxBound) next.set('maxPrice', String(debouncedMaxPrice));
    if (fitsInMetro) next.set('fitsInMetro', '1');
    if (instantBook) next.set('instantBook', '1');
    if (verifiedOnly) next.set('verifiedOnly', '1');
    if (sort !== 'featured') next.set('sort', sort);
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [debouncedQ, mode, category, district, condition, debouncedMaxPrice, priceMaxBound, fitsInMetro, instantBook, verifiedOnly, sort]);

  useEffect(() => {
    if (!filtersModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [filtersModalOpen]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const p = new URLSearchParams();
    if (debouncedQ.trim()) p.set('q', debouncedQ.trim());
    if (mode !== 'all') p.set('mode', mode);
    if (category !== 'all') p.set('category', category);
    if (district !== 'all') p.set('district', district);
    if (condition !== 'all') p.set('condition', condition);
    if (debouncedMaxPrice < priceMaxBound) p.set('maxPrice', String(debouncedMaxPrice));
    if (fitsInMetro) p.set('fitsInMetro', '1');
    if (instantBook) p.set('instantBook', '1');
    if (verifiedOnly) p.set('verifiedOnly', '1');
    if (sort !== 'featured') p.set('sort', sort);

    api<{ listings: Listing[] }>(`/api/listings?${p.toString()}`, { signal: controller.signal })
      .then((res) => setListings(res.listings || []))
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') setListings([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQ, mode, category, district, condition, fitsInMetro, instantBook, verifiedOnly, sort, debouncedMaxPrice, priceMaxBound]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQ(q);
    setDebouncedMaxPrice(maxPrice);
  };

  const resetAll = () => {
    prevModeRef.current = 'all';
    setQ('');
    setDebouncedQ('');
    setMode('all');
    setCategory('all');
    setDistrict('all');
    setFitsInMetro(false);
    setInstantBook(false);
    setVerifiedOnly(false);
    setMaxPrice(2500);
    setDebouncedMaxPrice(2500);
    setCondition('all');
    setSort('featured');
    setSearchParams({}, { replace: true });
  };

  const activeDistrictObj = districts.find((d) => d.name === district);
  const mapCenter: [number, number] = activeDistrictObj
    ? [activeDistrictObj.lat, activeDistrictObj.lng]
    : [52.2297, 21.0122];

  const activeExtraFilterCount = [
    district !== 'all',
    condition !== 'all',
    maxPrice < priceMaxBound,
    instantBook,
    verifiedOnly,
  ].filter(Boolean).length;

  return (
    <div className="pt-14 sm:pt-16 min-h-screen bg-surface-bg text-ink-primary mobile-bottom-pad">
      <h1 className="sr-only">{t.market.title}</h1>
      {/* Sticky Airbnb-Style Search + Category & Filter Strip */}
      <div className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-md border-b border-surface-border">
        {/* Mobile Elevated Airbnb Search + Filters Pill (< md) */}
        <div className="md:hidden px-3.5 py-2.5 space-y-2">
          <form
            onSubmit={handleSearchSubmit}
            className="h-11 rounded-full bg-white border border-[#E4DFD6] shadow-[0_3px_14px_rgba(24,22,20,0.07)] pl-3.5 pr-1.5 flex items-center gap-2"
          >
            <Search className="w-4 h-4 text-[#181614] shrink-0" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={lang === 'pl' ? 'Szukaj: biurko, rower...' : 'Search desks, bikes...'}
              className="flex-1 min-w-0 bg-transparent text-sm text-[#181614] placeholder:text-[#78716C] focus:outline-none"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label="Clear search"
                className="w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:text-ink-primary shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltersModalOpen(true)}
              aria-label={t.market.filters}
              className={`relative w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition ${
                activeExtraFilterCount > 0
                  ? 'border-ink-primary bg-ink-primary text-white'
                  : 'border-[#E4DFD6] bg-[#FAF9F6] text-ink-primary'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {activeExtraFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-nomad-green text-white text-[9px] font-extrabold flex items-center justify-center">
                  {activeExtraFilterCount}
                </span>
              )}
            </button>
          </form>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 pb-0.5">
            {(['all', 'buy', 'rent'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border transition ${
                  mode === m
                    ? 'bg-nomad-green text-white border-nomad-green'
                    : 'bg-surface-bg text-ink-secondary border-surface-border'
                }`}
              >
                {m === 'all' ? t.home.modeAll : m === 'buy' ? t.home.modeBuy : t.home.modeRent}
              </button>
            ))}

            <div className="h-4 w-px bg-surface-border shrink-0 mx-0.5" />

            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 transition ${
                    active
                      ? 'bg-ink-primary text-white border-ink-primary'
                      : 'bg-white text-ink-secondary border-surface-border'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {lang === 'pl' ? cat.labelPl : cat.labelEn}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setFitsInMetro((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 transition ${
                fitsInMetro ? 'bg-nomad-emerald text-white border-nomad-emerald' : 'bg-white text-ink-secondary border-surface-border'
              }`}
            >
              <TrainFront className="w-3.5 h-3.5" />
              Metro
            </button>
          </div>
        </div>

        {/* Desktop Search + Filter Bar (md+) */}
        <div className="hidden md:block max-w-[1600px] mx-auto px-4 sm:px-6 py-3 space-y-3">
          {/* Compact Search Pill */}
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-surface-muted rounded-full p-1 h-10">
              {(['all', 'buy', 'rent'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition ${
                    mode === m ? 'bg-ink-primary text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {m === 'all' ? t.home.modeAll : m === 'buy' ? t.home.modeBuy : t.home.modeRent}
                </button>
              ))}
            </div>

            <div className="flex-1 min-w-[200px] h-10 flex items-center gap-2 px-3.5 rounded-full border border-surface-border bg-surface-bg">
              <Search className="w-4 h-4 text-ink-muted shrink-0" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={lang === 'pl' ? 'Szukaj: biurko, rower...' : 'Search desk, bike, Mokotów...'}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>

            <div className="w-52 shrink-0">
              <CustomSelect
                value={district}
                onChange={setDistrict}
                ariaLabel={t.home.allDistricts}
                searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                minMenuWidth={240}
                triggerClassName="w-full h-10 px-3.5 rounded-full border border-surface-border bg-white text-xs font-bold text-ink-primary hover:border-ink-primary/30"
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
              className="h-10 px-5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition"
            >
              {t.home.searchBtn}
            </button>
          </form>

          {/* Category Icons & Quick Filter Chips */}
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setFiltersModalOpen(true)}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full border border-ink-primary/20 bg-white hover:bg-surface-muted text-xs font-bold shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              {t.market.filters}
            </button>

            <div className="h-5 w-px bg-surface-border shrink-0" />

            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border shrink-0 transition ${
                    active
                      ? 'bg-ink-primary text-white border-ink-primary'
                      : 'bg-white text-ink-secondary border-surface-border hover:border-ink-primary/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {lang === 'pl' ? cat.labelPl : cat.labelEn}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setFitsInMetro((v) => !v)}
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border shrink-0 transition ${
                fitsInMetro ? 'bg-nomad-emerald text-white border-nomad-emerald' : 'bg-white text-ink-secondary border-surface-border'
              }`}
            >
              <TrainFront className="w-3.5 h-3.5 shrink-0" />
              {t.market.fitsMetro}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split View: 50% Scrollable 2-Col Listings + 50% Sticky Interactive Map */}
      <div className="max-w-[1600px] mx-auto px-3.5 sm:px-6 pt-4 pb-20 md:py-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            <span className="text-xs sm:text-sm font-bold">
              {listings.length} {t.market.resultsCount}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nomad-emerald/10 text-nomad-emerald text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t.market.allFeesIncluded}
            </span>
            <button
              type="button"
              onClick={() => setRankingOpen((v) => !v)}
              className="text-[11px] sm:text-xs font-semibold text-ink-secondary underline decoration-dotted underline-offset-4 hover:text-ink-primary"
            >
              {lang === 'pl' ? 'Zasady (Omnibus)' : 'Ranking (Omnibus)'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileShowMap((v) => !v)}
              className="hidden md:inline-flex lg:hidden items-center gap-1.5 px-3.5 py-2 rounded-full bg-ink-primary text-white text-xs font-bold"
            >
              {mobileShowMap ? <List className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
              {mobileShowMap ? t.market.showList : t.market.showMap}
            </button>
            <div className="w-36 sm:w-44 shrink-0">
              <CustomSelect
                value={sort}
                onChange={setSort}
                searchable={false}
                align="right"
                minMenuWidth={200}
                triggerClassName="w-full px-3.5 py-2 rounded-full border border-surface-border bg-white text-xs font-bold text-ink-primary hover:border-ink-primary/30"
                options={[
                  { value: 'featured', label: t.market.sortFeatured },
                  { value: 'price_asc', label: t.market.sortPriceAsc },
                  { value: 'price_desc', label: t.market.sortPriceDesc },
                  { value: 'rating', label: t.market.sortRating },
                  { value: 'newest', label: t.market.sortNewest },
                ]}
              />
            </div>
          </div>
        </div>

        {rankingOpen && (
          <div className="mb-5 p-4 rounded-2xl bg-white border border-surface-border text-xs text-ink-secondary leading-relaxed flex items-start justify-between gap-4">
            <div>
              <strong className="text-ink-primary block mb-1">
                {lang === 'pl' ? 'Zasady wyszukiwania i plasowania Ofert (Rozdział XV Regulaminu / Omnibus)' : 'Search & Listing Ranking Rules (Section XV of Terms / Omnibus)'}
              </strong>
              {lang === 'pl'
                ? 'Domyślnie na początku listy mogą pojawiać się wybrane oferty społecznościowe oznaczone etykietą „Wyróżnione”, a następnie oferty uszeregowane według trafności dopasowania i daty dodania. Użytkownik może w każdej chwili zmienić sortowanie (np. według ceny, oceny lub najnowszych ofert).'
                : 'By default, curated community picks clearly labelled "Featured" appear first, followed by listings ordered by search relevance and recency. You can change the sort order at any time (Price, Top Rated, or Newest).'}
            </div>
            <button
              type="button"
              onClick={() => setRankingOpen(false)}
              className="text-xs font-bold text-ink-muted hover:text-ink-primary shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        <div className={`grid grid-cols-1 ${fullMap ? 'lg:grid-cols-1' : 'lg:grid-cols-12'} gap-6 items-start`}>
          {/* Left Column: Listings Grid */}
          {!fullMap && (
            <div className={`${mobileShowMap ? 'hidden lg:block' : 'block'} lg:col-span-7`}>
              {loading ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-6">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="space-y-2.5 animate-pulse">
                      <div className="aspect-square sm:aspect-[4/3] rounded-xl sm:rounded-2xl bg-surface-muted" />
                      <div className="h-4 w-2/3 rounded bg-surface-muted" />
                      <div className="h-3 w-1/2 rounded bg-surface-muted" />
                    </div>
                  ))}
                </div>
              ) : listings.length === 0 ? (
                <div className="p-8 sm:p-12 rounded-3xl bg-white border border-surface-border text-center space-y-3">
                  <p className="text-base font-semibold text-ink-secondary">{t.market.noResults}</p>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold"
                  >
                    {t.market.clearFilters}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:gap-6">
                  {listings.map((l) => (
                    <ListingCard
                      key={l.id}
                      listing={l}
                      onHover={setHoveredId}
                      highlighted={hoveredId === l.id}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Right Column: Sticky Warsaw Interactive Price-Pin Map */}
          <div
            className={`${
              mobileShowMap ? 'block' : 'hidden lg:block'
            } ${fullMap ? 'lg:col-span-12' : 'lg:col-span-5'} lg:sticky lg:top-[152px]`}
          >
            <div className="relative h-[62vh] lg:h-[calc(100vh-176px)] rounded-2xl sm:rounded-3xl overflow-hidden border border-surface-border shadow-airbnb bg-surface-muted">
              <WarsawMap
                listings={listings}
                hubs={hubs}
                hoveredListingId={hoveredId}
                priceMode={mode === 'rent' ? 'rent' : mode === 'buy' ? 'buy' : 'all'}
                center={mapCenter}
                zoom={activeDistrictObj ? 13 : 12}
                onSelectListing={(id) => navigate(`/listing/${id}`)}
              />
              <button
                type="button"
                aria-label={fullMap ? t.market.showList : (lang === 'pl' ? 'Powiększ mapę' : 'Expand map')}
                onClick={() => setFullMap((v) => !v)}
                className="hidden lg:inline-flex items-center gap-1.5 absolute top-3 right-3 z-10 px-3.5 py-2 rounded-full bg-white text-ink-primary text-xs font-bold shadow-md transition hover:bg-surface-muted"
              >
                {fullMap ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                {fullMap ? t.market.showList : ''}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Floating Map / List Switch Pill (Airbnb-style thumb zone CTA, /marketplace only) */}
      <button
        type="button"
        onClick={() => setMobileShowMap((v) => !v)}
        aria-label={mobileShowMap ? t.market.showList : t.market.showMap}
        className="md:hidden fixed bottom-[calc(86px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-[#181614] text-white text-xs font-bold shadow-[0_8px_24px_rgba(24,22,20,0.28)] inline-flex items-center gap-1.5 active:scale-95 transition"
      >
        {mobileShowMap ? <List className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
        <span>{mobileShowMap ? t.market.showList : t.market.showMap}</span>
      </button>

      {/* Airbnb-Inspired Filters Bottom Sheet / Modal (Portaled above Nav) */}
      {filtersModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setFiltersModalOpen(false)}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.market.filters}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-t-[28px] sm:rounded-3xl bg-white text-ink-primary shadow-cinema overflow-hidden flex flex-col max-h-[88vh]"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto mt-2.5 sm:hidden shrink-0" />
              <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-surface-border shrink-0">
                <h3 className="font-display font-bold text-lg">{t.market.filters}</h3>
                <button
                  type="button"
                  onClick={() => setFiltersModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
                <div className="md:hidden">
                  <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary block mb-2">
                    {lang === 'pl' ? 'Dzielnica Warszawy' : 'Warsaw District'}
                  </label>
                  <CustomSelect
                    value={district}
                    onChange={setDistrict}
                    ariaLabel={t.home.allDistricts}
                    searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                    triggerClassName="w-full px-3.5 py-2.5 rounded-2xl border border-surface-border bg-white text-sm font-semibold text-ink-primary"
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

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary block mb-2">
                    {t.market.priceRange}
                    {mode === 'rent' ? ` (${lang === 'pl' ? 'za dzień' : 'per day'})` : ''}:{' '}
                    {maxPrice >= priceMaxBound
                      ? `${formatMoney(priceMaxBound, currency, eurRate)}+`
                      : formatMoney(maxPrice, currency, eurRate)}
                    {mode === 'rent' ? (lang === 'pl' ? '/d' : '/d') : ''}
                  </label>
                  <input
                    type="range"
                    min={priceMinBound}
                    max={priceMaxBound}
                    step={priceStep}
                    value={Math.min(Math.max(maxPrice, priceMinBound), priceMaxBound)}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="w-full accent-nomad-green"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary block mb-2">
                    {t.market.condition}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['all', 'Like New', 'Excellent', 'Very Good', 'Good', 'Fair'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCondition(c)}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold border ${
                          condition === c ? 'bg-ink-primary text-white border-ink-primary' : 'bg-white border-surface-border'
                        }`}
                      >
                        {c === 'all' ? t.home.modeAll : translateCondition(c, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-center justify-between p-3.5 rounded-2xl border border-surface-border cursor-pointer">
                    <span className="text-sm font-semibold">{t.market.fitsMetro}</span>
                    <input
                      type="checkbox"
                      checked={fitsInMetro}
                      onChange={(e) => setFitsInMetro(e.target.checked)}
                      className="w-4 h-4 accent-nomad-green"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3.5 rounded-2xl border border-surface-border cursor-pointer">
                    <span className="text-sm font-semibold">{t.market.instantBook}</span>
                    <input
                      type="checkbox"
                      checked={instantBook}
                      onChange={(e) => setInstantBook(e.target.checked)}
                      className="w-4 h-4 accent-nomad-green"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3.5 rounded-2xl border border-surface-border cursor-pointer">
                    <span className="text-sm font-semibold">{t.market.verifiedOnly}</span>
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="w-4 h-4 accent-nomad-green"
                    />
                  </label>
                </div>
              </div>

              <div className="px-5 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-surface-border flex items-center justify-between bg-surface-bg shrink-0">
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-xs font-bold underline text-ink-secondary"
                >
                  {t.market.clearFilters}
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersModalOpen(false)}
                  className="px-6 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold"
                >
                  {t.market.applyFilters} ({listings.length})
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
