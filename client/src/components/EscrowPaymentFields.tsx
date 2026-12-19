import React from 'react';
import { AlertCircle, CreditCard, Lock, Smartphone } from 'lucide-react';

export type EscrowPayMethod = 'card_escrow' | 'blik_escrow';

export interface PaymentFormState {
  cardName: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvc: string;
  blikCode: string;
}

export const INITIAL_PAYMENT_FORM: PaymentFormState = {
  cardName: '',
  cardNumber: '',
  cardExpiry: '',
  cardCvc: '',
  blikCode: '',
};

export function detectCardBrand(digits: string): 'Visa' | 'Mastercard' | 'Amex' | 'Card' {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

export function luhnCheck(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length < 13) return false;
  let sum = 0;
  let doubleIt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (doubleIt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleIt = !doubleIt;
  }
  return sum % 10 === 0;
}

export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(' ') : '';
}

export function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function formatBlikCode(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function validatePaymentForm(
  method: EscrowPayMethod,
  form: PaymentFormState,
  lang: 'en' | 'pl'
): { ok: true; summary: string; cardBrand?: string; cardLast4?: string } | { ok: false; error: string } {
  if (method === 'blik_escrow') {
    const code = form.blikCode.replace(/\D/g, '');
    if (code.length !== 6) {
      return {
        ok: false,
        error:
          lang === 'pl'
            ? 'Wpisz prawidłowy 6-cyfrowy kod BLIK.'
            : 'Please enter a valid 6-digit BLIK code.',
      };
    }
    return { ok: true, summary: 'BLIK' };
  }

  const name = form.cardName.trim();
  if (name.length < 2) {
    return {
      ok: false,
      error:
        lang === 'pl'
          ? 'Wpisz imię i nazwisko właściciela karty.'
          : 'Please enter the cardholder name.',
    };
  }

  const digits = form.cardNumber.replace(/\D/g, '');
  const brand = detectCardBrand(digits);
  const expectedLen = brand === 'Amex' ? 15 : 16;
  if (digits.length !== expectedLen || !luhnCheck(digits)) {
    return {
      ok: false,
      error:
        lang === 'pl'
          ? 'Numer karty jest nieprawidłowy.'
          : 'Please enter a valid card number.',
    };
  }

  const expMatch = form.cardExpiry.trim().match(/^(\d{2})\/(\d{2})$/);
  if (!expMatch) {
    return {
      ok: false,
      error:
        lang === 'pl'
          ? 'Wpisz datę ważności w formacie MM/RR.'
          : 'Please enter expiry date as MM/YY.',
    };
  }
  const expMonth = Number(expMatch[1]);
  const expYear = 2000 + Number(expMatch[2]);
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  if (expMonth < 1 || expMonth > 12 || expYear < curYear || (expYear === curYear && expMonth < curMonth)) {
    return {
      ok: false,
      error:
        lang === 'pl'
          ? 'Data ważności karty jest nieprawidłowa lub wygasła.'
          : 'Card expiry date is invalid or expired.',
    };
  }

  const cvc = form.cardCvc.replace(/\D/g, '');
  if (cvc.length < 3 || cvc.length > 4) {
    return {
      ok: false,
      error:
        lang === 'pl'
          ? 'Wpisz prawidłowy kod CVC/CVV (3–4 cyfry).'
          : 'Please enter a valid 3–4 digit CVC code.',
    };
  }

  const last4 = digits.slice(-4);
  return {
    ok: true,
    summary: `${brand} •••• ${last4}`,
    cardBrand: brand,
    cardLast4: last4,
  };
}

interface EscrowPaymentFieldsProps {
  method: EscrowPayMethod;
  onMethodChange: (m: EscrowPayMethod) => void;
  form: PaymentFormState;
  onFormChange: (next: PaymentFormState) => void;
  lang: 'en' | 'pl';
  stripeHosted?: boolean;
  error?: string | null;
}

export const EscrowPaymentFields: React.FC<EscrowPaymentFieldsProps> = ({
  method,
  onMethodChange,
  form,
  onFormChange,
  lang,
  stripeHosted = false,
  error = null,
}) => {
  const cardDigits = form.cardNumber.replace(/\D/g, '');
  const detectedBrand = cardDigits.length > 0 ? detectCardBrand(cardDigits) : null;

  const fillTestCard = () => {
    onFormChange({
      ...form,
      cardName: form.cardName.trim() || 'Jan Kowalski',
      cardNumber: '4242 4242 4242 4242',
      cardExpiry: '12/28',
      cardCvc: '424',
    });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onMethodChange('card_escrow')}
          className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition ${
            method === 'card_escrow'
              ? 'bg-ink-primary text-white border-ink-primary shadow-sm'
              : 'bg-white text-ink-primary border-surface-border hover:border-ink-primary/40'
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold leading-tight truncate">
              {lang === 'pl' ? 'Karta płatnicza' : 'Card'}
            </div>
            <div
              className={`text-[10.5px] leading-tight mt-0.5 truncate ${
                method === 'card_escrow' ? 'text-white/75' : 'text-ink-muted'
              }`}
            >
              Visa · Mastercard
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onMethodChange('blik_escrow')}
          className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition ${
            method === 'blik_escrow'
              ? 'bg-ink-primary text-white border-ink-primary shadow-sm'
              : 'bg-white text-ink-primary border-surface-border hover:border-ink-primary/40'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold leading-tight truncate">BLIK</div>
            <div
              className={`text-[10.5px] leading-tight mt-0.5 truncate ${
                method === 'blik_escrow' ? 'text-white/75' : 'text-ink-muted'
              }`}
            >
              {lang === 'pl' ? '6-cyfrowy kod' : '6-digit code'}
            </div>
          </div>
        </button>
      </div>

      {stripeHosted ? (
        <div className="p-3 rounded-xl bg-surface-bg border border-surface-border text-xs text-ink-secondary flex items-start gap-2 leading-snug">
          <Lock className="w-3.5 h-3.5 text-nomad-green shrink-0 mt-0.5" />
          <span>
            {method === 'card_escrow'
              ? lang === 'pl'
                ? 'Po kliknięciu zostaniesz przekierowany do szyfrowanej płatności kartą Stripe.'
                : 'Clicking Pay opens Stripe’s encrypted hosted card checkout.'
              : lang === 'pl'
                ? 'Po kliknięciu zostaniesz przekierowany do bezpiecznej płatności BLIK w Stripe.'
                : 'Clicking Pay opens Stripe’s secure hosted BLIK checkout.'}
          </span>
        </div>
      ) : method === 'card_escrow' ? (
        <div className="p-3.5 rounded-2xl bg-surface-bg border border-surface-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
              <Lock className="w-3 h-3 text-nomad-emerald" />
              {lang === 'pl' ? 'Dane karty (Demo Escrow)' : 'Card details (Demo Escrow)'}
            </span>
            <button
              type="button"
              onClick={fillTestCard}
              className="text-[11px] font-bold text-nomad-green hover:underline underline-offset-2"
            >
              {lang === 'pl' ? 'Wypełnij testową kartę' : 'Use test card'}
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
              {lang === 'pl' ? 'Imię i nazwisko na karcie' : 'Cardholder name'}
            </label>
            <input
              type="text"
              autoComplete="cc-name"
              value={form.cardName}
              onChange={(e) => onFormChange({ ...form, cardName: e.target.value })}
              placeholder="Jan Kowalski"
              className="w-full px-3 py-2 rounded-xl border border-surface-border bg-white text-sm text-ink-primary placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-nomad-green"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
              {lang === 'pl' ? 'Numer karty' : 'Card number'}
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="cc-number"
                value={form.cardNumber}
                onChange={(e) => onFormChange({ ...form, cardNumber: formatCardNumber(e.target.value) })}
                placeholder="1234 5678 9012 3456"
                maxLength={19}
                className="w-full pl-3 pr-20 py-2 rounded-xl border border-surface-border bg-white text-sm font-mono tracking-wider text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-nomad-green"
              />
              {detectedBrand && (
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-surface-muted border border-surface-border text-[10px] font-bold text-ink-primary">
                  {detectedBrand}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                {lang === 'pl' ? 'Ważność (MM/RR)' : 'Expiry (MM/YY)'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="cc-exp"
                value={form.cardExpiry}
                onChange={(e) => onFormChange({ ...form, cardExpiry: formatExpiry(e.target.value) })}
                placeholder="MM/YY"
                maxLength={5}
                className="w-full px-3 py-2 rounded-xl border border-surface-border bg-white text-sm font-mono text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-nomad-green"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                CVC / CVV
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="cc-csc"
                value={form.cardCvc}
                onChange={(e) =>
                  onFormChange({ ...form, cardCvc: e.target.value.replace(/\D/g, '').slice(0, 4) })
                }
                placeholder="•••"
                maxLength={4}
                className="w-full px-3 py-2 rounded-xl border border-surface-border bg-white text-sm font-mono text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-nomad-green"
              />
            </div>
          </div>

          <p className="text-[10.5px] text-ink-muted leading-snug">
            {lang === 'pl'
              ? 'Pełny numer karty i kod CVC nie są wysyłane ani zapisywane na serwerze Nomady.'
              : 'Full card numbers and CVC codes are never sent to or stored on Nomady’s server.'}
          </p>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-surface-bg border border-surface-border space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
            <Smartphone className="w-3.5 h-3.5 text-nomad-green" />
            <span>
              {lang === 'pl'
                ? 'Wpisz 6-cyfrowy kod BLIK z aplikacji bankowej.'
                : 'Enter the 6-digit BLIK code from your banking app.'}
            </span>
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={form.blikCode}
            onChange={(e) => onFormChange({ ...form, blikCode: formatBlikCode(e.target.value) })}
            placeholder="000 000"
            maxLength={7}
            aria-label={lang === 'pl' ? 'Kod BLIK' : 'BLIK code'}
            className="w-full px-4 py-2.5 rounded-xl border border-surface-border bg-white text-center font-mono text-xl font-bold tracking-[0.28em] text-ink-primary placeholder:text-ink-muted/45 focus:outline-none focus:ring-2 focus:ring-nomad-green"
          />
          <p className="text-[10.5px] text-ink-muted text-center">
            {lang === 'pl'
              ? 'Po zatwierdzeniu środki zostają bezpiecznie w depozycie Nomady.'
              : 'Funds stay safely held in Nomady Escrow until you confirm pickup.'}
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
