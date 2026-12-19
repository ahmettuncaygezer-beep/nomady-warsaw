import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.mjs';
import { IS_PROD } from '../env.mjs';
import { requireAuth, requireVerified } from '../auth.mjs';
import {
  createEscrowCheckoutSession,
  createSellerDashboardLink,
  datesOverlapUtc,
  getPaymentConfig,
  getSellerPayoutSummary,
  getStripeClient,
  markOrdersPaidInEscrow,
  recordLedgerEvent,
  releasePendingPayoutsForSeller,
  safeRelistBuyListingIfUnused,
  startSellerOnboarding,
  syncSellerConnectAccount,
  verifyStripeCheckoutSession,
} from '../payments.mjs';

const router = express.Router();

export async function stripeWebhookHandler(req, res) {
  const stripe = getStripeClient();
  const webhookSecret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!stripe || !webhookSecret) {
    return res.status(503).json({ error: 'Stripe webhook is not configured on this server.' });
  }

  const sig = req.get('stripe-signature');
  if (!sig) {
    return res.status(400).json({ error: 'Missing Stripe-Signature header.' });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    return res.status(400).json({ error: `Webhook signature verification failed: ${err.message}` });
  }

  // Claim event_id atomically BEFORE processing to prevent concurrent duplicate execution
  const claim = db
    .prepare('INSERT OR IGNORE INTO stripe_webhook_events (event_id, event_type) VALUES (?, ?)')
    .run(event.id, event.type);
  if (claim.changes === 0) {
    return res.json({ received: true, duplicate: true });
  }

  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      if (session.payment_status === 'paid') {
        const orderIds = String(session.metadata?.order_ids || '')
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isInteger(n) && n > 0);
        const buyerId = Number(session.metadata?.buyer_id || 0) || null;
        const piId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || '';
        let chargeId = '';
        if (piId) {
          try {
            const pi = await stripe.paymentIntents.retrieve(piId);
            chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id || '';
          } catch {
            // non-fatal; transfer fallback uses payment_intent/transfer_group
          }
        }
        markOrdersPaidInEscrow({
          orderIds,
          checkoutSessionId: session.id,
          paymentIntentId: piId,
          chargeId,
          provider: 'stripe',
          actorUserId: buyerId,
        });
      }
    } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      const session = event.data.object;
      const orderIds = String(session.metadata?.order_ids || '')
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      const matched = session.id
        ? db
            .prepare(
              "SELECT id, order_code, status, payment_status FROM orders WHERE stripe_checkout_session_id = ? AND status = 'pending' AND payment_status = 'awaiting_payment'"
            )
            .all(session.id)
        : [];
      const seen = new Set(matched.map((m) => m.id));
      for (const oid of orderIds) {
        if (!seen.has(oid)) {
          const ord = db
            .prepare("SELECT id, order_code, status, payment_status, stripe_checkout_session_id FROM orders WHERE id = ?")
            .get(oid);
          if (
            ord &&
            ord.status === 'pending' &&
            ord.payment_status === 'awaiting_payment' &&
            (!ord.stripe_checkout_session_id || ord.stripe_checkout_session_id === session.id)
          ) {
            matched.push(ord);
          }
        }
      }
      for (const ord of matched) {
        db.prepare(
          "UPDATE orders SET status = 'cancelled', payment_status = 'cancelled', payout_status = 'cancelled', escrow_release_error = '' WHERE id = ? AND status = 'pending' AND payment_status = 'awaiting_payment'"
        ).run(ord.id);
        recordLedgerEvent({
          orderId: ord.id,
          orderCode: ord.order_code,
          eventType: event.type === 'checkout.session.expired' ? 'checkout_expired' : 'payment_failed',
          amountPln: 0,
          provider: 'stripe',
          providerRef: session.id,
          note: `Stripe event ${event.type} — unpaid pending order cancelled.`,
        });
      }
    } else if (event.type === 'charge.dispute.created') {
      const dispute = event.data.object;
      const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id || '';
      const piId = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : dispute.payment_intent?.id || '';
      const orders = db
        .prepare("SELECT * FROM orders WHERE (stripe_charge_id = ? AND ? != '') OR (stripe_payment_intent_id = ? AND ? != '')")
        .all(chargeId, chargeId, piId, piId);
      for (const ord of orders) {
        if (ord.payout_status !== 'released' && ord.payout_status !== 'refunded') {
          db.prepare(
            "UPDATE orders SET status = 'disputed', payment_status = 'disputed_held', payout_status = 'frozen', escrow_release_error = ? WHERE id = ?"
          ).run(`Stripe dispute opened (${dispute.id}: ${dispute.reason || 'unknown'})`, ord.id);
        }
        recordLedgerEvent({
          orderId: ord.id,
          orderCode: ord.order_code,
          eventType: 'dispute_frozen',
          amountPln: Number(dispute.amount || 0) / 100 || ord.total_pln,
          provider: 'stripe',
          providerRef: dispute.id,
          note: `Stripe chargeback dispute opened (${dispute.reason || 'unknown'}). Payout frozen pending resolution.`,
        });
      }
    } else if (event.type === 'charge.dispute.closed') {
      const dispute = event.data.object;
      const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id || '';
      const piId = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : dispute.payment_intent?.id || '';
      const orders = db
        .prepare("SELECT * FROM orders WHERE (stripe_charge_id = ? AND ? != '') OR (stripe_payment_intent_id = ? AND ? != '')")
        .all(chargeId, chargeId, piId, piId);
      for (const ord of orders) {
        if (dispute.status === 'lost' && ord.payment_status !== 'refunded' && ord.payout_status !== 'released') {
          db.prepare(
            "UPDATE orders SET status = 'cancelled', payment_status = 'refunded', payout_status = 'refunded', refund_amount_pln = total_pln, refunded_at = CURRENT_TIMESTAMP, escrow_release_error = ? WHERE id = ?"
          ).run(`Stripe dispute lost (${dispute.id})`, ord.id);
          if (ord.order_type === 'buy') safeRelistBuyListingIfUnused(ord.listing_id, ord.id);
        }
        recordLedgerEvent({
          orderId: ord.id,
          orderCode: ord.order_code,
          eventType: 'dispute_closed',
          amountPln: Number(dispute.amount || 0) / 100 || ord.total_pln,
          provider: 'stripe',
          providerRef: dispute.id,
          note: `Stripe dispute closed with status: ${dispute.status || 'unknown'}.`,
        });
      }
    } else if (event.type === 'charge.refunded') {
      const charge = event.data.object;
      const piId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id || '';
      const matchedOrders = db
        .prepare("SELECT * FROM orders WHERE (stripe_charge_id = ? AND ? != '') OR (stripe_payment_intent_id = ? AND ? != '')")
        .all(charge.id || '', charge.id || '', piId, piId);

      const eligibleStates = [
        'held_in_escrow',
        'held_awaiting_seller_payout',
        'disputed_held',
        'partially_refunded',
        'refund_required',
      ];
      const refundList = Array.isArray(charge.refunds?.data) ? charge.refunds.data : [];
      const nonDepositRefunds = refundList.filter((r) => r?.metadata?.type !== 'rental_deposit_return');
      const isFullChargeRefund = Boolean(charge.refunded) || (Number(charge.amount || 0) > 0 && Number(charge.amount_refunded || 0) >= Number(charge.amount || 0));

      if (isFullChargeRefund) {
        const refId = nonDepositRefunds[0]?.id || charge.id;
        db.exec('BEGIN IMMEDIATE;');
        try {
          for (const ord of matchedOrders) {
            if (!eligibleStates.includes(ord.payment_status) && ord.payment_status !== 'refunded') continue;
            if (ord.payment_status === 'refunded') continue;
            db.prepare(`
              UPDATE orders
              SET status = 'cancelled', payment_status = 'refunded', payout_status = 'refunded',
                  stripe_refund_id = COALESCE(NULLIF(?, ''), stripe_refund_id),
                  refund_amount_pln = total_pln, refunded_at = CURRENT_TIMESTAMP,
                  escrow_release_error = ''
              WHERE id = ?
            `).run(refId, ord.id);
            if (ord.order_type === 'buy') safeRelistBuyListingIfUnused(ord.listing_id, ord.id);
            recordLedgerEvent({
              orderId: ord.id,
              orderCode: ord.order_code,
              eventType: 'order_refunded',
              amountPln: ord.total_pln,
              provider: 'stripe',
              providerRef: refId,
              note: `Full charge refund confirmed by Stripe (${charge.id}).`,
            });
          }
          db.exec('COMMIT;');
        } catch (txErr) {
          try {
            db.exec('ROLLBACK;');
          } catch {
            // ignore
          }
          throw txErr;
        }
      } else if (nonDepositRefunds.length > 0) {
        const orderTotals = new Map();
        for (const r of nonDepositRefunds) {
          const targetId = Number(r?.metadata?.order_id || 0);
          if (!targetId) continue;
          const prev = orderTotals.get(targetId) || { amountGrosze: 0, lastRefId: r.id };
          prev.amountGrosze += Number(r.amount || 0);
          prev.lastRefId = r.id || prev.lastRefId;
          orderTotals.set(targetId, prev);
        }
        for (const ord of matchedOrders) {
          if (!eligibleStates.includes(ord.payment_status)) continue;
          const info = orderTotals.get(ord.id);
          if (!info) continue;
          const refundedPln = Math.min(Number(ord.total_pln || 0), Math.round(info.amountGrosze) / 100);
          const isPartial = refundedPln + 0.01 < Number(ord.total_pln || 0);
          if (refundedPln <= Number(ord.refund_amount_pln || 0)) continue;

          db.prepare(`
            UPDATE orders
            SET status = CASE WHEN ? THEN status ELSE 'cancelled' END,
                payment_status = CASE WHEN ? THEN 'partially_refunded' ELSE 'refunded' END,
                payout_status = CASE WHEN ? THEN payout_status ELSE 'refunded' END,
                stripe_refund_id = COALESCE(NULLIF(?, ''), stripe_refund_id),
                refund_amount_pln = ?, refunded_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(isPartial ? 1 : 0, isPartial ? 1 : 0, isPartial ? 1 : 0, info.lastRefId, refundedPln, ord.id);
          if (!isPartial && ord.order_type === 'buy') {
            safeRelistBuyListingIfUnused(ord.listing_id, ord.id);
          }
          recordLedgerEvent({
            orderId: ord.id,
            orderCode: ord.order_code,
            eventType: isPartial ? 'partial_refund' : 'order_refunded',
            amountPln: refundedPln,
            provider: 'stripe',
            providerRef: info.lastRefId,
            note: `Stripe charge.refunded webhook synced (${refundedPln} / ${ord.total_pln} PLN).`,
          });
        }
      }
    } else if (event.type === 'account.updated') {
      const acct = event.data.object;
      const user = db.prepare('SELECT id FROM users WHERE stripe_account_id = ?').get(acct.id);
      if (user) {
        const last4 = acct.external_accounts?.data?.[0]?.last4 ? String(acct.external_accounts.data[0].last4) : '';
        db.prepare(`
          UPDATE users
          SET stripe_onboarding_complete = ?, stripe_charges_enabled = ?, stripe_payouts_enabled = ?,
              payout_iban_last4 = CASE WHEN ? != '' THEN ? ELSE payout_iban_last4 END
          WHERE id = ?
        `).run(
          acct.details_submitted ? 1 : 0,
          acct.charges_enabled ? 1 : 0,
          acct.payouts_enabled ? 1 : 0,
          last4,
          last4,
          user.id
        );
        if (acct.payouts_enabled) {
          await releasePendingPayoutsForSeller(user.id);
        }
      }
    }

    return res.json({ received: true });
  } catch (err) {
    // Allow Stripe to retry transient failures by removing the claimed event_id
    try {
      db.prepare('DELETE FROM stripe_webhook_events WHERE event_id = ?').run(event.id);
    } catch {
      // ignore cleanup error
    }
    return res.status(500).json({ error: IS_PROD ? 'Webhook processing error' : err.message });
  }
}

router.get('/config', (_req, res) => {
  res.json(getPaymentConfig());
});

router.get('/connect/status', requireAuth, (req, res) => {
  try {
    // Read-only: external Stripe sync & pending payout claims live on POST /connect/claim-pending and webhook account.updated
    res.json({ summary: getSellerPayoutSummary(req.user.id), releasedPendingCount: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/connect/onboard', requireVerified, async (req, res) => {
  try {
    const origin = req.get('origin') || req.body?.origin;
    const result = await startSellerOnboarding(req.user, origin);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/connect/dashboard', requireAuth, async (req, res) => {
  try {
    const result = await createSellerDashboardLink(req.user);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/connect/claim-pending', requireAuth, async (req, res) => {
  try {
    const result = await syncSellerConnectAccount(req.user.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/checkout', requireVerified, async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.order_ids)
      ? req.body.order_ids
      : req.body?.order_id
        ? [req.body.order_id]
        : [];
    const orderIds = [...new Set(rawIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))];
    if (!orderIds.length) {
      return res.status(400).json({ error: 'At least one order ID is required.' });
    }

    const placeholders = orderIds.map(() => '?').join(', ');
    const orders = db
      .prepare(`SELECT * FROM orders WHERE id IN (${placeholders}) AND buyer_id = ?`)
      .all(...orderIds, req.user.id);

    if (orders.length !== orderIds.length) {
      return res.status(404).json({ error: 'One or more orders could not be found for this account.' });
    }
    const invalid = orders.find(
      (o) =>
        o.payment_method === 'cash_escrow' ||
        !['pending', 'confirmed'].includes(o.status) ||
        !['awaiting_payment', 'pending'].includes(o.payment_status)
    );
    if (invalid) {
      return res.status(400).json({ error: `Order ${invalid.order_code} is not eligible for online escrow payment.` });
    }

    // Re-validate listing availability and rental conflicts before creating a new Checkout session
    for (const o of orders) {
      const listing = db.prepare('SELECT id, status, title_en FROM listings WHERE id = ?').get(o.listing_id);
      if (!listing || listing.status !== 'active') {
        return res.status(409).json({ error: `Listing for order ${o.order_code} is no longer available.` });
      }
      if (o.order_type === 'buy') {
        const activeRental = db
          .prepare(
            "SELECT id FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active') LIMIT 1"
          )
          .get(o.listing_id, o.id);
        if (activeRental) {
          return res.status(409).json({ error: `Order ${o.order_code} conflicts with an active rental booking.` });
        }
      } else if (o.order_type === 'rent') {
        const conflicts = db
          .prepare(
            "SELECT rent_start, rent_end FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active')"
          )
          .all(o.listing_id, o.id);
        if (conflicts.some((c) => datesOverlapUtc(o.rent_start, o.rent_end, c.rent_start, c.rent_end))) {
          return res.status(409).json({ error: `Rental dates for order ${o.order_code} are no longer available.` });
        }
      }
    }

    // Expire any previous open Stripe Checkout sessions for these orders
    const stripe = getStripeClient();
    if (stripe) {
      const prevSessions = [
        ...new Set(
          orders
            .map((o) => String(o.stripe_checkout_session_id || '').trim())
            .filter((sid) => sid.startsWith('cs_') && !sid.startsWith('cs_demo_'))
        ),
      ];
      for (const sid of prevSessions) {
        try {
          await stripe.checkout.sessions.expire(sid);
        } catch {
          // ignore already expired / completed sessions
        }
      }
    }

    const origin = req.get('origin') || req.body?.origin;
    const checkout = await createEscrowCheckoutSession({
      orders,
      buyer: req.user,
      originUrl: origin,
      paymentMethod: req.body?.payment_method || orders[0].payment_method,
    });
    res.json({ checkout });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/checkout/verify', requireAuth, async (req, res) => {
  try {
    const sessionId = String(req.body?.session_id || '').trim();
    if (!sessionId) {
      return res.status(400).json({ error: 'Checkout session_id is required.' });
    }
    const result = await verifyStripeCheckoutSession(sessionId, req.user);
    res.json(result);
  } catch (err) {
    res.status(err?.status || 400).json({ error: err.message });
  }
});

router.post('/demo-pay', requireVerified, (req, res) => {
  try {
    const cfg = getPaymentConfig();
    if (IS_PROD || !cfg.demoEscrowEnabled) {
      return res.status(403).json({
        error: 'Demo Escrow payment is disabled when live/test Stripe keys are configured or in production.',
      });
    }

    const rawIds = Array.isArray(req.body?.order_ids)
      ? req.body.order_ids
      : req.body?.order_id
        ? [req.body.order_id]
        : [];
    const sessionId = String(req.body?.session_id || '').trim();

    let orders = [];
    if (rawIds.length > 0) {
      const cleanIds = [...new Set(rawIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))];
      if (cleanIds.length) {
        const placeholders = cleanIds.map(() => '?').join(', ');
        orders = db
          .prepare(`SELECT * FROM orders WHERE id IN (${placeholders}) AND buyer_id = ?`)
          .all(...cleanIds, req.user.id);
      }
    } else if (sessionId) {
      orders = db
        .prepare('SELECT * FROM orders WHERE stripe_checkout_session_id = ? AND buyer_id = ?')
        .all(sessionId, req.user.id);
    }

    if (!orders.length) {
      return res.status(404).json({ error: 'No matching unpaid orders found for demo escrow payment.' });
    }

    const invalid = orders.find(
      (o) =>
        o.payment_method === 'cash_escrow' ||
        !['pending', 'confirmed'].includes(o.status) ||
        !['awaiting_payment', 'pending'].includes(o.payment_status)
    );
    if (invalid) {
      return res.status(400).json({ error: `Order ${invalid.order_code} is already paid or cancelled.` });
    }

    const allowedMethods = ['card_escrow', 'blik_escrow'];
    const rawMethod = String(req.body?.payment_method || '').trim();
    const chosenMethod = allowedMethods.includes(rawMethod) ? rawMethod : '';
    const allowedBrands = ['Visa', 'Mastercard', 'Amex', 'Card'];
    const rawBrand = String(req.body?.card_brand || '').trim();
    const cleanBrand = allowedBrands.includes(rawBrand) ? rawBrand : 'Card';
    const rawLast4 = String(req.body?.card_last4 || '').trim();
    const cleanLast4 = /^\d{4}$/.test(rawLast4) ? rawLast4 : '';

    if (chosenMethod) {
      const updateMethodStmt = db.prepare('UPDATE orders SET payment_method = ? WHERE id = ?');
      for (const o of orders) {
        updateMethodStmt.run(chosenMethod, o.id);
      }
    }

    const effectiveMethod = chosenMethod || orders[0].payment_method;
    const paymentSummary =
      effectiveMethod === 'blik_escrow'
        ? 'BLIK'
        : cleanLast4
          ? `${cleanBrand} •••• ${cleanLast4}`
          : 'Card';

    const demoPi = `pi_demo_${crypto.randomBytes(6).toString('hex')}`;
    const demoCharge = `ch_demo_${crypto.randomBytes(6).toString('hex')}`;
    const updated = markOrdersPaidInEscrow({
      orderIds: orders.map((o) => o.id),
      checkoutSessionId: sessionId || orders[0].stripe_checkout_session_id || `cs_demo_${crypto.randomBytes(5).toString('hex')}`,
      paymentIntentId: demoPi,
      chargeId: demoCharge,
      provider: 'nomady_demo_escrow',
      actorUserId: req.user.id,
      paymentSummary,
    });

    res.json({ paid: true, payment_summary: paymentSummary, orders: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/orders/:id/ledger', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  if (order.buyer_id !== req.user.id && order.seller_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to inspect this escrow ledger.' });
  }

  const entries = db
    .prepare('SELECT * FROM escrow_ledger WHERE order_id = ? ORDER BY id ASC')
    .all(id);

  res.json({
    order_id: order.id,
    order_code: order.order_code,
    payment_status: order.payment_status,
    payout_status: order.payout_status,
    entries,
  });
});

export default router;
