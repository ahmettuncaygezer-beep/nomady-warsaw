import Stripe from 'stripe';
import crypto from 'node:crypto';
import { db } from './db.mjs';
import { ALLOWED_ORIGINS, IS_PROD } from './env.mjs';

let cachedStripeKey = '';
let cachedStripeInstance = null;

export function getPaymentConfig() {
  const secret = String(process.env.STRIPE_SECRET_KEY || '').trim();
  const publishableKey = String(process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
  const webhookSecret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const stripeConfigured = Boolean(secret);
  const stripeMode = secret.startsWith('sk_live_') ? 'live' : stripeConfigured ? 'test' : 'demo';

  return {
    stripeConfigured,
    stripeMode,
    publishableKey,
    webhookConfigured: Boolean(webhookSecret),
    demoEscrowEnabled: !IS_PROD && !stripeConfigured,
    connectCountry: String(process.env.STRIPE_CONNECT_COUNTRY || 'PL').trim() || 'PL',
  };
}

export function getStripeClient() {
  const secret = String(process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret) return null;
  if (!cachedStripeInstance || cachedStripeKey !== secret) {
    cachedStripeInstance = new Stripe(secret);
    cachedStripeKey = secret;
  }
  return cachedStripeInstance;
}

export function toGrosze(pln) {
  return Math.max(0, Math.round(Number(pln || 0) * 100));
}

export function resolveAppOrigin(originCandidate) {
  const defaultOrigin = (() => {
    try {
      const siteUrl = String(process.env.SITE_URL || '').trim();
      if (siteUrl) return new URL(siteUrl).origin;
    } catch {
      // ignore invalid SITE_URL
    }
    return IS_PROD ? 'https://thenomady.com' : 'http://localhost:5173';
  })();

  if (!originCandidate) return defaultOrigin;
  try {
    const parsed = new URL(String(originCandidate).trim());
    if (ALLOWED_ORIGINS.has(parsed.origin)) return parsed.origin;
    if (!IS_PROD && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
      const host = parsed.hostname;
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
      ) {
        return parsed.origin;
      }
    }
  } catch {
    // fallback below
  }
  return defaultOrigin;
}

export function isValidIsoDate(str) {
  const s = String(str || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseUtcDateMs(str) {
  const s = String(str || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function warsawTodayIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function datesOverlapUtc(aStart, aEnd, bStart, bEnd) {
  const as = parseUtcDateMs(aStart);
  const ae = parseUtcDateMs(aEnd);
  const bs = parseUtcDateMs(bStart);
  const be = parseUtcDateMs(bEnd);
  if (![as, ae, bs, be].every(Number.isFinite)) return false;
  return as < be && bs < ae;
}

export function safeRelistBuyListingIfUnused(listingId, excludeOrderId = 0) {
  const otherBuy = db
    .prepare(
      "SELECT id FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'buy' AND status IN ('confirmed', 'active', 'completed') LIMIT 1"
    )
    .get(listingId, excludeOrderId);
  if (!otherBuy) {
    db.prepare("UPDATE listings SET status = 'active' WHERE id = ? AND status = 'sold'").run(listingId);
  }
}

export function recordLedgerEvent({
  orderId,
  orderCode,
  eventType,
  amountPln = 0,
  currency = 'PLN',
  provider = 'nomady_demo_escrow',
  providerRef = '',
  actorUserId = null,
  note = '',
}) {
  db.prepare(`
    INSERT INTO escrow_ledger (
      order_id, order_code, event_type, amount_pln, currency,
      provider, provider_ref, actor_user_id, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId,
    String(orderCode || ''),
    String(eventType || 'info'),
    Number(amountPln || 0),
    String(currency || 'PLN'),
    String(provider || 'nomady_demo_escrow'),
    String(providerRef || ''),
    actorUserId ?? null,
    String(note || '').slice(0, 500)
  );
}

export function postOrderSystemMessage(senderId, recipientId, listingId, text) {
  if (!senderId || !recipientId || !listingId || !text) return;
  try {
    let conv = db
      .prepare(`
        SELECT id FROM conversations
        WHERE ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
          AND listing_id = ?
      `)
      .get(senderId, recipientId, recipientId, senderId, listingId);

    if (!conv) {
      const info = db
        .prepare(`
          INSERT INTO conversations (user_a_id, user_b_id, listing_id, last_message_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        `)
        .run(senderId, recipientId, listingId);
      conv = { id: info.lastInsertRowid };
    } else {
      db.prepare('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?').run(conv.id);
    }

    db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)').run(
      conv.id,
      senderId,
      String(text).slice(0, 1000)
    );
  } catch {
    // non-fatal messaging error
  }
}

export function getSellerPayoutSummary(userId) {
  const cfg = getPaymentConfig();
  const user = db
    .prepare(`
      SELECT id, stripe_account_id, stripe_onboarding_complete,
             stripe_charges_enabled, stripe_payouts_enabled, payout_iban_last4
      FROM users WHERE id = ?
    `)
    .get(userId);

  const heldRow = db
    .prepare(`
      SELECT COALESCE(SUM(CASE WHEN seller_payout_pln > 0 THEN seller_payout_pln ELSE unit_price_pln + delivery_fee_pln END), 0) AS total
      FROM orders
      WHERE seller_id = ? AND payout_status IN ('held_in_escrow', 'frozen')
    `)
    .get(userId);

  const awaitingRow = db
    .prepare(`
      SELECT COUNT(*) AS cnt,
             COALESCE(SUM(CASE WHEN seller_payout_pln > 0 THEN seller_payout_pln ELSE unit_price_pln + delivery_fee_pln END), 0) AS total
      FROM orders
      WHERE seller_id = ? AND payout_status = 'awaiting_seller_onboarding'
    `)
    .get(userId);

  const releasedRow = db
    .prepare(`
      SELECT COALESCE(SUM(CASE WHEN seller_payout_pln > 0 THEN seller_payout_pln ELSE unit_price_pln + delivery_fee_pln END), 0) AS total
      FROM orders
      WHERE seller_id = ? AND payout_status = 'released'
    `)
    .get(userId);

  const disputedRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE seller_id = ? AND status = 'disputed'")
    .get(userId);

  return {
    mode: cfg.stripeMode,
    stripeConfigured: cfg.stripeConfigured,
    demoEscrowEnabled: cfg.demoEscrowEnabled,
    has_stripe_account: Boolean(user?.stripe_account_id),
    onboarding_complete: Boolean(user?.stripe_onboarding_complete),
    charges_enabled: Boolean(user?.stripe_charges_enabled),
    payouts_enabled: Boolean(user?.stripe_payouts_enabled),
    payout_iban_last4: user?.payout_iban_last4 || '',
    held_in_escrow_pln: Math.round(Number(heldRow?.total || 0) * 100) / 100,
    awaiting_onboarding_pln: Math.round(Number(awaitingRow?.total || 0) * 100) / 100,
    pending_claim_count: Number(awaitingRow?.cnt || 0),
    released_total_pln: Math.round(Number(releasedRow?.total || 0) * 100) / 100,
    disputed_count: Number(disputedRow?.cnt || 0),
  };
}

export async function releasePendingPayoutsForSeller(sellerId) {
  const pendingOrders = db
    .prepare("SELECT id FROM orders WHERE seller_id = ? AND payout_status = 'awaiting_seller_onboarding' ORDER BY id ASC")
    .all(sellerId);

  const released = [];
  for (const row of pendingOrders) {
    try {
      const res = await releaseOrderPayoutToSeller(row.id, sellerId);
      if (res?.status === 'released') {
        released.push(res.order);
      }
    } catch {
      // individual payout error stored on order.escrow_release_error
    }
  }
  return released;
}

export async function syncSellerConnectAccount(userId) {
  const cfg = getPaymentConfig();
  const stripe = getStripeClient();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found.');

  if (cfg.stripeConfigured && stripe && user.stripe_account_id && !user.stripe_account_id.startsWith('acct_demo_')) {
    const acct = await stripe.accounts.retrieve(user.stripe_account_id);
    const onboardingComplete = Boolean(acct.details_submitted);
    const chargesEnabled = Boolean(acct.charges_enabled);
    const payoutsEnabled = Boolean(acct.payouts_enabled);

    let last4 = user.payout_iban_last4 || '';
    const ext = acct.external_accounts?.data?.[0];
    if (ext && ext.last4) last4 = String(ext.last4);

    db.prepare(`
      UPDATE users
      SET stripe_onboarding_complete = ?, stripe_charges_enabled = ?,
          stripe_payouts_enabled = ?, payout_iban_last4 = ?
      WHERE id = ?
    `).run(onboardingComplete ? 1 : 0, chargesEnabled ? 1 : 0, payoutsEnabled ? 1 : 0, last4, user.id);

    let releasedPending = [];
    if (payoutsEnabled) {
      releasedPending = await releasePendingPayoutsForSeller(user.id);
    }

    return {
      summary: getSellerPayoutSummary(user.id),
      releasedPendingCount: releasedPending.length,
    };
  }

  let releasedPending = [];
  if (user.stripe_payouts_enabled) {
    releasedPending = await releasePendingPayoutsForSeller(user.id);
  }
  return {
    summary: getSellerPayoutSummary(user.id),
    releasedPendingCount: releasedPending.length,
  };
}

export async function startSellerOnboarding(user, originCandidate) {
  const cfg = getPaymentConfig();
  const stripe = getStripeClient();
  const origin = resolveAppOrigin(originCandidate);

  if (cfg.stripeConfigured && stripe) {
    let accountId = user.stripe_account_id;
    if (!accountId || accountId.startsWith('acct_demo_')) {
      const account = await stripe.accounts.create({
        type: 'express',
        country: cfg.connectCountry,
        email: user.email,
        capabilities: {
          transfers: { requested: true },
        },
        business_type: 'individual',
        metadata: {
          nomady_user_id: String(user.id),
          platform: 'nomady-warsaw',
        },
      });
      accountId = account.id;
      db.prepare('UPDATE users SET stripe_account_id = ? WHERE id = ?').run(accountId, user.id);
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/dashboard?tab=account&stripe=refresh`,
      return_url: `${origin}/dashboard?tab=account&stripe=return`,
      type: 'account_onboarding',
    });

    return {
      mode: 'stripe',
      url: link.url,
      accountId,
    };
  }

  if (IS_PROD) {
    throw new Error('Stripe API keys are not configured on this server.');
  }

  const demoAccountId =
    user.stripe_account_id && !user.stripe_account_id.startsWith('acct_demo_')
      ? user.stripe_account_id
      : `acct_demo_${user.id}`;

  db.prepare(`
    UPDATE users
    SET stripe_account_id = ?, stripe_onboarding_complete = 1,
        stripe_charges_enabled = 1, stripe_payouts_enabled = 1,
        payout_iban_last4 = COALESCE(NULLIF(payout_iban_last4, ''), '4829')
    WHERE id = ?
  `).run(demoAccountId, user.id);

  const releasedPending = await releasePendingPayoutsForSeller(user.id);

  return {
    mode: 'demo',
    connected: true,
    releasedPendingCount: releasedPending.length,
    summary: getSellerPayoutSummary(user.id),
  };
}

export async function createSellerDashboardLink(user) {
  const cfg = getPaymentConfig();
  const stripe = getStripeClient();

  if (cfg.stripeConfigured && stripe) {
    if (!user.stripe_account_id || user.stripe_account_id.startsWith('acct_demo_')) {
      throw new Error('Connect your Stripe payout account first.');
    }
    const loginLink = await stripe.accounts.createLoginLink(user.stripe_account_id);
    return { mode: 'stripe', url: loginLink.url };
  }

  if (IS_PROD) {
    throw new Error('Stripe API keys are not configured on this server.');
  }

  return {
    mode: 'demo',
    connected: Boolean(user.stripe_payouts_enabled),
    summary: getSellerPayoutSummary(user.id),
  };
}

export async function createEscrowCheckoutSession({ orders, buyer, originUrl, paymentMethod }) {
  if (!Array.isArray(orders) || orders.length === 0) {
    throw new Error('No orders provided for checkout.');
  }

  const cfg = getPaymentConfig();
  const stripe = getStripeClient();
  const origin = resolveAppOrigin(originUrl);
  const orderIds = orders.map((o) => o.id);
  const orderCodes = orders.map((o) => o.order_code);
  const totalPln = Math.round(orders.reduce((sum, o) => sum + Number(o.total_pln || 0), 0) * 100) / 100;
  if (totalPln <= 0) {
    throw new Error('Order total must be greater than 0 PLN.');
  }

  const transferGroup = `NMD-GRP-${orderIds.join('-')}-${Date.now().toString(36).toUpperCase()}`;

  if (cfg.stripeConfigured && stripe) {
    const lineItems = [];
    for (const o of orders) {
      const listing = db.prepare('SELECT title_en, district FROM listings WHERE id = ?').get(o.listing_id);
      const itemTitle = listing?.title_en || `Order ${o.order_code}`;
      const unitAmt = toGrosze(o.unit_price_pln);
      if (unitAmt > 0) {
        lineItems.push({
          price_data: {
            currency: 'pln',
            unit_amount: unitAmt,
            product_data: {
              name: o.order_type === 'rent' ? `${itemTitle} (Rental)` : itemTitle,
              description: `${o.order_code} · Held in Nomady Escrow until receipt confirmation`,
            },
          },
          quantity: 1,
        });
      }
      const depAmt = toGrosze(o.deposit_pln);
      if (depAmt > 0) {
        lineItems.push({
          price_data: {
            currency: 'pln',
            unit_amount: depAmt,
            product_data: {
              name: `Refundable Security Deposit (${o.order_code})`,
              description: 'Automatically refunded upon confirmed safe return',
            },
          },
          quantity: 1,
        });
      }
      const delAmt = toGrosze(o.delivery_fee_pln);
      if (delAmt > 0) {
        lineItems.push({
          price_data: {
            currency: 'pln',
            unit_amount: delAmt,
            product_data: {
              name: `Warsaw Courier Delivery (${o.order_code})`,
            },
          },
          quantity: 1,
        });
      }
      const feeAmt = toGrosze(o.service_fee_pln);
      if (feeAmt > 0) {
        lineItems.push({
          price_data: {
            currency: 'pln',
            unit_amount: feeAmt,
            product_data: {
              name: `Nomady Escrow Service Fee (${o.order_code})`,
            },
          },
          quantity: 1,
        });
      }
    }

    const baseSessionParams = {
      mode: 'payment',
      customer_email: buyer.email,
      line_items: lineItems,
      // Separate Charges & Transfers: NO transfer_data here so funds stay in Nomady's platform account until buyer confirmation
      payment_intent_data: {
        transfer_group: transferGroup,
        metadata: {
          order_ids: orderIds.join(','),
          order_codes: orderCodes.join(','),
          buyer_id: String(buyer.id),
        },
      },
      metadata: {
        order_ids: orderIds.join(','),
        order_codes: orderCodes.join(','),
        buyer_id: String(buyer.id),
      },
      success_url: `${origin}/dashboard?tab=orders&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard?tab=orders&checkout=cancelled`,
    };

    let session;
    if (paymentMethod === 'blik_escrow') {
      try {
        session = await stripe.checkout.sessions.create({
          ...baseSessionParams,
          payment_method_types: ['blik', 'card', 'p24'],
        });
      } catch (err) {
        if (err?.type === 'StripeInvalidRequestError') {
          session = await stripe.checkout.sessions.create(baseSessionParams);
        } else {
          throw err;
        }
      }
    } else if (paymentMethod === 'card_escrow') {
      try {
        session = await stripe.checkout.sessions.create({
          ...baseSessionParams,
          payment_method_types: ['card'],
        });
      } catch (err) {
        if (err?.type === 'StripeInvalidRequestError') {
          session = await stripe.checkout.sessions.create(baseSessionParams);
        } else {
          throw err;
        }
      }
    } else {
      session = await stripe.checkout.sessions.create(baseSessionParams);
    }

    const updateStmt = db.prepare(`
      UPDATE orders
      SET stripe_checkout_session_id = ?, transfer_group = ?, payment_provider = 'stripe'
      WHERE id = ?
    `);
    for (const o of orders) {
      updateStmt.run(session.id, transferGroup, o.id);
      recordLedgerEvent({
        orderId: o.id,
        orderCode: o.order_code,
        eventType: 'checkout_created',
        amountPln: o.total_pln,
        provider: 'stripe',
        providerRef: session.id,
        actorUserId: buyer.id,
        note: 'Stripe Checkout session initiated (funds will hold in platform account)',
      });
    }

    return {
      mode: 'stripe',
      url: session.url,
      sessionId: session.id,
      orderIds,
      totalPln,
    };
  }

  if (IS_PROD) {
    throw new Error('Stripe API keys are not configured for production payments.');
  }

  const demoSessionId = `cs_demo_${crypto.randomBytes(6).toString('hex')}`;
  const updateStmt = db.prepare(`
    UPDATE orders
    SET stripe_checkout_session_id = ?, transfer_group = ?, payment_provider = 'nomady_demo_escrow'
    WHERE id = ?
  `);
  for (const o of orders) {
    updateStmt.run(demoSessionId, transferGroup, o.id);
    recordLedgerEvent({
      orderId: o.id,
      orderCode: o.order_code,
      eventType: 'checkout_created',
      amountPln: o.total_pln,
      provider: 'nomady_demo_escrow',
      providerRef: demoSessionId,
      actorUserId: buyer.id,
      note: 'Demo Escrow checkout session created (awaiting on-site confirmation)',
    });
  }

  return {
    mode: 'demo_escrow',
    sessionId: demoSessionId,
    orderIds,
    totalPln,
  };
}

export function markOrdersPaidInEscrow({
  orderIds,
  checkoutSessionId = '',
  paymentIntentId = '',
  chargeId = '',
  provider = 'stripe',
  actorUserId = null,
  paymentSummary = '',
}) {
  const cleanIds = [...new Set((orderIds || []).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!cleanIds.length) return [];

  const updatedOrders = [];
  const notifications = [];

  for (const id of cleanIds) {
    let txOpen = false;
    try {
      db.exec('BEGIN IMMEDIATE;');
      txOpen = true;

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!order) {
        db.exec('COMMIT;');
        txOpen = false;
        continue;
      }

      if (
        [
          'held_in_escrow',
          'held_awaiting_seller_payout',
          'released_to_seller',
          'disputed_held',
          'partially_refunded',
          'refunded',
          'refund_required',
        ].includes(order.payment_status)
      ) {
        db.exec('COMMIT;');
        txOpen = false;
        updatedOrders.push(order);
        continue;
      }

      const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(order.listing_id);
      let conflictReason = '';

      if (order.status === 'cancelled') {
        conflictReason = `Order ${order.order_code} was cancelled before payment completed; refund required.`;
      } else if (order.order_type === 'buy') {
        const alreadyReservedByThisOrder = order.status === 'confirmed' && listing?.status === 'sold';
        const activeRental = db
          .prepare(
            "SELECT id FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active') LIMIT 1"
          )
          .get(order.listing_id, order.id);
        if (!listing || (listing.status !== 'active' && !alreadyReservedByThisOrder)) {
          conflictReason = `Listing for order ${order.order_code} is no longer available; refund required.`;
        } else if (activeRental) {
          conflictReason = `Listing for order ${order.order_code} has an active/confirmed rental; refund required.`;
        }
      } else if (order.order_type === 'rent') {
        if (!listing || listing.status !== 'active') {
          conflictReason = `Rental listing for order ${order.order_code} is no longer active; refund required.`;
        } else {
          const existingBookings = db
            .prepare(
              "SELECT rent_start, rent_end FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active')"
            )
            .all(order.listing_id, order.id);
          if (existingBookings.some((b) => datesOverlapUtc(order.rent_start, order.rent_end, b.rent_start, b.rent_end))) {
            conflictReason = `Rental dates for order ${order.order_code} now overlap another confirmed booking; refund required.`;
          }
        }
      }

      if (conflictReason) {
        db.prepare(`
          UPDATE orders
          SET status = 'cancelled',
              payment_provider = ?,
              payment_status = 'refund_required',
              payout_status = 'refund_required',
              escrow_release_error = ?,
              stripe_checkout_session_id = COALESCE(NULLIF(?, ''), stripe_checkout_session_id),
              stripe_payment_intent_id = COALESCE(NULLIF(?, ''), stripe_payment_intent_id),
              stripe_charge_id = COALESCE(NULLIF(?, ''), stripe_charge_id),
              payment_ref = COALESCE(NULLIF(?, ''), payment_ref),
              paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP)
          WHERE id = ?
        `).run(
          provider,
          conflictReason.slice(0, 400),
          checkoutSessionId,
          paymentIntentId,
          chargeId,
          paymentIntentId || checkoutSessionId,
          order.id
        );

        recordLedgerEvent({
          orderId: order.id,
          orderCode: order.order_code,
          eventType: 'payment_conflict_needs_refund',
          amountPln: order.total_pln,
          provider,
          providerRef: paymentIntentId || checkoutSessionId,
          actorUserId: actorUserId ?? order.buyer_id,
          note: conflictReason,
        });

        const refreshed = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
        db.exec('COMMIT;');
        txOpen = false;
        updatedOrders.push(refreshed);
        notifications.push({
          buyerId: order.buyer_id,
          sellerId: order.seller_id,
          listingId: order.listing_id,
          text: `Payment conflict on ${order.order_code}: ${conflictReason} Our team has flagged this order for refund from Nomady Escrow.`,
        });
        continue;
      }

      if (order.order_type === 'buy') {
        if (listing.status !== 'sold') {
          db.prepare("UPDATE listings SET status = 'sold' WHERE id = ?").run(order.listing_id);
        }
        db.prepare(
          "UPDATE orders SET status = 'cancelled', payment_status = 'cancelled', payout_status = 'cancelled' WHERE listing_id = ? AND id != ? AND status = 'pending'"
        ).run(order.listing_id, order.id);
      }

      const sellerPayoutPln =
        Number(order.seller_payout_pln) > 0
          ? Number(order.seller_payout_pln)
          : Math.round((Number(order.unit_price_pln || 0) + Number(order.delivery_fee_pln || 0)) * 100) / 100;

      db.prepare(`
        UPDATE orders
        SET status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END,
            payment_provider = ?,
            payment_status = 'held_in_escrow',
            payout_status = 'held_in_escrow',
            seller_payout_pln = ?,
            stripe_checkout_session_id = COALESCE(NULLIF(?, ''), stripe_checkout_session_id),
            stripe_payment_intent_id = COALESCE(NULLIF(?, ''), stripe_payment_intent_id),
            stripe_charge_id = COALESCE(NULLIF(?, ''), stripe_charge_id),
            payment_ref = COALESCE(NULLIF(?, ''), payment_ref),
            paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP),
            escrow_release_error = ''
        WHERE id = ?
      `).run(
        provider,
        sellerPayoutPln,
        checkoutSessionId,
        paymentIntentId,
        chargeId,
        paymentIntentId || checkoutSessionId,
        order.id
      );

      recordLedgerEvent({
        orderId: order.id,
        orderCode: order.order_code,
        eventType: 'payment_held',
        amountPln: order.total_pln,
        provider,
        providerRef: paymentIntentId || checkoutSessionId,
        actorUserId: actorUserId ?? order.buyer_id,
        note: `Buyer paid ${order.total_pln} PLN${paymentSummary ? ` via ${paymentSummary}` : ''} into Nomady Escrow (held safely until handover confirmation).`,
      });

      const refreshed = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
      db.exec('COMMIT;');
      txOpen = false;
      updatedOrders.push(refreshed);
      notifications.push({
        buyerId: order.buyer_id,
        sellerId: order.seller_id,
        listingId: order.listing_id,
        text: `Escrow payment (${order.total_pln} PLN) secured in Nomady platform account for ${order.order_code}. Meet at ${order.handover_spot} — payout releases to seller once buyer confirms receipt.`,
      });
    } catch (err) {
      if (txOpen) {
        try {
          db.exec('ROLLBACK;');
        } catch {
          // ignore rollback error
        }
      }
      throw err;
    }
  }

  for (const n of notifications) {
    postOrderSystemMessage(n.buyerId, n.sellerId, n.listingId, n.text);
  }
  return updatedOrders;
}

export async function verifyStripeCheckoutSession(sessionId, requestingUser) {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on this server.');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['payment_intent.latest_charge'],
  });

  const buyerId = Number(session.metadata?.buyer_id || 0);
  if (!requestingUser || (requestingUser.role !== 'admin' && (!buyerId || buyerId !== requestingUser.id))) {
    const err = new Error('Not authorized to verify this checkout session.');
    err.status = 403;
    throw err;
  }

  const orderIds = String(session.metadata?.order_ids || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  if (session.payment_status !== 'paid') {
    return { paid: false, status: session.payment_status, orders: [] };
  }

  const pi = typeof session.payment_intent === 'object' ? session.payment_intent : null;
  const piId = pi?.id || (typeof session.payment_intent === 'string' ? session.payment_intent : '');
  const chargeId = typeof pi?.latest_charge === 'object' ? pi.latest_charge?.id || '' : '';

  const orders = markOrdersPaidInEscrow({
    orderIds,
    checkoutSessionId: session.id,
    paymentIntentId: piId,
    chargeId,
    provider: 'stripe',
    actorUserId: requestingUser?.id ?? buyerId,
  });

  return { paid: true, status: 'paid', orders };
}

export async function releaseOrderPayoutToSeller(orderId, actorUserId, { forceAdmin = false } = {}) {
  const initialOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!initialOrder) throw new Error('Order not found.');

  if (initialOrder.payout_status === 'released' || initialOrder.stripe_transfer_id) {
    return { ok: true, alreadyReleased: true, status: 'released', order: initialOrder };
  }

  if (initialOrder.payment_status === 'refunded' || initialOrder.payout_status === 'refunded') {
    throw new Error('This order has already been refunded.');
  }

  if (initialOrder.payment_method === 'cash_escrow') {
    db.prepare(`
      UPDATE orders
      SET status = 'completed', payment_status = 'paid', payout_status = 'cash_direct',
          handover_confirmed_at = COALESCE(handover_confirmed_at, CURRENT_TIMESTAMP),
          released_at = COALESCE(released_at, CURRENT_TIMESTAMP)
      WHERE id = ?
    `).run(initialOrder.id);
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(initialOrder.id);
    return { ok: true, status: 'cash_direct', order: updated };
  }

  const allowedFundStates = forceAdmin
    ? ['held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held']
    : ['held_in_escrow', 'held_awaiting_seller_payout'];

  if (!allowedFundStates.includes(initialOrder.payment_status)) {
    throw new Error('Order funds are not currently held in escrow.');
  }

  const cfg = getPaymentConfig();
  const stripe = getStripeClient();
  let seller = db.prepare('SELECT * FROM users WHERE id = ?').get(initialOrder.seller_id);
  if (!seller) throw new Error('Seller account not found.');

  const payoutPln =
    Number(initialOrder.seller_payout_pln) > 0
      ? Number(initialOrder.seller_payout_pln)
      : Math.round((Number(initialOrder.unit_price_pln || 0) + Number(initialOrder.delivery_fee_pln || 0)) * 100) / 100;

  const isStripeOrder = initialOrder.payment_provider === 'stripe' && cfg.stripeConfigured && stripe;

  if (isStripeOrder && seller.stripe_account_id && !seller.stripe_payouts_enabled && !seller.stripe_account_id.startsWith('acct_demo_')) {
    try {
      const acct = await stripe.accounts.retrieve(seller.stripe_account_id);
      db.prepare(`
        UPDATE users
        SET stripe_onboarding_complete = ?, stripe_charges_enabled = ?, stripe_payouts_enabled = ?
        WHERE id = ?
      `).run(acct.details_submitted ? 1 : 0, acct.charges_enabled ? 1 : 0, acct.payouts_enabled ? 1 : 0, seller.id);
      seller = db.prepare('SELECT * FROM users WHERE id = ?').get(initialOrder.seller_id);
    } catch {
      // proceed with existing flags
    }
  }

  // Atomically claim the order to prevent concurrent double-transfers
  let prevPayoutStatus = initialOrder.payout_status;
  let claimedOrder = null;
  db.exec('BEGIN IMMEDIATE;');
  try {
    const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!fresh) {
      db.exec('ROLLBACK;');
      throw new Error('Order not found.');
    }
    if (fresh.payout_status === 'released' || fresh.stripe_transfer_id) {
      db.exec('COMMIT;');
      return { ok: true, alreadyReleased: true, status: 'released', order: fresh };
    }
    if (fresh.payout_status === 'releasing' || fresh.payout_status === 'refunding') {
      db.exec('ROLLBACK;');
      const err = new Error('A payout or refund is already in progress for this order.');
      err.status = 409;
      throw err;
    }
    if (!allowedFundStates.includes(fresh.payment_status)) {
      db.exec('ROLLBACK;');
      throw new Error('Order funds are not currently held in escrow.');
    }
    prevPayoutStatus = fresh.payout_status;
    const claim = db
      .prepare(
        "UPDATE orders SET payout_status = 'releasing' WHERE id = ? AND payout_status NOT IN ('released', 'releasing', 'refunded', 'refunding')"
      )
      .run(orderId);
    if (claim.changes !== 1) {
      db.exec('ROLLBACK;');
      const err = new Error('Could not claim order for payout release.');
      err.status = 409;
      throw err;
    }
    claimedOrder = fresh;
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore if already rolled back
    }
    throw err;
  }

  if (!seller.stripe_account_id || !seller.stripe_payouts_enabled) {
    db.prepare(`
      UPDATE orders
      SET status = 'completed',
          payment_status = 'held_awaiting_seller_payout',
          payout_status = 'awaiting_seller_onboarding',
          handover_confirmed_at = COALESCE(handover_confirmed_at, CURRENT_TIMESTAMP),
          escrow_release_error = ''
      WHERE id = ?
    `).run(claimedOrder.id);

    recordLedgerEvent({
      orderId: claimedOrder.id,
      orderCode: claimedOrder.order_code,
      eventType: 'payout_deferred',
      amountPln: payoutPln,
      provider: claimedOrder.payment_provider || 'nomady_demo_escrow',
      actorUserId,
      note: `Buyer confirmed receipt. ${payoutPln} PLN remains in Nomady platform account awaiting seller payout onboarding.`,
    });

    postOrderSystemMessage(
      claimedOrder.buyer_id,
      claimedOrder.seller_id,
      claimedOrder.listing_id,
      `Buyer confirmed handover for ${claimedOrder.order_code}! Your ${payoutPln} PLN payout is ready in Nomady Escrow — connect your Payout Account in Nomad Passport to receive the transfer.`
    );

    return {
      ok: true,
      status: 'awaiting_seller_onboarding',
      order: db.prepare('SELECT * FROM orders WHERE id = ?').get(claimedOrder.id),
    };
  }

  let transferId = '';
  let depositRefundId = '';

  try {
    if (isStripeOrder) {
      if (toGrosze(payoutPln) > 0) {
        const transferParams = {
          amount: toGrosze(payoutPln),
          currency: 'pln',
          destination: seller.stripe_account_id,
          metadata: {
            order_id: String(claimedOrder.id),
            order_code: claimedOrder.order_code,
            seller_id: String(claimedOrder.seller_id),
          },
        };
        if (claimedOrder.stripe_charge_id) transferParams.source_transaction = claimedOrder.stripe_charge_id;
        if (claimedOrder.transfer_group) transferParams.transfer_group = claimedOrder.transfer_group;

        const transfer = await stripe.transfers.create(transferParams, {
          idempotencyKey: `transfer_order_${claimedOrder.id}`,
        });
        transferId = transfer.id;
      }

      if (claimedOrder.order_type === 'rent' && Number(claimedOrder.deposit_pln || 0) > 0 && claimedOrder.stripe_payment_intent_id) {
        const depRefund = await stripe.refunds.create(
          {
            payment_intent: claimedOrder.stripe_payment_intent_id,
            amount: toGrosze(claimedOrder.deposit_pln),
            reason: 'requested_by_customer',
            metadata: {
              order_id: String(claimedOrder.id),
              order_code: claimedOrder.order_code,
              type: 'rental_deposit_return',
            },
          },
          { idempotencyKey: `deposit_refund_order_${claimedOrder.id}` }
        );
        depositRefundId = depRefund.id;
      }
    } else {
      transferId = `tr_demo_${claimedOrder.id}_${crypto.randomBytes(4).toString('hex')}`;
      if (claimedOrder.order_type === 'rent' && Number(claimedOrder.deposit_pln || 0) > 0) {
        depositRefundId = `re_demo_dep_${claimedOrder.id}_${crypto.randomBytes(3).toString('hex')}`;
      }
    }
  } catch (err) {
    const errMsg = String(err?.message || 'Escrow transfer failed').slice(0, 400);
    db.prepare('UPDATE orders SET payout_status = ?, escrow_release_error = ? WHERE id = ?').run(
      prevPayoutStatus,
      errMsg,
      claimedOrder.id
    );
    recordLedgerEvent({
      orderId: claimedOrder.id,
      orderCode: claimedOrder.order_code,
      eventType: 'payout_error',
      amountPln: payoutPln,
      provider: claimedOrder.payment_provider || 'stripe',
      actorUserId,
      note: errMsg,
    });
    throw err;
  }

  db.prepare(`
    UPDATE orders
    SET status = 'completed',
        payment_status = 'released_to_seller',
        payout_status = 'released',
        stripe_transfer_id = ?,
        stripe_refund_id = COALESCE(NULLIF(?, ''), stripe_refund_id),
        handover_confirmed_at = COALESCE(handover_confirmed_at, CURRENT_TIMESTAMP),
        released_at = CURRENT_TIMESTAMP,
        escrow_release_error = ''
    WHERE id = ?
  `).run(transferId, depositRefundId, claimedOrder.id);

  recordLedgerEvent({
    orderId: claimedOrder.id,
    orderCode: claimedOrder.order_code,
    eventType: 'payout_released',
    amountPln: payoutPln,
    provider: claimedOrder.payment_provider || 'nomady_demo_escrow',
    providerRef: transferId,
    actorUserId,
    note: `Handover confirmed. Released ${payoutPln} PLN from Nomady platform account to seller (${seller.stripe_account_id}).`,
  });

  if (depositRefundId && Number(claimedOrder.deposit_pln || 0) > 0) {
    recordLedgerEvent({
      orderId: claimedOrder.id,
      orderCode: claimedOrder.order_code,
      eventType: 'deposit_refunded',
      amountPln: claimedOrder.deposit_pln,
      provider: claimedOrder.payment_provider || 'nomady_demo_escrow',
      providerRef: depositRefundId,
      actorUserId,
      note: `Refundable rental deposit (${claimedOrder.deposit_pln} PLN) returned to buyer.`,
    });
  }

  postOrderSystemMessage(
    claimedOrder.buyer_id,
    claimedOrder.seller_id,
    claimedOrder.listing_id,
    `Handover confirmed for ${claimedOrder.order_code}. ${payoutPln} PLN released to seller (Transfer ${transferId}).${
      depositRefundId ? ` Rental deposit (${claimedOrder.deposit_pln} PLN) refunded to buyer.` : ''
    }`
  );

  return {
    ok: true,
    status: 'released',
    transferId,
    depositRefundId,
    order: db.prepare('SELECT * FROM orders WHERE id = ?').get(claimedOrder.id),
  };
}

export async function refundEscrowOrder(orderId, actorUserId, { amountPln = null, reason = 'requested_by_customer', note = '' } = {}) {
  const allowedRefundStates = [
    'held_in_escrow',
    'held_awaiting_seller_payout',
    'disputed_held',
    'partially_refunded',
    'refund_required',
  ];

  let prevPayoutStatus = '';
  let claimedOrder = null;
  let alreadyRefunded = 0;
  let targetRefund = 0;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) {
      db.exec('ROLLBACK;');
      throw new Error('Order not found.');
    }
    if (order.payout_status === 'released' || order.payment_status === 'released_to_seller') {
      db.exec('ROLLBACK;');
      throw new Error('Cannot refund an order after payout has been released to the seller.');
    }
    if (order.payment_status === 'refunded' || order.payout_status === 'refunded') {
      db.exec('COMMIT;');
      return { ok: true, alreadyRefunded: true, order };
    }
    if (order.payout_status === 'refunding' || order.payout_status === 'releasing') {
      db.exec('ROLLBACK;');
      const err = new Error('A payout or refund is already in progress for this order.');
      err.status = 409;
      throw err;
    }
    if (!allowedRefundStates.includes(order.payment_status)) {
      db.exec('ROLLBACK;');
      throw new Error('Order has no held escrow funds to refund.');
    }

    const totalPln = Number(order.total_pln || 0);
    alreadyRefunded = Math.max(0, Number(order.refund_amount_pln || 0));
    const remaining = Math.max(0, Math.round((totalPln - alreadyRefunded) * 100) / 100);
    if (remaining <= 0) {
      db.exec('COMMIT;');
      return { ok: true, alreadyRefunded: true, order };
    }

    targetRefund =
      amountPln !== null && amountPln !== undefined && Number(amountPln) > 0
        ? Math.min(remaining, Math.round(Number(amountPln) * 100) / 100)
        : remaining;

    prevPayoutStatus = order.payout_status;
    const claim = db
      .prepare(
        "UPDATE orders SET payout_status = 'refunding' WHERE id = ? AND payout_status NOT IN ('released', 'refunded', 'refunding', 'releasing')"
      )
      .run(order.id);
    if (claim.changes !== 1) {
      db.exec('ROLLBACK;');
      const err = new Error('Could not claim order for refund.');
      err.status = 409;
      throw err;
    }
    claimedOrder = order;
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }

  const cfg = getPaymentConfig();
  const stripe = getStripeClient();
  const isStripeOrder = claimedOrder.payment_provider === 'stripe' && cfg.stripeConfigured && stripe;

  let refundId = '';
  try {
    if (isStripeOrder) {
      if (!claimedOrder.stripe_payment_intent_id) {
        throw new Error('Missing Stripe PaymentIntent ID for refund.');
      }
      const refund = await stripe.refunds.create(
        {
          payment_intent: claimedOrder.stripe_payment_intent_id,
          amount: toGrosze(targetRefund),
          reason: ['duplicate', 'fraudulent', 'requested_by_customer'].includes(reason) ? reason : 'requested_by_customer',
          metadata: {
            order_id: String(claimedOrder.id),
            order_code: claimedOrder.order_code,
          },
        },
        { idempotencyKey: `refund_order_${claimedOrder.id}_${toGrosze(alreadyRefunded)}_${toGrosze(targetRefund)}` }
      );
      refundId = refund.id;
    } else {
      refundId = `re_demo_${claimedOrder.id}_${crypto.randomBytes(4).toString('hex')}`;
    }
  } catch (err) {
    const errMsg = String(err?.message || 'Refund failed').slice(0, 400);
    db.prepare('UPDATE orders SET payout_status = ?, escrow_release_error = ? WHERE id = ?').run(
      prevPayoutStatus,
      errMsg,
      claimedOrder.id
    );
    throw err;
  }

  const totalPln = Number(claimedOrder.total_pln || 0);
  const newTotalRefunded = Math.min(totalPln, Math.round((alreadyRefunded + targetRefund) * 100) / 100);
  const isPartial = newTotalRefunded + 0.01 < totalPln;

  db.exec('BEGIN IMMEDIATE;');
  try {
    if (isPartial) {
      const nextPayoutStatus = ['held_in_escrow', 'awaiting_seller_onboarding', 'frozen'].includes(prevPayoutStatus)
        ? prevPayoutStatus
        : 'frozen';
      db.prepare(`
        UPDATE orders
        SET payment_status = 'partially_refunded',
            payout_status = ?,
            stripe_refund_id = ?,
            refund_amount_pln = ?,
            refunded_at = CURRENT_TIMESTAMP,
            escrow_release_error = ''
        WHERE id = ?
      `).run(nextPayoutStatus, refundId, newTotalRefunded, claimedOrder.id);
    } else {
      db.prepare(`
        UPDATE orders
        SET status = 'cancelled',
            payment_status = 'refunded',
            payout_status = 'refunded',
            stripe_refund_id = ?,
            refund_amount_pln = ?,
            refunded_at = CURRENT_TIMESTAMP,
            escrow_release_error = ''
        WHERE id = ?
      `).run(refundId, newTotalRefunded, claimedOrder.id);

      if (claimedOrder.order_type === 'buy') {
        safeRelistBuyListingIfUnused(claimedOrder.listing_id, claimedOrder.id);
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }

  recordLedgerEvent({
    orderId: claimedOrder.id,
    orderCode: claimedOrder.order_code,
    eventType: isPartial ? 'partial_refund' : 'order_refunded',
    amountPln: targetRefund,
    provider: claimedOrder.payment_provider || 'nomady_demo_escrow',
    providerRef: refundId,
    actorUserId,
    note:
      note ||
      (isPartial
        ? `Partial refund of ${targetRefund} PLN issued (total refunded: ${newTotalRefunded} / ${totalPln} PLN).`
        : `Refunded ${targetRefund} PLN from Nomady Escrow to buyer.`),
  });

  postOrderSystemMessage(
    claimedOrder.seller_id,
    claimedOrder.buyer_id,
    claimedOrder.listing_id,
    isPartial
      ? `Partial refund of ${targetRefund} PLN issued for ${claimedOrder.order_code} (${refundId}). Total refunded: ${newTotalRefunded} / ${totalPln} PLN.`
      : `Order ${claimedOrder.order_code} was cancelled and ${targetRefund} PLN was refunded to the buyer from Nomady Escrow (${refundId}).`
  );

  return {
    ok: true,
    partial: isPartial,
    refundId,
    refundAmountPln: targetRefund,
    totalRefundedPln: newTotalRefunded,
    order: db.prepare('SELECT * FROM orders WHERE id = ?').get(claimedOrder.id),
  };
}
