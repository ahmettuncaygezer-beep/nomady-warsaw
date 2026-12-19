import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  CreditCard,
  Eye,
  HelpCircle,
  KeyRound,
  Layers,
  Leaf,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  PlusCircle,
  Repeat,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrainFront,
  TrendingDown,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../i18n/translations';
import {
  BUY_VS_RENT_CARDS,
  CALCULATOR_PRESETS,
  FALLBACK_HUBS,
  FAQ_CATEGORIES,
  FAQ_ITEMS,
  FEE_CARDS,
  HOW_IT_WORKS_STEPS,
  HOW_IT_WORKS_TABS,
  LIFECYCLE_STAGES,
  MOVEIN_TIPS,
  ORDER_TIMELINE,
  ROOM_BUDGET_ITEMS,
  SAFETY_RULES,
  STUDIO_DISTRICTS,
  VERIFICATION_PILLARS,
  WARSAW_LIFECYCLE_STEPS,
  resolveHowItWorksTab,
  type FaqCategory,
  type HowItWorksTabId,
} from '../data/howItWorksData';

const TAB_ICONS: Record<HowItWorksTabId, React.ComponentType<{ className?: string }>> = {
  steps: Layers,
  rent: Repeat,
  safety: ShieldCheck,
  movein: Package,
  fees: Wallet,
  faq: HelpCircle,
};

function translateHubTransit(transit: string, isPl: boolean): string {
  if (!isPl) return transit;
  return transit
    .replace('Interchange', 'Przesiadka M1/M2')
    .replace(/^Tram\s+/i, 'Tramwaj ');
}

export const HowItWorksPage: React.FC = () => {
  const { lang, currency, siteSettings, hubs } = useApp();
  const isPl = lang === 'pl';
  const eurRate = siteSettings?.eur_rate || 4.3;
  const contactEmail = siteSettings?.contact_email?.trim() || 'hello@thenomady.com';

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const tabBarAnchorRef = useRef<HTMLDivElement | null>(null);

  const activeTab = resolveHowItWorksTab(searchParams.get('tab'), location.hash);

  // Tab 1: Interactive 4-Step Studio state
  const [activeStudioStep, setActiveStudioStep] = useState(0);
  const [selectedStudioDistrict, setSelectedStudioDistrict] = useState(STUDIO_DISTRICTS[0].name);
  const [studioCatalogMode, setStudioCatalogMode] = useState<'buy' | 'rent'>('buy');

  // Tab 4: Move-in vs Move-out focus state
  const [moveFocus, setMoveFocus] = useState<'in' | 'out'>('in');

  // Tab 5: Payout & Savings calculator state
  const [calcPricePln, setCalcPricePln] = useState(650);

  // Tab 6: FAQ category & accordion state
  const [faqCategory, setFaqCategory] = useState<FaqCategory>('all');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  // Normalize legacy hash URLs to ?tab=
  useEffect(() => {
    if (!searchParams.get('tab') && location.hash) {
      const resolved = resolveHowItWorksTab(null, location.hash);
      setSearchParams({ tab: resolved }, { replace: true });
    }
  }, [location.hash, searchParams, setSearchParams]);

  const handleSelectTab = (tabId: HowItWorksTabId, scrollToBar = false) => {
    setSearchParams({ tab: tabId }, { replace: true });
    if (scrollToBar && tabBarAnchorRef.current) {
      const top = tabBarAnchorRef.current.getBoundingClientRect().top + window.scrollY - 78;
      if (window.scrollY > top) {
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  };

  const activeTabIdx = HOW_IT_WORKS_TABS.findIndex((t) => t.id === activeTab);
  const prevTab = activeTabIdx > 0 ? HOW_IT_WORKS_TABS[activeTabIdx - 1] : null;
  const nextTab = activeTabIdx < HOW_IT_WORKS_TABS.length - 1 ? HOW_IT_WORKS_TABS[activeTabIdx + 1] : null;
  const activeTabMeta = HOW_IT_WORKS_TABS[activeTabIdx] || HOW_IT_WORKS_TABS[0];

  const activeHubs = hubs.length > 0 ? hubs : FALLBACK_HUBS;

  const filteredFaqs = useMemo(() => {
    if (faqCategory === 'all') return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) => item.category === faqCategory);
  }, [faqCategory]);

  useEffect(() => {
    if (filteredFaqs.length > 0 && !filteredFaqs.some((f) => f.id === openFaqId)) {
      setOpenFaqId(filteredFaqs[0].id);
    }
  }, [filteredFaqs, openFaqId]);

  const roomTotals = useMemo(() => {
    const nomadyTotal = ROOM_BUDGET_ITEMS.reduce((acc, r) => acc + r.nomadyPln, 0);
    const retailTotal = ROOM_BUDGET_ITEMS.reduce((acc, r) => acc + r.retailPln, 0);
    const savedPln = retailTotal - nomadyTotal;
    const savedPct = Math.round((savedPln / retailTotal) * 100);
    return { nomadyTotal, retailTotal, savedPln, savedPct };
  }, []);

  const activeCommissionPct = Number(siteSettings?.commission_rate ?? 3);
  const displayRatePct = activeCommissionPct;
  const calcPlatformFee = Math.round(calcPricePln * (displayRatePct / 100));
  const calcCompetitorFee = Math.round(calcPricePln * 0.12);
  const calcSavedVsOther = Math.max(0, calcCompetitorFee - calcPlatformFee);
  const calcCo2Kg = Math.max(6, Math.round(calcPricePln * 0.055));

  const currentStudio = HOW_IT_WORKS_STEPS[activeStudioStep] || HOW_IT_WORKS_STEPS[0];
  const currentDistrictObj =
    STUDIO_DISTRICTS.find((d) => d.name === selectedStudioDistrict) || STUDIO_DISTRICTS[0];

  return (
    <div className="pt-20 sm:pt-24 pb-20 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-5 sm:space-y-7">
        {/* HERO — DEEP FOREST GREEN EDITORIAL SHELL */}
        <section className="relative overflow-hidden rounded-[28px] sm:rounded-[36px] bg-gradient-to-br from-[#0D3526] via-[#16523B] to-[#1F6B4E] text-white p-5 sm:p-8 lg:p-9 shadow-cinema">
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#3BB285]/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-20 w-72 h-72 rounded-full bg-[#9FE0BE]/15 blur-3xl"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur-sm text-xs font-semibold tracking-wide text-[#D7F5E5]">
                <Leaf className="w-3.5 h-3.5 text-[#7DE2B1]" />
                {isPl ? 'Przewodnik Nomady · Warszawa' : 'Nomady Guide · Warsaw'}
              </div>

              <h1 className="font-display text-[26px] sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.06]">
                {isPl ? 'Jak działa Nomady' : 'How Nomady works'}
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-white/85 max-w-2xl leading-relaxed min-h-[5.5rem] sm:min-h-[4.5rem]">
                {isPl
                  ? 'Prosty, lokalny obieg stworzony pod rytm życia w Warszawie. Kupuj sprawdzone rzeczy 50–70% taniej, wynajmuj sprzęt elastycznie i odbieraj w bezpiecznych punktach przy metrze — z bardzo niską, przejrzystą prowizją.'
                  : 'A clean, local peer-to-peer flow built for the rhythm of Warsaw. Buy verified essentials 50–70% below retail, rent gear flexibly, and meet at safe Metro & campus hubs — with very low, transparent fees.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/marketplace"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white text-[#12422F] hover:bg-[#EAF4EF] text-xs sm:text-sm font-bold shadow-sm transition"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {isPl ? 'Przeglądaj ogłoszenia' : 'Browse Marketplace'}
                </Link>
                <Link
                  to="/sell"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#2E8B67]/35 hover:bg-[#2E8B67]/55 border border-white/25 text-white text-xs sm:text-sm font-bold backdrop-blur-sm transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  {isPl ? 'Wystaw przedmiot za darmo' : 'Start Selling Free'}
                </Link>
              </div>
            </div>

            {/* Right KPI Grid */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3 sm:gap-4">
              {[
                {
                  value: activeCommissionPct > 0 ? `${activeCommissionPct}%` : isPl ? 'Niska' : 'Low',
                  labelEn: 'Transparent fee',
                  labelPl: 'Przejrzysta prowizja',
                  subEn: 'Very low fee · No hidden charges',
                  subPl: 'Bardzo niska opłata · Bez ukrytych kosztów',
                },
                {
                  value: '18',
                  labelEn: 'Warsaw districts',
                  labelPl: 'Dzielnic Warszawy',
                  subEn: 'Mapped along Metro M1 & M2',
                  subPl: 'Wzdłuż linii metra M1 i M2',
                },
                {
                  value: '6',
                  labelEn: 'Safe campus hubs',
                  labelPl: 'Punktów kampusowych',
                  subEn: 'UW, PW, SGH, SWPS & SGGW',
                  subPl: 'UW, PW, SGH, SWPS i SGGW',
                },
                {
                  value: '48h',
                  labelEn: 'Handover protection',
                  labelPl: 'Ochrony przekazania',
                  subEn: 'Inspect before payout release',
                  subPl: 'Oględziny przed wypłatą środków',
                },
              ].map((stat) => (
                <div
                  key={stat.labelEn}
                  className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md p-4 space-y-1"
                >
                  <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#9FE0BE]">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-white">
                    {isPl ? stat.labelPl : stat.labelEn}
                  </div>
                  <div className="text-[11px] text-white/75 leading-snug min-h-[2rem]">
                    {isPl ? stat.subPl : stat.subEn}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* STICKY TAB BAR ("SEKME SEKME") */}
        <div ref={tabBarAnchorRef} className="sticky top-[58px] sm:top-[68px] z-30">
          <div className="rounded-2xl xl:rounded-full bg-white/95 backdrop-blur-md border border-[#DCE8E1] shadow-airbnb p-1.5">
            <div
              role="tablist"
              aria-label={isPl ? 'Sekcje przewodnika Jak to działa' : 'How It Works sections'}
              className="flex items-center gap-1 overflow-x-auto no-scrollbar mobile-scroll-fade pr-4 lg:pr-0 lg:flex-wrap lg:overflow-visible lg:justify-center xl:flex-nowrap xl:justify-between"
            >
              {HOW_IT_WORKS_TABS.map((tab) => {
                const Icon = TAB_ICONS[tab.id];
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`hiw-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`hiw-panel-${tab.id}`}
                    onClick={() => handleSelectTab(tab.id, true)}
                    className={`inline-flex items-center gap-2 px-3 xl:px-4 py-2 xl:py-2.5 rounded-xl xl:rounded-full text-xs xl:text-[13px] font-semibold whitespace-nowrap shrink-0 transition ${
                      selected
                        ? 'bg-nomad-green text-white shadow-sm'
                        : 'text-ink-secondary hover:text-nomad-green hover:bg-nomad-greenSoft'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{isPl ? tab.labelPl : tab.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ACTIVE TAB CONTEXT HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-1">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-nomad-green">
              {isPl ? `Zakładka 0${activeTabIdx + 1} / 0${HOW_IT_WORKS_TABS.length}` : `Section 0${activeTabIdx + 1} / 0${HOW_IT_WORKS_TABS.length}`}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink-primary">
              {isPl ? activeTabMeta.labelPl : activeTabMeta.labelEn}
            </h2>
            <p className="text-sm text-ink-secondary">
              {isPl ? activeTabMeta.subtitlePl : activeTabMeta.subtitleEn}
            </p>
          </div>
          <Link
            to="/map"
            className="inline-flex items-center gap-1.5 self-start sm:self-auto px-4 py-2 rounded-full bg-nomad-greenSoft border border-[#CBE4D6] text-xs font-bold text-nomad-greenDark hover:bg-[#DCF0E5] transition"
          >
            <MapPin className="w-3.5 h-3.5" />
            {isPl ? 'Otwórz Żywą Mapę Warszawy' : 'Open Live Warsaw Map'}
          </Link>
        </div>

        {/* TAB PANELS */}
        <div
          id={`hiw-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`hiw-tab-${activeTab}`}
          className="space-y-6"
        >
          {/* TAB 1: 4-STEP INTERACTIVE STUDIO */}
          {activeTab === 'steps' && (
            <>
              <div className="space-y-3">
                {/* Mobile & Tablet 4-Step Compact Selector (< lg) */}
                <div className="grid grid-cols-4 gap-1.5 lg:hidden">
                  {HOW_IT_WORKS_STEPS.map((step, idx) => {
                    const isActive = activeStudioStep === idx;
                    return (
                      <button
                        key={step.num}
                        type="button"
                        onClick={() => setActiveStudioStep(idx)}
                        className={`flex flex-col items-center justify-center gap-0.5 px-1.5 py-2 rounded-xl border text-center transition ${
                          isActive
                            ? 'bg-nomad-green text-white border-nomad-green shadow-sm'
                            : 'bg-white border-surface-border text-ink-secondary hover:border-[#B6DAC6]'
                        }`}
                      >
                        <span className="font-display text-xs sm:text-sm font-extrabold leading-none">{step.num}</span>
                        <span className={`text-[10px] sm:text-[11px] font-semibold leading-tight truncate max-w-full ${isActive ? 'text-white/95' : 'text-ink-muted'}`}>
                          <span className="sm:hidden">
                            {idx === 0 ? (isPl ? 'Konto' : 'Verify') : idx === 1 ? (isPl ? 'Oferty' : 'Browse') : idx === 2 ? (isPl ? 'Czat' : 'Chat') : (isPl ? 'Odbiór' : 'Finish')}
                          </span>
                          <span className="hidden sm:inline">{isPl ? step.tagPl : step.tagEn}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop 2-Column Compact Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
                  {/* Left: Selectable 4 Steps (lg+) */}
                  <div className="hidden lg:flex lg:col-span-5 flex-col gap-2">
                    {HOW_IT_WORKS_STEPS.map((step, idx) => {
                      const isActive = activeStudioStep === idx;
                      return (
                        <button
                          key={step.num}
                          type="button"
                          onClick={() => setActiveStudioStep(idx)}
                          className={`w-full text-left rounded-2xl p-3 xl:p-3.5 border transition ${
                            isActive
                              ? 'bg-nomad-greenSoft/80 border-nomad-green shadow-sm'
                              : 'bg-white border-surface-border hover:border-[#B6DAC6]'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg font-display text-xs font-extrabold flex items-center justify-center shrink-0 transition ${
                                isActive
                                  ? 'bg-nomad-green text-white'
                                  : 'bg-[#F1F5F2] text-nomad-greenDark'
                              }`}
                            >
                              {step.num}
                            </span>
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] font-bold uppercase tracking-wider text-nomad-green">
                                  {isPl ? step.tagPl : step.tagEn}
                                </span>
                                {isActive && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-nomad-greenDark">
                                    <span className="w-1.5 h-1.5 rounded-full bg-nomad-green animate-pulse" />
                                    {isPl ? 'Podgląd' : 'Live'}
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display text-sm xl:text-[15px] font-bold text-ink-primary leading-snug">
                                {isPl ? step.titlePl : step.titleEn}
                              </h3>
                              <p
                                className={
                                  isActive
                                    ? 'text-xs xl:text-[12.5px] text-ink-secondary leading-snug min-h-[2.75rem]'
                                    : 'text-[11.5px] text-ink-muted leading-snug line-clamp-1'
                                }
                              >
                                {isPl ? step.descPl : step.descEn}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Interactive Live Simulation Stage */}
                  <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl bg-white border border-[#D4E6DC] shadow-airbnb p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2 sm:pb-2.5 border-b border-[#ECF2EE]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2.5 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-[11px] font-bold shrink-0">
                          {isPl ? `Krok ${currentStudio.num} / 04` : `Step ${currentStudio.num} / 04`}
                        </span>
                        <span className="hidden sm:inline text-xs font-semibold text-ink-secondary truncate">
                          {isPl ? currentStudio.previewBadgePl : currentStudio.previewBadgeEn}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveStudioStep((s) => Math.max(0, s - 1))}
                          disabled={activeStudioStep === 0}
                          aria-label={isPl ? 'Poprzedni krok' : 'Previous step'}
                          className="w-8 h-8 rounded-full border border-surface-border flex items-center justify-center text-ink-primary hover:border-nomad-green disabled:opacity-35 transition"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveStudioStep((s) => Math.min(3, s + 1))}
                          disabled={activeStudioStep === 3}
                          aria-label={isPl ? 'Następny krok' : 'Next step'}
                          className="w-8 h-8 rounded-full border border-surface-border flex items-center justify-center text-ink-primary hover:border-nomad-green disabled:opacity-35 transition"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Mobile / Tablet Active Step Summary */}
                    <div className="lg:hidden space-y-1">
                      <h3 className="font-display text-base sm:text-lg font-bold text-ink-primary leading-snug">
                        {isPl ? currentStudio.titlePl : currentStudio.titleEn}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-ink-secondary leading-relaxed">
                        {isPl ? currentStudio.descPl : currentStudio.descEn}
                      </p>
                    </div>

                    {/* Dynamic Stage Body */}
                    <div className="flex-1 flex flex-col justify-center">
                      {activeStudioStep === 0 && (
                        <div className="rounded-2xl bg-[#F5FAF7] border border-[#D4E9DC] p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-nomad-green text-white flex items-center justify-center shrink-0">
                                <UserCheck className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-ink-primary truncate">
                                  {isPl ? 'Paszport Nomady · Weryfikacja' : 'Nomad Passport · Verification'}
                                </div>
                                <div className="text-xs text-ink-secondary truncate">
                                  {isPl ? '6-cyfrowy kod OTP · bez anonimowych kont' : '6-digit OTP code · zero anonymous listings'}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-nomad-green text-white text-[11px] font-bold shrink-0">
                              {isPl ? 'OTP OK' : 'Verified'}
                            </span>
                          </div>

                          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 max-w-xs">
                            {['4', '8', '2', '9', '1', '6'].map((digit, i) => (
                              <div
                                key={i}
                                className="h-9 sm:h-10 rounded-xl bg-white border border-nomad-green/40 flex items-center justify-center font-display text-base font-bold text-nomad-greenDark shadow-xs"
                              >
                                {digit}
                              </div>
                            ))}
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                              {isPl ? 'Wybierz swoją okolicę w Warszawie' : 'Select your Warsaw neighbourhood'}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {STUDIO_DISTRICTS.map((d) => {
                                const picked = selectedStudioDistrict === d.name;
                                return (
                                  <button
                                    key={d.name}
                                    type="button"
                                    onClick={() => setSelectedStudioDistrict(d.name)}
                                    className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition ${
                                      picked
                                        ? 'bg-nomad-green text-white border-nomad-green'
                                        : 'bg-white text-ink-primary border-[#D5E3DB] hover:border-nomad-green'
                                    }`}
                                  >
                                    {d.name}
                                  </button>
                                );
                              })}
                            </div>
                            <p className="text-[11.5px] text-nomad-greenDark font-medium pt-0.5">
                              <MapPin className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                              {currentDistrictObj.name} · {currentDistrictObj.metro} (~500m {isPl ? 'strefa prywatna' : 'privacy zone'})
                            </p>
                          </div>
                        </div>
                      )}

                      {activeStudioStep === 1 && (
                        <div className="rounded-2xl bg-[#F5FAF7] border border-[#D4E9DC] p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nomad-green text-white text-[11.5px] font-bold">
                              <TrainFront className="w-3.5 h-3.5" />
                              {isPl ? 'Mieści się w metrze' : 'Fits in Metro'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextIdx =
                                  (STUDIO_DISTRICTS.findIndex((d) => d.name === selectedStudioDistrict) + 1) %
                                  STUDIO_DISTRICTS.length;
                                setSelectedStudioDistrict(STUDIO_DISTRICTS[nextIdx].name);
                              }}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#D4E9DC] hover:border-nomad-green text-[11.5px] font-semibold text-nomad-greenDark transition"
                            >
                              {currentDistrictObj.name} ↻
                            </button>
                            <button
                              type="button"
                              onClick={() => setStudioCatalogMode((m) => (m === 'buy' ? 'rent' : 'buy'))}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#D4E9DC] hover:border-nomad-green text-[11.5px] font-semibold text-ink-primary transition"
                            >
                              {studioCatalogMode === 'buy'
                                ? isPl
                                  ? 'Tryb: Kupno ⇄'
                                  : 'Mode: Buy ⇄'
                                : isPl
                                  ? 'Tryb: Wynajem ⇄'
                                  : 'Mode: Rent ⇄'}
                            </button>
                          </div>

                          <div className="rounded-2xl bg-white border border-[#DCE8E1] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-nomad-green">
                                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                                {isPl ? 'Zweryfikowany student · Ochrona Escrow' : 'Verified Student · Escrow Safe'}
                              </div>
                              <h4 className="font-display text-base sm:text-lg font-bold text-ink-primary leading-snug">
                                {studioCatalogMode === 'buy'
                                  ? isPl
                                    ? 'Biurko IKEA Bekant (120×80)'
                                    : 'IKEA Bekant Desk (120×80)'
                                  : isPl
                                    ? 'Monitor Dell 27" 4K USB-C'
                                    : 'Dell 27" 4K USB-C Monitor'}
                              </h4>
                              <div className="text-xs text-ink-secondary">
                                {currentDistrictObj.name} · {currentDistrictObj.metro}
                              </div>
                            </div>
                            <div className="sm:text-right shrink-0 space-y-1">
                              <div className="font-display text-xl sm:text-2xl font-extrabold text-nomad-greenDark">
                                {studioCatalogMode === 'buy'
                                  ? formatMoney(90, currency, eurRate)
                                  : `${formatMoney(45, currency, eurRate)}${isPl ? '/tydz.' : '/wk'}`}
                              </div>
                              <div className="text-[11px] text-ink-muted line-through">
                                {studioCatalogMode === 'buy'
                                  ? `${formatMoney(599, currency, eurRate)} ${isPl ? 'w sklepie' : 'retail'}`
                                  : `${formatMoney(1699, currency, eurRate)} ${isPl ? 'nowy' : 'new'}`}
                              </div>
                              <Link
                                to={studioCatalogMode === 'buy' ? '/marketplace?mode=buy' : '/marketplace?mode=rent'}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-nomad-green text-white text-xs font-bold hover:bg-nomad-greenDark transition"
                              >
                                {isPl ? 'Zobacz oferty' : 'Browse Live'}
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeStudioStep === 2 && (
                        <div className="rounded-2xl bg-[#F5FAF7] border border-[#D4E9DC] p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-nomad-green text-white flex items-center justify-center text-xs font-bold shrink-0">
                                AK
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-ink-primary truncate">
                                  Ania K. · {isPl ? 'Studentka UW (zweryfikowana)' : 'UW Student (Verified)'}
                                </div>
                                <div className="text-[11px] text-nomad-green font-semibold truncate">
                                  {isPl ? 'Prywatny czat w aplikacji · nr tel. ukryty' : 'Private in-app chat · phone number hidden'}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#CBE4D6] text-[11px] font-bold text-nomad-greenDark shrink-0">
                              {isPl ? 'Zarezerwowane' : 'Reserved'}
                            </span>
                          </div>

                          <div className="space-y-2 text-xs sm:text-[13px]">
                            <div className="max-w-[90%] sm:max-w-[85%] rounded-2xl rounded-tl-sm bg-white border border-[#E2ECE6] px-3.5 py-2 text-ink-primary">
                              {isPl
                                ? 'Cześć! Czy blat łatwo odkręcić i czy zmieści się w metrze M1?'
                                : 'Hi! Can the legs be unscrewed easily to carry on Metro M1?'}
                            </div>
                            <div className="ml-auto max-w-[90%] sm:max-w-[85%] rounded-2xl rounded-tr-sm bg-nomad-green text-white px-3.5 py-2">
                              {isPl
                                ? 'Tak, zajmuje 3 minuty! Możemy spotkać się o 17:00 przy Metrze Pole Mokotowskie lub Bramie UW.'
                                : 'Yes, takes 3 minutes! Let’s meet at 17:00 at Metro Pole Mokotowskie or UW Main Gate.'}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#DCECE2] text-[11px] text-nomad-greenDark font-medium">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-nomad-green shrink-0" />
                              <span className="truncate">
                                {isPl ? 'Metro Pole Mokotowskie · Brama UW' : 'Metro Pole Mokotowskie · UW Main Gate'}
                              </span>
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#CBE4D6] text-[10.5px] font-bold shrink-0">
                              {isPl ? 'Dziś · 17:00' : 'Today · 17:00'}
                            </span>
                          </div>
                        </div>
                      )}

                      {activeStudioStep === 3 && (
                        <div className="rounded-2xl bg-[#F5FAF7] border border-[#D4E9DC] p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-2 text-sm font-bold text-nomad-greenDark min-w-0">
                              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-nomad-green shrink-0" />
                              <span className="truncate">{isPl ? 'Rejestr Przekazania potwierdzony' : 'Handover Record Confirmed'}</span>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-nomad-green text-white text-[11px] font-bold shrink-0">
                              {isPl ? 'Ochrona Escrow' : 'Escrow Protected'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11.5px] sm:text-xs">
                            <div className="rounded-xl bg-white border border-[#DCE8E1] p-2 sm:p-3 space-y-0.5 col-span-2 sm:col-span-1">
                              <div className="text-ink-muted">{isPl ? 'Oględziny na żywo' : 'In-person check'}</div>
                              <div className="font-bold text-ink-primary">
                                {isPl ? 'Stan zgodny z opisem' : 'Condition verified'}
                              </div>
                            </div>
                            <div className="rounded-xl bg-white border border-[#DCE8E1] p-2 sm:p-3 space-y-0.5">
                              <div className="text-ink-muted">{isPl ? 'Płatność' : 'Payout'}</div>
                              <div className="font-bold text-nomad-greenDark">
                                {formatMoney(90, currency, eurRate)} · Escrow
                              </div>
                            </div>
                            <div className="rounded-xl bg-white border border-[#DCE8E1] p-2 sm:p-3 space-y-0.5">
                              <div className="text-ink-muted">{isPl ? 'Opłata platformy' : 'Platform fee'}</div>
                              <div className="font-bold text-nomad-greenDark">
                                {activeCommissionPct > 0 ? `${activeCommissionPct}%` : isPl ? 'Bardzo niska' : 'Very low'}
                              </div>
                            </div>
                          </div>

                          <p className="text-xs text-ink-secondary leading-relaxed">
                            {isPl
                              ? 'Kiedy będziesz wyjeżdżać z Warszawy, wystaw biurko ponownie w 60 sekund i przekaż je następnemu studentowi.'
                              : 'When your stay in Warsaw ends, relist the desk in 60 seconds and pass it on to the next arrival.'}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Step progress dots */}
                    <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#ECF2EE]">
                      <div className="flex items-center gap-1.5">
                        {HOW_IT_WORKS_STEPS.map((s, idx) => (
                          <button
                            key={s.num}
                            type="button"
                            onClick={() => setActiveStudioStep(idx)}
                            aria-label={`Step ${s.num}`}
                            className={`h-2 rounded-full transition-all ${
                              activeStudioStep === idx ? 'w-7 bg-nomad-green' : 'w-2 bg-[#D3E3DA] hover:bg-nomad-greenLight'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] sm:text-xs font-medium text-ink-muted">
                        {isPl ? 'Kliknij krok lub użyj strzałek' : 'Click any step or use arrows'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Lifecycle Banner */}
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Cykl transakcji w Warszawie' : 'Warsaw Lifecycle Flow'}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary mt-1">
                      {isPl
                        ? 'Przeglądaj → Zarezerwuj → Spotkaj się lokalnie → Sprzedaj dalej'
                        : 'Browse → Reserve or Buy Now → Meet Locally → Pass It On'}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 self-start px-3.5 py-1.5 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-xs font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    {isPl ? 'Bardzo niska prowizja' : 'Low Transparent Fee'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {LIFECYCLE_STAGES.map((stage) => (
                    <div
                      key={stage.step}
                      className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-4 space-y-1.5"
                    >
                      <div className="text-xs font-extrabold text-nomad-green">{stage.step}</div>
                      <div className="font-display font-bold text-sm sm:text-base text-ink-primary">
                        {isPl ? stage.titlePl : stage.titleEn}
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl ? stage.descPl : stage.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dual Participation Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="w-10 h-10 rounded-xl bg-nomad-greenSoft text-nomad-green flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-ink-primary">
                      {isPl ? 'Dla osób prywatnych, studentów i nomadów' : 'For Individuals, Students & Nomads'}
                    </h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {isPl
                        ? 'Wystawiaj nieużywane biurka, monitory, rowery czy całe pakiety pokojowe w 60 sekund. Wybierz sprzedaż, wynajem lub oba naraz.'
                        : 'List unused desks, monitors, bikes, or complete room bundles in 60 seconds. Choose direct sale, flexible rental, or both.'}
                    </p>
                  </div>
                  <Link
                    to="/sell"
                    className="inline-flex items-center gap-2 self-start px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
                  >
                    {isPl ? 'Wystaw ogłoszenie' : 'Create a Listing'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="w-10 h-10 rounded-xl bg-nomad-greenSoft text-nomad-green flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-ink-primary">
                      {isPl ? 'Dla uczelni, akademików i partnerów' : 'For Universities, Dorms & Organisations'}
                    </h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {isPl
                        ? 'Współpracujemy z samorządami studenckimi, akademikami, coworkingami i firmami relokacyjnymi w Warszawie przy dniach powitalnych i wymianach sprzętu.'
                        : 'We partner with Warsaw university student unions, dormitories, coworking spaces, and relocation teams for arrival days and gear swaps.'}
                    </p>
                  </div>
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-2 self-start px-5 py-2.5 rounded-full bg-white border border-nomad-green text-nomad-greenDark hover:bg-nomad-greenSoft text-xs font-bold transition"
                  >
                    {isPl ? 'Skontaktuj się z nami' : 'Partner with Nomady'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: BUY & RENT */}
          {activeTab === 'rent' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Direct Buy Card */}
                <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-5 flex flex-col justify-between">
                  <div className="space-y-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-xs font-bold">
                      <TrendingDown className="w-3.5 h-3.5" />
                      {isPl ? BUY_VS_RENT_CARDS.buy.badgePl : BUY_VS_RENT_CARDS.buy.badgeEn}
                    </span>
                    <h3 className="font-display text-2xl font-bold text-ink-primary">
                      {isPl ? BUY_VS_RENT_CARDS.buy.titlePl : BUY_VS_RENT_CARDS.buy.titleEn}
                    </h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {isPl ? BUY_VS_RENT_CARDS.buy.descPl : BUY_VS_RENT_CARDS.buy.descEn}
                    </p>
                    <ul className="space-y-2.5 pt-1">
                      {(isPl ? BUY_VS_RENT_CARDS.buy.bulletsPl : BUY_VS_RENT_CARDS.buy.bulletsEn).map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2.5 text-sm text-ink-primary">
                          <span className="w-5 h-5 rounded-full bg-nomad-greenSoft text-nomad-green flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2">
                    <Link
                      to="/marketplace?mode=buy"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
                    >
                      {isPl ? 'Przeglądaj oferty kupna' : 'Browse Items For Sale'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Nomady Rent Card */}
                <div className="rounded-3xl bg-gradient-to-br from-[#F4FAF6] to-white border border-[#C6E3D3] p-6 sm:p-8 space-y-5 flex flex-col justify-between">
                  <div className="space-y-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nomad-green text-white text-xs font-bold">
                      <Calendar className="w-3.5 h-3.5" />
                      {isPl ? BUY_VS_RENT_CARDS.rent.badgePl : BUY_VS_RENT_CARDS.rent.badgeEn}
                    </span>
                    <h3 className="font-display text-2xl font-bold text-ink-primary">
                      {isPl ? BUY_VS_RENT_CARDS.rent.titlePl : BUY_VS_RENT_CARDS.rent.titleEn}
                    </h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {isPl ? BUY_VS_RENT_CARDS.rent.descPl : BUY_VS_RENT_CARDS.rent.descEn}
                    </p>
                    <ul className="space-y-2.5 pt-1">
                      {(isPl ? BUY_VS_RENT_CARDS.rent.bulletsPl : BUY_VS_RENT_CARDS.rent.bulletsEn).map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2.5 text-sm text-ink-primary">
                          <span className="w-5 h-5 rounded-full bg-nomad-green text-white flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2 flex flex-wrap gap-3">
                    <Link
                      to="/marketplace?mode=rent"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
                    >
                      {isPl ? 'Odkryj wynajem' : 'Explore Flexible Rentals'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to="/sell"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-nomad-green/40 text-nomad-greenDark hover:bg-nomad-greenSoft text-xs font-bold transition"
                    >
                      {isPl ? 'Wystaw na wynajem' : 'Rent Out Your Gear'}
                    </Link>
                  </div>
                </div>
              </div>

              {/* 48h Order & Handover Timeline */}
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Bezpieczna oś czasu zamówienia' : 'Protected Order Timeline'}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary mt-1">
                      {isPl
                        ? 'Od zamówienia do potwierdzenia Rejestru Przekazania'
                        : 'From Order Placement to Handover Confirmation'}
                    </h3>
                  </div>
                  <Link
                    to="/refunds"
                    className="text-xs font-bold text-nomad-green hover:underline underline-offset-2"
                  >
                    {isPl ? 'Zasady zwrotów i reklamacji →' : 'Read Withdrawals & Claims →'}
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {ORDER_TIMELINE.map((item) => (
                    <div
                      key={item.code}
                      className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-7 h-7 rounded-full bg-nomad-green text-white text-xs font-bold flex items-center justify-center">
                          {item.code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-[11px] font-bold">
                          {isPl ? item.tagPl : item.tagEn}
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-base text-ink-primary">
                        {isPl ? item.titlePl : item.titleEn}
                      </h4>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl ? item.descPl : item.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 3: VERIFICATION, SAFETY & CAMPUS HUBS */}
          {activeTab === 'safety' && (
            <>
              {/* 3 Trust Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {VERIFICATION_PILLARS.map((pillar, i) => {
                  const Icon = i === 0 ? KeyRound : i === 1 ? Eye : BadgeCheck;
                  return (
                    <div
                      key={pillar.titleEn}
                      className="rounded-3xl bg-white border border-surface-border p-6 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-10 h-10 rounded-xl bg-nomad-greenSoft text-nomad-green flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#F2F7F4] text-nomad-greenDark text-[11px] font-bold">
                          {isPl ? pillar.badgePl : pillar.badgeEn}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-ink-primary">
                        {isPl ? pillar.titlePl : pillar.titleEn}
                      </h3>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {isPl ? pillar.descPl : pillar.descEn}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Safety First Rules */}
              <div className="rounded-3xl bg-[#EFF7F2] border border-[#CDE4D7] p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Złote zasady' : 'Safety First'}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary mt-1">
                      {isPl ? '4 zasady bezpiecznego odbioru w Warszawie' : '4 Rules for Safe Warsaw Handovers'}
                    </h3>
                  </div>
                  <Link
                    to="/terms"
                    className="text-xs font-bold text-nomad-greenDark hover:underline underline-offset-2"
                  >
                    {isPl ? 'Pełny Regulamin Nomady →' : 'Full Terms & Handover Rules →'}
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {SAFETY_RULES.map((rule) => (
                    <div key={rule.num} className="rounded-2xl bg-white border border-[#DCE8E1] p-5 space-y-2">
                      <div className="font-display text-xs font-extrabold text-nomad-green">{rule.num}</div>
                      <h4 className="font-display text-base font-bold text-ink-primary">
                        {isPl ? rule.titlePl : rule.titleEn}
                      </h4>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl ? rule.descPl : rule.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 6 Safe Campus & Transit Handover Hubs */}
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Rekomendowane miejsca spotkań' : 'Recommended Meetup Points'}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary mt-1">
                      {isPl
                        ? '6 bezpiecznych punktów kampusowych i przesiadkowych'
                        : '6 Safe Campus & Transit Handover Hubs'}
                    </h3>
                  </div>
                  <Link
                    to="/map"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-nomad-green hover:underline underline-offset-2"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    {isPl ? 'Zobacz wszystkie na mapie' : 'View all hubs on Live Map'}
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeHubs.map((hub) => (
                    <div
                      key={hub.id}
                      className="rounded-2xl bg-[#FAFDFB] border border-[#DCE8E1] p-4 sm:p-5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-[11px] font-bold">
                          {hub.district}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
                          <Clock className="w-3 h-3" />
                          {hub.hours}
                        </span>
                      </div>
                      <h4 className="font-display text-base font-bold text-ink-primary">
                        {isPl ? hub.name_pl || hub.name : hub.name}
                      </h4>
                      <div className="text-xs text-ink-secondary">{hub.address}</div>
                      <div className="pt-1 flex items-center gap-1.5 text-xs font-semibold text-nomad-greenDark">
                        <TrainFront className="w-3.5 h-3.5 shrink-0" />
                        <span>{translateHubTransit(hub.transit, isPl)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 4: MOVE-IN & MOVE-OUT GUIDE */}
          {activeTab === 'movein' && (
            <>
              {/* Interactive Toggle + Playbook */}
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Poradnik przeprowadzkowy' : 'Move-in & Move-out Playbook'}
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary">
                      {isPl ? 'Wybierz swój etap pobytu w Warszawie' : 'Choose Your Stage in Warsaw'}
                    </h3>
                  </div>
                  <div className="inline-flex p-1 rounded-full bg-[#EFF5F1] border border-[#D4E6DC] self-start">
                    <button
                      type="button"
                      onClick={() => setMoveFocus('in')}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition ${
                        moveFocus === 'in'
                          ? 'bg-nomad-green text-white shadow-xs'
                          : 'text-ink-secondary hover:text-nomad-greenDark'
                      }`}
                    >
                      {isPl ? 'Wprowadzam się (Move-in)' : 'Moving In (Save 50–70%)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveFocus('out')}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition ${
                        moveFocus === 'out'
                          ? 'bg-nomad-green text-white shadow-xs'
                          : 'text-ink-secondary hover:text-nomad-greenDark'
                      }`}
                    >
                      {isPl ? 'Wyprowadzam się (Move-out)' : 'Moving Out (Sell in 1 Weekend)'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Playbook Points */}
                  <div className="lg:col-span-6 rounded-2xl bg-[#F5FAF7] border border-[#D4E9DC] p-5 sm:p-6 space-y-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nomad-green text-white text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      {isPl ? MOVEIN_TIPS[moveFocus].badgePl : MOVEIN_TIPS[moveFocus].badgeEn}
                    </span>
                    <h4 className="font-display text-xl font-bold text-ink-primary">
                      {isPl ? MOVEIN_TIPS[moveFocus].titlePl : MOVEIN_TIPS[moveFocus].titleEn}
                    </h4>
                    <ul className="space-y-3">
                      {(isPl ? MOVEIN_TIPS[moveFocus].pointsPl : MOVEIN_TIPS[moveFocus].pointsEn).map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5 text-sm text-ink-primary">
                          <span className="w-5 h-5 rounded-full bg-nomad-greenSoft text-nomad-green flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <Link
                        to={moveFocus === 'in' ? '/marketplace?fitsInMetro=1' : '/sell'}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
                      >
                        {moveFocus === 'in'
                          ? isPl
                            ? 'Filtruj: Mieści się w metrze'
                            : 'Browse Fits in Metro'
                          : isPl
                            ? 'Wystaw zestaw pokojowy'
                            : 'List a Room Bundle'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        to="/journal"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#CBE4D6] text-xs font-bold text-nomad-greenDark hover:bg-nomad-greenSoft transition"
                      >
                        {isPl ? 'Przewodniki dzielnicowe' : 'Read Warsaw Guides'}
                      </Link>
                    </div>
                  </div>

                  {/* 48h Room Setup Cost Comparison */}
                  <div className="lg:col-span-6 rounded-2xl bg-white border border-surface-border p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-lg font-bold text-ink-primary">
                          {isPl ? 'Koszt urządzenia pokoju w 48h' : '48h Full Room Setup Cost'}
                        </h4>
                        <p className="text-xs text-ink-secondary">
                          {isPl
                            ? 'Porównanie zestawu Nomady z nowym wyposażeniem sklepowym'
                            : 'Nomady Warsaw peer-to-peer vs buying everything brand new'}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-xs font-extrabold">
                        -{roomTotals.savedPct}%
                      </span>
                    </div>

                    <div className="space-y-3">
                      {ROOM_BUDGET_ITEMS.map((row) => {
                        const pct = Math.round((row.nomadyPln / row.retailPln) * 100);
                        return (
                          <div key={row.itemEn} className="space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-semibold text-ink-primary">
                                {isPl ? row.itemPl : row.itemEn}
                              </span>
                              <span className="shrink-0">
                                <strong className="text-nomad-greenDark">
                                  {formatMoney(row.nomadyPln, currency, eurRate)}
                                </strong>{' '}
                                <span className="text-ink-muted line-through">
                                  {formatMoney(row.retailPln, currency, eurRate)}
                                </span>
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-nomad-green"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-3 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                      <div>
                        <span className="text-ink-secondary">{isPl ? 'Razem na Nomady:' : 'Nomady Total:'} </span>
                        <strong className="font-display text-lg text-nomad-greenDark">
                          {formatMoney(roomTotals.nomadyTotal, currency, eurRate)}
                        </strong>
                      </div>
                      <div className="px-3 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark font-bold text-xs">
                        {isPl ? 'Oszczędzasz' : 'You save'}{' '}
                        {formatMoney(roomTotals.savedPln, currency, eurRate)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 6-Step Warsaw Student & Nomad Roadmap */}
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-5">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                    {isPl ? 'Od przylotu do wyjazdu' : 'Arrival to Departure'}
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary mt-1">
                    {isPl ? '6 kroków studenta i nomady w Warszawie' : '6-Step Warsaw Arrival & Relocation Checklist'}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {WARSAW_LIFECYCLE_STEPS.map((st) => (
                    <div
                      key={st.num}
                      className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-5 space-y-2"
                    >
                      <div className="font-display text-xs font-extrabold text-nomad-green">{st.num}</div>
                      <h4 className="font-display text-base font-bold text-ink-primary">
                        {isPl ? st.titlePl : st.titleEn}
                      </h4>
                      <p className="text-xs sm:text-[13px] text-ink-secondary leading-relaxed">
                        {isPl ? st.descPl : st.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 5: FEES & PRICING */}
          {activeTab === 'fees' && (
            <>
              {/* Low Fee Highlight Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {FEE_CARDS.map((card) => (
                  <div
                    key={card.titleEn}
                    className="rounded-3xl bg-white border border-[#D4E6DC] p-6 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <span className="inline-block px-3 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-[11px] font-bold">
                        {isPl ? card.badgePl : card.badgeEn}
                      </span>
                      <div className="font-display text-3xl sm:text-4xl font-extrabold text-nomad-green">
                        {isPl ? card.pricePl : card.priceEn}
                      </div>
                      <h3 className="font-display text-lg font-bold text-ink-primary">
                        {isPl ? card.titlePl : card.titleEn}
                      </h3>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {isPl ? card.descPl : card.descEn}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Payout & Savings Calculator */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-[#F4FAF6] to-white border border-[#C6E3D3] p-6 sm:p-8 space-y-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                        <Calculator className="w-3.5 h-3.5" />
                        {isPl ? 'Kalkulator opłat i oszczędności' : 'Fee & Savings Calculator'}
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-primary">
                        {isPl ? 'Sprawdź, ile zostaje w Twojej kieszeni' : 'See How Much You Keep on Nomady'}
                      </h3>
                    </div>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex flex-wrap gap-2">
                    {CALCULATOR_PRESETS.map((preset) => {
                      const active = calcPricePln === preset.pricePln;
                      return (
                        <button
                          key={preset.labelEn}
                          type="button"
                          onClick={() => setCalcPricePln(preset.pricePln)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                            active
                              ? 'bg-nomad-green text-white border-nomad-green'
                              : 'bg-white text-ink-primary border-[#CFE3D7] hover:border-nomad-green'
                          }`}
                        >
                          {isPl ? preset.labelPl : preset.labelEn} · {formatMoney(preset.pricePln, currency, eurRate)}
                        </button>
                      );
                    })}
                  </div>

                  {/* Slider */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                      <span>{isPl ? 'Cena Twojego ogłoszenia' : 'Your listing price'}</span>
                      <span className="font-display text-base font-extrabold text-nomad-greenDark">
                        {formatMoney(calcPricePln, currency, eurRate)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={3000}
                      step={25}
                      value={calcPricePln}
                      onChange={(e) => setCalcPricePln(Number(e.target.value))}
                      aria-label={isPl ? 'Cena ogłoszenia w kalkulatorze' : 'Calculator listing price'}
                      className="w-full accent-[#1F6B4E] cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-ink-muted">
                      <span>{formatMoney(50, currency, eurRate)}</span>
                      <span>{formatMoney(1500, currency, eurRate)}</span>
                      <span>{formatMoney(3000, currency, eurRate)}</span>
                    </div>
                  </div>

                  {/* Output Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-nomad-green text-white p-4 space-y-1">
                      <div className="text-[11px] font-semibold text-white/80">
                        {isPl ? 'Cena przedmiotu' : 'Listed item price'}
                      </div>
                      <div className="font-display text-2xl font-extrabold">
                        {formatMoney(calcPricePln, currency, eurRate)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-[#D4E6DC] p-4 space-y-1">
                      <div className="text-[11px] font-semibold text-ink-secondary">
                        {isPl ? `Niska opłata (~${displayRatePct}%)` : `Low platform fee (~${displayRatePct}%)`}
                      </div>
                      <div className="font-display text-2xl font-extrabold text-nomad-greenDark">
                        {formatMoney(calcPlatformFee, currency, eurRate)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-[#D4E6DC] p-4 space-y-1">
                      <div className="text-[11px] font-semibold text-ink-secondary">
                        {isPl ? 'Oszczędność vs ~12%' : 'Saved vs ~12% apps'}
                      </div>
                      <div className="font-display text-2xl font-extrabold text-nomad-greenDark">
                        +{formatMoney(calcSavedVsOther, currency, eurRate)} · ~{calcCo2Kg} kg CO₂
                      </div>
                    </div>
                  </div>
                </div>

                {/* Payment Methods & Escrow */}
                <div className="lg:col-span-5 rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-5">
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-[0.16em] text-nomad-green">
                      {isPl ? 'Metody płatności' : 'Payment Options'}
                    </div>
                    <h3 className="font-display text-xl font-bold text-ink-primary">
                      {isPl ? 'Płatność kartą i BLIK w Escrow' : 'Card & BLIK Escrow Checkout'}
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                        <CreditCard className="w-4 h-4 text-nomad-green" />
                        {isPl ? 'Płatność online w depozycie Stripe' : 'Online Stripe Escrow Checkout'}
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl
                          ? 'Karta, Apple Pay, Google Pay lub BLIK. Środki czekają bezpiecznie w depozycie i trafiają do sprzedawcy dopiero po potwierdzeniu Rejestru Przekazania.'
                          : 'Card, Apple Pay, Google Pay, or BLIK. Funds are held safely in escrow and released only after Handover Record confirmation.'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                        <Lock className="w-4 h-4 text-nomad-green" />
                        {isPl ? 'Błyskawiczny BLIK i karta w Escrow' : 'Instant BLIK & Card Escrow'}
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl
                          ? 'Wszystkie transakcje na Nomady realizujesz bezgotówkowo kartą lub kodem BLIK. Zero gotówki — 100% ochrony przed odbiorem.'
                          : 'Every Nomady transaction is cashless via card or BLIK code. Zero cash — 100% escrow protection until handover.'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#F8FBF9] border border-[#DFECE4] p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                        <Scale className="w-4 h-4 text-nomad-green" />
                        {isPl ? 'Pełna przejrzystość prawna (DAC7 & C2C/B2C)' : 'Clear C2C vs B2C Disclosure'}
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {isPl
                          ? 'Nomady nie przechowuje danych kart płatniczych. Szczegóły prawne znajdziesz w Regulaminie oraz zakładce Zwroty i reklamacje.'
                          : 'Nomady never stores card details. Full consumer and private-seller rules are detailed in our Terms and Withdrawals pages.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 6: MOVING & PLATFORM FAQ */}
          {activeTab === 'faq' && (
            <>
              <div className="rounded-3xl bg-white border border-surface-border p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  {FAQ_CATEGORIES.map((cat) => {
                    const active = faqCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFaqCategory(cat.id)}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                          active
                            ? 'bg-nomad-green text-white border-nomad-green'
                            : 'bg-[#F8FBF9] text-ink-secondary border-[#DCE8E1] hover:border-nomad-green hover:text-nomad-greenDark'
                        }`}
                      >
                        {isPl ? cat.labelPl : cat.labelEn}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  {filteredFaqs.map((item) => {
                    const isOpen = openFaqId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border transition ${
                          isOpen
                            ? 'bg-[#F5FAF7] border-nomad-green/50'
                            : 'bg-white border-surface-border hover:border-[#C5DDD0]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                          className="w-full text-left px-5 py-4 flex items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-nomad-green">
                              {isPl ? item.categoryLabelPl : item.categoryLabelEn}
                            </span>
                            <h3 className="font-display text-sm sm:text-base font-bold text-ink-primary">
                              {isPl ? item.questionPl : item.questionEn}
                            </h3>
                          </div>
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
                              isOpen
                                ? 'bg-nomad-green text-white rotate-180'
                                : 'bg-nomad-greenSoft text-nomad-greenDark'
                            }`}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-5 pt-3 text-sm text-ink-secondary leading-relaxed border-t border-[#DCECE3]/70 mt-1">
                            {isPl ? item.answerPl : item.answerEn}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct Support Card */}
              <div className="rounded-3xl bg-[#EFF7F2] border border-[#CDE4D7] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-nomad-green">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {isPl ? 'Wsparcie w Warszawie' : 'Warsaw Support'}
                  </div>
                  <h3 className="font-display text-xl font-bold text-ink-primary">
                    {isPl ? 'Masz inne pytanie dotyczące odbioru lub ogłoszenia?' : 'Still have a question about a pickup or listing?'}
                  </h3>
                  <p className="text-sm text-ink-secondary">
                    {isPl
                      ? 'Napisz bezpośrednio do zespołu Nomady w Warszawie lub sprawdź szczegóły zwrotów i zgłoszeń 48h.'
                      : 'Write directly to the Nomady Warsaw team or check our Withdrawals & 48h Claims overview.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition"
                  >
                    {isPl ? 'Przejdź do kontaktu' : 'Contact Team'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#C6E3D3] text-xs font-bold text-nomad-greenDark hover:bg-nomad-greenSoft transition"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {contactEmail}
                  </a>
                </div>
              </div>
            </>
          )}
        </div>

        {/* SEQUENTIAL TAB FOOTER STEPPER ("SEKME SEKME" NAVIGATION) */}
        <div className="rounded-2xl bg-white border border-surface-border p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {prevTab ? (
            <button
              type="button"
              onClick={() => handleSelectTab(prevTab.id, true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F6FAF7] hover:bg-nomad-greenSoft text-xs font-bold text-nomad-greenDark transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>
                {isPl ? 'Poprzednia:' : 'Previous:'} {isPl ? prevTab.labelPl : prevTab.labelEn}
              </span>
            </button>
          ) : (
            <div />
          )}

          <div className="text-center text-xs font-medium text-ink-muted">
            {isPl
              ? `Przeglądasz sekcję ${activeTabIdx + 1} z ${HOW_IT_WORKS_TABS.length}`
              : `Viewing section ${activeTabIdx + 1} of ${HOW_IT_WORKS_TABS.length}`}
          </div>

          {nextTab ? (
            <button
              type="button"
              onClick={() => handleSelectTab(nextTab.id, true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-nomad-green hover:bg-nomad-greenDark text-xs font-bold text-white transition"
            >
              <span>
                {isPl ? 'Następna:' : 'Next:'} {isPl ? nextTab.labelPl : nextTab.labelEn}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <Link
              to="/marketplace"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-nomad-green hover:bg-nomad-greenDark text-xs font-bold text-white transition"
            >
              <span>{isPl ? 'Przejdź do Rynku' : 'Go to Marketplace'}</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          )}
        </div>

        {/* BOTTOM GREEN CTA STRIP */}
        <section className="rounded-3xl bg-gradient-to-r from-[#124531] to-[#1F6B4E] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9FE0BE]">
              <Search className="w-3.5 h-3.5" />
              Nomady Warsaw
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold">
              {isPl
                ? 'Gotowy na urządzenie mieszkania lub sprzedaż w 60 sekund?'
                : 'Ready to furnish your flat or pass gear on in 60 seconds?'}
            </h3>
            <p className="text-xs sm:text-sm text-white/80">
              {isPl
                ? 'Sprawdź aktywne oferty w 18 dzielnicach Warszawy — z ochroną Escrow i bardzo niską prowizją.'
                : 'Explore verified listings across all 18 Warsaw districts — with Escrow protection and very low fees.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#12422F] hover:bg-[#EAF4EF] text-xs font-bold transition"
            >
              {isPl ? 'Przeglądaj oferty' : 'Explore Marketplace'}
            </Link>
            <Link
              to="/sell"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition"
            >
              {isPl ? 'Wystaw za darmo' : 'List Free'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
