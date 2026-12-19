import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  ShieldCheck,
  ShoppingCart,
  Star,
  ThumbsUp,
  TrainFront,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { formatMoney, pickLang, translateCategory, translateCondition, translateTag } from '../i18n/translations';
import { UserAvatar } from '../components/UserAvatar';
import { WarsawMap } from '../components/WarsawMap';
import { CustomSelect } from '../components/ui/CustomSelect';
import { RentalRangePicker } from '../components/ui/CustomDatePicker';
import type { HandoverHub, Listing, Review } from '../types';

function formatReviewsCount(count: number, lang: 'en' | 'pl'): string {
  if (lang === 'pl') {
    if (count === 1) return '1 opinia';
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${count} opinie`;
    return `${count} opinii`;
  }
  return count === 1 ? '1 review' : `${count} reviews`;
}

function offsetDateIso(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export const ListingDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, lang, currency, siteSettings, wishlistIds, toggleWishlist, addToCart, openAuthThen, notify, t } = useApp();

  const [listing, setListing] = useState<Listing | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [bookedRanges, setBookedRanges] = useState<Array<{ rent_start: string; rent_end: string }>>([]);
  const [breakdown, setBreakdown] = useState({ accuracy: 5, communication: 5, handover: 5, value: 5 });
  const [hubs, setHubs] = useState<HandoverHub[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTxMode, setSelectedTxMode] = useState<'buy' | 'rent'>('buy');
  const todayIso = offsetDateIso(0);
  const [rentStart, setRentStart] = useState(() => offsetDateIso(1));
  const [rentEnd, setRentEnd] = useState(() => offsetDateIso(8));
  const [activePhotoIdx, setActivePhotoIdx] = useState<number | null>(null);
  const [mobileSlideIdx, setMobileSlideIdx] = useState(0);
  const [feePopover, setFeePopover] = useState(false);

  // DSA Art. 16 Notice-and-Action Modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState('Misleading description');

  usePageMeta(
    listing ? `${pickLang(listing.title_en, listing.title_pl, lang)} (${listing.district}) — Nomady` : null,
    listing ? pickLang(listing.description_en, listing.description_pl, lang).slice(0, 155) : null
  );
  const [reportDetails, setReportDetails] = useState('');
  const [reportName, setReportName] = useState('');
  const [reportEmail, setReportEmail] = useState('');
  const [reportGoodFaith, setReportGoodFaith] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Review form
  const [revRating, setRevRating] = useState(5);
  const [revAccuracy, setRevAccuracy] = useState(5);
  const [revComm, setRevComm] = useState(5);
  const [revHandover, setRevHandover] = useState(5);
  const [revValue, setRevValue] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await api<{
        listing: Listing;
        reviews: Review[];
        can_review?: boolean;
        bookedRanges: Array<{ rent_start: string; rent_end: string }>;
        breakdown: { accuracy: number; communication: number; handover: number; value: number };
        hubs: HandoverHub[];
      }>(`/api/listings/${id}`);
      setListing(res.listing);
      setReviews(res.reviews || []);
      setCanReview(Boolean(res.can_review));
      setBookedRanges(res.bookedRanges || []);
      setBreakdown(res.breakdown);
      setHubs(res.hubs || []);
      if (res.listing.mode === 'rent') setSelectedTxMode('rent');
      else setSelectedTxMode('buy');
    } catch {
      setListing(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id, user?.id]);

  useEffect(() => {
    if (!loading && listing && window.location.hash === '#reviews') {
      document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loading, listing]);

  const imageCount = listing?.images?.length ? listing.images.length : 1;
  useEffect(() => {
    if (activePhotoIdx === null && !reportOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePhotoIdx(null);
        setReportOpen(false);
      } else if (activePhotoIdx !== null && imageCount > 1) {
        if (e.key === 'ArrowRight') {
          setActivePhotoIdx((i) => (i === null ? 0 : (i + 1) % imageCount));
        } else if (e.key === 'ArrowLeft') {
          setActivePhotoIdx((i) => (i === null ? 0 : (i - 1 + imageCount) % imageCount));
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activePhotoIdx, reportOpen, imageCount]);

  if (loading) {
    return (
      <div className="pt-24 max-w-6xl mx-auto px-4 pb-20 animate-pulse space-y-6">
        <div className="h-8 w-1/2 bg-surface-muted rounded-xl" />
        <div className="h-[420px] bg-surface-muted rounded-3xl" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="pt-28 max-w-3xl mx-auto px-4 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">
          {lang === 'pl' ? 'Nie znaleziono ogłoszenia' : 'Listing not found'}
        </h1>
        <Link to="/marketplace" className="inline-block px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold">
          {t.detail.backToMarket}
        </Link>
      </div>
    );
  }

  const eurRate = siteSettings?.eur_rate || 4.3;
  const title = pickLang(listing.title_en, listing.title_pl, lang);
  const desc = pickLang(listing.description_en, listing.description_pl, lang);
  const images = listing.images?.length ? listing.images : ['/media/products/prod_01.jpg'];
  const saved = wishlistIds.includes(listing.id);

  // Rental calculation
  const days = Math.max(1, Math.ceil((new Date(rentEnd).getTime() - new Date(rentStart).getTime()) / 86400000) || 1);
  const pastRentDate = selectedTxMode === 'rent' && Boolean(rentStart) && rentStart < todayIso;
  const invalidRentDates =
    selectedTxMode === 'rent' && (!rentStart || !rentEnd || new Date(rentEnd) <= new Date(rentStart) || pastRentDate);
  const rentConflict =
    selectedTxMode === 'rent' &&
    !invalidRentDates &&
    bookedRanges.some((b) => new Date(rentStart) < new Date(b.rent_end) && new Date(b.rent_start) < new Date(rentEnd));
  const isOwner = user?.id === listing.seller_id;
  const isUnavailable = listing.status !== 'active';
  const daily = Math.max(1, listing.rent_daily_pln || Math.max(12, Math.round(listing.price_pln * 0.04)));
  const rawWeekly = listing.rent_weekly_pln || Math.round(daily * 5);
  const rawMonthly = listing.rent_monthly_pln || Math.round(daily * 14);
  const effWeekly = Math.min(rawWeekly, daily * 7);
  const effMonthly = Math.min(rawMonthly, effWeekly * 4 + daily * 2);
  const rentPricePln = (() => {
    const costUpTo30 = (d: number) => {
      if (d <= 0) return 0;
      if (d >= 28) return effMonthly;
      const wCost = Math.floor(d / 7) * effWeekly + Math.min(effWeekly, (d % 7) * daily);
      return Math.min(effMonthly, wCost);
    };
    return Math.floor(days / 30) * effMonthly + costUpTo30(days % 30);
  })();

  const commissionPct = Number(siteSettings?.commission_rate ?? 3) / 100;
  const subtotalPln = selectedTxMode === 'rent' ? rentPricePln : listing.price_pln;
  const depositPln = selectedTxMode === 'rent' ? listing.deposit_pln : 0;
  const platformFeePln = Math.round(subtotalPln * commissionPct * 100) / 100;
  const totalPln = subtotalPln + depositPln + platformFeePln;

  const handleReserve = (checkoutNow: boolean) => {
    if (isOwner) {
      notify(lang === 'pl' ? 'To jest Twoje własne ogłoszenie.' : 'This is your own listing.', 'info');
      return;
    }
    if (isUnavailable) {
      notify(lang === 'pl' ? 'Ta oferta nie jest już dostępna.' : 'This listing is no longer available.', 'err');
      return;
    }
    if (pastRentDate) {
      notify(lang === 'pl' ? 'Data rozpoczęcia wynajmu nie może być z przeszłości.' : 'Rental start date cannot be in the past.', 'err');
      return;
    }
    if (invalidRentDates) {
      notify(lang === 'pl' ? 'Wybierz poprawne daty wynajmu.' : 'Return date must be after start date.', 'err');
      return;
    }
    if (rentConflict) {
      notify(lang === 'pl' ? 'Wybrane daty są już zajęte.' : 'Selected dates overlap an existing booking.', 'err');
      return;
    }
    const item = {
      listing,
      order_type: selectedTxMode,
      rent_start: selectedTxMode === 'rent' ? rentStart : undefined,
      rent_end: selectedTxMode === 'rent' ? rentEnd : undefined,
      unit_price_pln: subtotalPln,
      deposit_pln: depositPln,
    };
    addToCart(item, checkoutNow);
  };

  const handleMessageSeller = () => {
    openAuthThen(async (loggedInUser) => {
      if (loggedInUser.id === listing.seller_id) {
        notify(lang === 'pl' ? 'To jest Twoje własne ogłoszenie.' : 'This is your own listing.', 'info');
        return;
      }
      try {
        const res = await api<{ conversation: { id: number } }>('/api/messages/conversations', {
          method: 'POST',
          body: JSON.stringify({
            peer_id: listing.seller_id,
            listing_id: listing.id,
            initial_message:
              lang === 'pl'
                ? `Cześć! Czy "${title}" jest nadal dostępne w dzielnicy ${listing.district}?`
                : `Hi! Is "${title}" still available in ${listing.district}?`,
          }),
        });
        navigate(`/messages?c=${res.conversation.id}`);
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handleVoteHelpful = (reviewId: number) => {
    openAuthThen(async () => {
      try {
        const res = await api<{ voted: boolean; count: number }>('/api/votes', {
          method: 'POST',
          body: JSON.stringify({ target_type: 'review', target_id: reviewId }),
        });
        setReviews((prev) =>
          prev.map((r) => (r.id === reviewId ? { ...r, voted: res.voted, helpful_count: res.count } : r))
        );
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    openAuthThen(async () => {
      setSubmittingRev(true);
      try {
        const res = await api<{ review: Review }>('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            target_type: 'listing',
            target_id: listing.id,
            rating: revRating,
            accuracy_rating: revAccuracy,
            communication_rating: revComm,
            handover_rating: revHandover,
            value_rating: revValue,
            comment: revComment,
          }),
        });
        setReviews((prev) => [res.review, ...prev]);
        setRevComment('');
        notify(lang === 'pl' ? 'Opinia dodana!' : 'Review published!');
        loadDetail();
      } catch (err) {
        notify((err as Error).message, 'err');
      } finally {
        setSubmittingRev(false);
      }
    });
  };

  const handleReport = () => {
    setReportName(user?.name || '');
    setReportEmail(user?.email || '');
    setReportGoodFaith(false);
    setReportOpen(true);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportGoodFaith) {
      notify(
        lang === 'pl' ? 'Potwierdź oświadczenie dobrej wiary (art. 16 DSA).' : 'Please confirm the good-faith statement (Art. 16 DSA).',
        'err'
      );
      return;
    }
    setSubmittingReport(true);
    try {
      const res = await api<{ confirmation_id: string }>('/api/reports/dsa', {
        method: 'POST',
        body: JSON.stringify({
          target_type: 'listing',
          target_id: listing.id,
          target_url: window.location.href,
          category: reportCategory,
          reason: reportDetails.trim() || `${reportCategory} on listing #${listing.id}`,
          reporter_name: reportName.trim(),
          reporter_email: reportEmail.trim(),
          good_faith: true,
        }),
      });
      setReportOpen(false);
      setReportDetails('');
      setReportGoodFaith(false);
      notify(
        lang === 'pl'
          ? `Zgłoszenie DSA zarejestrowane (${res.confirmation_id})`
          : `DSA Art. 16 notice logged (${res.confirmation_id})`,
        'info'
      );
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="pt-[70px] sm:pt-20 pb-36 lg:pb-24 bg-surface-bg text-ink-primary mobile-bottom-pad">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary hover:text-ink-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.detail.backToMarket}
          </Link>

          <button
            type="button"
            onClick={() => toggleWishlist(listing.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-surface-border text-xs font-bold hover:shadow-sm"
          >
            <Heart className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-500' : ''}`} />
            {saved ? (lang === 'pl' ? 'Zapisano' : 'Saved') : lang === 'pl' ? 'Zapisz' : 'Save'}
          </button>
        </div>

        {/* Title & Key Signals */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-cinema-bg text-white">{listing.district}</span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-surface-border">{translateCategory(listing.category, lang)}</span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-surface-border">{translateCondition(listing.condition, lang)}</span>
            {listing.fits_in_metro && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-nomad-emerald/15 text-nomad-emerald">
                <TrainFront className="w-3.5 h-3.5" /> {t.market.fitsMetro}
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
        </div>

        {/* Mobile Swipeable Photo Carousel (< md) */}
        <div className="md:hidden relative rounded-2xl overflow-hidden bg-surface-muted">
          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                setMobileSlideIdx(Math.min(images.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
              }
            }}
            className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
          >
            {images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActivePhotoIdx(idx)}
                className="w-full shrink-0 snap-center aspect-[4/3] block"
              >
                <img
                  src={img}
                  alt={`${title} ${idx + 1}`}
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1';
                      e.currentTarget.src = '/media/products/prod_01.jpg';
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
          <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-bold">
            {mobileSlideIdx + 1} / {images.length}
          </span>
        </div>

        {/* Desktop & Tablet Adaptive Photo Gallery (zero duplicate tiles) */}
        {images.length === 1 && (
          <button
            type="button"
            onClick={() => setActivePhotoIdx(0)}
            className="hidden md:block w-full h-[380px] lg:h-[440px] rounded-3xl overflow-hidden bg-surface-muted group"
          >
            <img
              src={images[0]}
              alt={title}
              className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
            />
          </button>
        )}
        {images.length === 2 && (
          <div className="hidden md:grid grid-cols-2 gap-2.5 rounded-3xl overflow-hidden bg-surface-muted">
            {images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActivePhotoIdx(idx)}
                className="h-[360px] lg:h-[400px] overflow-hidden group"
              >
                <img src={img} alt={`${title} ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
              </button>
            ))}
          </div>
        )}
        {images.length === 3 && (
          <div className="hidden md:grid grid-cols-3 gap-2.5 rounded-3xl overflow-hidden bg-surface-muted">
            <button
              type="button"
              onClick={() => setActivePhotoIdx(0)}
              className="col-span-2 row-span-2 h-[390px] overflow-hidden group"
            >
              <img src={images[0]} alt={title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
            </button>
            {images.slice(1, 3).map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActivePhotoIdx(idx + 1)}
                className="h-[190px] overflow-hidden group"
              >
                <img src={img} alt={`${title} ${idx + 2}`} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
              </button>
            ))}
          </div>
        )}
        {images.length === 4 && (
          <div className="hidden md:grid grid-cols-4 grid-rows-2 gap-2.5 h-[400px] rounded-3xl overflow-hidden bg-surface-muted">
            <button
              type="button"
              onClick={() => setActivePhotoIdx(0)}
              className="col-span-2 row-span-2 overflow-hidden group"
            >
              <img src={images[0]} alt={title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
            </button>
            <button
              type="button"
              onClick={() => setActivePhotoIdx(1)}
              className="col-span-2 overflow-hidden group"
            >
              <img src={images[1]} alt={`${title} 2`} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
            </button>
            {images.slice(2, 4).map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActivePhotoIdx(idx + 2)}
                className="overflow-hidden group"
              >
                <img src={img} alt={`${title} ${idx + 3}`} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
              </button>
            ))}
          </div>
        )}
        {images.length >= 5 && (
          <div className="hidden md:grid grid-cols-4 gap-2.5 rounded-3xl overflow-hidden bg-surface-muted">
            <button
              type="button"
              onClick={() => setActivePhotoIdx(0)}
              className="col-span-2 row-span-2 h-[400px] overflow-hidden group"
            >
              <img src={images[0]} alt={title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
            </button>
            {images.slice(1, 5).map((img, idx) => {
              const slotIdx = idx + 1;
              const extraCount = images.length - 5;
              return (
                <button
                  key={`${img}-${slotIdx}`}
                  type="button"
                  onClick={() => setActivePhotoIdx(slotIdx)}
                  className="relative h-[195px] overflow-hidden group"
                >
                  <img src={img} alt={`${title} ${slotIdx + 1}`} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
                  {idx === 3 && extraCount > 0 && (
                    <span className="absolute inset-0 bg-black/50 text-white font-display font-bold text-lg flex items-center justify-center">
                      +{extraCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile Quick Price & Mode Summary (< md only, prevents duplicate tablet summary card) */}
        <div className="md:hidden p-4 rounded-2xl bg-white border border-surface-border shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-display text-2xl font-extrabold text-ink-primary">
                {formatMoney(totalPln, currency, eurRate)}
              </div>
              <div className="text-[11px] text-ink-muted">
                {selectedTxMode === 'rent'
                  ? `${days} ${lang === 'pl' ? 'dni (z kaucją)' : 'days (incl. deposit)'}`
                  : lang === 'pl'
                    ? 'Odbiór w Warszawie'
                    : 'Safe Warsaw handover'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => document.getElementById('booking-card')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3.5 py-2 rounded-full bg-surface-bg border border-surface-border text-xs font-bold text-ink-primary shrink-0"
            >
              {selectedTxMode === 'rent'
                ? lang === 'pl' ? 'Zmień daty' : 'Pick Dates'
                : lang === 'pl' ? 'Szczegóły ceny' : 'Price Details'}
            </button>
          </div>
          {listing.mode === 'both' && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-surface-muted gap-1">
              <button
                type="button"
                onClick={() => setSelectedTxMode('buy')}
                className={`px-2 py-2 rounded-lg text-xs font-bold transition flex flex-wrap items-center justify-center gap-x-1 leading-tight text-center ${
                  selectedTxMode === 'buy' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                }`}
              >
                <span>{t.detail.buyOption}</span>
                <span className="whitespace-nowrap">· {formatMoney(listing.price_pln, currency, eurRate)}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTxMode('rent')}
                className={`px-2 py-2 rounded-lg text-xs font-bold transition flex flex-wrap items-center justify-center gap-x-1 leading-tight text-center ${
                  selectedTxMode === 'rent' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                }`}
              >
                <span>{t.detail.rentOption}</span>
                <span className="whitespace-nowrap">· {formatMoney(daily, currency, eurRate)}{t.market.perDay}</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Sub-anchor Nav */}
        <div className="sticky top-14 sm:top-16 z-20 bg-surface-bg/95 backdrop-blur-md border-b border-surface-border py-2.5 flex items-center gap-6 text-xs font-bold overflow-x-auto no-scrollbar">
          <a href="#details" className="hover:text-nomad-green whitespace-nowrap">{t.detail.details}</a>
          <a href="#reviews" className="hover:text-nomad-green whitespace-nowrap">{t.detail.reviews} ({reviews.length})</a>
          <a href="#location" className="hover:text-nomad-green whitespace-nowrap">{t.detail.location}</a>
        </div>

        {/* Main 2-Col Split: Left Info + Right Sticky Transaction Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Column */}
          <div id="details" className="lg:col-span-7 space-y-8">
            {/* Description */}
            <div className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Star className="w-4 h-4 fill-nomad-amber text-nomad-amber" />
                  {reviews.length > 0
                    ? `${Number(listing.rating_avg || 5).toFixed(2)} · ${formatReviewsCount(reviews.length, lang)}`
                    : lang === 'pl' ? 'Nowa oferta · Brak opinii' : 'New · No reviews yet'}
                </span>
                <span className="text-xs font-semibold text-nomad-emerald flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> {t.home.zeroFeeBadge}
                </span>
              </div>
              <p className="text-base text-ink-secondary leading-relaxed">{desc}</p>
              {(listing.brand || listing.purchase_year || listing.dimensions) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  {listing.brand && (
                    <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {lang === 'pl' ? 'Marka' : 'Brand'}
                      </div>
                      <div className="text-sm font-bold text-ink-primary mt-0.5 truncate">{listing.brand}</div>
                    </div>
                  )}
                  {listing.purchase_year && (
                    <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {lang === 'pl' ? 'Rok zakupu' : 'Purchase Year'}
                      </div>
                      <div className="text-sm font-bold text-ink-primary mt-0.5 truncate">{listing.purchase_year}</div>
                    </div>
                  )}
                  {listing.dimensions && (
                    <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {lang === 'pl' ? 'Wymiary' : 'Dimensions'}
                      </div>
                      <div className="text-sm font-bold text-ink-primary mt-0.5 truncate">{listing.dimensions}</div>
                    </div>
                  )}
                </div>
              )}
              {listing.defects_note && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 leading-relaxed">
                  <strong className="block mb-0.5">
                    {lang === 'pl' ? 'Informacja o stanie i ew. wadach (Rozdz. VII):' : 'Disclosed Condition & Defects (Section VII):'}
                  </strong>
                  {listing.defects_note}
                </div>
              )}
              {listing.tags?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {listing.tags.map((tag) => (
                    <span key={tag} className="px-3 py-1 rounded-full bg-surface-bg border border-surface-border text-xs font-semibold">
                      {translateTag(tag, lang)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Airbnb-Style Seller Passport Card */}
            <div className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-6 items-center">
              <Link to={`/u/${listing.seller_id}`} className="sm:col-span-5 p-5 rounded-2xl bg-surface-bg border border-surface-border text-center space-y-2 hover:border-ink-primary transition block">
                <UserAvatar
                  src={listing.seller_avatar}
                  name={listing.seller_name}
                  sizeClass="w-16 h-16 text-lg mx-auto border-2 border-white shadow-sm"
                />
                <div className="font-display font-bold text-lg">{listing.seller_name}</div>
                {listing.seller_verified && (
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-nomad-emerald">
                    <ShieldCheck className="w-3.5 h-3.5" /> {t.detail.verifiedMember}
                  </div>
                )}
                <div className="pt-2 border-t border-surface-border grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="font-extrabold text-sm">
                      {Number(listing.seller_rating_count || 0) > 0
                        ? `${Number(listing.seller_rating_avg).toFixed(2)} ★`
                        : lang === 'pl' ? 'Nowy' : 'New'}
                    </div>
                    <div className="text-ink-muted">{lang === 'pl' ? 'Ocena' : 'Rating'}</div>
                  </div>
                  <div>
                    <div className="font-extrabold text-sm">
                      {Number(listing.seller_response_rate || 0) > 0 ? `${listing.seller_response_rate}%` : '—'}
                    </div>
                    <div className="text-ink-muted">{t.detail.responseRate}</div>
                  </div>
                </div>
              </Link>
              <div className="sm:col-span-7 space-y-3">
                <h3 className="font-display font-bold text-lg">{t.detail.sellerPassport}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{listing.seller_bio || 'Verified Warsaw community member.'}</p>
                <div className="text-xs text-ink-muted font-semibold">
                  {lang === 'pl' ? listing.seller_response_time_pl : listing.seller_response_time_en}
                </div>
                <button
                  type="button"
                  onClick={handleMessageSeller}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold hover:bg-cinema-elevated transition"
                >
                  <MessageSquare className="w-4 h-4" />
                  {t.detail.messageSeller}
                </button>
              </div>
            </div>

            {/* Ratings Breakdown + Reviews */}
            <div id="reviews" className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-display text-3xl font-extrabold flex items-center gap-2">
                    <Star className="w-7 h-7 fill-nomad-amber text-nomad-amber" />
                    {reviews.length > 0
                      ? Number(listing.rating_avg || 5).toFixed(2)
                      : lang === 'pl' ? 'Nowe' : 'New'}
                  </div>
                  <div className="text-xs text-ink-muted font-semibold">
                    {reviews.length > 0
                      ? formatReviewsCount(reviews.length, lang)
                      : lang === 'pl' ? 'Brak opinii — bądź pierwszy po odbiorze' : 'No reviews yet — be first after handover'}
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 flex-1 w-full">
                  {[
                    { label: t.detail.accuracy, val: breakdown.accuracy },
                    { label: t.detail.communication, val: breakdown.communication },
                    { label: t.detail.handover, val: breakdown.handover },
                    { label: t.detail.value, val: breakdown.value },
                  ].map((b) => (
                    <div key={b.label} className="min-w-0 p-3 rounded-xl bg-surface-bg border border-surface-border">
                      <div className="text-[11px] text-ink-muted leading-tight truncate">{b.label}</div>
                      <div className="font-bold text-sm mt-1">{reviews.length > 0 ? b.val.toFixed(1) : '—'}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-[11px] text-ink-secondary">
                  {lang === 'pl'
                    ? 'Zasady opinii (Omnibus): Wszystkie opublikowane opinie wyświetlane są chronologicznie bez płatnego filtrowania. Odznaka „Zweryfikowana transakcja” oznacza kupującego z zarejestrowanym zamówieniem tego przedmiotu w Nomady.'
                    : 'Review verification (EU Omnibus): Published reviews are shown chronologically with no paid filtering. Badges marked “Verified transaction” come from buyers with a completed/confirmed Nomady order for this item.'}
                </div>
                {reviews.map((rv) => (
                  <div key={rv.id} className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar src={rv.author_avatar} name={rv.author_name} sizeClass="w-9 h-9 text-xs" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold">{rv.author_name}</span>
                            {rv.verified_purchase && (
                              <span className="px-2 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[10px] font-bold">
                                {lang === 'pl' ? 'Zweryfikowana transakcja' : 'Verified transaction'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-ink-muted">{rv.author_city || 'Warsaw'}</div>
                        </div>
                      </div>
                      <div className="text-xs font-bold flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-nomad-amber text-nomad-amber" /> {rv.rating}.0
                      </div>
                    </div>
                    <p className="text-sm text-ink-secondary">{rv.comment}</p>
                    <button
                      type="button"
                      onClick={() => handleVoteHelpful(rv.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition ${
                        rv.voted ? 'bg-ink-primary text-white border-ink-primary' : 'bg-white text-ink-secondary border-surface-border'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" /> {t.detail.helpful} ({rv.helpful_count})
                    </button>
                  </div>
                ))}
              </div>

              {/* Write Review Form (EU Omnibus verified transactions only) */}
              {isOwner ? (
                <div className="pt-4 border-t border-surface-border text-xs text-ink-muted">
                  {lang === 'pl'
                    ? 'To jest Twoje ogłoszenie — nie możesz wystawiać opinii o własnym przedmiocie.'
                    : 'This is your own listing — owners cannot review their own items.'}
                </div>
              ) : !canReview ? (
                <div className="pt-4 border-t border-surface-border text-xs text-ink-secondary bg-surface-bg/70 p-3.5 rounded-2xl border">
                  {lang === 'pl'
                    ? 'Zgodnie z dyrektywą UE Omnibus opinie mogą dodawać wyłącznie zweryfikowani kupujący/najemcy z potwierdzonym lub zakończonym zamówieniem tej oferty (jedna opinia na zamówienie).'
                    : 'Under EU Omnibus rules, reviews can only be posted by verified buyers or renters with a confirmed or completed Nomady order for this item (one review per item).'}
                </div>
              ) : (
                <form onSubmit={handleSubmitReview} className="pt-4 border-t border-surface-border space-y-3">
                <h4 className="font-display font-bold text-sm">{t.detail.leaveReview}</h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs items-end">
                  {[
                    { label: lang === 'pl' ? 'Ogólna' : 'Overall', val: revRating, set: setRevRating },
                    { label: t.detail.accuracy, val: revAccuracy, set: setRevAccuracy },
                    { label: t.detail.communication, val: revComm, set: setRevComm },
                    { label: t.detail.handover, val: revHandover, set: setRevHandover },
                    { label: t.detail.value, val: revValue, set: setRevValue },
                  ].map((s) => (
                    <div key={s.label} className="flex flex-col justify-between h-full gap-1.5">
                      <span className="text-[11px] text-ink-muted leading-tight block">{s.label}</span>
                      <CustomSelect
                        value={String(s.val)}
                        onChange={(v) => s.set(Number(v))}
                        searchable={false}
                        minMenuWidth={100}
                        triggerClassName="w-full h-9 px-2.5 rounded-xl border border-surface-border bg-white font-bold text-xs text-ink-primary"
                        options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} ★` }))}
                      />
                    </div>
                  ))}
                </div>
                <textarea
                  required
                  rows={2}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder={lang === 'pl' ? 'Opisz przekazanie i stan przedmiotu...' : 'Share how handover & item quality felt...'}
                  className="w-full px-4 py-2.5 rounded-2xl border border-surface-border text-sm focus:outline-none focus:ring-2 focus:ring-nomad-green"
                />
                <button
                  type="submit"
                  disabled={submittingRev}
                  className="px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold hover:bg-cinema-elevated"
                >
                  {t.detail.submitReview}
                </button>
                </form>
              )}
            </div>

            {/* Location Map */}
            <div id="location" className="p-6 sm:p-8 rounded-3xl bg-white border border-surface-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-lg">{t.detail.location}: {listing.district}</h3>
                  <p className="text-xs text-ink-muted">{t.detail.approxPrivacy}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-bg border border-surface-border text-xs font-bold">
                  <MapPin className="w-3.5 h-3.5 text-nomad-green" /> {listing.handover_hub}
                </span>
              </div>
              <div className="h-[300px] rounded-2xl overflow-hidden border border-surface-border">
                <WarsawMap listings={[listing]} hubs={hubs} center={[listing.lat, listing.lng]} zoom={13} />
              </div>
            </div>
          </div>

          {/* Right Sticky Airbnb Checkout / Rent Card */}
          <div id="booking-card" className="lg:col-span-5 lg:sticky lg:top-[108px] lg:max-h-[calc(100vh-7.25rem)] lg:overflow-y-auto no-scrollbar space-y-2 scroll-mt-24">
            <div className="p-4 sm:p-5 rounded-3xl bg-white border border-surface-border shadow-airbnb space-y-3">
              {/* Mode switcher if 'both' */}
              {listing.mode === 'both' && (
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-surface-muted gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedTxMode('buy')}
                    className={`px-2 py-2 rounded-xl text-xs font-bold transition flex flex-wrap items-center justify-center gap-x-1 leading-tight text-center ${
                      selectedTxMode === 'buy' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                    }`}
                  >
                    <span>{t.detail.buyOption}</span>
                    <span className="whitespace-nowrap">· {formatMoney(listing.price_pln, currency, eurRate)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTxMode('rent')}
                    className={`px-2 py-2 rounded-xl text-xs font-bold transition flex flex-wrap items-center justify-center gap-x-1 leading-tight text-center ${
                      selectedTxMode === 'rent' ? 'bg-white shadow-sm text-ink-primary' : 'text-ink-secondary'
                    }`}
                  >
                    <span>{t.detail.rentOption}</span>
                    <span className="whitespace-nowrap">· {formatMoney(daily, currency, eurRate)}{t.market.perDay}</span>
                  </button>
                </div>
              )}

              <div className="flex items-baseline justify-between">
                <div>
                  <button
                    type="button"
                    onClick={() => setFeePopover((v) => !v)}
                    className="font-display text-2xl sm:text-3xl font-extrabold underline decoration-dotted underline-offset-4"
                  >
                    {formatMoney(totalPln, currency, eurRate)}
                  </button>
                  {selectedTxMode === 'rent' && (
                    <span className="text-xs text-ink-muted ml-2">
                      ({days} {lang === 'pl' ? 'dni z kaucją' : 'days incl. deposit'})
                    </span>
                  )}
                </div>
                {listing.retail_price_pln > listing.price_pln && selectedTxMode === 'buy' && (
                  <span className="text-xs text-ink-muted">
                    {lang === 'pl' ? 'Cena kat. ~' : 'Est. retail ~'}
                    {formatMoney(listing.retail_price_pln, currency, eurRate)}
                  </span>
                )}
              </div>

              {selectedTxMode === 'rent' && (
                <div className="space-y-2">
                  <RentalRangePicker
                    startDate={rentStart}
                    endDate={rentEnd}
                    minDate={todayIso}
                    bookedRanges={bookedRanges}
                    onChange={(s, e) => {
                      setRentStart(s);
                      setRentEnd(e);
                    }}
                    lang={lang}
                  />
                  {bookedRanges.length > 0 && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2">
                      {lang === 'pl' ? 'Zajęte terminy: ' : 'Booked dates: '}
                      {bookedRanges.map((b) => `${b.rent_start} → ${b.rent_end}`).join(', ')}
                    </div>
                  )}
                </div>
              )}

              {/* Transparent Price Breakdown */}
              <div className={`p-3 rounded-2xl bg-surface-bg border border-surface-border space-y-1.5 text-xs ${feePopover ? 'ring-2 ring-nomad-green' : ''}`}>
                <div className="font-bold uppercase tracking-wider text-ink-muted text-[10.5px]">{t.detail.priceBreakdown}</div>
                <div className="flex justify-between">
                  <span>{t.detail.itemTotal}</span>
                  <span className="font-bold">{formatMoney(subtotalPln, currency, eurRate)}</span>
                </div>
                {depositPln > 0 && (
                  <div className="flex justify-between">
                    <span>{t.detail.refundableDeposit}</span>
                    <span className="font-bold">{formatMoney(depositPln, currency, eurRate)}</span>
                  </div>
                )}
                {platformFeePln > 0 && (
                  <div className="flex justify-between">
                    <span>{t.detail.platformFee}</span>
                    <span className="font-bold">{formatMoney(platformFeePln, currency, eurRate)}</span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-surface-border flex justify-between text-sm font-extrabold">
                  <span>{t.detail.totalDue}</span>
                  <span>{formatMoney(totalPln, currency, eurRate)}</span>
                </div>
              </div>

              {/* Action Buttons (always above legal disclosure so CTAs stay visible in viewport) */}
              <div className="space-y-2">
                {isOwner ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="w-full py-3 rounded-2xl bg-surface-muted text-ink-primary font-bold text-sm flex items-center justify-center"
                    >
                      {lang === 'pl' ? 'To Twoje ogłoszenie · Zarządzaj w panelu' : 'Your Listing · Manage in Passport'}
                    </Link>
                    <button
                      type="button"
                      onClick={handleMessageSeller}
                      className="w-full py-2.5 rounded-xl bg-white hover:bg-surface-muted border border-surface-border font-bold text-xs flex items-center justify-center gap-2 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t.detail.messageSeller}
                    </button>
                  </>
                ) : isUnavailable ? (
                  <>
                    <div className="w-full py-3 rounded-2xl bg-surface-muted text-ink-muted font-bold text-sm text-center">
                      {lang === 'pl' ? 'Przedmiot niedostępny / Sprzedany' : 'Sold / Currently Unavailable'}
                    </div>
                    <button
                      type="button"
                      onClick={handleMessageSeller}
                      className="w-full py-2.5 rounded-xl bg-white hover:bg-surface-muted border border-surface-border font-bold text-xs flex items-center justify-center gap-2 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t.detail.messageSeller}
                    </button>
                  </>
                ) : (
                  <>
                    {(invalidRentDates || rentConflict) && (
                      <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                        {pastRentDate
                          ? lang === 'pl' ? 'Data rozpoczęcia wynajmu nie może być z przeszłości.' : 'Rental start date cannot be in the past.'
                          : invalidRentDates
                            ? lang === 'pl' ? 'Data zwrotu musi być późniejsza niż odbioru.' : 'Return date must be after start date.'
                            : lang === 'pl' ? 'Wybrane daty nakładają się z inną rezerwacją.' : 'Selected dates overlap an existing booking.'}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={invalidRentDates || rentConflict}
                      onClick={() => handleReserve(true)}
                      className="w-full py-3 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md flex items-center justify-center gap-2 disabled:opacity-45"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      {t.detail.reserveNow}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={invalidRentDates || rentConflict}
                        onClick={() => handleReserve(false)}
                        className="w-full py-2.5 px-3 rounded-xl bg-surface-bg hover:bg-surface-muted border border-surface-border font-bold text-xs whitespace-nowrap transition disabled:opacity-45"
                      >
                        {t.detail.addToCart}
                      </button>
                      <button
                        type="button"
                        onClick={handleMessageSeller}
                        className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-surface-muted border border-surface-border font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition"
                      >
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{t.detail.messageSeller}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <p className="text-[10.5px] text-center text-ink-muted leading-snug">{t.detail.noChargeYet}</p>

              {/* Poland Omnibus Seller Status Disclosure (C2C vs B2C) */}
              <div className="p-2.5 rounded-xl bg-surface-bg border border-surface-border text-[10.5px] text-ink-secondary leading-snug">
                {listing.seller_type === 'business' ? (
                  lang === 'pl' ? (
                    <>
                      <strong className="text-ink-primary">Sprzedawca będący Przedsiębiorcą (B2C):</strong> Konsumentom przysługuje ustawowe prawo odstąpienia (14/30 dni, z wyjątkami z art. 38) oraz 2-letnia odpowiedzialność za brak zgodności (dla rzeczy używanych min. 1 rok za zgodą stron) z odpowiedzią na reklamację w 14 dni.{' '}
                      <Link to="/refunds" className="underline font-bold hover:text-nomad-green">Zwroty i reklamacje</Link>
                    </>
                  ) : (
                    <>
                      <strong className="text-ink-primary">Seller Acting as a Trader (B2C):</strong> Consumers hold statutory 14/30-day withdrawal rights (unless Art. 38 exception applies) and 2-year conformity liability (min. 1 year if agreed for second-hand goods) with a 14-day complaint response deadline.{' '}
                      <Link to="/refunds" className="underline font-bold hover:text-nomad-green">Withdrawals &amp; Claims</Link>
                    </>
                  )
                ) : lang === 'pl' ? (
                  <>
                    <strong className="text-ink-primary">Sprzedawca prywatny (C2C):</strong> Ustawowe 14-dniowe odstąpienie od umowy na odległość nie ma zastosowania — obowiązują przepisy Kodeksu cywilnego o rękojmi za wady, prawo odmowy przy odbiorze (Rozdz. X pkt 2) oraz zgłoszenia roszczeń w 48h.{' '}
                    <Link to="/refunds" className="underline font-bold hover:text-nomad-green">Zwroty i reklamacje</Link>
                  </>
                ) : (
                  <>
                    <strong className="text-ink-primary">Private Seller (C2C):</strong> Statutory 14-day distance withdrawal does not apply — protected by Polish Civil Code warranty (rękojmia), on-site handover refusal (Section X.2) &amp; 48h Claims Administration.{' '}
                    <Link to="/refunds" className="underline font-bold hover:text-nomad-green">Withdrawals &amp; Claims</Link>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleReport}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-red-600 py-1.5"
            >
              <Flag className="w-3.5 h-3.5" /> {t.detail.reportListing}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Sticky Bottom Action Bar (< lg): cleanly above 71px flush mobile nav (<md), flush bottom:0 on md..lg */}
      <div className="lg:hidden fixed bottom-[calc(71px+env(safe-area-inset-bottom))] md:bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xl border-t border-surface-border px-3.5 sm:px-6 py-2.5 shadow-[0_-6px_24px_rgba(24,22,20,0.08)] flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => document.getElementById('booking-card')?.scrollIntoView({ behavior: 'smooth' })}
          className="text-left min-w-0"
        >
          <div className="font-display text-lg font-extrabold text-ink-primary leading-tight truncate">
            {formatMoney(totalPln, currency, eurRate)}
          </div>
          <div className="text-[11px] font-semibold text-ink-muted truncate">
            {selectedTxMode === 'rent'
              ? `${days} ${lang === 'pl' ? 'dni' : 'days'} · ${lang === 'pl' ? 'Daty ↓' : 'Dates ↓'}`
              : lang === 'pl' ? 'Szczegóły · Odbiór ↓' : 'Details · Handover ↓'}
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleMessageSeller}
            aria-label={t.detail.messageSeller}
            className="w-10 h-10 rounded-full border border-surface-border bg-white text-ink-primary flex items-center justify-center shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          {isOwner ? (
            <Link
              to="/dashboard"
              className="h-10 px-4 rounded-full bg-ink-primary text-white text-xs font-bold inline-flex items-center justify-center whitespace-nowrap"
            >
              {lang === 'pl' ? 'Zarządzaj' : 'Manage'}
            </Link>
          ) : isUnavailable ? (
            <span className="h-10 px-4 rounded-full bg-surface-muted text-ink-muted text-xs font-bold inline-flex items-center justify-center whitespace-nowrap">
              {lang === 'pl' ? 'Niedostępne' : 'Unavailable'}
            </span>
          ) : (
            <button
              type="button"
              disabled={invalidRentDates || rentConflict}
              onClick={() => handleReserve(true)}
              className="h-10 px-5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              {t.detail.reserveNow}
            </button>
          )}
        </div>
      </div>

      {/* Lightbox */}
      {activePhotoIdx !== null &&
        images[activePhotoIdx] &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => setActivePhotoIdx(null)}
            className="fixed inset-0 z-[120] bg-black/92 flex items-center justify-center p-4 select-none"
          >
            <button
              type="button"
              aria-label="Close lightbox"
              onClick={() => setActivePhotoIdx(null)}
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="absolute top-5 left-5 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-bold">
              {activePhotoIdx + 1} / {images.length}
            </span>
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePhotoIdx((i) => (i === null ? 0 : (i - 1 + images.length) % images.length));
                  }}
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePhotoIdx((i) => (i === null ? 0 : (i + 1) % images.length));
                  }}
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
            <img
              src={images[activePhotoIdx]}
              alt={`${title} (${activePhotoIdx + 1}/${images.length})`}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[86vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>,
          document.body
        )}

      {/* DSA Report Listing Modal (Portaled Bottom Sheet on Mobile) */}
      {reportOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setReportOpen(false)}
            className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'pl' ? 'Zgłoś treść (Art. 16 DSA)' : 'Report Listing (DSA Art. 16)'}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmitReport}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-cinema max-h-[90vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <Flag className="w-4 h-4 text-nomad-green" />
                {lang === 'pl' ? 'Zgłoś treść (Art. 16 DSA)' : 'Report Listing (DSA Art. 16)'}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-xs font-bold text-ink-muted hover:text-ink-primary"
              >
                ✕
              </button>
            </div>
            <div className="block space-y-1">
              <span className="text-xs font-bold text-ink-secondary">
                {lang === 'pl' ? 'Kategoria naruszenia' : 'Legal / Policy Category'}
              </span>
              <CustomSelect
                value={reportCategory}
                onChange={setReportCategory}
                searchable={false}
                triggerClassName="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm font-medium bg-white"
                options={[
                  { value: 'Misleading description', label: lang === 'pl' ? 'Niezgodny lub mylący opis' : 'Misleading description' },
                  { value: 'Prohibited item under Polish/EU law', label: lang === 'pl' ? 'Przedmiot zabroniony w Polsce / UE' : 'Prohibited item under Polish / EU law' },
                  { value: 'Counterfeit or IP infringement', label: lang === 'pl' ? 'Podróbka lub naruszenie praw autorskich / znaków' : 'Counterfeit or IP infringement' },
                  { value: 'GPSR product safety hazard', label: lang === 'pl' ? 'Zagrożenie bezpieczeństwa produktu (GPSR)' : 'Unsafe / recalled product (GPSR)' },
                  { value: 'Suspicious off-platform payment request', label: lang === 'pl' ? 'Podejrzana próba płatności poza serwisem' : 'Suspicious off-platform payment request' },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                minLength={2}
                value={reportName}
                onChange={(e) => setReportName(e.target.value)}
                placeholder={lang === 'pl' ? 'Imię i nazwisko *' : 'Your Name *'}
                className="px-3.5 py-2 rounded-xl border border-surface-border text-xs"
              />
              <input
                type="email"
                required
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
                placeholder={lang === 'pl' ? 'E-mail kontaktowy *' : 'Contact Email *'}
                className="px-3.5 py-2 rounded-xl border border-surface-border text-xs"
              />
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink-secondary">
                {lang === 'pl' ? 'Uzasadnienie (min. 10 znaków) *' : 'Reasoned explanation (10+ chars) *'}
              </span>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={1500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder={lang === 'pl' ? 'Opisz naruszenie prawa lub regulaminu...' : 'Explain why this listing is unlawful or violates our terms...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm"
              />
            </label>
            <label className="flex items-start gap-2 text-[11px] text-ink-secondary leading-snug cursor-pointer">
              <input
                type="checkbox"
                required
                checked={reportGoodFaith}
                onChange={(e) => setReportGoodFaith(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
              />
              <span>
                {lang === 'pl'
                  ? 'Potwierdzam w dobrej wierze, że informacje zawarte w zgłoszeniu są dokładne i kompletne (art. 16 ust. 2 lit. d DSA). *'
                  : 'I confirm in good faith that the information in this notice is accurate and complete (EU DSA Art. 16(2)(d)). *'}
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-full border border-surface-border text-xs font-bold"
              >
                {lang === 'pl' ? 'Anuluj' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="px-5 py-2 rounded-full bg-nomad-green text-white text-xs font-bold disabled:opacity-50"
              >
                {submittingReport ? '...' : lang === 'pl' ? 'Wyślij zgłoszenie' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
};
