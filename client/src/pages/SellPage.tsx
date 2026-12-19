import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Bike,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
  Gift,
  Lamp,
  Laptop,
  MapPin,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  TrainFront,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../lib/uploadValidation';
import { formatMoney, translateCategory, translateCondition } from '../i18n/translations';
import { CustomSelect } from '../components/ui/CustomSelect';
import { WarsawMap } from '../components/WarsawMap';
import type { Listing } from '../types';

const CATEGORY_CARDS = [
  { id: 'Study & Office', icon: Laptop },
  { id: 'Furniture', icon: Armchair },
  { id: 'Electronics', icon: Zap },
  { id: 'Kitchen & Dining', icon: Coffee },
  { id: 'Mobility', icon: Bike },
  { id: 'Bedroom & Sleep', icon: Lamp },
  { id: 'Décor & Small Items', icon: Gift },
] as const;

const CONDITION_CARDS = [
  {
    id: 'Like New',
    en: 'Barely used, looks and works like brand new.',
    pl: 'Prawie nieużywany, wygląda i działa jak nowy.',
  },
  {
    id: 'Excellent',
    en: 'Very clean with zero or barely visible marks.',
    pl: 'Bardzo zadbany, bez śladów lub z minimalnymi śladami.',
  },
  {
    id: 'Very Good',
    en: 'Normal light wear, 100% functional and tidy.',
    pl: 'Lekkie ślady normalnego użycia, w pełni sprawny.',
  },
  {
    id: 'Good',
    en: 'Visible cosmetic wear — clearly disclosed below.',
    pl: 'Widoczne ślady używania — rzetelnie opisane poniżej.',
  },
  {
    id: 'Fair',
    en: 'Well-used budget item with minor flaws noted.',
    pl: 'Wyraźnie używany w niskiej cenie, z opisanymi wadami.',
  },
] as const;

const QUICK_BRANDS = ['IKEA', 'Apple', 'LG', 'Dell', 'Decathlon', 'Bosch', 'Xiaomi'];

const CUR_YEAR = new Date().getFullYear();
const PURCHASE_YEARS = [
  ...Array.from({ length: 8 }, (_, i) => String(CUR_YEAR - i)),
  `${CUR_YEAR - 8} or earlier`,
  'Unknown',
];

const QUICK_DETAIL_CHIPS = [
  { en: 'Original box included', pl: 'Oryginalne pudełko w zestawie' },
  { en: 'Smoke-free & pet-free home', pl: 'Z domu bez dymu i zwierząt' },
  { en: 'Easy to disassemble for pickup', pl: 'Łatwy demontaż do transportu' },
  { en: 'Receipt / invoice available', pl: 'Dostępny paragon / faktura' },
];

export const SellPage: React.FC = () => {
  const { user, refreshMe, lang, currency, siteSettings, paymentConfig, districts, hubs, openAuthThen, openVerifiedThen, setVerifyModalOpen, notify, t } = useApp();
  const [connectingPayout, setConnectingPayout] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = Number(searchParams.get('edit')) || null;
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  const [ownerId, setOwnerId] = useState<number | null>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [showPolishFields, setShowPolishFields] = useState(false);

  const [mode, setMode] = useState<'buy' | 'rent' | 'both'>('both');
  const [sellerType, setSellerType] = useState<'private' | 'business'>('private');
  const [gpsrConfirmed, setGpsrConfirmed] = useState(Boolean(editId));
  const [titleEn, setTitleEn] = useState('');
  const [titlePl, setTitlePl] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descPl, setDescPl] = useState('');
  const [category, setCategory] = useState('Study & Office');
  const [condition, setCondition] = useState('Excellent');
  const [brand, setBrand] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [purchaseYear, setPurchaseYear] = useState('');
  const [defectsNote, setDefectsNote] = useState('');
  const [noDefects, setNoDefects] = useState(true);

  const [pricePln, setPricePln] = useState(editId ? '0' : '');
  const [retailPln, setRetailPln] = useState('');
  const [rentDailyPln, setRentDailyPln] = useState('');
  const [depositPln, setDepositPln] = useState('');
  const [existingTags, setExistingTags] = useState<string[]>([]);
  const [instantBook, setInstantBook] = useState(true);

  const [district, setDistrict] = useState('Mokotów');
  const [hub, setHub] = useState(hubs[0]?.name || '');
  const [fitsInMetro, setFitsInMetro] = useState(true);
  const [coords, setCoords] = useState<[number, number]>([52.2035, 21.0124]);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  const eurRate = siteSettings?.eur_rate || 4.3;

  useEffect(() => {
    if (hubs.length && !hub) {
      setHub(hubs[0].name);
    }
  }, [hubs, hub]);

  useEffect(() => {
    if (!editId) return;
    setLoadingEdit(true);
    api<{ listing: Listing }>(`/api/listings/${editId}`)
      .then((res) => {
        const l = res.listing;
        setOwnerId(l.seller_id);
        setMode(l.mode);
        setSellerType(l.seller_type === 'business' ? 'business' : 'private');
        setGpsrConfirmed(true);
        setTitleEn(l.title_en || '');
        setTitlePl(l.title_pl || '');
        setDescEn(l.description_en || '');
        setDescPl(l.description_pl || '');
        if ((l.title_pl && l.title_pl !== l.title_en) || (l.description_pl && l.description_pl !== l.description_en)) {
          setShowPolishFields(true);
        }
        setCategory(l.category || 'Study & Office');
        setCondition(l.condition || 'Excellent');
        setBrand(l.brand || '');
        setDimensions(l.dimensions || '');
        setPurchaseYear(l.purchase_year || '');
        if (l.defects_note) {
          setNoDefects(false);
          setDefectsNote(l.defects_note);
        }
        setPricePln(String(l.price_pln ?? 0));
        setRetailPln(String(l.retail_price_pln ?? 0));
        setRentDailyPln(String(l.rent_daily_pln || 15));
        setDepositPln(String(l.deposit_pln || 0));
        setInstantBook(l.instant_book !== false);
        setDistrict(l.district || 'Mokotów');
        setHub(l.handover_hub || hubs[0]?.name || '');
        setFitsInMetro(Boolean(l.fits_in_metro));
        setCoords([l.lat || 52.2035, l.lng || 21.0124]);
        setImages(Array.isArray(l.images) ? l.images : []);
        setExistingTags(Array.isArray(l.tags) ? l.tags.filter((t) => t !== 'Fits in Metro') : []);
      })
      .catch((err) => notify((err as Error).message, 'err'))
      .finally(() => setLoadingEdit(false));
  }, [editId]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (images.length >= 8) {
      notify(lang === 'pl' ? 'Maksymalnie 8 zdjęć na ogłoszenie.' : 'Maximum 8 photos per listing.', 'err');
      return;
    }
    const { valid, error } = validatePhotoFiles(files, lang);
    if (error) notify(error, 'err');
    if (!valid.length) return;

    openAuthThen(async () => {
      setUploading(true);
      try {
        const fd = new FormData();
        valid.slice(0, 8 - images.length).forEach((f) => fd.append('files', f));
        const res = await api<{ urls: string[] }>('/api/upload', { method: 'POST', body: fd });
        setImages((prev) => [...prev, ...(res.urls || [])].slice(0, 8));
        notify(lang === 'pl' ? 'Zdjęcia wgrane!' : 'Photos uploaded!');
      } catch (err) {
        notify((err as Error).message, 'err');
      } finally {
        setUploading(false);
      }
    });
  };

  const makeCover = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      return [picked, ...copy];
    });
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const appendChipToDesc = (chipText: string) => {
    if (lang === 'pl') {
      setShowPolishFields(true);
      setDescPl((prev) => {
        if (prev.toLowerCase().includes(chipText.toLowerCase())) return prev;
        return prev.trim() ? `${prev.trim()}\n• ${chipText}` : `• ${chipText}`;
      });
      return;
    }
    setDescEn((prev) => {
      if (prev.toLowerCase().includes(chipText.toLowerCase())) return prev;
      return prev.trim() ? `${prev.trim()}\n• ${chipText}` : `• ${chipText}`;
    });
  };

  const handleDistrictChange = (dName: string) => {
    setDistrict(dName);
    const found = districts.find((d) => d.name === dName);
    if (found) setCoords([found.lat, found.lng]);
  };

  const numPrice = Math.max(0, Number(pricePln) || 0);
  const numRetail = Math.max(0, Number(retailPln) || 0);
  const numDaily = Math.max(0, Number(rentDailyPln) || 0);
  const numDeposit = Math.max(0, Number(depositPln) || 0);
  const savingsPct = numRetail > numPrice && numPrice > 0 ? Math.round((1 - numPrice / numRetail) * 100) : 0;
  const estWeekly = Math.round(numDaily * 5);
  const estMonthly = Math.round(numDaily * 14);

  const qualityChecks = useMemo(() => {
    const hasPhotos = images.length >= 3;
    const hasText = titleEn.trim().length >= 4 && descEn.trim().length >= 15;
    const hasSpecs = Boolean(brand.trim() || dimensions.trim() || purchaseYear);
    const hasPricing =
      (mode !== 'buy' || numPrice >= 1) && (mode !== 'rent' || numDaily >= 1) && (mode !== 'both' || (numPrice >= 1 && numDaily >= 1));
    const hasSafety = Boolean(district && hub && gpsrConfirmed);
    const score =
      (images.length > 0 ? (hasPhotos ? 25 : 12) : 0) +
      (hasText ? 25 : titleEn.trim() ? 10 : 0) +
      (hasSpecs ? 20 : 8) +
      (hasPricing ? 15 : 0) +
      (hasSafety ? 15 : 5);
    return { hasPhotos, hasText, hasSpecs, hasPricing, hasSafety, score: Math.min(100, score) };
  }, [images.length, titleEn, descEn, brand, dimensions, purchaseYear, mode, numPrice, numDaily, district, hub, gpsrConfirmed]);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) {
      notify(lang === 'pl' ? 'Poczekaj aż zdjęcia się prześlą.' : 'Please wait for photos to finish uploading.', 'info');
      return;
    }
    if (images.length < 3) {
      setStep(1);
      notify(
        lang === 'pl'
          ? 'Zgodnie z Regulaminem dodaj minimum 3 wyraźne zdjęcia przedmiotu w Kroku 1.'
          : 'Per Terms Section VII, please upload at least 3 clear photos of your item in Step 1.',
        'err'
      );
      return;
    }
    if (!titleEn.trim() || !descEn.trim()) {
      setStep(2);
      notify(lang === 'pl' ? 'Uzupełnij tytuł oraz opis przedmiotu.' : 'Please add a title and description in Step 2.', 'err');
      return;
    }
    if ((mode === 'buy' || mode === 'both') && (!Number(pricePln) || Number(pricePln) < 1)) {
      setStep(3);
      notify(lang === 'pl' ? 'Podaj cenę sprzedaży (min. 1 PLN).' : 'Sale price must be at least 1 PLN.', 'err');
      return;
    }
    if ((mode === 'rent' || mode === 'both') && (!Number(rentDailyPln) || Number(rentDailyPln) < 1)) {
      setStep(3);
      notify(lang === 'pl' ? 'Podaj stawkę dzienną wynajmu (min. 1 PLN).' : 'Daily rental rate must be at least 1 PLN.', 'err');
      return;
    }
    if (!gpsrConfirmed) {
      setStep(4);
      notify(
        lang === 'pl'
          ? 'Potwierdź bezpieczeństwo produktu zgodnie z rozporządzeniem GPSR.'
          : 'Please confirm product safety compliance under EU GPSR.',
        'err'
      );
      return;
    }

    openVerifiedThen(
      async () => {
        setSubmitting(true);
        try {
          const payload = {
            mode,
            seller_type: sellerType,
            title_en: titleEn,
            title_pl: titlePl || titleEn,
            description_en: descEn,
            description_pl: descPl || descEn,
            category,
            condition,
            brand: brand.trim(),
            dimensions: dimensions.trim(),
            purchase_year: purchaseYear,
            defects_note: noDefects ? '' : defectsNote.trim(),
            price_pln: mode === 'rent' ? 0 : Number(pricePln) || 0,
            retail_price_pln: Number(retailPln) || 0,
            rent_daily_pln: mode === 'rent' || mode === 'both' ? Number(rentDailyPln) || 0 : 0,
            deposit_pln: mode === 'rent' || mode === 'both' ? Number(depositPln) || 0 : 0,
            instant_book: instantBook,
            district,
            handover_hub: hub,
            lat: coords[0],
            lng: coords[1],
            fits_in_metro: fitsInMetro,
            images,
            tags: [...new Set([...existingTags, ...(fitsInMetro ? ['Fits in Metro'] : [])])].slice(0, 10),
          };
          const res = editId
            ? await api<{ listing: Listing }>(`/api/listings/${editId}`, {
                method: 'PATCH',
                body: JSON.stringify(payload),
              })
            : await api<{ listing: Listing }>('/api/listings', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
          notify(
            editId
              ? lang === 'pl' ? 'Ogłoszenie zaktualizowane!' : 'Listing updated!'
              : lang === 'pl' ? 'Ogłoszenie opublikowane!' : 'Listing published in Warsaw!'
          );
          navigate(`/listing/${res.listing.id}`);
        } catch (err) {
          notify((err as Error).message, 'err');
        } finally {
          setSubmitting(false);
        }
      },
        lang === 'pl'
          ? 'Aby publikować i sprzedawać przedmioty, zweryfikuj adres e-mail oraz telefon SMS.'
          : 'Email and SMS verification are required to list and sell items on Nomady Warsaw.'
    );
  };

  const stepLabels = [
    { id: 1 as const, en: 'Mode & Photos', pl: 'Tryb i zdjęcia' },
    { id: 2 as const, en: 'Item & Condition', pl: 'Opis i stan' },
    { id: 3 as const, en: 'Pricing & Status', pl: 'Cena i status' },
    { id: 4 as const, en: 'Pickup & Publish', pl: 'Publikacja' },
  ];

  const isBulkyCategory = ['Furniture', 'Bedroom & Sleep', 'Mobility', 'Study & Office'].includes(category);

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 space-y-5 sm:space-y-6">
        {/* Studio Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-nomad-green">
              <Sparkles className="w-3.5 h-3.5" /> {lang === 'pl' ? 'STUDIO WARSZAWA' : 'WARSAW STUDIO'}
            </span>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight mt-1">
              {editId ? (lang === 'pl' ? 'Edytuj ogłoszenie' : 'Edit Listing') : t.nav.sellRent}
            </h1>
            <p className="text-xs sm:text-sm text-ink-secondary mt-1">
              {lang === 'pl'
                ? 'Przejrzyste wystawianie ofert w Warszawie — dokładne zdjęcia bez metadanych GPS i podgląd na żywo.'
                : 'Guided second-hand & rental studio for Warsaw — transparent specs, EXIF stripping & live preview.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <div className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full bg-white border border-surface-border text-xs font-bold shadow-sm">
              <span className="text-ink-muted">{lang === 'pl' ? 'Jakość:' : 'Score:'}</span>
              <span className={qualityChecks.score >= 80 ? 'text-nomad-green' : 'text-nomad-amber'}>
                {qualityChecks.score}%
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobilePreviewOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-surface-border text-xs font-bold text-ink-primary shadow-sm"
            >
              {mobilePreviewOpen
                ? lang === 'pl' ? 'Ukryj podgląd' : 'Hide Preview'
                : lang === 'pl' ? 'Podgląd karty' : 'Live Preview'}
            </button>
          </div>
        </div>

        {/* Auth / Verification Gate Banners */}
        {!user && (
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                {lang === 'pl' ? 'Wymagane zweryfikowane konto' : 'Verified Member Account Required'}
              </div>
              <p className="text-xs text-amber-900/90">
                {lang === 'pl'
                  ? 'Zaloguj się i potwierdź e-mail lub SMS, aby wgrać zdjęcia i opublikować ofertę w Warszawie.'
                  : 'Sign in and confirm your email or mobile SMS code to upload photos and publish in Warsaw.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuthThen()}
              className="px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shrink-0 self-start sm:self-auto shadow-sm transition"
            >
              {t.nav.signIn}
            </button>
          </div>
        )}

        {user && !user.verified && user.role !== 'admin' && (
          <div className="p-4 sm:p-5 rounded-3xl bg-[#FBF8F1] border border-[#E5D7C3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-nomad-amber shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                  {lang === 'pl' ? 'Odblokuj sprzedaż i zakupy (E-mail + SMS)' : 'Verify Email & SMS to Publish'}
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {lang === 'pl'
                    ? 'Tylko użytkownicy z potwierdzonym e-mailem i numerem telefonu (SMS) mogą publikować ogłoszenia i kupować.'
                    : 'Both email and mobile SMS verification are required to publish listings, sell, buy or rent items.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setVerifyModalOpen(
                  true,
                  lang === 'pl'
                    ? 'Zweryfikuj e-mail oraz telefon SMS, aby opublikować ofertę.'
                    : 'Confirm both Email and SMS codes to publish listings and sell on Nomady.',
                  user.email_verified && !user.phone_verified ? 'sms' : 'email'
                )
              }
              className="px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shrink-0 shadow-sm self-start sm:self-auto transition"
            >
              {lang === 'pl' ? 'Zweryfikuj teraz →' : 'Verify Email & SMS →'}
            </button>
          </div>
        )}

        {editId && user && ownerId && ownerId !== user.id && user.role !== 'admin' && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
            {lang === 'pl' ? 'Możesz edytować wyłącznie własne ogłoszenia.' : 'You can only edit your own listings.'}
          </div>
        )}

        {/* Clickable 4-Step Progress Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {stepLabels.map((s) => {
            const active = step === s.id;
            const passed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`p-2.5 sm:p-3 rounded-2xl border text-left transition flex items-center gap-2 sm:gap-2.5 ${
                  active
                    ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green ring-1 ring-nomad-green/20 shadow-sm'
                    : passed
                      ? 'bg-white border-nomad-emerald/40 text-ink-primary hover:border-nomad-emerald'
                      : 'bg-white border-surface-border text-ink-secondary hover:border-nomad-green/40'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-nomad-green text-white shadow-sm'
                      : passed
                        ? 'bg-nomad-emerald/15 text-nomad-emerald'
                        : 'bg-surface-muted text-ink-secondary'
                  }`}
                >
                  {passed ? <Check className="w-3.5 h-3.5" /> : s.id}
                </span>
                <span className="text-xs font-bold truncate">{lang === 'pl' ? s.pl : s.en}</span>
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left Column: Guided Stepper Form */}
          <form onSubmit={handlePublish} className="lg:col-span-8 p-4 sm:p-8 rounded-3xl bg-white border border-surface-border shadow-airbnb space-y-6 sm:space-y-7">
            {/* STEP 1: Transaction Mode & Real Photo Studio */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-extrabold">
                    {lang === 'pl' ? '1. Jak chcesz udostępnić przedmiot?' : '1. How would you like to list it?'}
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    {lang === 'pl'
                      ? 'Wybierz sprzedaż, elastyczny wynajem albo obie opcje jednocześnie.'
                      : 'Choose outright sale, flexible Warsaw rental, or both options together.'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    {[
                      {
                        id: 'buy' as const,
                        icon: ShoppingBag,
                        titleEn: 'Sell Outright',
                        titlePl: 'Sprzedaż',
                        descEn: 'Set your price and sell directly in Warsaw',
                        descPl: 'Ustal cenę i sprzedaj bezpośrednio w Warszawie',
                      },
                      {
                        id: 'rent' as const,
                        icon: Calendar,
                        titleEn: 'Rent Flexibly',
                        titlePl: 'Wynajem czasowy',
                        descEn: 'Earn daily/weekly while staying',
                        descPl: 'Zarabiaj dziennie lub tygodniowo',
                      },
                      {
                        id: 'both' as const,
                        icon: Repeat,
                        titleEn: 'Sell or Rent',
                        titlePl: 'Sprzedaż lub wynajem',
                        descEn: 'Double demand: buyers + renters',
                        descPl: 'Podwójna widoczność dla oferty',
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const sel = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMode(opt.id)}
                          className={`p-4 rounded-2xl border text-left transition flex items-start gap-3 ${
                            sel
                              ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green ring-1 ring-nomad-green/20 shadow-sm'
                              : 'bg-surface-bg border-surface-border hover:border-nomad-green/40 hover:bg-white'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              sel ? 'bg-nomad-green text-white shadow-sm' : 'bg-white text-ink-primary border border-surface-border'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-display font-bold text-sm">
                              {lang === 'pl' ? opt.titlePl : opt.titleEn}
                            </div>
                            <div className={`text-[11px] mt-0.5 ${sel ? 'text-nomad-greenDark/80' : 'text-ink-muted'}`}>
                              {lang === 'pl' ? opt.descPl : opt.descEn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Photo Uploader */}
                <div className="space-y-3 pt-4 border-t border-surface-border">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
                        <Camera className="w-4 h-4 text-nomad-green" />
                        {lang === 'pl' ? 'Zdjęcia przedmiotu (wymagane min. 3)' : 'Real Photos Studio (min. 3 required)'}
                      </h3>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {lang === 'pl'
                          ? 'Zgodnie z Rozdziałem VII Regulaminu dodaj wyraźne, nieedytowane zdjęcia faktycznego przedmiotu (bez katalogowych).'
                          : 'Per Section VII of Terms: upload clear, unedited photos of the actual item (no catalog/stock photos).'}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                        images.length >= 3
                          ? 'bg-nomad-emerald/15 text-nomad-emerald'
                          : 'bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      {images.length}/8 {images.length >= 3 ? (lang === 'pl' ? '· Świetnie!' : '· Great!') : ''}
                    </span>
                  </div>

                  {/* Visual Shot Checklist */}
                  <div className="flex flex-wrap gap-1.5 sm:grid sm:grid-cols-3 sm:gap-2 text-[11px]">
                    {[
                      { num: '1', en: 'Bright Cover', pl: 'Jasna okładka', ok: images.length >= 1 },
                      { num: '2', en: 'Side / Back Angle', pl: 'Bok i szczegóły', ok: images.length >= 2 },
                      { num: '3', en: 'Label or Any Flaw', pl: 'Metka lub wada', ok: images.length >= 3 },
                    ].map((slot) => (
                      <div
                        key={slot.num}
                        className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border flex items-center gap-1.5 sm:gap-2 font-semibold ${
                          slot.ok
                            ? 'bg-nomad-emerald/10 border-nomad-emerald/30 text-nomad-emerald'
                            : 'bg-surface-bg border-surface-border text-ink-muted'
                        }`}
                      >
                        <span className="font-mono font-extrabold">{slot.ok ? '✓' : slot.num}</span>
                        <span className="whitespace-nowrap sm:truncate">{lang === 'pl' ? slot.pl : slot.en}</span>
                      </div>
                    ))}
                  </div>

                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleUploadFiles(e.dataTransfer.files);
                    }}
                    className={`flex flex-col items-center justify-center p-7 rounded-2xl border-2 border-dashed cursor-pointer transition ${
                      dragActive
                        ? 'border-nomad-green bg-nomad-green/5'
                        : 'border-surface-border hover:border-nomad-green bg-surface-bg'
                    }`}
                  >
                    <Upload className="w-7 h-7 text-nomad-green mb-1.5" />
                    <span className="text-xs sm:text-sm font-bold text-ink-primary">
                      {uploading
                        ? lang === 'pl' ? 'Przesyłanie i sprawdzanie bezpieczeństwa...' : 'Uploading & safety scanning...'
                        : lang === 'pl'
                          ? 'Przeciągnij zdjęcia tutaj lub kliknij (JPG, PNG, WebP · maks. 10 MB)'
                          : 'Drag & drop photos here or click (JPG, PNG, WebP · max 10 MB)'}
                    </span>
                    <span className="text-[11px] text-ink-muted mt-1 text-center">
                      {lang === 'pl'
                        ? 'Tylko statyczne zdjęcia (bez wideo) · Automatycznie usuwamy dane EXIF/GPS i skanujemy NSFW.'
                        : 'Photos only (no videos) · GPS/EXIF location tags are stripped & images are scanned for safety.'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept={PHOTO_ACCEPT_ATTR}
                      onChange={(e) => {
                        handleUploadFiles(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  {images.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      {images.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-surface-border bg-surface-muted group"
                        >
                          <img src={url} alt={`Item photo ${idx + 1}`} className="w-full h-full object-cover" />
                          {idx === 0 && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-ink-primary/90 text-white text-[10px] font-extrabold uppercase tracking-wider">
                              {lang === 'pl' ? 'Okładka' : 'Cover'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Remove photo"
                            className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center transition"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1">
                            <div className="flex gap-1">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => movePhoto(idx, -1)}
                                  aria-label="Move left"
                                  className="w-6 h-6 rounded-full bg-white/90 text-ink-primary flex items-center justify-center shadow-sm hover:bg-white"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {idx < images.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => movePhoto(idx, 1)}
                                  aria-label="Move right"
                                  className="w-6 h-6 rounded-full bg-white/90 text-ink-primary flex items-center justify-center shadow-sm hover:bg-white"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => makeCover(idx)}
                                className="px-2 py-0.5 rounded-full bg-white/95 text-[10px] font-bold text-ink-primary shadow-sm flex items-center gap-0.5 hover:bg-nomad-amber/30"
                              >
                                <Star className="w-2.5 h-2.5 fill-nomad-amber text-nomad-amber" />
                                {lang === 'pl' ? 'Główne' : 'Cover'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: Category Cards, Details, Second-Hand Specs & Condition */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-extrabold">
                    {lang === 'pl' ? '2. Kategoria, marka i stan' : '2. Category, 2nd-hand specs & condition'}
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    {lang === 'pl'
                      ? 'Dokładne parametry ułatwiają filtrowanie i zwiększają zaufanie kupujących.'
                      : 'Complete specs boost search visibility and buyer trust in Warsaw.'}
                  </p>
                </div>

                {/* Tactile Category Cards */}
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary block">
                    {lang === 'pl' ? 'Kategoria' : 'Category'}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CATEGORY_CARDS.map((c) => {
                      const Icon = c.icon;
                      const sel = category === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCategory(c.id)}
                          className={`p-3 rounded-2xl border text-left transition flex flex-col gap-1.5 ${
                            sel
                              ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green ring-1 ring-nomad-green/20 shadow-sm'
                              : 'bg-surface-bg border-surface-border hover:border-nomad-green/40 hover:bg-white text-ink-primary'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${sel ? 'text-nomad-green' : 'text-ink-secondary'}`} />
                          <span className="text-xs font-bold leading-tight">{translateCategory(c.id, lang)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Title + Collapsible Polish Translation */}
                <div className="space-y-3">
                  <div className="block space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-ink-secondary">
                      <span>{lang === 'pl' ? 'Tytuł oferty (angielski · główny) *' : 'Listing Title (English) *'}</span>
                      <span className="font-mono text-[11px] text-ink-muted">{titleEn.length}/160</span>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      placeholder="e.g. IKEA Bekant Oak Standing Desk 140cm"
                      className="w-full px-4 py-3 rounded-xl border border-surface-border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-nomad-green/35"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPolishFields((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-nomad-green hover:underline"
                  >
                    {showPolishFields ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {lang === 'pl'
                      ? 'Wersja polska tytułu i opisu (opcjonalnie)'
                      : 'Add optional Polish title & description (recommended in Warsaw)'}
                  </button>

                  {showPolishFields && (
                    <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink-secondary">
                          {lang === 'pl' ? 'Tytuł po polsku' : 'Title (Polish · optional)'}
                        </span>
                        <input
                          type="text"
                          maxLength={160}
                          value={titlePl}
                          onChange={(e) => setTitlePl(e.target.value)}
                          placeholder="np. Biurko dębowe IKEA Bekant 140cm"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-white text-sm"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-ink-secondary">
                          {lang === 'pl' ? 'Opis po polsku' : 'Description (Polish · optional)'}
                        </span>
                        <textarea
                          rows={2}
                          maxLength={3000}
                          value={descPl}
                          onChange={(e) => setDescPl(e.target.value)}
                          placeholder="Stan, wymiary, szczegóły odbioru..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-white text-sm"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Section VII.1 Second-Hand Specs */}
                <div className="p-4 sm:p-5 rounded-2xl bg-surface-bg border border-surface-border space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-secondary">
                    {lang === 'pl' ? 'Specyfikacja rzeczy używanej (Rozdz. VII)' : 'Second-Hand Details (Section VII)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="flex flex-col justify-between h-full gap-1.5">
                      <span className="text-xs font-bold text-ink-secondary leading-tight block">
                        {lang === 'pl' ? 'Marka (jeśli znana)' : 'Brand (if known)'}
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        placeholder={lang === 'pl' ? 'np. IKEA, Apple, LG' : 'e.g. IKEA, Apple, LG'}
                        className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border bg-white text-sm"
                      />
                    </div>

                    <div className="flex flex-col justify-between h-full gap-1.5">
                      <span className="text-xs font-bold text-ink-secondary leading-tight block">
                        {lang === 'pl' ? 'Przybliżony rok zakupu' : 'Approx. Purchase Year'}
                      </span>
                      <CustomSelect
                        value={purchaseYear}
                        onChange={setPurchaseYear}
                        searchable={false}
                        placeholder={lang === 'pl' ? 'Wybierz rok...' : 'Select year...'}
                        triggerClassName="w-full h-[42px] px-3.5 rounded-xl border border-surface-border bg-white text-sm font-medium"
                        options={PURCHASE_YEARS.map((y) => ({
                          value: y,
                          label:
                            lang === 'pl' && y === '2019 or earlier'
                              ? '2019 lub starszy'
                              : lang === 'pl' && y === 'Unknown'
                                ? 'Nieznany'
                                : y,
                        }))}
                      />
                    </div>

                    <div className="flex flex-col justify-between h-full gap-1.5">
                      <span className="text-xs font-bold text-ink-secondary leading-tight block">
                        {lang === 'pl'
                          ? `Wymiary ${isBulkyCategory ? '(zalecane)' : '(opcj.)'}`
                          : `Dimensions ${isBulkyCategory ? '(recommended)' : '(opt.)'}`}
                      </span>
                      <input
                        type="text"
                        maxLength={100}
                        value={dimensions}
                        onChange={(e) => setDimensions(e.target.value)}
                        placeholder="e.g. 140 × 70 × 75 cm"
                        className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border bg-white text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_BRANDS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBrand(b)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          brand === b
                            ? 'bg-nomad-green text-white border-nomad-green shadow-sm'
                            : 'bg-white border-surface-border text-ink-secondary hover:border-nomad-green/50 hover:text-nomad-greenDark'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Condition Cards */}
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary block">
                    {t.market.condition}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {CONDITION_CARDS.map((c) => {
                      const sel = condition === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCondition(c.id)}
                          className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                            sel
                              ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green ring-1 ring-nomad-green/20 shadow-sm'
                              : 'bg-surface-bg border-surface-border hover:border-nomad-green/40 hover:bg-white'
                          }`}
                        >
                          <div className="text-xs font-extrabold">{translateCondition(c.id, lang)}</div>
                          <div className={`text-[10.5px] leading-snug mt-1 ${sel ? 'text-nomad-greenDark/80' : 'text-ink-muted'}`}>
                            {lang === 'pl' ? c.pl : c.en}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Description + Quick Detail Chips + Known Defects */}
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-ink-secondary">
                      {lang === 'pl' ? 'Szczegółowy opis (angielski) *' : 'Detailed Description (English) *'}
                    </span>
                    <textarea
                      required
                      rows={4}
                      maxLength={3000}
                      value={descEn}
                      onChange={(e) => setDescEn(e.target.value)}
                      placeholder={
                        lang === 'pl'
                          ? 'Opisz stan, jak długo był używany, co jest w zestawie...'
                          : 'Describe real condition, accessories included, and why you are passing it on...'
                      }
                      className="w-full px-4 py-3 rounded-2xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green/35"
                    />
                  </label>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_DETAIL_CHIPS.map((chip) => {
                      const txt = lang === 'pl' ? chip.pl : chip.en;
                      return (
                        <button
                          key={chip.en}
                          type="button"
                          onClick={() => appendChipToDesc(txt)}
                          className="px-3 py-1 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-[11px] font-semibold text-ink-secondary"
                        >
                          + {txt}
                        </button>
                      );
                    })}
                  </div>

                  {/* Known Defects Disclosure */}
                  <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-amber-950">
                        {lang === 'pl' ? 'Ujawnienie znanych wad lub uszkodzeń (Rozdz. VII)' : 'Disclose Known Defects or Wear (Section VII)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNoDefects((v) => !v);
                          if (!noDefects) setDefectsNote('');
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                          noDefects
                            ? 'bg-nomad-emerald text-white border-nomad-emerald'
                            : 'bg-white text-ink-secondary border-surface-border'
                        }`}
                      >
                        {noDefects
                          ? lang === 'pl' ? '✓ Brak znanych wad — 100% sprawny' : '✓ No known defects — works 100%'
                          : lang === 'pl' ? 'Wpisuję usterki poniżej' : 'Describing flaws below'}
                      </button>
                    </div>
                    {!noDefects && (
                      <input
                        type="text"
                        maxLength={500}
                        value={defectsNote}
                        onChange={(e) => setDefectsNote(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'np. Mała ryska na prawym rogu blatu, brak śrubki zapasowej'
                            : 'e.g. Tiny 1cm scratch on right corner, fully functional'
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-amber-200 bg-white text-xs"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: Pricing, Earnings & Seller Legal Status */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-extrabold">
                    {lang === 'pl' ? '3. Cena i status sprzedawcy' : '3. Pricing & Seller Status'}
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    {lang === 'pl'
                      ? 'Ustal przejrzystą cenę w PLN i wybierz status sprzedawcy.'
                      : 'Set a clear price in PLN and select your seller status.'}
                  </p>
                </div>

                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                      {(mode === 'buy' || mode === 'both') && (
                        <label className="flex flex-col justify-between gap-2 p-4 rounded-2xl bg-surface-bg border border-surface-border h-full">
                          <span className="text-xs font-bold text-ink-secondary leading-tight block">
                            {lang === 'pl' ? 'Cena sprzedaży (PLN) *' : 'Sale Price (PLN) *'}
                          </span>
                          <div className="flex items-baseline gap-2">
                            <input
                              type="number"
                              min={1}
                              required
                              placeholder="390"
                              value={pricePln}
                              onChange={(e) => setPricePln(e.target.value)}
                              className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-surface-border font-display text-xl font-extrabold"
                            />
                            <span className="text-sm font-bold text-ink-muted shrink-0">zł</span>
                          </div>
                        </label>
                      )}

                      <label className="flex flex-col justify-between gap-2 p-4 rounded-2xl bg-surface-bg border border-surface-border h-full">
                        <span className="text-xs font-bold text-ink-secondary leading-tight flex flex-wrap items-center justify-between gap-1.5">
                          <span>{lang === 'pl' ? 'Cena katalogowa nowego (PLN)' : 'Est. Retail New (PLN)'}</span>
                          {savingsPct > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-nomad-green/15 text-nomad-green text-[10px] font-extrabold whitespace-nowrap">
                              {savingsPct}% {t.market.saveVsRetail}
                            </span>
                          )}
                        </span>
                        <div className="flex items-baseline gap-2">
                          <input
                            type="number"
                            min={0}
                            placeholder="890"
                            value={retailPln}
                            onChange={(e) => setRetailPln(e.target.value)}
                            className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-surface-border font-display text-xl font-bold"
                          />
                          <span className="text-sm font-bold text-ink-muted shrink-0">zł</span>
                        </div>
                      </label>
                    </div>

                    {/* Rental Rates & Instant Book */}
                    {(mode === 'rent' || mode === 'both') && (
                      <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                          <label className="flex flex-col justify-between h-full gap-1.5">
                            <span className="text-xs font-bold text-ink-secondary leading-tight block">
                              {lang === 'pl' ? 'Stawka dzienna (PLN) *' : 'Daily Rent Rate (PLN) *'}
                            </span>
                            <input
                              type="number"
                              min={1}
                              placeholder="18"
                              value={rentDailyPln}
                              onChange={(e) => setRentDailyPln(e.target.value)}
                              className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border text-sm font-bold bg-white"
                            />
                          </label>
                          <label className="flex flex-col justify-between h-full gap-1.5">
                            <span className="text-xs font-bold text-ink-secondary leading-tight block">
                              {lang === 'pl' ? 'Zwrotna kaucja (PLN)' : 'Refundable Security Deposit (PLN)'}
                            </span>
                            <input
                              type="number"
                              min={0}
                              placeholder="150"
                              value={depositPln}
                              onChange={(e) => setDepositPln(e.target.value)}
                              className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border text-sm font-bold bg-white"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs items-stretch">
                          <div className="p-3 rounded-xl bg-white border border-amber-200/70 flex flex-col justify-between">
                            <div className="text-[10px] font-bold uppercase text-ink-muted leading-tight">
                              {lang === 'pl' ? 'Tygodniowo (~28% taniej)' : 'Weekly Bundle (~28% off)'}
                            </div>
                            <div className="font-display font-extrabold text-sm mt-1">
                              {formatMoney(estWeekly, currency, eurRate)} {t.market.perWeek}
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-white border border-amber-200/70 flex flex-col justify-between">
                            <div className="text-[10px] font-bold uppercase text-ink-muted leading-tight">
                              {lang === 'pl' ? 'Miesięcznie (~53% taniej)' : 'Monthly Nomad Rate (~53% off)'}
                            </div>
                            <div className="font-display font-extrabold text-sm mt-1">
                              {formatMoney(estMonthly, currency, eurRate)} {t.market.perMonth}
                            </div>
                          </div>
                        </div>

                        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-amber-200/70 cursor-pointer">
                          <div>
                            <div className="text-xs font-bold text-ink-primary">{t.market.instantBook}</div>
                            <div className="text-[11px] text-ink-muted">
                              {lang === 'pl'
                                ? 'Najemcy mogą rezerwować wolne terminy natychmiast.'
                                : 'Let verified renters book available dates right away.'}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={instantBook}
                            onChange={(e) => setInstantBook(e.target.checked)}
                            className="w-4 h-4 accent-nomad-green shrink-0"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                {/* Seller Legal Status Cards (EU Omnibus / Section VI) */}
                <div className="space-y-2.5 pt-4 border-t border-surface-border">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary block">
                    {lang === 'pl' ? 'Status sprzedającego (Rozdział VI / Omnibus)' : 'Seller Legal Status (Section VI / Omnibus)'}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        id: 'private' as const,
                        en: 'Private Individual (C2C)',
                        pl: 'Osoba prywatna (C2C)',
                        subEn: 'Selling personal used items.',
                        subPl: 'Sprzedaż własnych używanych rzeczy.',
                      },
                      {
                        id: 'business' as const,
                        en: 'Trader / Business (B2C)',
                        pl: 'Przedsiębiorca / Firma (B2C)',
                        subEn: '14d consumer withdrawal & 2y conformity apply.',
                        subPl: 'Obowiązuje 14 dni zwrotu i 2 lata rękojmi.',
                      },
                    ].map((st) => {
                      const sel = sellerType === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSellerType(st.id)}
                          className={`p-3.5 rounded-2xl border text-left transition ${
                            sel
                              ? 'bg-nomad-greenSoft text-nomad-greenDark border-nomad-green ring-1 ring-nomad-green/20 shadow-sm'
                              : 'bg-surface-bg border-surface-border text-ink-secondary hover:border-nomad-green/40 hover:bg-white'
                          }`}
                        >
                          <div className="text-xs font-extrabold">{lang === 'pl' ? st.pl : st.en}</div>
                          <div className={`text-[11px] mt-0.5 ${sel ? 'text-nomad-greenDark/80' : 'text-ink-muted'}`}>
                            {lang === 'pl' ? st.subPl : st.subEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Seller Payout Account (Escrow Release) */}
                {user && (
                  <div className="p-4 rounded-2xl border border-surface-border bg-nomad-greenSoft/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold text-ink-primary flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-nomad-green shrink-0" />
                        {user.stripe_payouts_enabled
                          ? lang === 'pl' ? 'Konto wypłat Escrow połączone' : 'Escrow Payout Account Connected'
                          : lang === 'pl' ? 'Odbieraj wypłaty Escrow na swoje konto' : 'Connect Payout Account for Escrow Releases'}
                      </div>
                      <p className="text-[11px] text-ink-secondary leading-relaxed">
                        {user.stripe_payouts_enabled
                          ? lang === 'pl'
                            ? `Po potwierdzeniu odbioru przez kupującego środki z depozytu trafią automatycznie na Twoje konto${user.payout_iban_last4 ? ` (•••• ${user.payout_iban_last4})` : ''}.`
                            : `When a buyer confirms receipt, escrow funds automatically transfer to your connected account${user.payout_iban_last4 ? ` (•••• ${user.payout_iban_last4})` : ''}.`
                          : lang === 'pl'
                            ? 'Kupujący płacą na konto Nomady, a wypłata trafia do Ciebie po potwierdzeniu odbioru. Możesz podłączyć konto już teraz.'
                            : 'Buyers pay into Nomady Escrow and funds transfer to you once receipt is confirmed. Connect now or anytime in Nomad Passport.'}
                      </p>
                    </div>
                    {!user.stripe_payouts_enabled && (
                      <button
                        type="button"
                        disabled={connectingPayout}
                        onClick={() =>
                          openVerifiedThen(async () => {
                            setConnectingPayout(true);
                            try {
                              const res = await api<{ mode: string; url?: string }>('/api/payments/connect/onboard', {
                                method: 'POST',
                                body: JSON.stringify({
                                  origin: typeof window !== 'undefined' ? window.location.origin : undefined,
                                }),
                              });
                              if (res.mode === 'stripe' && res.url) {
                                window.location.href = res.url;
                                return;
                              }
                              await refreshMe();
                              notify(
                                lang === 'pl'
                                  ? `Konto wypłat połączone (${paymentConfig.stripeMode === 'demo' ? 'tryb demo' : 'aktywne'})!`
                                  : 'Payout account connected!'
                              );
                            } catch (err) {
                              notify((err as Error).message, 'err');
                            } finally {
                              setConnectingPayout(false);
                            }
                          })
                        }
                        className="px-4 py-2 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shrink-0 self-start sm:self-auto transition disabled:opacity-50"
                      >
                        {connectingPayout
                          ? '...'
                          : lang === 'pl'
                            ? 'Połącz konto wypłat'
                            : 'Connect Payout Account'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* STEP 4: Warsaw Pickup, Map Privacy, Safety & Publish */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-extrabold">
                    {lang === 'pl' ? '4. Miejsce odbioru w Warszawie i bezpieczeństwo' : '4. Warsaw Handover & Safety Check'}
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    {lang === 'pl'
                      ? 'Publiczne punkty przy uczelniach i metrze ułatwiają bezpieczny odbiór osobisty.'
                      : 'Choose your Warsaw district and a convenient campus or Metro handover hub.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-ink-secondary block">
                      {lang === 'pl' ? 'Dzielnica Warszawy' : 'Warsaw District'}
                    </span>
                    <CustomSelect
                      value={district}
                      onChange={handleDistrictChange}
                      searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                      minMenuWidth={260}
                      triggerClassName="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm font-medium bg-white"
                      options={districts.map((d) => ({
                        value: d.name,
                        label: d.name,
                        description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
                      }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-ink-secondary block">
                      {lang === 'pl' ? 'Polecany punkt przekazania' : 'Recommended Handover Hub'}
                    </span>
                    <CustomSelect
                      value={hub}
                      onChange={setHub}
                      searchable={false}
                      minMenuWidth={300}
                      triggerClassName="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm font-medium bg-white"
                      options={hubs.map((h) => ({
                        value: h.name,
                        label: lang === 'pl' ? h.name_pl : h.name,
                        description: `${h.address} · ${h.transit}`,
                      }))}
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-surface-bg border border-surface-border cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-nomad-emerald/15 text-nomad-emerald flex items-center justify-center shrink-0">
                      <TrainFront className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-ink-primary">{t.market.fitsMetro}</div>
                      <div className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? 'Łatwy odbiór metrem M1/M2 bez konieczności zamawiania busa.'
                          : 'Buyer can carry it easily via Warsaw Metro M1/M2.'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={fitsInMetro}
                    onChange={(e) => setFitsInMetro(e.target.checked)}
                    className="w-4 h-4 accent-nomad-green shrink-0"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-ink-secondary flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-nomad-green" />{' '}
                    {lang === 'pl'
                      ? 'Kliknij na mapę Warszawy, aby wskazać przybliżoną lokalizację (~450 m prywatności):'
                      : 'Click on Warsaw Map to pin approximate zone (~450m privacy):'}
                  </div>
                  <div className="h-[240px] rounded-2xl overflow-hidden border border-surface-border">
                    <WarsawMap
                      center={coords}
                      zoom={13}
                      pickedCoords={coords}
                      onPickCoords={(lat, lng) => setCoords([lat, lng])}
                    />
                  </div>
                </div>

                {category === 'Electronics' && (
                  <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-950 leading-relaxed">
                    <strong>{lang === 'pl' ? 'Przypomnienie (Rozdz. XVII ust. 2):' : 'Electronics Privacy Reminder (Section XVII.2):'}</strong>{' '}
                    {lang === 'pl'
                      ? 'Przed przekazaniem urządzenia zdolnego do przechowywania danych usuń dane osobowe i odłącz powiązane konta.'
                      : 'Before handing over any device capable of storing data, reset it and unlink personal accounts.'}
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-4 rounded-2xl bg-surface-bg border border-surface-border text-xs text-ink-secondary font-medium cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    required
                    checked={gpsrConfirmed}
                    onChange={(e) => setGpsrConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                  />
                  <span>
                    {lang === 'pl'
                      ? 'Oświadczam zgodnie z rozporządzeniem GPSR (UE 2023/988) oraz Załącznikiem A Regulaminu, że przedmiot jest bezpieczny, dopuszczony do obrotu w Polsce i UE oraz nie jest produktem wycofanym ani zakazanym. *'
                      : 'I confirm under EU GPSR (2023/988) and Annex A of Terms that this item is safe, lawful in Poland & the EU, and not prohibited or recalled. *'}
                  </span>
                </label>
              </div>
            )}

            {/* Step Navigation & Publish Bar */}
            <div className="pt-5 border-t border-surface-border flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 px-5 py-3 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-xs font-bold transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {lang === 'pl' ? 'Wstecz' : 'Back'}
                </button>
              ) : (
                <div className="hidden sm:block" />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 px-6 py-3 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold transition shadow-sm"
                >
                  {lang === 'pl' ? 'Dalej' : 'Continue'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting || uploading || loadingEdit || Boolean(editId && user && ownerId && ownerId !== user.id && user.role !== 'admin')}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? '...'
                    : editId
                      ? lang === 'pl' ? 'Zapisz zmiany' : 'Save Listing Changes'
                      : t.nav.startListing}
                </button>
              )}
            </div>
          </form>

          {/* Right Column: Sticky Live Preview Card & Completeness Meter */}
          <aside className={`${mobilePreviewOpen ? 'block order-first lg:order-none' : 'hidden lg:block'} lg:col-span-4 space-y-5 lg:sticky lg:top-24`}>
            {/* Live Preview Card */}
            <div className="p-5 rounded-3xl bg-white border border-surface-border shadow-airbnb space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold uppercase tracking-wider text-ink-muted">
                  {lang === 'pl' ? 'Podgląd karty na żywo' : 'Live Card Preview'}
                </span>
              </div>

              <div className="rounded-2xl overflow-hidden border border-surface-border bg-white">
                <div className="relative aspect-[4/3] bg-surface-muted overflow-hidden flex items-center justify-center">
                  {images[0] ? (
                    <img
                      src={images[0]}
                      alt="Listing preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-ink-muted p-4 space-y-1.5">
                      <Camera className="w-7 h-7 mx-auto opacity-50" />
                      <div className="text-[11px] font-semibold">
                        {lang === 'pl' ? 'Dodaj zdjęcie w Kroku 1' : 'Add photo in Step 1'}
                      </div>
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-white/95 text-[10px] font-extrabold text-ink-primary shadow-sm">
                    {mode === 'buy' ? t.market.buyBadge : mode === 'rent' ? t.market.rentBadge : t.market.bothBadge}
                  </span>
                  {savingsPct > 0 && (
                    <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full bg-ink-primary/90 text-white text-[10px] font-bold">
                      -{savingsPct}% {t.market.saveVsRetail}
                    </span>
                  )}
                </div>
                <div className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-ink-muted font-semibold">
                    <span>{district} · {translateCondition(condition, lang)}</span>
                    <span>{sellerType === 'business' ? 'B2C' : 'C2C'}</span>
                  </div>
                  <div className="font-display font-bold text-sm text-ink-primary line-clamp-1">
                    {titleEn.trim() || (lang === 'pl' ? 'Twój tytuł oferty pojawi się tutaj...' : 'Your listing title appears here...')}
                  </div>
                  {(brand || purchaseYear) && (
                    <div className="text-[11px] text-ink-muted truncate">
                      {[brand, purchaseYear].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <div className="pt-1 flex items-baseline justify-between">
                    <span className="font-display font-extrabold text-base text-ink-primary">
                      {mode === 'rent' ? `${formatMoney(numDaily, currency, eurRate)}${t.market.perDay}` : formatMoney(numPrice, currency, eurRate)}
                    </span>
                    {mode === 'both' && (
                      <span className="text-[11px] font-bold text-nomad-green">
                        {lang === 'pl' ? 'lub wynajem' : 'or rent'} {formatMoney(numDaily, currency, eurRate)}
                        {t.market.perDay}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Listing Score & Checklist */}
            <div className="p-5 rounded-3xl bg-white border border-surface-border shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm">
                  {lang === 'pl' ? 'Kompletność ogłoszenia' : 'Listing Quality Score'}
                </span>
                <span className={`font-mono text-xs font-extrabold ${qualityChecks.score >= 80 ? 'text-nomad-green' : 'text-nomad-amber'}`}>{qualityChecks.score}%</span>
              </div>
              <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
                <div
                  style={{ width: `${qualityChecks.score}%` }}
                  className={`h-full transition-all duration-300 ${
                    qualityChecks.score >= 80 ? 'bg-nomad-green' : 'bg-nomad-amber'
                  }`}
                />
              </div>
              <ul className="space-y-1.5 text-xs">
                {[
                  { ok: qualityChecks.hasPhotos, en: '3+ daylight item photos', pl: 'Min. 3 zdjęcia w świetle dziennym', target: 1 as const },
                  { ok: qualityChecks.hasText, en: 'Clear title & honest description', pl: 'Czytelny tytuł i opis', target: 2 as const },
                  { ok: qualityChecks.hasSpecs, en: 'Brand, dimensions or year', pl: 'Marka, wymiary lub rok zakupu', target: 2 as const },
                  { ok: qualityChecks.hasPricing, en: 'Transparent PLN pricing', pl: 'Przejrzysta cena w PLN', target: 3 as const },
                  { ok: qualityChecks.hasSafety, en: 'Warsaw district, hub & GPSR', pl: 'Dzielnica, punkt odbioru i GPSR', target: 4 as const },
                ].map((c) => (
                  <li key={c.en}>
                    <button
                      type="button"
                      onClick={() => setStep(c.target)}
                      className="w-full flex items-center gap-2 text-left py-1 hover:text-ink-primary transition"
                    >
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 ${c.ok ? 'text-nomad-emerald' : 'text-ink-muted/40'}`}
                      />
                      <span className={c.ok ? 'text-ink-primary font-semibold' : 'text-ink-muted'}>
                        {lang === 'pl' ? c.pl : c.en}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
