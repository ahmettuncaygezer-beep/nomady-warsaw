import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  Heart,
  History,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  Radio,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EscrowPaymentFields,
  INITIAL_PAYMENT_FORM,
  validatePaymentForm,
  type EscrowPayMethod,
  type PaymentFormState,
} from '../components/EscrowPaymentFields';
import { api } from '../lib/api';
import { PHOTO_ACCEPT_ATTR, validatePhotoFiles } from '../lib/uploadValidation';
import {
  formatMoney,
  pickLang,
  translateCountry,
  translateEventCategory,
  translateNomadStatus,
  translateOrderOrListingStatus,
} from '../i18n/translations';
import { ListingCard } from '../components/ListingCard';
import { UserAvatar } from '../components/UserAvatar';
import { GoogleLogoSvg } from '../components/AuthModal';
import { CustomSelect } from '../components/ui/CustomSelect';
import type { Listing, NomadyEvent, Review, User } from '../types';

interface VisitedCity {
  id: number;
  city: string;
  country: string;
  visited_from: string;
  visited_to: string;
  note: string;
}

interface OrderRow {
  id: number;
  order_code: string;
  order_type: string;
  rent_start: string | null;
  rent_end: string | null;
  unit_price_pln: number;
  delivery_fee_pln: number;
  service_fee_pln: number;
  deposit_pln: number;
  total_pln: number;
  seller_payout_pln: number;
  handover_spot: string;
  payment_method: string;
  payment_status: string;
  payout_status: string;
  stripe_checkout_session_id?: string;
  stripe_payment_intent_id?: string;
  stripe_transfer_id?: string;
  stripe_refund_id?: string;
  refund_amount_pln?: number;
  escrow_release_error?: string;
  status: string;
  listing_id: number;
  title_en: string;
  title_pl: string;
  images: string[];
  district: string;
  seller_name: string;
  buyer_name: string;
}

interface EscrowLedgerEntry {
  id: number;
  order_id: number;
  order_code: string;
  event_type: string;
  amount_pln: number;
  currency: string;
  provider: string;
  provider_ref: string;
  note: string;
  created_at: string;
}

interface EscrowSummary {
  mode: 'live' | 'test' | 'demo';
  stripeConfigured: boolean;
  demoEscrowEnabled: boolean;
  has_stripe_account: boolean;
  onboarding_complete: boolean;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  payout_iban_last4: string;
  held_in_escrow_pln: number;
  awaiting_onboarding_pln: number;
  pending_claim_count: number;
  released_total_pln: number;
  disputed_count: number;
  held_as_buyer_pln: number;
}

interface DashboardPayload {
  user: User;
  visitedCities: VisitedCity[];
  myListings: Listing[];
  boughtOrRented: OrderRow[];
  soldOrRentedOut: OrderRow[];
  myEvents: Array<NomadyEvent & { rsvp_status: string; ticket_code: string }>;
  wishlist: Listing[];
  reviewsReceived: Review[];
  reviewsGiven: Review[];
  escrowSummary?: EscrowSummary;
  stats: {
    citiesCount: number;
    boughtCount: number;
    soldCount: number;
    eventsCount: number;
    savedPln: number;
  };
}

const PRESET_STATUSES = [
  'Open for coffee',
  'Coworking nearby',
  'Selling / swapping gear',
  'Looking for events',
  'Just landed in Warsaw',
];

export const DashboardPage: React.FC = () => {
  const {
    user,
    authLoading,
    setUser,
    refreshMe,
    lang,
    currency,
    siteSettings,
    paymentConfig,
    clearCart,
    districts,
    openAuthThen,
    setVerifyModalOpen,
    logout,
    notify,
    t,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [tab, setTab] = useState<'passport' | 'orders' | 'listings' | 'events' | 'saved' | 'account'>('passport');

  // Where am I right now state
  const [locShared, setLocShared] = useState(false);
  const [locDistrict, setLocDistrict] = useState('Mokotów');
  const [locStatus, setLocStatus] = useState('Open for coffee');
  const [savingLoc, setSavingLoc] = useState(false);

  // Add visited city state
  const [newCity, setNewCity] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [newFrom, setNewFrom] = useState('');
  const [newTo, setNewTo] = useState('');
  const [newNote, setNewNote] = useState('');

  // Account & Security state
  const [profName, setProfName] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profHome, setProfHome] = useState('');
  const [profAvatar, setProfAvatar] = useState('');
  const [savingProf, setSavingProf] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [otpDevCode, setOtpDevCode] = useState<string | null>(null);

  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  // Listing inline price edit
  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState('');

  // Order 48h handover claim, escrow payouts & action confirmations
  const [claimOrderId, setClaimOrderId] = useState<number | null>(null);
  const [claimReason, setClaimReason] = useState('');
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    body: string;
    confirmLabel?: string;
    confirmTone?: 'danger' | 'green';
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<number | null>(null);
  const [pendingDemoPay, setPendingDemoPay] = useState<{
    orderId: number;
    orderCode: string;
    sessionId: string;
    totalPln: number;
  } | null>(null);
  const [demoPayBusy, setDemoPayBusy] = useState(false);
  const [demoPayMethod, setDemoPayMethod] = useState<EscrowPayMethod>('card_escrow');
  const [demoPayForm, setDemoPayForm] = useState<PaymentFormState>(INITIAL_PAYMENT_FORM);
  const [demoPayError, setDemoPayError] = useState<string | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [expandedLedger, setExpandedLedger] = useState<Record<number, { open: boolean; loading: boolean; entries: EscrowLedgerEntry[] }>>({});

  // RODO Data Export & Deletion
  const [exportingData, setExportingData] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteChecked, setConfirmDeleteChecked] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Google Account Link / Unlink state
  const [googleAuthCfg, setGoogleAuthCfg] = useState<{
    googleClientId: string | null;
    googleOAuthEnabled: boolean;
    googleDemoMode: boolean;
  }>({ googleClientId: null, googleOAuthEnabled: false, googleDemoMode: false });
  const [googleLinkBusy, setGoogleLinkBusy] = useState(false);
  const [googleLinkDemoOpen, setGoogleLinkDemoOpen] = useState(false);
  const [googleLinkDemoEmail, setGoogleLinkDemoEmail] = useState('');
  const googleLinkBtnRef = React.useRef<HTMLDivElement | null>(null);

  const eurRate = siteSettings?.eur_rate || 4.3;

  const loadDashboard = async () => {
    try {
      const res = await api<DashboardPayload>('/api/dashboard');
      setData(res);
      setLocShared(Boolean(res.user.location_shared));
      setLocDistrict(res.user.current_district || 'Mokotów');
      setLocStatus(res.user.location_status || 'Open for coffee');
      setProfName(res.user.name || '');
      setProfBio(res.user.bio || '');
      setProfHome(res.user.home_city || '');
      setProfAvatar(res.user.avatar_url || '');
    } catch {
      setData(null);
    }
  };

  useEffect(() => {
    if (user?.id) loadDashboard();
  }, [user?.id]);

  useEffect(() => {
    api<{ googleClientId: string | null; googleOAuthEnabled?: boolean; googleDemoMode: boolean }>('/api/auth/config')
      .then((res) =>
        setGoogleAuthCfg({
          googleClientId: res.googleClientId || null,
          googleOAuthEnabled: Boolean(res.googleOAuthEnabled),
          googleDemoMode: Boolean(res.googleDemoMode),
        })
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (
      tab !== 'account' ||
      !user?.id ||
      user.has_google ||
      !googleAuthCfg.googleClientId ||
      googleAuthCfg.googleOAuthEnabled
    ) {
      return;
    }
    const renderBtn = () => {
      if (!googleLinkBtnRef.current || !window.google?.accounts?.id) return;
      googleLinkBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: googleAuthCfg.googleClientId!,
        callback: async (resp) => {
          if (!resp?.credential) return;
          setGoogleLinkBusy(true);
          try {
            const res = await api<{ user: User }>('/api/auth/google/link', {
              method: 'POST',
              body: JSON.stringify({ credential: resp.credential }),
            });
            setUser(res.user);
            notify(lang === 'pl' ? 'Konto Google zostało połączone.' : 'Google account connected.');
          } catch (err) {
            notify((err as Error).message, 'err');
          } finally {
            setGoogleLinkBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleLinkBtnRef.current, {
        theme: 'outline',
        size: 'medium',
        shape: 'pill',
        text: 'continue_with',
        locale: lang,
        width: 240,
      });
    };

    if (window.google?.accounts?.id) {
      renderBtn();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-nomady-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', renderBtn);
      return () => existing.removeEventListener('load', renderBtn);
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.nomadyGsi = '1';
    script.addEventListener('load', renderBtn);
    document.head.appendChild(script);
    return () => script.removeEventListener('load', renderBtn);
  }, [tab, user?.id, user?.has_google, googleAuthCfg, lang, notify, setUser]);

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (requestedTab && ['passport', 'orders', 'listings', 'events', 'saved', 'account'].includes(requestedTab)) {
      setTab(requestedTab as typeof tab);
    }

    if (!user?.id) return;

    const checkoutState = searchParams.get('checkout');
    const sessionId = searchParams.get('session_id');
    const stripeReturn = searchParams.get('stripe');

    if (checkoutState === 'success' && sessionId) {
      (async () => {
        try {
          const res = await api<{ paid: boolean }>('/api/payments/checkout/verify', {
            method: 'POST',
            body: JSON.stringify({ session_id: sessionId }),
          });
          if (res.paid) {
            clearCart();
            notify(
              lang === 'pl'
                ? 'Płatność zaksięgowana w bezpiecznym depozycie Escrow!'
                : 'Payment secured in Nomady Escrow! Funds release only after you confirm receipt.'
            );
          } else {
            notify(
              lang === 'pl'
                ? 'Płatność jest jeszcze weryfikowana — odśwież za chwilę.'
                : 'Payment verification is pending — please check back shortly.',
              'info'
            );
          }
          await loadDashboard();
        } catch (err) {
          notify((err as Error).message, 'err');
        } finally {
          setTab('orders');
          setSearchParams({ tab: 'orders' }, { replace: true });
        }
      })();
    } else if (checkoutState === 'cancelled') {
      notify(
        lang === 'pl'
          ? 'Płatność anulowana — zamówienie oczekuje w zakładce Zamówienia.'
          : 'Checkout cancelled — your order stays saved as awaiting payment.',
        'info'
      );
      setTab('orders');
      setSearchParams({ tab: 'orders' }, { replace: true });
    } else if (stripeReturn === 'return' || stripeReturn === 'refresh') {
      (async () => {
        try {
          const res = await api<{ releasedPendingCount: number; summary: EscrowSummary }>('/api/payments/connect/claim-pending', {
            method: 'POST',
            body: JSON.stringify({}),
          });
          await refreshMe();
          await loadDashboard();
          if (res.releasedPendingCount > 0) {
            notify(
              lang === 'pl'
                ? `Konto wypłat gotowe! Przelano zaległe środki (${res.releasedPendingCount} zamówień).`
                : `Payout account connected! ${res.releasedPendingCount} pending escrow payout(s) released.`
            );
          } else if (res.summary?.payouts_enabled) {
            notify(lang === 'pl' ? 'Konto wypłat Stripe jest aktywne!' : 'Stripe payout account is active!');
          } else {
            notify(
              lang === 'pl'
                ? 'Dokończ weryfikację konta wypłat w Stripe, aby odblokować przelewy.'
                : 'Finish Stripe payout onboarding to enable automatic transfers.',
              'info'
            );
          }
        } catch (err) {
          notify((err as Error).message, 'err');
        } finally {
          setSearchParams({ tab: requestedTab || 'account' }, { replace: true });
        }
      })();
    }
  }, [user?.id, searchParams]);

  useEffect(() => {
    if (!deleteModalOpen && claimOrderId === null && !confirmAction && !pendingDemoPay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteModalOpen) setDeleteModalOpen(false);
      else if (claimOrderId !== null) setClaimOrderId(null);
      else if (confirmAction && !confirmBusy) setConfirmAction(null);
      else if (pendingDemoPay && !demoPayBusy) {
        setPendingDemoPay(null);
        setDemoPayError(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [deleteModalOpen, claimOrderId, confirmAction, confirmBusy, pendingDemoPay, demoPayBusy]);

  if (authLoading) {
    return (
      <div className="pt-24 max-w-7xl mx-auto px-4 space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-surface-border animate-pulse" />
        <div className="h-36 rounded-3xl bg-white border border-surface-border animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="pt-28 pb-24 max-w-lg mx-auto px-4 text-center space-y-4">
        <Compass className="w-12 h-12 text-nomad-green mx-auto" />
        <h1 className="font-display text-2xl font-extrabold">{t.dash.title}</h1>
        <p className="text-sm text-ink-secondary">{t.auth.subtitle}</p>
        <button
          type="button"
          onClick={() => openAuthThen()}
          className="px-6 py-3 rounded-full bg-nomad-green text-white text-sm font-bold"
        >
          {t.nav.signIn}
        </button>
      </div>
    );
  }

  const handleSaveLocation = async (nextShared?: boolean) => {
    setSavingLoc(true);
    const targetShared = nextShared !== undefined ? nextShared : locShared;
    try {
      const res = await api<{ user: User }>('/api/dashboard/location', {
        method: 'PATCH',
        body: JSON.stringify({
          location_shared: targetShared,
          current_district: locDistrict,
          location_status: locStatus,
        }),
      });
      setUser(res.user);
      setLocShared(Boolean(res.user.location_shared));
      notify(
        targetShared
          ? lang === 'pl'
            ? `Jesteś widoczny na Żywej Mapie w: ${locDistrict}`
            : `Live on Warsaw Map in ${locDistrict}!`
          : lang === 'pl'
            ? 'Ukryto na mapie'
            : 'Location hidden from Live Map',
        'info'
      );
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSavingLoc(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    const { valid, error } = validatePhotoFiles([file], lang);
    if (error) notify(error, 'err');
    if (!valid.length) return;

    try {
      const fd = new FormData();
      fd.append('files', valid[0]);
      const up = await api<{ urls: string[] }>('/api/upload', { method: 'POST', body: fd });
      if (up.urls?.[0]) {
        setProfAvatar(up.urls[0]);
        const res = await api<{ user: User }>('/api/dashboard/profile', {
          method: 'PATCH',
          body: JSON.stringify({ avatar_url: up.urls[0] }),
        });
        setUser(res.user);
        notify(lang === 'pl' ? 'Zdjęcie profilowe zaktualizowane!' : 'Avatar updated!');
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProf(true);
    try {
      const res = await api<{ user: User }>('/api/dashboard/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profName, bio: profBio, home_city: profHome, avatar_url: profAvatar }),
      });
      setUser(res.user);
      notify(lang === 'pl' ? 'Profil zapisany!' : 'Profile updated!');
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSavingProf(false);
    }
  };

  const handleSendOtp = async () => {
    try {
      const res = await api<{ devCode?: string }>('/api/auth/send-otp', { method: 'POST' });
      setOtpDevCode(res.devCode || null);
      notify(lang === 'pl' ? 'Kod 6-cyfrowy wygenerowany' : '6-digit verification code sent', 'info');
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ code: otpCode }),
      });
      setUser(res.user);
      setOtpCode('');
      setOtpDevCode(null);
      notify(lang === 'pl' ? 'Konto zweryfikowane!' : 'Account verified!');
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass !== confirmPass) {
      notify(lang === 'pl' ? 'Hasła nie pasują do siebie.' : 'New passwords do not match.', 'err');
      return;
    }
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
      notify(lang === 'pl' ? 'Hasło zmienione!' : 'Password updated successfully!');
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/dashboard/cities', {
        method: 'POST',
        body: JSON.stringify({
          city: newCity,
          country: newCountry,
          visited_from: newFrom,
          visited_to: newTo,
          note: newNote,
        }),
      });
      setNewCity('');
      setNewCountry('');
      setNewFrom('');
      setNewTo('');
      setNewNote('');
      notify(lang === 'pl' ? 'Dodano miasto do paszportu!' : 'City added to your Passport!');
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleDeleteCity = (cid: number) => {
    setConfirmAction({
      title: lang === 'pl' ? 'Usunąć miasto z paszportu?' : 'Remove city from Passport?',
      body:
        lang === 'pl'
          ? 'Wybrane miasto zostanie usunięte z Twojej historii podróży.'
          : 'This visited city entry will be removed from your travel history.',
      onConfirm: async () => {
        try {
          await api(`/api/dashboard/cities/${cid}`, { method: 'DELETE' });
          notify(lang === 'pl' ? 'Usunięto miasto' : 'City removed', 'info');
          loadDashboard();
        } catch (err) {
          notify((err as Error).message, 'err');
        }
      },
    });
  };

  const handleOrderStatus = async (orderId: number, nextStatus: string, reasonText?: string) => {
    try {
      const res = await api<{
        order: OrderRow;
        payout?: { status?: string; transferId?: string };
        refundAmountPln?: number;
      }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(reasonText ? { status: nextStatus, reason: reasonText } : { status: nextStatus }),
      });
      if (nextStatus === 'completed') {
        const payoutStatus = res.payout?.status;
        const paidOut = Number(res.order?.seller_payout_pln || (res.order?.unit_price_pln + (res.order?.delivery_fee_pln || 0)) || 0);
        if (payoutStatus === 'released') {
          notify(
            lang === 'pl'
              ? `Odbiór potwierdzony — ${formatMoney(paidOut, currency, eurRate)} przekazano sprzedawcy!`
              : `Receipt confirmed — ${formatMoney(paidOut, currency, eurRate)} released to seller!`
          );
        } else if (payoutStatus === 'awaiting_seller_onboarding') {
          notify(
            lang === 'pl'
              ? 'Odbiór potwierdzony! Środki czekają bezpiecznie w Escrow na podłączenie konta wypłat przez sprzedawcę.'
              : 'Receipt confirmed! Funds stay held safely until the seller connects their payout account.',
            'info'
          );
        } else {
          notify(
            lang === 'pl'
              ? 'Odbiór potwierdzony — zamówienie zakończone!'
              : 'Handover confirmed — order completed!',
            'info'
          );
        }
      } else if (nextStatus === 'confirmed') {
        notify(lang === 'pl' ? 'Zamówienie zaakceptowane!' : 'Order accepted & confirmed!', 'info');
      } else if (nextStatus === 'disputed') {
        notify(
          lang === 'pl'
            ? 'Zgłoszenie 48h zapisane — wypłata środków w Escrow zamrożona do decyzji.'
            : '48h dispute submitted — escrow payout frozen pending review.',
          'info'
        );
      } else if (nextStatus === 'cancelled' && (res.refundAmountPln || res.order?.refund_amount_pln || 0) > 0) {
        const rfAmt = res.refundAmountPln || res.order?.refund_amount_pln || 0;
        notify(
          lang === 'pl'
            ? `Zamówienie anulowane — pełny zwrot ${formatMoney(rfAmt, currency, eurRate)} został zlecony.`
            : `Order cancelled — ${formatMoney(rfAmt, currency, eurRate)} refund initiated.`,
          'info'
        );
      } else {
        notify(
          lang === 'pl'
            ? `Status zamówienia: ${translateOrderOrListingStatus(nextStatus, lang)}`
            : `Order ${nextStatus}`,
          'info'
        );
      }
      await loadDashboard();
      if (expandedLedger[orderId]?.open) {
        api<{ entries: EscrowLedgerEntry[] }>(`/api/payments/orders/${orderId}/ledger`)
          .then((lRes) => {
            setExpandedLedger((s) => ({ ...s, [orderId]: { open: true, loading: false, entries: lRes.entries || [] } }));
          })
          .catch(() => {});
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const requestConfirmHandover = (o: OrderRow) => {
    const sellerGets = Number(o.seller_payout_pln || (o.unit_price_pln + (o.delivery_fee_pln || 0)));
    const depositNote =
      Number(o.deposit_pln || 0) > 0
        ? lang === 'pl'
          ? ` Kaucja (${formatMoney(o.deposit_pln, currency, eurRate)}) zostanie automatycznie zwrócona na Twoją kartę/konto.`
          : ` Your security deposit (${formatMoney(o.deposit_pln, currency, eurRate)}) will also be refunded automatically.`
        : '';
    const isCashOrder = o.payment_method === 'cash_escrow';
    setConfirmAction({
      title: isCashOrder
        ? lang === 'pl' ? 'Potwierdzić odbiór zamówienia?' : 'Confirm handover completion?'
        : lang === 'pl' ? 'Potwierdzić odbiór i zwolnić środki?' : 'Confirm receipt & release payout?',
      body: isCashOrder
        ? lang === 'pl'
          ? `Potwierdzasz odbiór przedmiotu (${pickLang(o.title_en, o.title_pl, lang)}) i rozliczenie gotówkowe ze sprzedawcą.`
          : `Confirm that you received "${pickLang(o.title_en, o.title_pl, lang)}" and completed cash settlement with ${o.seller_name}.`
        : lang === 'pl'
          ? `Potwierdzasz, że przedmiot (${pickLang(o.title_en, o.title_pl, lang)}) jest zgodny z opisem. Platforma Nomady przekaże ${formatMoney(sellerGets, currency, eurRate)} sprzedawcy.${depositNote}`
          : `Confirm that "${pickLang(o.title_en, o.title_pl, lang)}" matches the listing. Nomady will release ${formatMoney(sellerGets, currency, eurRate)} to ${o.seller_name}.${depositNote}`,
      confirmLabel: isCashOrder
        ? lang === 'pl' ? 'Tak, potwierdzam odbiór' : 'Confirm Handover'
        : lang === 'pl' ? 'Tak, potwierdzam odbiór' : 'Confirm Receipt & Release',
      confirmTone: 'green',
      onConfirm: async () => {
        await handleOrderStatus(o.id, 'completed');
      },
    });
  };

  const handlePayOrder = async (o: OrderRow) => {
    setPayingOrderId(o.id);
    try {
      const res = await api<{
        checkout: {
          mode: 'stripe' | 'demo_escrow';
          url?: string;
          sessionId: string;
          totalPln: number;
        };
      }>('/api/payments/checkout', {
        method: 'POST',
        body: JSON.stringify({ order_ids: [o.id], payment_method: o.payment_method || 'card_escrow' }),
      });
      if (res.checkout.mode === 'stripe' && res.checkout.url) {
        window.location.href = res.checkout.url;
        return;
      }
      setDemoPayMethod(o.payment_method === 'blik_escrow' ? 'blik_escrow' : 'card_escrow');
      setDemoPayForm(INITIAL_PAYMENT_FORM);
      setDemoPayError(null);
      setPendingDemoPay({
        orderId: o.id,
        orderCode: o.order_code,
        sessionId: res.checkout.sessionId,
        totalPln: res.checkout.totalPln || o.total_pln,
      });
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleConfirmDemoOrderPay = async () => {
    if (!pendingDemoPay) return;
    const validation = validatePaymentForm(demoPayMethod, demoPayForm, lang);
    if (!validation.ok) {
      setDemoPayError(validation.error);
      return;
    }
    setDemoPayError(null);
    setDemoPayBusy(true);
    try {
      await api('/api/payments/demo-pay', {
        method: 'POST',
        body: JSON.stringify({
          order_ids: [pendingDemoPay.orderId],
          session_id: pendingDemoPay.sessionId,
          payment_method: demoPayMethod,
          card_brand: validation.cardBrand,
          card_last4: validation.cardLast4,
        }),
      });
      setPendingDemoPay(null);
      setDemoPayForm(INITIAL_PAYMENT_FORM);
      setDemoPayError(null);
      notify(
        lang === 'pl'
          ? `Płatność (${validation.summary}) przyjęta — środki chronione w Escrow Nomady!`
          : `Paid via ${validation.summary} — funds held safely in Nomady Escrow!`
      );
      await loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setDemoPayBusy(false);
    }
  };

  const handleConnectPayout = async () => {
    setConnectBusy(true);
    try {
      const res = await api<{
        mode: 'stripe' | 'demo';
        url?: string;
        releasedPendingCount?: number;
      }>('/api/payments/connect/onboard', {
        method: 'POST',
        body: JSON.stringify({ origin: typeof window !== 'undefined' ? window.location.origin : undefined }),
      });
      if (res.mode === 'stripe' && res.url) {
        window.location.href = res.url;
        return;
      }
      await refreshMe();
      await loadDashboard();
      notify(
        res.releasedPendingCount && res.releasedPendingCount > 0
          ? lang === 'pl'
            ? `Konto wypłat aktywne! Przelano oczekujące wypłaty (${res.releasedPendingCount}).`
            : `Payout account active! Released ${res.releasedPendingCount} pending payout(s).`
          : lang === 'pl'
            ? 'Konto wypłat (Demo Escrow) zostało połączone!'
            : 'Payout account connected (Demo Escrow)!'
      );
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setConnectBusy(false);
    }
  };

  const handleOpenStripeDashboard = async () => {
    setConnectBusy(true);
    try {
      const res = await api<{ mode: 'stripe' | 'demo'; url?: string }>('/api/payments/connect/dashboard', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res.mode === 'stripe' && res.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      } else {
        notify(lang === 'pl' ? 'Konto wypłat działa w trybie Demo Escrow.' : 'Payout account is active in Demo Escrow mode.', 'info');
      }
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setConnectBusy(false);
    }
  };

  const handleClaimPendingPayouts = async () => {
    setConnectBusy(true);
    try {
      const res = await api<{ releasedPendingCount: number }>('/api/payments/connect/claim-pending', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadDashboard();
      notify(
        res.releasedPendingCount > 0
          ? lang === 'pl'
            ? `Wypłacono ${res.releasedPendingCount} oczekujących transakcji!`
            : `Released ${res.releasedPendingCount} pending payout(s) to your account!`
          : lang === 'pl'
            ? 'Brak oczekujących wypłat do odbioru.'
            : 'No pending payouts ready to claim.',
        'info'
      );
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setConnectBusy(false);
    }
  };

  const toggleOrderLedger = async (orderId: number) => {
    const prev = expandedLedger[orderId];
    if (prev?.open) {
      setExpandedLedger((s) => ({ ...s, [orderId]: { ...s[orderId], open: false } }));
      return;
    }
    setExpandedLedger((s) => ({ ...s, [orderId]: { open: true, loading: true, entries: prev?.entries || [] } }));
    try {
      const res = await api<{ entries: EscrowLedgerEntry[] }>(`/api/payments/orders/${orderId}/ledger`);
      setExpandedLedger((s) => ({ ...s, [orderId]: { open: true, loading: false, entries: res.entries || [] } }));
    } catch (err) {
      setExpandedLedger((s) => ({ ...s, [orderId]: { open: false, loading: false, entries: [] } }));
      notify((err as Error).message, 'err');
    }
  };

  const requestCancelOrder = (o: OrderRow) => {
    const willRefund = o.payment_status === 'held_in_escrow';
    setConfirmAction({
      title: lang === 'pl' ? 'Anulować zamówienie?' : 'Cancel this order?',
      body: willRefund
        ? lang === 'pl'
          ? `Anulowanie zleci pełny zwrot ${formatMoney(o.total_pln, currency, eurRate)} ze środków Escrow na rzecz kupującego i przywróci ofertę.`
          : `Cancelling will refund ${formatMoney(o.total_pln, currency, eurRate)} from Escrow back to the buyer and reactivate the listing.`
        : lang === 'pl'
          ? 'Anulowanie zwolni rezerwację i przywróci ogłoszenie (jeśli było zarezerwowane).'
          : 'Cancelling releases the reservation and makes any exclusive item active again.',
      confirmLabel: lang === 'pl' ? 'Tak, anuluj' : 'Yes, Cancel',
      confirmTone: 'danger',
      onConfirm: async () => {
        await handleOrderStatus(o.id, 'cancelled');
      },
    });
  };

  const handleToggleListingStatus = async (l: Listing) => {
    try {
      const nextStatus = l.status === 'active' ? 'paused' : 'active';
      await api(`/api/listings/${l.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify(
        lang === 'pl'
          ? `Ogłoszenie: ${translateOrderOrListingStatus(nextStatus, lang)}`
          : `Listing ${nextStatus}`,
        'info'
      );
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleSaveListingPrice = async (lid: number, isRentOnly: boolean) => {
    const numVal = Number(editingPriceVal);
    if (!Number.isFinite(numVal) || numVal < 1) {
      notify(lang === 'pl' ? 'Cena musi wynosić co najmniej 1 PLN.' : 'Price must be at least 1 PLN.', 'err');
      return;
    }
    try {
      await api(`/api/listings/${lid}`, {
        method: 'PATCH',
        body: JSON.stringify(
          isRentOnly ? { rent_daily_pln: numVal } : { price_pln: numVal }
        ),
      });
      setEditingPriceId(null);
      notify(lang === 'pl' ? 'Cena zaktualizowana' : 'Price updated');
      loadDashboard();
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  };

  const handleDeleteListing = (lid: number) => {
    setConfirmAction({
      title: lang === 'pl' ? 'Usunąć ogłoszenie?' : 'Delete listing?',
      body:
        lang === 'pl'
          ? 'Tej operacji nie można cofnąć. Ogłoszenia z historią zamówień należy wstrzymać zamiast usuwać.'
          : 'This permanently removes the listing. Listings with order history can be paused instead.',
      onConfirm: async () => {
        try {
          await api(`/api/listings/${lid}`, { method: 'DELETE' });
          notify(lang === 'pl' ? 'Ogłoszenie usunięte' : 'Listing deleted', 'info');
          loadDashboard();
        } catch (err) {
          notify((err as Error).message, 'err');
        }
      },
    });
  };

  const handleExportRodo = async () => {
    setExportingData(true);
    try {
      const payload = await api<Record<string, unknown>>('/api/dashboard/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nomady-rodo-data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(lang === 'pl' ? 'Pobrano kopię danych (RODO)' : 'Personal RODO data downloaded!');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (user?.has_password === false && !confirmDeleteChecked) {
      notify(lang === 'pl' ? 'Potwierdź trwałe usunięcie konta.' : 'Please tick the confirmation checkbox.', 'err');
      return;
    }
    setDeletingAccount(true);
    try {
      await api('/api/dashboard/account', {
        method: 'DELETE',
        body: JSON.stringify(
          user?.has_password === false
            ? { confirm_delete: true }
            : { password: deletePassword }
        ),
      });
      setDeleteModalOpen(false);
      setDeletePassword('');
      setConfirmDeleteChecked(false);
      clearCart();
      await refreshMe();
      setUser(null);
      notify(lang === 'pl' ? 'Konto zostało trwale usunięte zgodnie z RODO.' : 'Account permanently deleted under GDPR.', 'info');
      navigate('/');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setDeletingAccount(false);
    }
  };

  const stats = data?.stats || { citiesCount: 0, boughtCount: 0, soldCount: 0, eventsCount: 0, savedPln: 0 };

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 space-y-5 sm:space-y-8">
        {/* Nomad Passport Header */}
        <div className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border shadow-airbnb grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-center">
          <div className="lg:col-span-5 space-y-2.5 sm:space-y-0">
            <div className="flex items-center gap-3.5 sm:gap-4">
              <UserAvatar
                src={user.avatar_url}
                name={user.name}
                sizeClass="w-14 h-14 sm:w-20 sm:h-20 text-lg sm:text-2xl border-2 sm:border-4 border-surface-bg shadow-sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-xl sm:text-3xl font-extrabold truncate">{user.name}</h1>
                  {Boolean(user.verified) ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[11px] font-bold">
                      <ShieldCheck className="w-3.5 h-3.5" /> {lang === 'pl' ? 'Zweryfikowany' : 'Verified'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVerifyModalOpen(true, undefined, user.email_verified && !user.phone_verified ? 'sms' : 'email')}
                      className="px-2.5 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition"
                    >
                      {lang === 'pl'
                        ? `Zweryfikuj (${(user.email_verified ? 1 : 0) + (user.phone_verified ? 1 : 0)}/2) →`
                        : `Verify (${(user.email_verified ? 1 : 0) + (user.phone_verified ? 1 : 0)}/2) →`}
                    </button>
                  )}
                </div>
                <p className="text-xs text-ink-muted mt-0.5 leading-snug">
                  {user.home_city} → {lang === 'pl' ? 'Warszawa' : 'Warsaw'} ({locDistrict}) ·{' '}
                  {Number(user.rating_count || 0) > 0
                    ? `${Number(user.rating_avg || 5).toFixed(2)} ★`
                    : lang === 'pl'
                      ? 'Nowe konto'
                      : 'New'}
                </p>
                {user.bio && <p className="hidden sm:block text-xs text-ink-secondary mt-2 line-clamp-2">{user.bio}</p>}
              </div>
            </div>
            {user.bio && (
              <p className="sm:hidden text-xs text-ink-secondary leading-relaxed">{user.bio}</p>
            )}
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
            {[
              { label: t.dash.visitedCities, value: stats.citiesCount },
              { label: lang === 'pl' ? 'Zamówienia' : 'Orders', value: stats.boughtCount },
              { label: lang === 'pl' ? 'Sprzedane' : 'Sold', value: stats.soldCount },
              { label: t.nav.events, value: stats.eventsCount },
              { label: t.dash.savingsLabel, value: formatMoney(stats.savedPln, currency, eurRate), accent: true },
            ].map((s) => (
              <div
                key={s.label}
                className={`p-3 sm:p-3.5 rounded-2xl border ${
                  s.accent
                    ? 'col-span-2 sm:col-span-1 bg-nomad-emerald/[0.08] border-nomad-emerald/25 flex items-center justify-between sm:flex-col sm:items-stretch'
                    : 'bg-surface-bg border-surface-border sm:flex sm:flex-col sm:justify-between'
                }`}
              >
                <div className={`font-display text-lg sm:text-xl font-extrabold ${s.accent ? 'text-nomad-emerald order-2' : 'text-ink-primary'}`}>
                  {s.value}
                </div>
                <div className={`text-[11px] font-semibold mt-0.5 leading-tight ${s.accent ? 'text-nomad-emerald/90 order-1' : 'text-ink-muted'}`}>
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* LIVE "Where am I right now?" Presence Switch */}
        <div
          className={`p-4 sm:p-8 rounded-3xl border transition shadow-sm ${
            locShared
              ? 'bg-gradient-to-br from-[#182922] via-[#17211E] to-[#141311] text-white border-nomad-emerald/40'
              : 'bg-white text-ink-primary border-surface-border'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                    <Radio className={`w-4 h-4 ${locShared ? 'text-emerald-400' : 'text-ink-muted'}`} />
                    <span className={locShared ? 'text-emerald-300' : 'text-ink-muted'}>
                      {locShared ? t.dash.liveOn : t.dash.liveOff}
                    </span>
                  </div>
                  <h2 className={`font-display text-xl sm:text-2xl font-extrabold ${locShared ? 'text-white' : 'text-ink-primary'}`}>
                    {t.dash.whereAmITitle}
                  </h2>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={locShared}
                  disabled={savingLoc}
                  onClick={() => handleSaveLocation(!locShared)}
                  aria-label={
                    locShared
                      ? lang === 'pl' ? 'Wyłącz widoczność' : 'Turn OFF live visibility'
                      : lang === 'pl' ? 'Włącz widoczność' : 'Turn ON live visibility'
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-nomad-emerald/50 ${
                    locShared ? 'bg-nomad-emerald' : 'bg-surface-border'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      locShared ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className={`text-xs sm:text-sm leading-relaxed ${locShared ? 'text-white/80' : 'text-ink-secondary'}`}>
                {t.dash.whereAmIDesc}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2.5">
              <div className="w-full lg:w-40 shrink-0">
                <CustomSelect
                  value={locDistrict}
                  onChange={setLocDistrict}
                  ariaLabel={lang === 'pl' ? 'Dzielnica Warszawy' : 'Warsaw District'}
                  minMenuWidth={230}
                  searchPlaceholder={lang === 'pl' ? 'Szukaj dzielnicy...' : 'Search district...'}
                  triggerClassName="w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white text-ink-primary border border-surface-border"
                  options={districts.map((d) => ({
                    value: d.name,
                    label: d.name,
                    description: lang === 'pl' ? d.vibe_pl : d.vibe_en,
                  }))}
                />
              </div>

              <div className="w-full lg:w-52 shrink-0">
                <CustomSelect
                  value={locStatus}
                  onChange={setLocStatus}
                  ariaLabel={lang === 'pl' ? 'Twój status' : 'Your Live Status'}
                  searchable={false}
                  minMenuWidth={230}
                  triggerClassName="w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white text-ink-primary border border-surface-border"
                  options={PRESET_STATUSES.map((st) => ({
                    value: st,
                    label: translateNomadStatus(st, lang),
                  }))}
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-2 lg:flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingLoc}
                  onClick={() => handleSaveLocation(locShared)}
                  className="px-4 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-extrabold whitespace-nowrap text-center transition"
                >
                  {t.dash.saveLocation}
                </button>

                <Link
                  to="/map"
                  className={`px-4 py-2.5 rounded-full text-xs font-bold text-center border whitespace-nowrap transition ${
                    locShared ? 'bg-white/10 border-white/40 text-white hover:bg-white/20' : 'border-surface-border text-ink-primary hover:bg-surface-muted'
                  }`}
                >
                  {t.nav.map} →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Navigation Tabs */}
        <div className="sticky top-14 sm:static z-20 -mx-3.5 px-3.5 py-2 bg-surface-bg/95 backdrop-blur-md border-b border-surface-border/70 sm:border-0 sm:bg-transparent sm:mx-0 sm:px-0 sm:py-0">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mobile-scroll-fade snap-x pr-6 pb-0.5 sm:flex-wrap sm:overflow-visible sm:pr-0">
            {[
              { id: 'passport', label: t.dash.tabPassport, shortLabel: lang === 'pl' ? 'Paszport' : 'Passport', icon: Globe },
              {
                id: 'orders',
                label: `${t.dash.tabOrders} (${(data?.boughtOrRented.length || 0) + (data?.soldOrRentedOut.length || 0)})`,
                shortLabel: `${lang === 'pl' ? 'Zamówienia' : 'Orders'} (${(data?.boughtOrRented.length || 0) + (data?.soldOrRentedOut.length || 0)})`,
                icon: Package,
              },
              {
                id: 'listings',
                label: `${t.dash.tabListings} (${data?.myListings.length || 0})`,
                shortLabel: `${lang === 'pl' ? 'Oferty' : 'Listings'} (${data?.myListings.length || 0})`,
                icon: Store,
              },
              {
                id: 'events',
                label: `${t.dash.tabEvents} (${data?.myEvents.length || 0})`,
                shortLabel: `${lang === 'pl' ? 'Wydarzenia' : 'Events'} (${data?.myEvents.length || 0})`,
                icon: Calendar,
              },
              {
                id: 'saved',
                label: `${t.dash.tabSaved} (${data?.wishlist.length || 0})`,
                shortLabel: `${lang === 'pl' ? 'Zapisane' : 'Saved'} (${data?.wishlist.length || 0})`,
                icon: Heart,
              },
              {
                id: 'account',
                label: lang === 'pl' ? 'Konto i bezpieczeństwo' : 'Account & Security',
                shortLabel: lang === 'pl' ? 'Konto' : 'Account',
                icon: KeyRound,
              },
            ].map((tb) => {
              const Icon = tb.icon;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setTab(tb.id as typeof tab)}
                  className={`snap-start inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full text-xs font-bold border shrink-0 transition ${
                    tab === tb.id
                      ? 'bg-ink-primary text-white border-ink-primary shadow-sm'
                      : 'bg-white text-ink-secondary border-surface-border hover:text-ink-primary'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="xl:hidden">{tb.shortLabel}</span>
                  <span className="hidden xl:inline">{tb.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Passport */}
        {tab === 'passport' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <h3 className="font-display font-bold text-lg">{t.dash.visitedCities}</h3>
              {(data?.visitedCities || []).length === 0 ? (
                <div className="p-8 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted">
                  {lang === 'pl' ? 'Brak dodanych miast — dodaj pierwsze obok!' : 'No cities logged yet — add your first city on the right!'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(data?.visitedCities || []).map((c) => (
                    <div key={c.id} className="p-5 rounded-2xl bg-white border border-surface-border space-y-2 relative">
                      <button
                        type="button"
                        onClick={() => handleDeleteCity(c.id)}
                        className="absolute top-3 right-3 text-ink-muted hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex items-center gap-2 text-xs font-bold text-nomad-green">
                        <MapPin className="w-3.5 h-3.5" /> {translateCountry(c.country, lang)}
                      </div>
                      <div className="font-display font-bold text-lg">{c.city === 'Warsaw' && lang === 'pl' ? 'Warszawa' : c.city}</div>
                      <div className="text-[11px] font-semibold text-ink-muted">
                        {c.visited_from || '—'} → {c.visited_to === 'Present' && lang === 'pl' ? 'Obecnie' : c.visited_to || '—'}
                      </div>
                      {c.note && <p className="text-xs text-ink-secondary">{c.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleAddCity} className="lg:col-span-5 p-4 sm:p-6 rounded-3xl bg-white border border-surface-border space-y-3 self-start">
              <h3 className="font-display font-bold text-base flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-nomad-green" /> {t.dash.addCity}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder={lang === 'pl' ? 'Miasto (np. Lizbona)' : 'City (e.g. Lisbon)'} className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm" />
                <input required value={newCountry} onChange={(e) => setNewCountry(e.target.value)} placeholder={lang === 'pl' ? 'Kraj' : 'Country'} className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={newFrom} onChange={(e) => setNewFrom(e.target.value)} placeholder={lang === 'pl' ? 'Od (RRRR-MM)' : 'From (YYYY-MM)'} className="px-3.5 py-2.5 rounded-xl border border-surface-border text-xs" />
                <input value={newTo} onChange={(e) => setNewTo(e.target.value)} placeholder={lang === 'pl' ? 'Do (RRRR-MM)' : 'To (YYYY-MM)'} className="px-3.5 py-2.5 rounded-xl border border-surface-border text-xs" />
              </div>
              <input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder={lang === 'pl' ? 'Notatka lub dzielnica coworking...' : 'Memory or coworking note...'} className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm" />
              <button type="submit" className="w-full py-3 rounded-2xl bg-ink-primary text-white text-xs font-bold">
                {t.dash.addCity}
              </button>
            </form>
          </div>
        )}

        {/* Tab 2: Buyer & Seller Orders + Escrow Ledger */}
        {tab === 'orders' && (
          <div className="space-y-8">
            {/* Escrow & Payout Summary Bar */}
            {data?.escrowSummary && (
              <div className="p-4 sm:p-5 rounded-3xl bg-white border border-surface-border space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-nomad-greenSoft text-nomad-green flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-nomad-green flex items-center gap-2">
                        {lang === 'pl' ? 'Bezpieczny Depozyt Escrow' : 'Nomady Escrow & Seller Payouts'}
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-surface-bg border border-surface-border text-ink-secondary">
                          {data.escrowSummary.mode === 'live'
                            ? 'Stripe Live'
                            : data.escrowSummary.mode === 'test'
                              ? 'Stripe Test'
                              : 'Demo Escrow'}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? 'Środki pozostają na koncie platformy aż kupujący potwierdzi odbiór.'
                          : 'Buyer funds stay securely in Nomady platform escrow until receipt is confirmed.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {data.escrowSummary.pending_claim_count > 0 && data.escrowSummary.payouts_enabled && (
                      <button
                        type="button"
                        disabled={connectBusy}
                        onClick={handleClaimPendingPayouts}
                        className="px-3.5 py-2 rounded-full bg-nomad-green text-white text-xs font-bold hover:opacity-90"
                      >
                        {lang === 'pl'
                          ? `Odbierz ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)}`
                          : `Claim ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)}`}
                      </button>
                    )}
                    {!data.escrowSummary.payouts_enabled ? (
                      <button
                        type="button"
                        disabled={connectBusy}
                        onClick={handleConnectPayout}
                        className="px-4 py-2 rounded-full bg-ink-primary hover:bg-nomad-green text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        {connectBusy
                          ? '...'
                          : lang === 'pl' ? 'Podłącz konto wypłat' : 'Connect Payout Account'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={connectBusy}
                        onClick={handleOpenStripeDashboard}
                        className="px-3.5 py-2 rounded-full border border-nomad-green/30 bg-nomad-greenSoft text-nomad-green text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {lang === 'pl' ? 'Konto wypłat aktywne' : 'Payouts Active'}
                        {data.escrowSummary.payout_iban_last4 && ` · ••${data.escrowSummary.payout_iban_last4}`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                    <div className="text-[11px] text-ink-muted font-semibold">
                      {lang === 'pl' ? 'Twoje środki w Escrow' : 'Held (Your Purchases)'}
                    </div>
                    <div className="font-display font-extrabold text-base mt-0.5">
                      {formatMoney(data.escrowSummary.held_as_buyer_pln || 0, currency, eurRate)}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                    <div className="text-[11px] text-ink-muted font-semibold">
                      {lang === 'pl' ? 'W drodze (Sprzedawca)' : 'Pending Release (Seller)'}
                    </div>
                    <div className="font-display font-extrabold text-base mt-0.5 text-amber-700">
                      {formatMoney(data.escrowSummary.held_in_escrow_pln || 0, currency, eurRate)}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border">
                    <div className="text-[11px] text-ink-muted font-semibold">
                      {lang === 'pl' ? 'Czeka na Twoje konto' : 'Awaiting Onboarding'}
                    </div>
                    <div className="font-display font-extrabold text-base mt-0.5 text-nomad-green">
                      {formatMoney(data.escrowSummary.awaiting_onboarding_pln || 0, currency, eurRate)}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-nomad-emerald/[0.08] border border-nomad-emerald/25">
                    <div className="text-[11px] text-nomad-emerald font-semibold">
                      {lang === 'pl' ? 'Wypłacono łącznie' : 'Total Paid Out'}
                    </div>
                    <div className="font-display font-extrabold text-base mt-0.5 text-nomad-emerald">
                      {formatMoney(data.escrowSummary.released_total_pln || 0, currency, eurRate)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h3 className="font-display font-bold text-lg">
                {lang === 'pl' ? 'Kupione i wynajęte (Kupujący)' : 'Bought & Rented (As Buyer)'}
              </h3>
              {(data?.boughtOrRented || []).length === 0 ? (
                <div className="p-8 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted flex items-center justify-between">
                  <span>{lang === 'pl' ? 'Brak zakupów i wynajmów.' : 'No purchases or rentals yet.'}</span>
                  <Link to="/marketplace" className="px-4 py-2 rounded-full bg-ink-primary text-white text-xs font-bold">{t.nav.marketplace}</Link>
                </div>
              ) : (
                data?.boughtOrRented.map((o) => {
                  const ledgerState = expandedLedger[o.id];
                  const isPaidOnline = ['held_in_escrow', 'held_awaiting_seller_payout', 'released_to_seller'].includes(o.payment_status);
                  const canConfirmHandover =
                    (o.status === 'confirmed' || o.status === 'active') &&
                    (o.payment_status === 'held_in_escrow' || o.payment_status === 'pay_on_handover');
                  const payTone =
                    o.payment_status === 'released_to_seller'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : o.payment_status === 'held_in_escrow' || o.payment_status === 'held_awaiting_seller_payout'
                        ? 'bg-nomad-greenSoft text-nomad-green border-nomad-green/25'
                        : o.payment_status === 'disputed_held'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : o.payment_status === 'refunded'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-surface-bg text-ink-secondary border-surface-border';
                  return (
                  <div key={o.id} className="p-4 sm:p-5 rounded-2xl bg-white border border-surface-border space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <img src={o.images?.[0] || '/media/products/prod_01.jpg'} alt={o.title_en} className="w-20 h-16 rounded-xl object-cover shrink-0" />
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="uppercase text-nomad-green">{translateOrderOrListingStatus(o.order_type, lang)}</span>
                            <span>·</span>
                            <span className="font-mono text-ink-muted">{o.order_code}</span>
                            <span className={`px-2 py-0.5 rounded-full ${
                              o.status === 'completed'
                                ? 'bg-nomad-emerald/15 text-nomad-emerald'
                                : o.status === 'disputed' || o.status === 'cancelled'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}>
                              {translateOrderOrListingStatus(o.status, lang)}
                            </span>
                            {o.payment_status && (
                              <span className={`px-2 py-0.5 rounded-full border ${payTone}`}>
                                {translateOrderOrListingStatus(o.payment_status, lang)}
                              </span>
                            )}
                          </div>
                          <Link to={`/listing/${o.listing_id}`} className="font-bold text-sm hover:underline block">
                            {pickLang(o.title_en, o.title_pl, lang)}
                          </Link>
                          <div className="text-xs text-ink-muted">
                            {lang === 'pl' ? 'Sprzedawca' : 'Seller'}: {o.seller_name} · {lang === 'pl' ? 'Punkt' : 'Hub'}: {o.handover_spot}
                            {o.rent_start && ` · ${o.rent_start} → ${o.rent_end}`}
                          </div>
                          {(o.deposit_pln > 0 || (o.refund_amount_pln || 0) > 0) && (
                            <div className="text-[11px] text-ink-secondary">
                              {o.deposit_pln > 0 && (
                                <span>
                                  {lang === 'pl' ? 'Kaucja zwrotna' : 'Refundable deposit'}: {formatMoney(o.deposit_pln, currency, eurRate)}
                                </span>
                              )}
                              {(o.refund_amount_pln || 0) > 0 && (
                                <span className="ml-2 font-semibold text-purple-700">
                                  {lang === 'pl' ? 'Zwrócono' : 'Refunded'}: {formatMoney(o.refund_amount_pln || 0, currency, eurRate)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-0 border-surface-border">
                        <span className="font-display font-extrabold text-base mr-auto sm:mr-1">{formatMoney(o.total_pln, currency, eurRate)}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          {o.payment_status === 'awaiting_payment' && o.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={payingOrderId === o.id}
                              onClick={() => handlePayOrder(o)}
                              className="px-3.5 py-2 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              {payingOrderId === o.id
                                ? '...'
                                : lang === 'pl' ? 'Opłać w Escrow' : 'Pay Now (Escrow)'}
                            </button>
                          )}
                          {o.status === 'pending' && (
                            <>
                              <span className="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                                {isPaidOnline
                                  ? lang === 'pl' ? 'Opłacone (Escrow) — czeka na akceptację sprzedawcy' : 'Paid in Escrow — awaiting seller approval'
                                  : lang === 'pl' ? 'Oczekuje na akceptację sprzedawcy (48h)' : 'Awaiting seller approval (48h)'}
                              </span>
                              <button
                                type="button"
                                onClick={() => requestCancelOrder(o)}
                                className="px-3.5 py-2 rounded-full border border-red-200 text-red-600 text-xs font-bold"
                              >
                                {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                              </button>
                            </>
                          )}
                          {(o.status === 'confirmed' || o.status === 'active') && (
                            <>
                              {canConfirmHandover && (
                                <button
                                  type="button"
                                  onClick={() => requestConfirmHandover(o)}
                                  className="px-3.5 py-2 rounded-full bg-nomad-emerald text-white text-xs font-bold"
                                >
                                  {o.payment_status === 'held_in_escrow'
                                    ? lang === 'pl' ? 'Potwierdź odbiór i wypłać' : 'Confirm Receipt & Release Payout'
                                    : t.dash.confirmHandover}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setClaimOrderId(o.id);
                                  setClaimReason('');
                                }}
                                className="px-3.5 py-2 rounded-full border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold"
                              >
                                {lang === 'pl' ? 'Zgłoś problem (48h)' : 'Report Issue (48h)'}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleOrderLedger(o.id)}
                            className="px-3 py-2 rounded-full border border-surface-border text-xs font-bold hover:bg-surface-muted inline-flex items-center gap-1"
                          >
                            <History className="w-3.5 h-3.5" />
                            {lang === 'pl' ? 'Historia Escrow' : 'Escrow Log'}
                          </button>
                          <Link to={`/listing/${o.listing_id}#reviews`} className="px-3.5 py-2 rounded-full border border-surface-border text-xs font-bold hover:bg-surface-muted">
                            {t.dash.leaveReviewBtn}
                          </Link>
                        </div>
                      </div>
                    </div>

                    {ledgerState?.open && (
                      <div className="pt-3 border-t border-surface-border bg-surface-bg/70 -mx-1 px-3 py-2.5 rounded-xl space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          {lang === 'pl' ? 'Dziennik Escrow i Płatności' : 'Escrow Audit Log'}
                        </div>
                        {ledgerState.loading ? (
                          <div className="text-xs text-ink-muted">...</div>
                        ) : ledgerState.entries.length === 0 ? (
                          <div className="text-xs text-ink-muted">
                            {lang === 'pl' ? 'Brak zdarzeń płatności dla tego zamówienia.' : 'No escrow events recorded yet.'}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {ledgerState.entries.map((ev) => (
                              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-ink-primary">
                                  {ev.event_type} · <span className="font-normal text-ink-secondary">{ev.note}</span>
                                </span>
                                <span className="font-mono text-[11px] text-ink-muted">
                                  {ev.amount_pln > 0 ? `${formatMoney(ev.amount_pln, currency, eurRate)} · ` : ''}
                                  {ev.provider_ref || ev.provider} ·{' '}
                                  {new Date(ev.created_at.includes('T') ? ev.created_at : `${ev.created_at.replace(' ', 'T')}Z`).toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>

            <div className="space-y-3">
              <h3 className="font-display font-bold text-lg">
                {lang === 'pl' ? 'Przychodzące zamówienia (Sprzedawca)' : 'Incoming Sales & Rentals (As Seller)'}
              </h3>
              {(data?.soldOrRentedOut || []).length === 0 ? (
                <div className="p-6 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted">
                  {lang === 'pl' ? 'Brak przychodzących zamówień.' : 'No incoming buyer orders yet.'}
                </div>
              ) : (
                data?.soldOrRentedOut.map((o) => {
                  const sellerPayout = Number(o.seller_payout_pln || (o.unit_price_pln + (o.delivery_fee_pln || 0)));
                  const ledgerState = expandedLedger[o.id];
                  return (
                  <div key={o.id} className="p-4 rounded-2xl bg-white border border-surface-border space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <img src={o.images?.[0] || '/media/products/prod_01.jpg'} alt={o.title_en} className="w-16 h-14 rounded-xl object-cover shrink-0" />
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="text-nomad-emerald uppercase">{translateOrderOrListingStatus(o.order_type, lang)}</span>
                            <span>·</span>
                            <span className="font-mono text-ink-muted">{o.order_code}</span>
                            <span>·</span>
                            <span>{translateOrderOrListingStatus(o.status, lang)}</span>
                            {o.payment_status && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-bg border border-surface-border text-ink-secondary">
                                {translateOrderOrListingStatus(o.payment_status, lang)}
                              </span>
                            )}
                            {o.payout_status && o.payout_status !== 'cash_direct' && o.payout_status !== 'not_funded' && (
                              <span className={`px-2 py-0.5 rounded-full border ${
                                o.payout_status === 'released'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : o.payout_status === 'awaiting_seller_onboarding'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-nomad-greenSoft text-nomad-green border-nomad-green/25'
                              }`}>
                                {translateOrderOrListingStatus(o.payout_status, lang)}
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-sm">{pickLang(o.title_en, o.title_pl, lang)}</div>
                          <div className="text-xs text-ink-muted">
                            {lang === 'pl' ? 'Kupujący' : 'Buyer'}: {o.buyer_name} · {o.handover_spot}
                          </div>
                          <div className="text-[11px] font-semibold text-nomad-green">
                            {lang === 'pl' ? 'Twoja wypłata' : 'Your payout'}: {formatMoney(sellerPayout, currency, eurRate)}
                            {o.stripe_transfer_id && (
                              <span title={o.stripe_transfer_id} className="ml-2 font-mono text-ink-muted">
                                ({o.stripe_transfer_id.length > 16 ? `${o.stripe_transfer_id.slice(0, 14)}…` : o.stripe_transfer_id})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-extrabold text-base">{formatMoney(o.total_pln, currency, eurRate)}</span>
                        {o.payout_status === 'awaiting_seller_onboarding' && (
                          <button
                            type="button"
                            disabled={connectBusy}
                            onClick={handleConnectPayout}
                            className="px-3.5 py-2 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            {lang === 'pl'
                              ? `Podłącz konto i odbierz ${formatMoney(sellerPayout, currency, eurRate)}`
                              : `Connect Payout to Claim ${formatMoney(sellerPayout, currency, eurRate)}`}
                          </button>
                        )}
                        {o.status === 'pending' && (
                          <>
                            {o.payment_method === 'cash_escrow' ||
                            ['held_in_escrow', 'held_awaiting_seller_payout', 'released_to_seller'].includes(o.payment_status) ? (
                              <button
                                type="button"
                                onClick={() => handleOrderStatus(o.id, 'confirmed')}
                                className="px-3.5 py-2 rounded-full bg-nomad-emerald text-white text-xs font-bold hover:opacity-90"
                              >
                                {lang === 'pl' ? 'Potwierdź zamówienie' : 'Accept Order'}
                              </button>
                            ) : (
                              <span className="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                                {lang === 'pl' ? 'Czeka na płatność kupującego w Escrow' : 'Awaiting buyer escrow payment'}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => requestCancelOrder(o)}
                              className="px-3.5 py-2 rounded-full border border-red-200 text-red-600 text-xs font-bold"
                            >
                              {lang === 'pl' ? 'Odrzuć' : 'Decline'}
                            </button>
                          </>
                        )}
                        {(o.status === 'confirmed' || o.status === 'active') && (
                          <>
                            <span className="px-3 py-1.5 rounded-full bg-surface-bg border border-surface-border text-[11px] font-semibold text-ink-secondary">
                              {lang === 'pl' ? 'Oczekuje na potwierdzenie kupującego' : 'Awaiting buyer handover confirmation'}
                            </span>
                            {o.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => requestCancelOrder(o)}
                                className="px-3.5 py-2 rounded-full border border-red-200 text-red-600 text-xs font-bold"
                              >
                                {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleOrderLedger(o.id)}
                          className="px-3 py-2 rounded-full border border-surface-border text-xs font-bold hover:bg-surface-muted inline-flex items-center gap-1"
                        >
                          <History className="w-3.5 h-3.5" />
                          {lang === 'pl' ? 'Historia' : 'Escrow Log'}
                        </button>
                      </div>
                    </div>

                    {o.escrow_release_error && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{o.escrow_release_error}</span>
                      </div>
                    )}

                    {ledgerState?.open && (
                      <div className="pt-3 border-t border-surface-border bg-surface-bg/70 -mx-1 px-3 py-2.5 rounded-xl space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                          {lang === 'pl' ? 'Dziennik Escrow i Płatności' : 'Escrow Audit Log'}
                        </div>
                        {ledgerState.loading ? (
                          <div className="text-xs text-ink-muted">...</div>
                        ) : ledgerState.entries.length === 0 ? (
                          <div className="text-xs text-ink-muted">
                            {lang === 'pl' ? 'Brak zdarzeń płatności dla tego zamówienia.' : 'No escrow events recorded yet.'}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {ledgerState.entries.map((ev) => (
                              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-ink-primary">
                                  {ev.event_type} · <span className="font-normal text-ink-secondary">{ev.note}</span>
                                </span>
                                <span className="font-mono text-[11px] text-ink-muted">
                                  {ev.amount_pln > 0 ? `${formatMoney(ev.amount_pln, currency, eurRate)} · ` : ''}
                                  {ev.provider_ref || ev.provider} ·{' '}
                                  {new Date(ev.created_at.includes('T') ? ev.created_at : `${ev.created_at.replace(' ', 'T')}Z`).toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 3: My Listings with Pause & Price Edit */}
        {tab === 'listings' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Link to="/sell" className="px-4 py-2.5 rounded-full bg-nomad-green text-white text-xs font-bold">
                + {t.nav.startListing}
              </Link>
            </div>
            {(data?.myListings || []).length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted text-center">
                {lang === 'pl' ? 'Nie opublikowałeś jeszcze żadnych ogłoszeń w Warszawie.' : "You haven't published any Warsaw listings yet."}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {(data?.myListings || []).map((l) => (
                  <div key={l.id} className="p-4 rounded-3xl bg-white border border-surface-border space-y-3">
                    <ListingCard listing={l} />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-border text-xs">
                      <span className="font-bold uppercase text-ink-muted">{translateOrderOrListingStatus(l.status, lang)}</span>
                      <div className="flex items-center gap-2">
                        {editingPriceId === l.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={editingPriceVal}
                                onChange={(e) => setEditingPriceVal(e.target.value)}
                                className="w-20 px-2 py-1 rounded-lg border border-surface-border text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveListingPrice(l.id, l.mode === 'rent')}
                                className="px-2 py-1 rounded-lg bg-nomad-emerald text-white font-bold"
                              >
                                {lang === 'pl' ? 'Zapisz' : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPriceId(null)}
                                className="px-2 py-1 rounded-lg border border-surface-border font-bold text-ink-muted hover:text-ink-primary"
                              >
                                {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPriceId(l.id);
                                setEditingPriceVal(String(l.mode === 'rent' ? l.rent_daily_pln : l.price_pln));
                              }}
                              className="px-2.5 py-1 rounded-full border border-surface-border font-bold"
                            >
                              {l.mode === 'rent'
                                ? lang === 'pl' ? 'Zmień stawkę' : 'Edit Daily Rate'
                                : lang === 'pl' ? 'Zmień cenę' : 'Edit Price'}
                            </button>
                          )}
                        <Link
                          to={`/sell?edit=${l.id}`}
                          className="px-2.5 py-1 rounded-full border border-surface-border font-bold hover:bg-surface-muted"
                        >
                          {lang === 'pl' ? 'Edytuj' : 'Edit'}
                        </Link>
                        <button type="button" onClick={() => handleToggleListingStatus(l)} className="px-2.5 py-1 rounded-full border border-surface-border font-bold">
                          {l.status === 'active'
                            ? lang === 'pl' ? 'Wstrzymaj' : 'Pause'
                            : lang === 'pl' ? 'Aktywuj' : 'Activate'}
                        </button>
                        <button type="button" onClick={() => handleDeleteListing(l.id)} className="text-red-600 font-bold hover:underline">
                          {lang === 'pl' ? 'Usuń' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Events */}
        {tab === 'events' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.myEvents || []).length === 0 ? (
              <div className="md:col-span-2 p-8 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted flex items-center justify-between">
                <span>{lang === 'pl' ? 'Brak zapisanych wydarzeń.' : 'No event RSVPs yet.'}</span>
                <Link to="/events" className="px-4 py-2 rounded-full bg-ink-primary text-white text-xs font-bold">
                  {lang === 'pl' ? 'Zobacz wydarzenia' : 'Explore Events'}
                </Link>
              </div>
            ) : (
              data?.myEvents.map((ev) => (
                <Link key={ev.id} to={`/events/${ev.id}`} className="p-3.5 sm:p-4 rounded-2xl bg-white border border-surface-border flex gap-3.5 sm:gap-4 hover:shadow-airbnb transition">
                  <img src={ev.cover_image} alt={ev.title_en} className="w-20 h-20 sm:w-28 sm:h-24 rounded-xl object-cover shrink-0" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-nomad-green">
                        {translateEventCategory(ev.category, lang)} · {ev.district}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 inline mr-0.5" /> {translateOrderOrListingStatus(ev.rsvp_status, lang)}
                      </span>
                    </div>
                    <div className="font-bold text-sm truncate">{pickLang(ev.title_en, ev.title_pl, lang)}</div>
                    <div className="text-xs text-ink-muted">{new Date(ev.start_at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB')} · {ev.venue}</div>
                    <div className="text-[11px] font-mono font-bold text-ink-secondary">
                      {t.events.ticketCode}: {ev.ticket_code}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {/* Tab 5: Saved & Reviews */}
        {tab === 'saved' && (
          <div className="space-y-8">
            {(data?.wishlist || []).length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-surface-border text-sm text-ink-muted">
                {lang === 'pl' ? 'Brak zapisanych ogłoszeń.' : 'No saved listings yet.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                {(data?.wishlist || []).map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
            )}
            {(data?.reviewsReceived || []).length > 0 && (
              <div className="p-6 rounded-3xl bg-white border border-surface-border space-y-3">
                <h3 className="font-display font-bold text-base flex items-center gap-1.5">
                  <Star className="w-4 h-4 fill-nomad-amber text-nomad-amber" />{' '}
                  {lang === 'pl' ? 'Otrzymane opinie' : 'Reviews Received'}
                </h3>
                {data?.reviewsReceived.map((r) => (
                  <div key={r.id} className="p-3 rounded-2xl bg-surface-bg border border-surface-border text-sm">
                    <div className="text-xs font-bold">{r.author_name} · {r.rating}.0 ★</div>
                    <p className="text-ink-secondary mt-1">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 6: Account & Security (Profile Edit, Avatar Upload, Email OTP, Password Change) */}
        {tab === 'account' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <form onSubmit={handleSaveProfile} className="lg:col-span-7 p-4 sm:p-8 rounded-3xl bg-white border border-surface-border space-y-4">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-nomad-green" />
                {lang === 'pl' ? 'Edytuj profil i zdjęcie' : 'Edit Profile & Avatar'}
              </h3>

              <div className="flex items-center gap-4">
                <UserAvatar
                  src={profAvatar || user.avatar_url}
                  name={user.name}
                  sizeClass="w-16 h-16 text-lg border border-surface-border"
                />
                <div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-bg hover:bg-surface-muted border border-surface-border text-xs font-bold cursor-pointer">
                    <Camera className="w-4 h-4 text-nomad-green" />
                    {lang === 'pl' ? 'Wgraj nowe zdjęcie' : 'Upload Avatar Photo'}
                    <input
                      type="file"
                      accept={PHOTO_ACCEPT_ATTR}
                      onChange={(e) => {
                        handleAvatarUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-ink-muted mt-1">
                    {lang === 'pl' ? 'JPG, PNG, WebP · maks. 10 MB · bez wideo' : 'JPG, PNG, WebP · max 10 MB · no videos'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-xs font-bold text-ink-secondary leading-tight">{t.auth.nameLabel}</span>
                  <input required value={profName} onChange={(e) => setProfName(e.target.value)} className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border text-sm" />
                </label>
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-xs font-bold text-ink-secondary leading-tight">{t.auth.homeCityLabel}</span>
                  <input value={profHome} onChange={(e) => setProfHome(e.target.value)} className="w-full h-[42px] px-3.5 rounded-xl border border-surface-border text-sm" />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-bold text-ink-secondary">Bio</span>
                <textarea rows={3} value={profBio} onChange={(e) => setProfBio(e.target.value)} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm" />
              </label>

              <button type="submit" disabled={savingProf} className="w-full sm:w-auto px-6 py-3 rounded-full bg-ink-primary text-white text-xs font-bold">
                {savingProf ? '...' : lang === 'pl' ? 'Zapisz profil' : 'Save Profile'}
              </button>
            </form>

            <div className="lg:col-span-5 space-y-5 sm:space-y-6">
              {/* Account Verification (Email & SMS OTP) */}
              <div className="p-4 sm:p-6 rounded-3xl bg-white border border-surface-border space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-display font-bold text-lg flex items-center gap-2">
                    <ShieldCheck className={`w-5 h-5 ${user.verified ? 'text-nomad-emerald' : 'text-nomad-amber'}`} />
                    {lang === 'pl' ? 'Weryfikacja konta (E-mail + SMS)' : 'Member Verification (Email + SMS)'}
                  </h3>
                  {Boolean(user.verified) && (
                    <span className="px-2.5 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[11px] font-bold">
                      {lang === 'pl' ? 'Kupno i sprzedaż odblokowane' : 'Verified to Buy, Rent & Sell'}
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">E-mail</div>
                      <div className="font-bold text-ink-primary truncate">{user.email}</div>
                    </div>
                    {Boolean(user.email_verified) ? (
                      <span className="text-nomad-emerald font-bold shrink-0">✓ {lang === 'pl' ? 'Potwierdzony' : 'Verified'}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="px-3 py-1.5 rounded-full bg-ink-primary text-white text-[11px] font-bold shrink-0"
                      >
                        {lang === 'pl' ? 'Wyślij kod' : 'Send Code'}
                      </button>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {lang === 'pl' ? 'Telefon (SMS)' : 'Phone (SMS)'}
                      </div>
                      <div className="font-bold text-ink-primary truncate">
                        {user.phone || (lang === 'pl' ? 'Nie połączono' : 'Not linked yet')}
                      </div>
                    </div>
                    {Boolean(user.phone_verified) ? (
                      <span className="text-nomad-emerald font-bold shrink-0">✓ {lang === 'pl' ? 'Potwierdzony' : 'Verified'}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setVerifyModalOpen(true, undefined, 'sms')}
                        className="px-3 py-1.5 rounded-full bg-nomad-green text-white text-[11px] font-bold shrink-0"
                      >
                        {lang === 'pl' ? 'Zweryfikuj SMS' : 'Verify SMS'}
                      </button>
                    )}
                  </div>
                </div>

                {!user.email_verified && (
                  <div className="space-y-2 pt-1">
                    {otpDevCode && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold">
                        Dev Verification Code: <strong className="font-mono">{otpDevCode}</strong>
                      </div>
                    )}
                    <form onSubmit={handleVerifyOtp} className="flex gap-2">
                      <input
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder={lang === 'pl' ? 'Kod 6-cyfrowy z e-maila' : '6-digit email code'}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-surface-border text-sm font-mono"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-nomad-emerald text-white text-xs font-bold shrink-0">
                        {lang === 'pl' ? 'Potwierdź' : 'Verify'}
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Change Password */}
              <form onSubmit={handleChangePassword} className="p-6 rounded-3xl bg-white border border-surface-border space-y-3">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-nomad-green" />
                  {user.has_password === false
                    ? lang === 'pl' ? 'Ustaw hasło do konta' : 'Set Account Password'
                    : lang === 'pl' ? 'Zmiana hasła' : 'Change Password'}
                </h3>
                {user.has_password !== false && (
                  <input
                    type="password"
                    value={curPass}
                    onChange={(e) => setCurPass(e.target.value)}
                    placeholder={lang === 'pl' ? 'Obecne hasło' : 'Current Password'}
                    className="w-full px-3.5 py-2 rounded-xl border border-surface-border text-sm"
                  />
                )}
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder={lang === 'pl' ? 'Nowe hasło (min. 8 znaków)' : 'New Password (8+ chars)'}
                  className="w-full px-3.5 py-2 rounded-xl border border-surface-border text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder={lang === 'pl' ? 'Potwierdź nowe hasło' : 'Confirm New Password'}
                  className="w-full px-3.5 py-2 rounded-xl border border-surface-border text-sm"
                />
                <button type="submit" className="w-full py-2.5 rounded-full bg-ink-primary text-white text-xs font-bold">
                  {lang === 'pl' ? 'Zmień hasło' : 'Update Password'}
                </button>
              </form>

              {/* Google Account Connection */}
              <div className="p-6 rounded-3xl bg-white border border-surface-border space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-display font-bold text-base flex items-center gap-2">
                    <GoogleLogoSvg size={18} />
                    {lang === 'pl' ? 'Konto Google' : 'Google Account'}
                  </h3>
                  {user.has_google ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-[11px] font-bold">
                      {lang === 'pl' ? 'Połączono' : 'Connected'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-muted text-ink-muted text-[11px] font-semibold">
                      {lang === 'pl' ? 'Niepołączono' : 'Not connected'}
                    </span>
                  )}
                </div>

                {user.has_google ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {lang === 'pl'
                        ? 'Możesz logować się jednym kliknięciem przez swoje konto Google.'
                        : 'You can sign in with one click using your linked Google account.'}
                    </p>
                    {user.has_password ? (
                      <button
                        type="button"
                        disabled={googleLinkBusy}
                        onClick={async () => {
                          setGoogleLinkBusy(true);
                          try {
                            const res = await api<{ user: User }>('/api/auth/google/link', { method: 'DELETE' });
                            setUser(res.user);
                            notify(lang === 'pl' ? 'Odłączono konto Google.' : 'Google account disconnected.', 'info');
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          } finally {
                            setGoogleLinkBusy(false);
                          }
                        }}
                        className="px-4 py-2 rounded-full border border-surface-border hover:border-red-300 hover:bg-red-50 hover:text-red-700 text-xs font-bold transition disabled:opacity-50"
                      >
                        {googleLinkBusy
                          ? '...'
                          : lang === 'pl' ? 'Odłącz konto Google' : 'Disconnect Google'}
                      </button>
                    ) : (
                      <p className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? 'Aby odłączyć Google, najpierw ustaw hasło do konta powyżej, aby nie stracić dostępu.'
                          : 'Set an account password above before disconnecting Google so you always have a way to sign in.'}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {lang === 'pl'
                        ? 'Połącz swoje konto Google, aby logować się szybciej bez hasła.'
                        : 'Connect your Google account for fast one-click sign-in.'}
                    </p>
                    {user.role === 'admin' ? (
                      <p className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? 'Konta administratorów nie mogą być łączone z Google.'
                          : 'Administrator accounts cannot be linked with Google.'}
                      </p>
                    ) : googleAuthCfg.googleOAuthEnabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          window.location.href = `/api/auth/google/start?mode=link&returnTo=${encodeURIComponent('/dashboard?tab=account')}`;
                        }}
                        className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full border border-surface-border bg-white hover:bg-surface-bg text-xs font-bold shadow-sm transition"
                      >
                        <GoogleLogoSvg size={16} />
                        {lang === 'pl' ? 'Połącz z Google' : 'Connect Google Account'}
                      </button>
                    ) : googleAuthCfg.googleClientId ? (
                      <div ref={googleLinkBtnRef} />
                    ) : googleAuthCfg.googleDemoMode ? (
                      !googleLinkDemoOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setGoogleLinkDemoEmail(user.email || '');
                            setGoogleLinkDemoOpen(true);
                          }}
                          className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full border border-surface-border bg-white hover:bg-surface-bg text-xs font-bold shadow-sm transition"
                        >
                          <GoogleLogoSvg size={16} />
                          {lang === 'pl' ? 'Połącz z Google (Demo)' : 'Connect Google Account (Demo)'}
                        </button>
                      ) : (
                        <div className="p-3 rounded-2xl bg-surface-bg border border-surface-border space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="email"
                              value={googleLinkDemoEmail}
                              onChange={(e) => setGoogleLinkDemoEmail(e.target.value)}
                              placeholder="your.name@gmail.com"
                              className="flex-1 px-3 py-1.5 rounded-xl border border-surface-border bg-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={!googleLinkDemoEmail.includes('@') || googleLinkBusy}
                              onClick={async () => {
                                setGoogleLinkBusy(true);
                                try {
                                  const res = await api<{ user: User }>('/api/auth/google/link', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      demoProfile: {
                                        email: googleLinkDemoEmail.trim(),
                                        name: user.name,
                                      },
                                    }),
                                  });
                                  setUser(res.user);
                                  setGoogleLinkDemoOpen(false);
                                  notify(lang === 'pl' ? 'Konto Google zostało połączone.' : 'Google account connected.');
                                } catch (err) {
                                  notify((err as Error).message, 'err');
                                } finally {
                                  setGoogleLinkBusy(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-ink-primary text-white text-xs font-bold disabled:opacity-40"
                            >
                              {googleLinkBusy ? '...' : lang === 'pl' ? 'Połącz' : 'Connect'}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setGoogleLinkDemoOpen(false)}
                            className="text-[11px] text-ink-muted hover:text-ink-primary"
                          >
                            {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                          </button>
                        </div>
                      )
                    ) : (
                      <p className="text-[11px] text-ink-muted">
                        {lang === 'pl'
                          ? 'Logowanie Google nie jest obecnie skonfigurowane na serwerze.'
                          : 'Google Sign-In is not currently configured on this server.'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* RODO / GDPR Data Rights & PKE Marketing Consent */}
              <div className="p-6 rounded-3xl bg-white border border-surface-border space-y-3.5">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-nomad-emerald" />
                  {lang === 'pl' ? 'Prawa danych RODO i zgody PKE' : 'Privacy, GDPR Rights & Consents'}
                </h3>
                <label className="flex items-start justify-between gap-3 p-3 rounded-2xl bg-surface-bg border border-surface-border cursor-pointer">
                  <div className="text-xs leading-snug">
                    <div className="font-bold text-ink-primary">
                      {lang === 'pl' ? 'Komunikacja e-mail (art. 398 PKE)' : 'Event & Newsletter Emails (PKE Art. 398)'}
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      {lang === 'pl'
                        ? 'Zaproszenia na wydarzenia w Warszawie. Możesz cofnąć w dowolnym momencie (art. 7 ust. 3 RODO).'
                        : 'Warsaw meetup invitations & news. Withdrawable anytime under GDPR Art. 7(3).'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(user.marketing_consent)}
                    onChange={async (e) => {
                      try {
                        const nextVal = e.target.checked;
                        const res = await api<{ user: User }>('/api/dashboard/consents', {
                          method: 'PATCH',
                          body: JSON.stringify({ marketing_consent: nextVal }),
                        });
                        setUser(res.user);
                        notify(
                          nextVal
                            ? lang === 'pl' ? 'Zapisano zgodę e-mail' : 'Email updates enabled'
                            : lang === 'pl' ? 'Wycofano zgodę e-mail' : 'Email consent withdrawn',
                          'info'
                        );
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                  />
                </label>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {lang === 'pl'
                    ? 'Pobierz kopię swoich danych osobowych w formacie JSON (art. 15/20) lub trwale usuń konto (art. 17 RODO).'
                    : 'Download a portable JSON copy of your personal data (Art. 15/20) or permanently erase your account (Art. 17).'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={exportingData}
                    onClick={handleExportRodo}
                    className="flex-1 py-2.5 px-3 rounded-full border border-surface-border bg-surface-bg hover:bg-surface-muted text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exportingData
                      ? '...'
                      : lang === 'pl' ? 'Pobierz moje dane (JSON)' : 'Download My Data (JSON)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(true)}
                    className="py-2.5 px-4 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                  >
                    {lang === 'pl' ? 'Usuń konto (RODO)' : 'Delete Account'}
                  </button>
                </div>
              </div>

              {/* Seller Payout Account (Stripe Connect Express / Demo Escrow) */}
              <div className="p-6 rounded-3xl bg-white border border-surface-border space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-nomad-green" />
                    <h3 className="font-display font-bold text-base">
                      {lang === 'pl' ? 'Konto wypłat sprzedawcy (Escrow)' : 'Seller Payout Account (Escrow)'}
                    </h3>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-surface-bg border border-surface-border">
                    {paymentConfig.stripeConfigured ? `Stripe ${paymentConfig.stripeMode}` : 'Demo Escrow'}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {lang === 'pl'
                    ? 'Środki za Twoje sprzedaże pozostają w bezpiecznym depozycie Nomady i trafiają bezpośrednio na Twoje konto po potwierdzeniu odbioru przez kupującego.'
                    : 'Earnings from your sales are held in Nomady Escrow and transferred directly to your connected payout account as soon as the buyer confirms receipt.'}
                </p>
                {data?.escrowSummary?.payouts_enabled ? (
                  <div className="p-3 rounded-2xl bg-nomad-greenSoft/70 border border-nomad-green/25 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-bold text-nomad-green flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {lang === 'pl' ? 'Wypłaty włączone' : 'Payouts Enabled'}
                      {data.escrowSummary.payout_iban_last4 && ` · IBAN •••• ${data.escrowSummary.payout_iban_last4}`}
                    </div>
                    <div className="flex items-center gap-2">
                      {data.escrowSummary.pending_claim_count > 0 && (
                        <button
                          type="button"
                          disabled={connectBusy}
                          onClick={handleClaimPendingPayouts}
                          className="px-3.5 py-1.5 rounded-full bg-nomad-green text-white text-xs font-bold"
                        >
                          {lang === 'pl'
                            ? `Odbierz ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)}`
                            : `Claim ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)}`}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={connectBusy}
                        onClick={handleOpenStripeDashboard}
                        className="px-3.5 py-1.5 rounded-full border border-nomad-green/30 bg-white text-nomad-green text-xs font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {lang === 'pl' ? 'Panel wypłat' : 'Payout Dashboard'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-surface-bg border border-surface-border">
                    <div className="text-xs text-ink-secondary">
                      {data?.escrowSummary && data.escrowSummary.awaiting_onboarding_pln > 0
                        ? lang === 'pl'
                          ? `Masz ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)} gotowe do wypłaty!`
                          : `You have ${formatMoney(data.escrowSummary.awaiting_onboarding_pln, currency, eurRate)} waiting to be claimed!`
                        : lang === 'pl'
                          ? 'Podłącz konto wypłat (Stripe Express), aby otrzymywać przelewy.'
                          : 'Connect a payout account (Stripe Express) to receive automatic seller transfers.'}
                    </div>
                    <button
                      type="button"
                      disabled={connectBusy}
                      onClick={handleConnectPayout}
                      className="px-4 py-2 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold"
                    >
                      {connectBusy
                        ? '...'
                        : lang === 'pl' ? 'Podłącz konto wypłat' : 'Connect Payout Account'}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={logout}
                className="w-full py-3 rounded-2xl border border-surface-border bg-white hover:bg-surface-muted text-ink-primary text-xs font-bold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" /> {t.nav.signOut}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* RODO Account Deletion Confirmation Modal (Portaled Bottom Sheet on Mobile) */}
      {deleteModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setDeleteModalOpen(false)}
            className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleDeleteAccount}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-cinema"
            >
              <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1 sm:hidden" />
              <h3 className="font-display font-bold text-lg text-red-700">
                {lang === 'pl' ? 'Trwałe usunięcie konta (Art. 17 RODO)' : 'Permanent Account Deletion (GDPR Art. 17)'}
              </h3>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {lang === 'pl'
                  ? 'Tej operacji nie można cofnąć. Wszystkie Twoje ogłoszenia, zapisane miasta, wiadomości oraz profil zostaną trwale usunięte (po zakończeniu aktywnych zamówień).'
                  : 'This action cannot be undone. Your profile, listings, visited cities, and messages will be permanently deleted once any open orders are resolved.'}
              </p>
              {user.has_password !== false ? (
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder={lang === 'pl' ? 'Potwierdź obecne hasło *' : 'Confirm current password *'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm"
                />
              ) : (
                <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer p-3 rounded-xl bg-red-50 border border-red-200">
                  <input
                    type="checkbox"
                    required
                    checked={confirmDeleteChecked}
                    onChange={(e) => setConfirmDeleteChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-red-600 shrink-0"
                  />
                  <span>
                    {lang === 'pl'
                      ? 'Potwierdzam trwałe usunięcie mojego konta powiązanego z Google.'
                      : 'I confirm I want to permanently delete my Google-linked account.'}
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-surface-border text-xs font-bold"
                >
                  {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {deletingAccount ? '...' : lang === 'pl' ? 'Usuń konto na zawsze' : 'Permanently Delete'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* 48h Handover Claim Modal */}
      {claimOrderId !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setClaimOrderId(null)}
            className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <form
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                const oid = claimOrderId;
                setClaimOrderId(null);
                await handleOrderStatus(oid, 'disputed', claimReason);
              }}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-cinema"
            >
              <h3 className="font-display font-bold text-lg">
                {lang === 'pl' ? 'Zgłoszenie problemu z odbiorem (48h)' : 'Report 48h Handover Issue'}
              </h3>
              <p className="text-xs text-ink-secondary">
                {lang === 'pl'
                  ? 'Opisz niezgodność z opisem, usterkę lub problem z przekazaniem (min. 10 znaków).'
                  : 'Describe what differs from the listing, defect, or handover issue (min. 10 chars).'}
              </p>
              <textarea
                required
                minLength={10}
                rows={4}
                value={claimReason}
                onChange={(e) => setClaimReason(e.target.value)}
                placeholder={lang === 'pl' ? 'Szczegóły problemu...' : 'Describe the issue in detail...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClaimOrderId(null)}
                  className="px-4 py-2 rounded-full border border-surface-border text-xs font-bold"
                >
                  {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-nomad-green text-white text-xs font-bold">
                  {lang === 'pl' ? 'Wyślij zgłoszenie' : 'Submit 48h Claim'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Confirmation Dialog */}
      {confirmAction &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setConfirmAction(null)}
            className="fixed inset-0 z-[125] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-cinema"
            >
              <h3 className="font-display font-bold text-lg">{confirmAction.title}</h3>
              <p className="text-xs text-ink-secondary leading-relaxed">{confirmAction.body}</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-4 py-2 rounded-full border border-surface-border text-xs font-bold"
                >
                  {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    const fn = confirmAction.onConfirm;
                    setConfirmBusy(true);
                    try {
                      await fn();
                      setConfirmAction(null);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                  className={`px-5 py-2 rounded-full text-white text-xs font-bold disabled:opacity-50 ${
                    confirmAction.confirmTone === 'green'
                      ? 'bg-nomad-green hover:bg-nomad-greenDark'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {confirmBusy ? '...' : confirmAction.confirmLabel || (lang === 'pl' ? 'Potwierdź' : 'Confirm')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Demo Escrow Payment Modal (for paying awaiting_payment orders locally without live Stripe keys) */}
      {pendingDemoPay &&
        createPortal(
          <div
            onClick={() => !demoPayBusy && setPendingDemoPay(null)}
            className="fixed inset-0 z-[126] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[28px] sm:rounded-3xl bg-white border border-surface-border p-5 sm:p-6 space-y-4 shadow-cinema"
            >
              <div className="flex items-center gap-2.5 text-nomad-green">
                <Lock className="w-5 h-5" />
                <h3 className="font-display font-bold text-lg">
                  {lang === 'pl' ? 'Depozyt Escrow (Tryb Testowy)' : 'Nomady Escrow Checkout (Demo Mode)'}
                </h3>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {lang === 'pl'
                  ? `Zasilasz zamówienie ${pendingDemoPay.orderCode}. Kwota zostanie zatrzymana na koncie platformy Nomady i zwolniona dla sprzedawcy dopiero po potwierdzeniu odbioru.`
                  : `Funding order ${pendingDemoPay.orderCode}. Funds remain locked in Nomady platform escrow until you confirm receipt after inspection.`}
              </p>
              <div className="p-3.5 rounded-2xl bg-nomad-greenSoft border border-nomad-green/25 flex items-center justify-between">
                <span className="text-xs font-bold text-nomad-green">
                  {lang === 'pl' ? 'Kwota do zabezpieczenia' : 'Amount Held in Escrow'}
                </span>
                <span className="font-display text-lg font-extrabold text-nomad-green">
                  {formatMoney(pendingDemoPay.totalPln, currency, eurRate)}
                </span>
              </div>
              <EscrowPaymentFields
                method={demoPayMethod}
                onMethodChange={(m) => {
                  setDemoPayMethod(m);
                  setDemoPayError(null);
                }}
                form={demoPayForm}
                onFormChange={(next) => {
                  setDemoPayForm(next);
                  setDemoPayError(null);
                }}
                lang={lang}
                stripeHosted={false}
                error={demoPayError}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={demoPayBusy}
                  onClick={() => {
                    setPendingDemoPay(null);
                    setDemoPayError(null);
                  }}
                  className="px-4 py-2 rounded-full border border-surface-border text-xs font-bold"
                >
                  {lang === 'pl' ? 'Anuluj' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={demoPayBusy}
                  onClick={handleConfirmDemoOrderPay}
                  className="px-5 py-2.5 rounded-full bg-nomad-green hover:bg-nomad-greenDark text-white text-xs font-bold"
                >
                  {demoPayBusy
                    ? '...'
                    : lang === 'pl'
                      ? `Zapłać · ${formatMoney(pendingDemoPay.totalPln, currency, eurRate)}`
                      : `Pay & Hold · ${formatMoney(pendingDemoPay.totalPln, currency, eurRate)}`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
