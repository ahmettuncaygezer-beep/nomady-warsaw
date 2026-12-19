import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Heart, ShieldCheck, Star } from 'lucide-react';
import type { Listing } from '../types';
import { useApp } from '../context/AppContext';
import { formatMoney, pickLang, translateCondition } from '../i18n/translations';

interface ListingCardProps {
  listing: Listing;
  onHover?: (id: number | null) => void;
  highlighted?: boolean;
}

export const ListingCard: React.FC<ListingCardProps> = ({ listing, onHover, highlighted }) => {
  const { lang, currency, siteSettings, wishlistIds, toggleWishlist, t } = useApp();
  const [imgIdx, setImgIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const eurRate = siteSettings?.eur_rate || 4.3;
  const images = listing.images?.length ? listing.images : ['/media/products/prod_01.jpg'];
  const saved = wishlistIds.includes(listing.id);
  const title = pickLang(listing.title_en, listing.title_pl, lang);

  const discountPct =
    listing.retail_price_pln > listing.price_pln && listing.price_pln > 0
      ? Math.round(((listing.retail_price_pln - listing.price_pln) / listing.retail_price_pln) * 100)
      : 0;

  let topBadge: { label: string } | null = null;
  if (listing.mode === 'rent') {
    topBadge = { label: t.market.rentBadge };
  } else if (listing.mode === 'both') {
    topBadge = { label: t.market.bothBadge };
  } else if (discountPct >= 25) {
    topBadge = { label: `-${discountPct}%` };
  }

  const nextImg = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIdx((i) => (i + 1) % images.length);
  };
  const prevImg = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIdx((i) => (i - 1 + images.length) % images.length);
  };

  return (
    <Link
      to={`/listing/${listing.id}`}
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`group block rounded-2xl transition-all duration-200 ${
        highlighted ? 'ring-2 ring-[#222222] shadow-airbnb-hover -translate-y-0.5 bg-white p-1.5 -m-1.5' : ''
      }`}
    >
      {/* Photo container (Square on compact 2-col mobile, Airbnb 4:3 on sm+) */}
      <div
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || images.length <= 1) return;
          const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(dx) > 36) {
            setImgIdx((i) => (dx < 0 ? (i + 1) % images.length : (i - 1 + images.length) % images.length));
          }
        }}
        className="relative aspect-square sm:aspect-[4/3] w-full overflow-hidden rounded-[18px] sm:rounded-2xl bg-[#F2F2F2] ring-1 ring-black/[0.05]"
      >
        <img
          src={images[imgIdx]}
          alt={title}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            if (!e.currentTarget.dataset.fb) {
              e.currentTarget.dataset.fb = '1';
              e.currentTarget.src = '/media/products/prod_01.jpg';
            }
          }}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        {/* Top-left restrained frosted pills (mode/discount + Omnibus Featured disclosure) */}
        {(topBadge || Boolean(listing.featured)) && (
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-wrap items-center gap-1 max-w-[calc(100%-3rem)]">
            {topBadge && (
              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-white/95 text-[#222222] shadow-sm">
                {topBadge.label}
              </span>
            )}
            {Boolean(listing.featured) && (
              <span
                className={`${
                  topBadge ? 'hidden sm:inline-flex' : 'inline-flex'
                } items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#181614]/85 text-[#FAF9F6] shadow-sm`}
              >
                {lang === 'pl' ? 'Wyróżnione' : 'Featured'}
              </span>
            )}
          </div>
        )}

        {/* Top-right Airbnb-style clean Wishlist Heart */}
        <button
          type="button"
          aria-label="Toggle wishlist"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(listing.id);
          }}
          className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-8 h-8 rounded-full bg-black/20 backdrop-blur-[2px] sm:bg-transparent sm:backdrop-blur-none flex items-center justify-center transition-transform hover:scale-110 active:scale-90"
        >
          <Heart
            className={`w-4 h-4 sm:w-[22px] sm:h-[22px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition ${
              saved ? 'fill-rose-500 text-white' : 'fill-black/25 text-white stroke-[2]'
            }`}
          />
        </button>

        {/* Carousel arrows on hover (hidden on mobile where touch swipe & dots work natively) */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prevImg}
              aria-label="Previous photo"
              className="hidden md:flex md:opacity-0 md:group-hover:opacity-100 absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#222222] items-center justify-center shadow-md transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextImg}
              aria-label="Next photo"
              className="hidden md:flex md:opacity-0 md:group-hover:opacity-100 absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#222222] items-center justify-center shadow-md transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5">
              {images.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === imgIdx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Airbnb x Dolap 3-row tight hierarchy */}
      <div className="pt-2 sm:pt-2.5 px-0.5 space-y-0.5">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <h3 className="text-[13px] sm:text-[14.5px] font-semibold text-[#222222] leading-snug truncate">{title}</h3>
          <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[11.5px] sm:text-[13px] font-medium text-[#222222] shrink-0">
            {listing.rating_count > 0 ? (
              <>
                <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-[#222222] text-[#222222]" />
                {Number(listing.rating_avg || 5).toFixed(2)}
              </>
            ) : (
              <span className="text-[11px] font-semibold text-nomad-emerald">
                {lang === 'pl' ? 'Nowe' : 'New'}
              </span>
            )}
          </span>
        </div>

        <p className="text-[11.5px] sm:text-[13px] text-[#6A6A6A] truncate flex items-center gap-1">
          <span className="truncate">
            {listing.district}
          </span>
          {listing.seller_verified && (
            <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-nomad-emerald shrink-0" />
          )}
          <span className="truncate">
            · {translateCondition(listing.condition, lang)}
            {listing.fits_in_metro ? ' · Metro' : ''}
          </span>
        </p>

        <div className="pt-0.5 sm:pt-1 flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5">
          {listing.mode === 'rent' ? (
            <>
              <span className="text-[14px] sm:text-[14.5px] font-bold text-[#181614]">
                {formatMoney(listing.rent_daily_pln, currency, eurRate)}
                <span className="font-normal text-[#6A6A6A] text-[11px] sm:text-[13px]">{t.market.perDay}</span>
              </span>
              {listing.rent_monthly_pln > 0 && (
                <span className="hidden sm:inline text-[12.5px] text-[#6A6A6A]">
                  · {formatMoney(listing.rent_monthly_pln, currency, eurRate)}
                  {t.market.perMonth}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-[14px] sm:text-[14.5px] font-bold text-[#181614]">
                {formatMoney(listing.price_pln, currency, eurRate)}
              </span>
              {listing.retail_price_pln > listing.price_pln && listing.price_pln > 0 && (
                <span className="line-through text-[11px] sm:text-[12.5px] text-[#8A8A8A]">
                  {formatMoney(listing.retail_price_pln, currency, eurRate)}
                </span>
              )}
              {listing.mode === 'both' && listing.rent_daily_pln > 0 && (
                <span className="hidden sm:inline text-[12.5px] text-[#6A6A6A]">
                  · {formatMoney(listing.rent_daily_pln, currency, eurRate)}
                  {t.market.perDay}
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </Link>
  );
};
