import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, pickLang, translateOrderOrListingStatus } from '../i18n/translations';
import { CustomSelect } from './ui/CustomSelect';
import {
  EscrowPaymentFields,
  INITIAL_PAYMENT_FORM,
  validatePaymentForm,
  type EscrowPayMethod,
  type PaymentFormState,
} from './EscrowPaymentFields';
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
    paymentConfig,
    hubs,
    openVerifiedThen,
    setVerifyModalOpen,
    notify,
    t,
  } = useApp();

  const [deliveryMethod, setDeliveryMethod] = useState<'handover_hub' | 'district_meetup' | 'courier_warsaw'>('handover_hub');
  const [handoverSpot, setHandoverSpot] = useState(hubs[0]?.name || '');
  const [paymentMethod, setPaymentMethod] = useState<EscrowPayMethod>('card_escrow');
  const [paymentForm, setPaymentForm] = useState<PaymentFormState>(INITIAL_PAYMENT_FORM);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paidSummary, setPaidSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [payingEscrow, setPayingEscrow] = useState(false);
  const [pendingEscrow, setPendingEscrow] = useState<{
    sessionId: string;
    orderIds: number[];
    orderCodes: string[];
    totalPln: number;
  } | null>(null);
  const [orderDone, setOrderDone] = useState<string[] | null>(null);
  const [escrowDoneFlag, setEscrowDoneFlag] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `nmd-${Date.now()}`
  );

  useEffect(() => {
    setIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `nmd-${Date.now()}`
    );
  }, [cart.length, cart.map((c) => `${c.listing.id}:${c.order_type}:${c.rent_start || ''}:${c.rent_end || ''}`).join(','), deliveryMethod, handoverSpot, paymentMethod]);

  useEffect(() => {
    setPaymentError(null);
  }, [paymentMethod, paymentForm]);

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
        setPendingEscrow(null);
        setEscrowDoneFlag(false);
        setCartOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cartOpen, setCartOpen]);

  if (!cartOpen) return null;

  const eurRate = siteSettings?.eur_rate || 4.3;
  const commissionPct = Number(siteSettings?.commission_rate ?? 3) / 100;
  const subtotal = cart.reduce((acc, c) => acc + c.unit_price_pln, 0);
  const depositTotal = cart.reduce((acc, c) => acc + c.deposit_pln, 0);
  const distinctSellers = Math.max(1, new Set(cart.map((c) => c.listing.seller_id)).size);
  const courierFee = deliveryMethod === 'courier_warsaw' ? distinctSellers * 35 : 0;
  // Match backend item-by-item rounding in server/routes/orders.mjs
  const platformFee = Math.round(cart.reduce((acc, c) => acc + Math.round(c.unit_price_pln * commissionPct * 100) / 100, 0) * 100) / 100;
  const grandTotal = Math.round((subtotal + depositTotal + courierFee + platformFee) * 100) / 100;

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
    let validation: ReturnType<typeof validatePaymentForm> | null = null;
    if (!stripeConfigured) {
      validation = validatePaymentForm(paymentMethod, paymentForm, lang);
      if (!validation.ok) {
        setPaymentError(validation.error);
        notify(validation.error, 'err');
        return;
      }
    }

    openVerifiedThen(
      async () => {
        setSubmitting(true);
        try {
          const res = await api<{
            orders: Array<{ id: number; order_code: string; total_pln: number }>;
            checkout?: {
              mode: 'stripe' | 'demo_escrow';
              url?: string;
              sessionId: string;
              orderIds: number[];
              totalPln: number;
            } | null;
          }>('/api/orders', {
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
              initiate_checkout: true,
              origin: typeof window !== 'undefined' ? window.location.origin : undefined,
            }),
          });

          if (res.checkout?.mode === 'stripe' && res.checkout.url) {
            clearCart();
            window.location.href = res.checkout.url;
            return;
          }

          if (res.checkout?.mode === 'demo_escrow') {
            try {
              await api('/api/payments/demo-pay', {
                method: 'POST',
                body: JSON.stringify({
                  order_ids: res.orders.map((o) => o.id),
                  session_id: res.checkout.sessionId,
                  payment_method: paymentMethod,
                  card_brand: validation && validation.ok ? validation.cardBrand : undefined,
                  card_last4: validation && validation.ok ? validation.cardLast4 : undefined,
                }),
              });
              setPaidSummary(validation && validation.ok ? validation.summary : paymentMethod === 'blik_escrow' ? 'BLIK' : 'Card');
              setEscrowDoneFlag(true);
              setOrderDone(res.orders.map((o) => o.order_code));
              setPaymentForm(INITIAL_PAYMENT_FORM);
              clearCart();
              notify(
                lang === 'pl'
                  ? 'Płatność zabezpieczona w depozycie Nomady!'
                  : 'Payment secured in Nomady Escrow!'
              );
              return;
            } catch (payErr) {
              notify((payErr as Error).message, 'err');
              setPendingEscrow({
                sessionId: res.checkout.sessionId,
                orderIds: res.orders.map((o) => o.id),
                orderCodes: res.orders.map((o) => o.order_code),
                totalPln: res.checkout.totalPln,
              });
              clearCart();
              return;
            }
          }

          setPaidSummary('');
          setEscrowDoneFlag(false);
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
        ? 'Aby złożyć zamówienie i zarezerwować przedmiot, potwierdź e-mail oraz telefon SMS.'
        : 'Verify both your Email and Phone (SMS) to place an order in Warsaw.'
    );
  };

  const handleCompleteDemoEscrow = async () => {
    if (!pendingEscrow) return;
    const validation = validatePaymentForm(paymentMethod, paymentForm, lang);
    if (!validation.ok) {
      setPaymentError(validation.error);
      notify(validation.error, 'err');
      return;
    }
    setPayingEscrow(true);
    try {
      await api('/api/payments/demo-pay', {
        method: 'POST',
        body: JSON.stringify({
          order_ids: pendingEscrow.orderIds,
          session_id: pendingEscrow.sessionId,
          payment_method: paymentMethod,
          card_brand: validation.cardBrand,
          card_last4: validation.cardLast4,
        }),
      });
      setPaidSummary(validation.summary);
      setEscrowDoneFlag(true);
      setOrderDone(pendingEscrow.orderCodes);
      setPendingEscrow(null);
      setPaymentForm(INITIAL_PAYMENT_FORM);
      notify(
        lang === 'pl'
          ? 'Płatność zabezpieczona w depozycie Nomady!'
          : 'Payment secured in Nomady Escrow!'
      );
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setPayingEscrow(false);
    }
  };

  return (
    <div
      onClick={() => {
        setOrderDone(null);
        setPendingEscrow(null);
        setEscrowDoneFlag(false);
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
            aria-label={lang === 'pl' ? 'Zamknij koszyk' : 'Close cart'}
            onClick={() => {
              setOrderDone(null);
              setPendingEscrow(null);
              setEscrowDoneFlag(false);
              setCartOpen(false);
            }}
            className="w-9 h-9 rounded-full bg-surface-muted hover:bg-surface-border flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {pendingEscrow ? (
            <div className="p-5 sm:p-6 rounded-3xl bg-nomad-greenSoft/70 border border-nomad-green/25 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nomad-green text-white text-[10px] font-extrabold uppercase tracking-wider">
                  <Lock className="w-3 h-3" />
                  {lang === 'pl' ? 'Depozyt Nomady Escrow' : 'Nomady Escrow Checkout'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                  {paymentConfig.stripeMode === 'demo'
                    ? lang === 'pl' ? 'Tryb testowy / Demo' : 'Sandbox / Demo Mode'
                    : 'Stripe Escrow'}
                </span>
              </div>
              <div>
                <div className="text-xs text-ink-secondary">
                  {lang === 'pl' ? 'Kwota do zabezpieczenia na koncie platformy:' : 'Amount held safely in Nomady platform account:'}
                </div>
                <div className="font-display text-3xl font-extrabold text-ink-primary mt-1">
                  {formatMoney(pendingEscrow.totalPln, currency, eurRate)}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {pendingEscrow.orderCodes.map((code) => (
                    <span key={code} className="px-2.5 py-0.5 rounded-full bg-white font-mono text-[11px] font-bold border border-surface-border">
                      {code}
                    </span>
                  ))}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-surface-border space-y-1.5 text-xs text-ink-secondary leading-relaxed">
                <div className="font-bold text-ink-primary">
                  {lang === 'pl' ? 'Jak chronimy Twoje środki?' : 'How Escrow protects your payment:'}
                </div>
                <p>1. {lang === 'pl' ? 'Środki pozostają na koncie Nomady (nie trafiają od razu do sprzedawcy).' : 'Funds stay safely in Nomady’s platform account — never sent directly to the seller yet.'}</p>
                <p>2. {lang === 'pl' ? 'Odbierasz i sprawdzasz przedmiot osobiście w Warszawie.' : 'Meet in Warsaw, inspect the item in person, and confirm receipt.'}</p>
                <p>3. {lang === 'pl' ? 'Dopiero po Twoim potwierdzeniu wypłata trafia do sprzedawcy (lub wraca do Ciebie przy anulowaniu).' : 'Only after you confirm receipt does payout transfer to the seller (or refund in full if cancelled).'}</p>
              </div>
              <EscrowPaymentFields
                method={paymentMethod}
                onMethodChange={setPaymentMethod}
                form={paymentForm}
                onFormChange={setPaymentForm}
                lang={lang}
                stripeHosted={stripeConfigured}
                error={paymentError}
              />
              <button
                type="button"
                disabled={payingEscrow}
                onClick={handleCompleteDemoEscrow}
                className="w-full py-3.5 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-50"
              >
                {payingEscrow
                  ? '...'
                  : `${lang === 'pl' ? 'Zapłać i zabezpiecz w depozycie' : 'Pay Now & Hold in Escrow'} · ${formatMoney(pendingEscrow.totalPln, currency, eurRate)}`}
              </button>
              <Link
                to="/dashboard?tab=orders"
                onClick={() => {
                  setPendingEscrow(null);
                  setCartOpen(false);
                }}
                className="block text-center text-xs font-semibold text-ink-muted hover:text-ink-primary underline"
              >
                {lang === 'pl' ? 'Zapłać później w Paszporcie Nomady' : 'Pay later from Nomad Passport'}
              </Link>
            </div>
          ) : orderDone ? (
            <div className="p-6 rounded-3xl bg-nomad-emerald/10 border border-nomad-emerald/25 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-nomad-emerald mx-auto" />
              <h3 className="font-display font-bold text-xl">
                {escrowDoneFlag
                  ? lang === 'pl' ? 'Płatność w depozycie Nomady!' : 'Payment Held in Nomady Escrow!'
                  : t.cart.successTitle}
              </h3>
              <p className="text-sm text-ink-secondary">
                {escrowDoneFlag
                  ? lang === 'pl'
                    ? 'Twoje środki są bezpiecznie zablokowane na koncie platformy. Odbierz przedmiot i potwierdź odbiór w Paszporcie Nomady, aby przelać wypłatę sprzedawcy.'
                    : 'Your funds are safely held in Nomady’s account. Meet for handover and click "Confirm Receipt & Release Payout" in Nomad Passport once you have the item.'
                  : t.cart.successDesc}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {paidSummary && (
                  <span className="px-3 py-1 rounded-full bg-nomad-greenSoft text-nomad-greenDark text-xs font-bold border border-nomad-green/25">
                    {paidSummary}
                  </span>
                )}
                {orderDone.map((code) => (
                  <span key={code} className="px-3 py-1 rounded-full bg-white font-mono text-xs font-bold border border-surface-border">
                    {code}
                  </span>
                ))}
              </div>
              <div className="pt-3 flex gap-2 justify-center">
                <Link
                  to="/dashboard?tab=orders"
                  onClick={() => {
                    setOrderDone(null);
                    setEscrowDoneFlag(false);
                    setCartOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-full bg-nomad-green text-white text-xs font-bold"
                >
                  {lang === 'pl' ? 'Moje zamówienia' : 'View Orders & Escrow'}
                </Link>
                <Link
                  to="/messages"
                  onClick={() => {
                    setOrderDone(null);
                    setEscrowDoneFlag(false);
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
                      aria-label={lang === 'pl' ? `Usuń ${item.listing.title_pl || item.listing.title_en} z koszyka` : `Remove ${item.listing.title_en} from cart`}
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
                <EscrowPaymentFields
                  method={paymentMethod}
                  onMethodChange={setPaymentMethod}
                  form={paymentForm}
                  onFormChange={setPaymentForm}
                  lang={lang}
                  stripeHosted={stripeConfigured}
                  error={paymentError}
                />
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

        {cart.length > 0 && !orderDone && !pendingEscrow && (
          <div className="p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-surface-border bg-white space-y-2.5 shrink-0">
            {user && !user.verified && user.role !== 'admin' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2.5 text-xs">
                <span className="text-amber-950 font-semibold leading-snug">
                  {lang === 'pl'
                    ? 'Wymagana weryfikacja e-mail i SMS, aby złożyć zamówienie.'
                    : 'Verify both Email and SMS codes to place this order.'}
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
            <div className="p-2.5 rounded-xl bg-nomad-greenSoft/75 border border-nomad-green/20 text-[11px] text-ink-primary flex items-start gap-2 leading-snug">
              <Lock className="w-3.5 h-3.5 text-nomad-green shrink-0 mt-0.5" />
              <span>
                {lang === 'pl'
                  ? 'Ochrona Escrow: Płacisz na konto Nomady — sprzedawca dostaje wypłatę dopiero po tym, jak odbierzesz i potwierdzisz przedmiot.'
                  : 'Escrow Protection: Your payment stays safely in Nomady’s account and releases to the seller only after you receive and confirm the item.'}
              </span>
            </div>
            {spotNeedsInput && (
              <p className="text-[11px] font-semibold text-amber-800 text-center">
                {deliveryMethod === 'courier_warsaw'
                  ? lang === 'pl' ? 'Wpisz adres dostawy w Warszawie (min. 5 znaków).' : 'Enter a Warsaw delivery address (min. 5 chars).'
                  : lang === 'pl' ? 'Wpisz miejsce spotkania w dzielnicy (min. 3 znaki).' : 'Enter a neighborhood meetup spot (min. 3 chars).'}
              </p>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={handleCheckout}
              className="w-full py-3.5 rounded-2xl bg-nomad-green hover:bg-nomad-greenDark text-white font-bold text-sm transition shadow-md disabled:opacity-50"
            >
              {submitting ? '...' : `${t.cart.checkoutBtn} · ${formatMoney(grandTotal, currency, eurRate)}`}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted text-center">
              <ShieldCheck className="w-3.5 h-3.5 text-nomad-emerald shrink-0" />
              <span>
                {stripeConfigured
                  ? lang === 'pl'
                    ? 'Bezpieczna płatność Stripe (Karta / BLIK) · środki chronione do potwierdzenia odbioru.'
                    : 'Secured by Stripe (Card / BLIK) · funds held in Nomady account until you confirm receipt.'
                  : lang === 'pl'
                    ? 'Szyfrowana płatność Kartą / BLIK (Demo Escrow) · dane karty nie są zapisywane.'
                    : 'Encrypted Card / BLIK checkout (Demo Escrow) · card details are never stored.'}
              </span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
