import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, pickLang, translateOrderOrListingStatus } from '../i18n/translations';
import { CustomSelect } from './ui/CustomSelect';
import { api } from '../lib/api';

export const CartDrawer: React.FC = () => {
  const {
    user,
    cart,
    cartOpen,
    setCartOpen,
    removeFromCart,
    clearCart,
    lang,
    currency,
    siteSettings,
    stripeConfigured,
    hubs,
    openVerifiedThen,
    setVerifyModalOpen,
    notify,
    t,
  } = useApp();

  const [deliveryMethod, setDeliveryMethod] = useState<'handover_hub' | 'district_meetup' | 'courier_warsaw'>('handover_hub');
  const [handoverSpot, setHandoverSpot] = useState(hubs[0]?.name || '');
  const [paymentMethod, setPaymentMethod] = useState<'blik_escrow' | 'card_escrow' | 'cash_escrow'>('blik_escrow');
  const [submitting, setSubmitting] = useState(false);
  const [orderDone, setOrderDone] = useState<string[] | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `nmd-${Date.now()}`
  );

  useEffect(() => {
    setIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `nmd-${Date.now()}`
    );
  }, [cart.length, deliveryMethod, paymentMethod]);

  useEffect(() => {
    if (hubs.length && !handoverSpot) {
      setHandoverSpot(hubs[0].name);
    }
  }, [hubs, handoverSpot]);

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOrderDone(null);
        setCartOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cartOpen, setCartOpen]);

  if (!cartOpen) return null;

  const eurRate = siteSettings?.eur_rate || 4.3;
  const commissionPct = Number(siteSettings?.commission_rate || 0) / 100;
  const subtotal = cart.reduce((acc, c) => acc + c.unit_price_pln, 0);
  const depositTotal = cart.reduce((acc, c) => acc + c.deposit_pln, 0);
  const distinctSellers = Math.max(1, new Set(cart.map((c) => c.listing.seller_id)).size);
  const courierFee = deliveryMethod === 'courier_warsaw' ? distinctSellers * 35 : 0;
  const platformFee = Math.round(subtotal * commissionPct * 100) / 100;
  const grandTotal = subtotal + depositTotal + courierFee + platformFee;

  const isHubName = (val: string) => hubs.some((h) => h.name === val);
  const handleDeliveryChange = (val: typeof deliveryMethod) => {
    setDeliveryMethod(val);
    if (val === 'handover_hub') {
      setHandoverSpot(hubs[0]?.name || '');
    } else if (isHubName(handoverSpot)) {
      setHandoverSpot('');
    }
  };

  const spotNeedsInput =
    (deliveryMethod === 'courier_warsaw' && handoverSpot.trim().length < 5) ||
    (deliveryMethod === 'district_meetup' && handoverSpot.trim().length < 3);

  const handleCheckout = () => {
    if (spotNeedsInput) {
      notify(
        deliveryMethod === 'courier_warsaw'
          ? lang === 'pl'
            ? 'Wpisz pełny adres dostawy w Warszawie (ulica, numer, dzielnica).'
            : 'Please enter a valid Warsaw delivery street & apartment address.'
          : lang === 'pl'
            ? 'Podaj proponowane miejsce spotkania w dzielnicy.'
            : 'Please enter a proposed Warsaw neighborhood meetup location.',
        'err'
      );
      return;
    }
    openVerifiedThen(
      async () => {
        setSubmitting(true);
        try {
          const res = await api<{ orders: Array<{ order_code: string }> }>('/api/orders', {
            method: 'POST',
            headers: { 'Idempotency-Key': idempotencyKey },
            body: JSON.stringify({
              items: cart.map((c) => ({
                listing_id: c.listing.id,
                order_type: c.order_type,
                rent_start: c.rent_start,
                rent_end: c.rent_end,
              })),
              delivery_method: deliveryMethod,
              handover_spot: handoverSpot,
              payment_method: paymentMethod,
            }),
          });
          setOrderDone(res.orders.map((o) => o.order_code));
          clearCart();
          notify(t.cart.successTitle);
        } catch (err) {
          notify((err as Error).message, 'err');
        } finally {
          setSubmitting(false);
        }
      },
      lang === 'pl'
        ? 'Aby złożyć zamówienie i zarezerwować przedmiot, potwierdź konto kodem e-mail lub SMS.'
        : 'Verify your account via Email or SMS code to place an order in Warsaw.'
    );
  };

  return (
    <div
      onClick={() => {
        setOrderDone(null);
        setCartOpen(false);
      }}
      className="fixed inset-0 z-[95] flex justify-end bg-black/60 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.cart.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white text-ink-primary h-full flex flex-col shadow-cinema"
      >
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b border-surface-border shrink-0">
          <h2 className="font-display font-bold text-lg">{t.cart.title}</h2>
          <button
            type="button"
            onClick={() => {
              setOrderDone(null);
              setCartOpen(false);
            }}
            className="w-9 h-9 rounded-full bg-surface-muted hover:bg-surface-border flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {orderDone ? (
            <div className="p-6 rounded-3xl bg-nomad-emerald/10 border border-nomad-emerald/25 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-nomad-emerald mx-auto" />
              <h3 className="font-display font-bold text-xl">{t.cart.successTitle}</h3>
              <p className="text-sm text-ink-secondary">{t.cart.successDesc}</p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {orderDone.map((code) => (
                  <span key={code} className="px-3 py-1 rounded-full bg-white font-mono text-xs font-bold border border-surface-border">
                    {code}
                  </span>
                ))}
              </div>
              <div className="pt-3 flex gap-2 justify-center">
                <Link
                  to="/dashboard"
                  onClick={() => {
                    setOrderDone(null);
                    setCartOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold"
                >
                  {t.nav.dashboard}
                </Link>
                <Link
                  to="/messages"
                  onClick={() => {
                    setOrderDone(null);
                    setCartOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-full bg-white border border-surface-border text-xs font-bold"
                >
                  {t.nav.messages}
                </Link>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="text-center py-16 space-y-4">
              <p className="text-sm text-ink-secondary">{t.cart.empty}</p>
              <Link
                to="/marketplace"
                onClick={() => setCartOpen(false)}
                className="inline-block px-5 py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold"
              >
                {t.nav.marketplace}
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.listing.id}
                    className="flex gap-3 p-3 rounded-2xl border border-surface-border bg-surface-bg"
                  >
                    <img
                      src={item.listing.images[0] || '/media/products/prod_01.jpg'}
                      alt={item.listing.title_en}
                      className="w-20 h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold uppercase text-nomad-green">
                        {translateOrderOrListingStatus(item.order_type, lang)} · {item.listing.district}
                      </div>
                      <div className="text-sm font-bold truncate">
                        {pickLang(item.listing.title_en, item.listing.title_pl, lang)}
                      </div>
                      {item.order_type === 'rent' && (
                        <div className="text-[11px] text-ink-muted">
                          {item.rent_start} → {item.rent_end}
                        </div>
                      )}
                      <div className="text-sm font-bold mt-1">
                        {formatMoney(item.unit_price_pln, currency, eurRate)}
                        {item.deposit_pln > 0 && (
                          <span className="text-xs font-normal text-ink-muted">
                            {' '}
                            + {formatMoney(item.deposit_pln, currency, eurRate)} {lang === 'pl' ? 'kaucja' : 'dep.'}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.listing.id)}
                      className="p-2 text-ink-muted hover:text-red-600 self-start"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary block">
                  {t.cart.handoverMethod}
                </label>
                <CustomSelect
                  value={deliveryMethod}
                  onChange={(val) => handleDeliveryChange(val as typeof deliveryMethod)}
                  searchable={false}
                  triggerClassName="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm font-medium bg-white text-ink-primary"
                  options={[
                    { value: 'handover_hub', label: t.cart.hubPickup },
                    { value: 'district_meetup', label: t.cart.districtMeet },
                    {
                      value: 'courier_warsaw',
                      label:
                        distinctSellers > 1
                          ? `${t.cart.courierWarsaw} (×${distinctSellers})`
                          : t.cart.courierWarsaw,
                    },
                  ]}
                />
                {deliveryMethod === 'handover_hub' && (
                  <CustomSelect
                    value={handoverSpot}
                    onChange={setHandoverSpot}
                    searchable={false}
                    minMenuWidth={300}
                    triggerClassName="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm font-medium bg-white text-ink-primary"
                    options={hubs.map((h) => ({
                      value: h.name,
                      label: lang === 'pl' ? h.name_pl : h.name,
                      description: `${h.address} · ${h.transit}`,
                    }))}
                  />
                )}
                {deliveryMethod === 'courier_warsaw' && (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={handoverSpot}
                      onChange={(e) => setHandoverSpot(e.target.value)}
                      placeholder={
                        lang === 'pl'
                          ? 'Adres dostawy w Warszawie (ulica, nr lokalu, kod)'
                          : 'Warsaw delivery address (street, apt, postal code)'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm bg-white text-ink-primary focus:outline-none focus:ring-2 focus:ring-nomad-green"
                    />
                    {distinctSellers > 1 && (
                      <p className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? `Zamówienie od ${distinctSellers} sprzedawców — oddzielny transport (+35 zł / sprzedawca).`
                          : `Items from ${distinctSellers} sellers — courier fee applies per seller.`}
                      </p>
                    )}
                  </div>
                )}
                {deliveryMethod === 'district_meetup' && (
                  <input
                    type="text"
                    value={handoverSpot}
                    onChange={(e) => setHandoverSpot(e.target.value)}
                    placeholder={
                      lang === 'pl'
                        ? 'Miejsce spotkania w Warszawie (np. Metro Mokotów)'
                        : 'Meetup spot in Warsaw (e.g. Metro Pole Mokotowskie)'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm bg-white text-ink-primary focus:outline-none focus:ring-2 focus:ring-nomad-green"
                  />
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  {t.cart.paymentMethod}
                </label>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'blik_escrow',
                      label: lang === 'pl' ? 'BLIK (po akceptacji)' : 'BLIK (on approval)',
                    },
                    {
                      id: 'card_escrow',
                      label: lang === 'pl' ? 'Karta / Apple Pay' : 'Card / Apple Pay',
                    },
                    {
                      id: 'cash_escrow',
                      label: lang === 'pl' ? 'Gotówka przy odbiorze' : 'Cash on Pickup',
                    },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id as typeof paymentMethod)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                        paymentMethod === pm.id
                          ? 'bg-ink-primary text-white border-ink-primary'
                          : 'bg-white text-ink-secondary border-surface-border'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-2 text-sm">
                <div className="flex justify-between text-ink-secondary">
                  <span>{t.detail.itemTotal}</span>
                  <span>{formatMoney(subtotal, currency, eurRate)}</span>
                </div>
                {depositTotal > 0 && (
                  <div className="flex justify-between text-ink-secondary">
                    <span>{t.detail.refundableDeposit}</span>
                    <span>{formatMoney(depositTotal, currency, eurRate)}</span>
                  </div>
                )}
                {courierFee > 0 && (
                  <div className="flex justify-between text-ink-secondary">
                    <span>{lang === 'pl' ? 'Kurier Warszawa' : 'Warsaw Van'}</span>
                    <span>{formatMoney(courierFee, currency, eurRate)}</span>
                  </div>
                )}
                {platformFee > 0 && (
                  <div className="flex justify-between text-ink-secondary">
                    <span>{t.detail.platformFee}</span>
                    <span>{formatMoney(platformFee, currency, eurRate)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-surface-border flex justify-between font-bold text-base">
                  <span>{t.detail.totalDue}</span>
                  <span>{formatMoney(grandTotal, currency, eurRate)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && !orderDone && (
          <div className="p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-surface-border bg-white space-y-2.5 shrink-0">
            {user && !user.verified && user.role !== 'admin' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2.5 text-xs">
                <span className="text-amber-950 font-semibold leading-snug">
                  {lang === 'pl'
                    ? 'Wymagana weryfikacja e-mail lub SMS, aby złożyć zamówienie.'
                    : 'Verify via Email or SMS code to place this order.'}
                </span>
                <button
                  type="button"
                  onClick={() => setVerifyModalOpen(true)}
                  className="px-3 py-1.5 rounded-full bg-amber-900 text-white text-[11px] font-bold shrink-0 hover:bg-black transition"
                >
                  {lang === 'pl' ? 'Zweryfikuj' : 'Verify Now'}
                </button>
              </div>
            )}
            <div className="text-[11px] text-ink-secondary bg-surface-bg border border-surface-border rounded-xl p-2.5 leading-snug">
              {lang === 'pl' ? (
                <>
                  <strong>Zawarcie umowy (Rozdz. VIII–X):</strong> {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} prowadzi Platformę; Umowa sprzedaży zawierana jest bezpośrednio ze Sprzedawcą (osoba prywatna / Przedsiębiorca wg Oferty) po potwierdzeniu w 48h i zapłacie. Zobacz{' '}
                  <Link to="/terms" onClick={() => setCartOpen(false)} className="underline font-bold">Regulamin</Link> i{' '}
                  <Link to="/refunds" onClick={() => setCartOpen(false)} className="underline font-bold">Zwroty i reklamacje</Link>.
                </>
              ) : (
                <>
                  <strong>Contracting party (Sections VIII–X):</strong> {siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'} operates the Platform; the Sale Contract is concluded directly with the Seller (private individual / Trader per Listing) upon Seller confirmation within 48h and payment. See{' '}
                  <Link to="/terms" onClick={() => setCartOpen(false)} className="underline font-bold">Terms</Link> &amp;{' '}
                  <Link to="/refunds" onClick={() => setCartOpen(false)} className="underline font-bold">Withdrawals &amp; Claims</Link>.
                </>
              )}
            </div>
            <button
              type="button"
              disabled={submitting || spotNeedsInput}
              onClick={handleCheckout}
              className="w-full py-3.5 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-50"
            >
              {submitting
                ? '...'
                : grandTotal > 0
                  ? `${
                      stripeConfigured
                        ? lang === 'pl'
                          ? 'Wyślij zamówienie (akceptacja 48h)'
                          : 'Submit Order Request (48h Approval)'
                        : lang === 'pl'
                          ? 'Złóż wniosek o rezerwację'
                          : 'Submit Reservation Request'
                    } · ${formatMoney(grandTotal, currency, eurRate)}`
                  : lang === 'pl'
                    ? 'Wyślij prośbę o bezpłatny odbiór'
                    : 'Request Free Pickup'}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted text-center">
              <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />
              <span>
                {stripeConfigured
                  ? t.detail.noChargeYet
                  : lang === 'pl'
                    ? 'Brak obciążenia karty online — sprzedawca potwierdza w 48h przed ustaleniem płatności.'
                    : 'No online card charge yet — seller confirms availability within 48h before settlement.'}
              </span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
