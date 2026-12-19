import express from 'express';
import crypto from 'node:crypto';
import { db, getSetting } from '../db.mjs';
import { requireAuth, requireVerified } from '../auth.mjs';
import { DEFAULT_SITE_SETTINGS } from '../constants.mjs';
import { enforceTextSafety } from '../moderation.mjs';
import { clipText } from '../security.mjs';
import {
  createEscrowCheckoutSession,
  datesOverlapUtc,
  getPaymentConfig,
  isValidIsoDate,
  parseUtcDateMs,
  recordLedgerEvent,
  refundEscrowOrder,
  releaseOrderPayoutToSeller,
  safeRelistBuyListingIfUnused,
  warsawTodayIso,
} from '../payments.mjs';

const router = express.Router();

const ALLOWED_PAYMENT_METHODS = ['blik_escrow', 'card_escrow'];
const ALLOWED_DELIVERY_METHODS = ['handover_hub', 'district_meetup', 'courier_warsaw'];
const ALLOWED_TYPES_BY_MODE = {
  buy: ['buy'],
  rent: ['rent'],
  both: ['buy', 'rent'],
};

export function computeRentalPrice(listing, startStr, endStr) {
  const startMs = parseUtcDateMs(startStr);
  const endMs = parseUtcDateMs(endStr);
  const diffDays = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
  const daily = Math.max(1, Number(listing.rent_daily_pln) || Math.max(12, Math.round(listing.price_pln * 0.04)));
  const rawWeekly = Number(listing.rent_weekly_pln) || Math.round(daily * 5);
  const rawMonthly = Number(listing.rent_monthly_pln) || Math.round(daily * 14);

  const effWeekly = Math.min(rawWeekly, daily * 7);
  const effMonthly = Math.min(rawMonthly, effWeekly * 4 + daily * 2);

  const costUpTo30 = (d) => {
    if (d <= 0) return 0;
    if (d >= 28) return effMonthly;
    const weeks = Math.floor(d / 7);
    const remDays = d % 7;
    const wCost = weeks * effWeekly + Math.min(effWeekly, remDays * daily);
    return Math.min(effMonthly, wCost);
  };

  const months = Math.floor(diffDays / 30);
  const rem = diffDays % 30;
  return months * effMonthly + costUpTo30(rem);
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return datesOverlapUtc(aStart, aEnd, bStart, bEnd);
}

function generateOrderCode() {
  const yy = String(new Date().getFullYear()).slice(-2);
  return `NMD-${yy}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function ensureListingConversation(buyerId, sellerId, listingId, messageText) {
  let conv = db
    .prepare(`
      SELECT * FROM conversations
      WHERE ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
        AND listing_id = ?
    `)
    .get(buyerId, sellerId, sellerId, buyerId, listingId);

  if (!conv) {
    const cInfo = db
      .prepare(`
        INSERT INTO conversations (user_a_id, user_b_id, listing_id, last_message_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      `)
      .run(buyerId, sellerId, listingId);
    conv = { id: cInfo.lastInsertRowid };
  } else {
    db.prepare('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?').run(conv.id);
  }

  db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)').run(
    conv.id,
    buyerId,
    messageText
  );
}

router.post('/', requireVerified, async (req, res) => {
  let txOpen = false;
  try {
    const {
      items,
      payment_method = 'card_escrow',
      delivery_method = 'handover_hub',
      handover_spot,
      idempotency_key: bodyKey,
      initiate_checkout = false,
      origin,
    } = req.body || {};

    const cleanPayMethod = ALLOWED_PAYMENT_METHODS.includes(payment_method) ? payment_method : null;
    const cleanDelivery = ALLOWED_DELIVERY_METHODS.includes(delivery_method) ? delivery_method : null;
    if (!cleanPayMethod || !cleanDelivery) {
      return res.status(400).json({ error: 'Invalid payment or delivery method.' });
    }

    const cleanSpot = clipText(handover_spot || '', 160);
    if (cleanDelivery === 'courier_warsaw' && cleanSpot.length < 5) {
      return res.status(400).json({ error: 'Please enter a valid Warsaw delivery address for courier delivery.' });
    }
    if (cleanDelivery === 'district_meetup' && cleanSpot.length < 3) {
      return res.status(400).json({ error: 'Please specify a Warsaw neighborhood meetup location.' });
    }

    if (cleanSpot) {
      const spotCheck = enforceTextSafety(
        req,
        { handover_spot: cleanSpot },
        { actionType: 'order_handover', checkPhone: true }
      );
      if (!spotCheck.ok) {
        return res.status(spotCheck.status).json({ error: spotCheck.error, code: spotCheck.code });
      }
    }

    const rawKey = String(req.get('idempotency-key') || bodyKey || '').trim().slice(0, 120);
    if (rawKey) {
      const scopedBase = `u${req.user.id}:${rawKey}`;
      const escapedBase = scopedBase.replace(/[\\%_]/g, '\\$&');
      const existing = db
        .prepare(
          "SELECT * FROM orders WHERE buyer_id = ? AND (idempotency_key = ? OR idempotency_key LIKE ? ESCAPE '\\') ORDER BY id ASC"
        )
        .all(req.user.id, scopedBase, `${escapedBase}::%`);
      if (existing.length > 0) {
        let checkout = null;
        if (initiate_checkout) {
          const unpaidOnline = existing.filter(
            (o) =>
              o.payment_method !== 'cash_escrow' &&
              ['pending', 'confirmed'].includes(o.status) &&
              ['awaiting_payment', 'pending'].includes(o.payment_status)
          );
          if (unpaidOnline.length > 0) {
            checkout = await createEscrowCheckoutSession({
              orders: unpaidOnline,
              buyer: req.user,
              originUrl: req.get('origin') || origin,
              paymentMethod: unpaidOnline[0].payment_method,
            });
          }
        }
        return res.status(200).json({ orders: existing, checkout, idempotent: true });
      }
    }

    const list = Array.isArray(items) && items.length ? items : [req.body];
    if (!list.length || list.length > 20 || !list[0]?.listing_id) {
      return res.status(400).json({ error: 'At least one valid item is required.' });
    }

    const openPendingCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE buyer_id = ? AND status = 'pending'")
      .get(req.user.id).cnt;
    if (openPendingCount + list.length > 10) {
      return res.status(429).json({ error: 'Too many unconfirmed pending orders. Wait for seller responses or cancel old requests first.' });
    }

    const cfg = getSetting('site_config', DEFAULT_SITE_SETTINGS);
    const rawRate = cfg?.commission_rate ?? DEFAULT_SITE_SETTINGS.commission_rate;
    const commissionPct = Math.max(0, Math.min(20, Number(rawRate))) / 100;
    const payCfg = getPaymentConfig();
    const stripeConfigured = payCfg.stripeConfigured;

    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;

    const failTx = (statusCode, errorMsg) => {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(statusCode).json({ error: errorMsg });
    };

    const createdOrders = [];
    const seenCourierSellers = new Set();
    const tx = db.prepare(`
      INSERT INTO orders (
        order_code, buyer_id, seller_id, listing_id, order_type,
        rent_start, rent_end, quantity, unit_price_pln, deposit_pln, service_fee_pln, delivery_fee_pln, seller_payout_pln, total_pln,
        payment_method, delivery_method, handover_spot, status,
        payment_provider, payment_status, payout_status, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (let idx = 0; idx < list.length; idx++) {
      const item = list[idx];
      const lid = Number(item.listing_id);
      if (!Number.isInteger(lid) || lid <= 0) {
        return failTx(400, 'Invalid listing ID in order.');
      }

      const listing = db
        .prepare("SELECT l.* FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ? AND u.status = 'active'")
        .get(lid);
      if (!listing || listing.status !== 'active') {
        return failTx(404, `Listing #${lid} is no longer available.`);
      }
      if (listing.seller_id === req.user.id) {
        return failTx(400, 'You cannot purchase or rent your own listing.');
      }

      const orderType =
        item.order_type ||
        (listing.mode === 'rent' ? 'rent' : 'buy');

      const allowedTypes = ALLOWED_TYPES_BY_MODE[listing.mode] || ['buy'];
      if (!allowedTypes.includes(orderType)) {
        return failTx(400, 'Requested order type is not allowed for this listing.');
      }

      if (orderType !== 'rent') {
        const dupPending = db
          .prepare(
            "SELECT id FROM orders WHERE buyer_id = ? AND listing_id = ? AND status IN ('pending', 'confirmed', 'active')"
          )
          .get(req.user.id, listing.id);
        if (dupPending) {
          return failTx(409, `You already have an open order request for "${listing.title_en}".`);
        }
        const activeRental = db
          .prepare(
            "SELECT id FROM orders WHERE listing_id = ? AND order_type = 'rent' AND status IN ('confirmed', 'active') LIMIT 1"
          )
          .get(listing.id);
        if (activeRental) {
          return failTx(409, `"${listing.title_en}" currently has an active or confirmed rental booking.`);
        }
      }

      let unitPrice = 0;
      let deposit = 0;
      let rentStart = null;
      let rentEnd = null;

      if (orderType === 'rent') {
        rentStart = String(item.rent_start || '').trim();
        rentEnd = String(item.rent_end || '').trim();
        const todayWarsaw = warsawTodayIso();
        const startMs = parseUtcDateMs(rentStart);
        const endMs = parseUtcDateMs(rentEnd);
        const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
        if (
          !isValidIsoDate(rentStart) ||
          !isValidIsoDate(rentEnd) ||
          !Number.isFinite(startMs) ||
          !Number.isFinite(endMs) ||
          endMs <= startMs
        ) {
          return failTx(400, 'Valid rental start and end dates (YYYY-MM-DD) are required.');
        }
        if (rentStart < todayWarsaw) {
          return failTx(400, 'Rental start date cannot be in the past.');
        }
        if (diffDays > 365) {
          return failTx(400, 'Maximum rental duration per reservation is 365 days.');
        }
        const existingBookings = db
          .prepare(`
            SELECT rent_start, rent_end FROM orders
            WHERE listing_id = ? AND order_type = 'rent'
              AND (
                status IN ('confirmed', 'active')
                OR (status = 'pending' AND datetime(created_at) >= datetime('now', '-30 minutes'))
              )
          `)
          .all(listing.id);
        const conflict = existingBookings.find((b) =>
          datesOverlap(rentStart, rentEnd, b.rent_start, b.rent_end)
        );
        if (conflict) {
          return failTx(
            409,
            `Selected dates (${rentStart} to ${rentEnd}) overlap with an existing rental reservation.`
          );
        }
        unitPrice = computeRentalPrice(listing, rentStart, rentEnd);
        deposit = Math.max(0, Number(listing.deposit_pln) || 0);
      } else if (orderType === 'buy') {
        unitPrice = Math.max(0, Number(listing.price_pln) || 0);
      }

      const fee = Math.round(unitPrice * commissionPct * 100) / 100;
      let itemDelivery = 0;
      if (cleanDelivery === 'courier_warsaw' && !seenCourierSellers.has(listing.seller_id)) {
        itemDelivery = 35;
        seenCourierSellers.add(listing.seller_id);
      }
      const total = Math.round((unitPrice + deposit + fee + itemDelivery) * 100) / 100;
      const sellerPayoutPln = Math.round((unitPrice + itemDelivery) * 100) / 100;
      const orderCode = generateOrderCode();
      const initialStatus = 'pending';
      const paymentProvider = stripeConfigured ? 'stripe' : 'nomady_demo_escrow';
      const paymentStatus = 'awaiting_payment';
      const payoutStatus = 'not_funded';
      const scopedKey = rawKey
        ? idx === 0
          ? `u${req.user.id}:${rawKey}`
          : `u${req.user.id}:${rawKey}::${idx}`
        : null;
      const spot = (cleanSpot || listing.handover_hub).trim().slice(0, 160);

      const info = tx.run(
        orderCode,
        req.user.id,
        listing.seller_id,
        listing.id,
        orderType,
        rentStart,
        rentEnd,
        1,
        unitPrice,
        deposit,
        fee,
        itemDelivery,
        sellerPayoutPln,
        total,
        cleanPayMethod,
        cleanDelivery,
        spot,
        initialStatus,
        paymentProvider,
        paymentStatus,
        payoutStatus,
        scopedKey
      );

      const msgText =
        orderType === 'rent'
          ? `Rental order ${orderCode} created (${rentStart} → ${rentEnd}) at ${spot}. Total: ${total} PLN (Awaiting Nomady Escrow payment).`
          : `Order ${orderCode} created for "${listing.title_en}" at ${spot}. Total: ${total} PLN (Awaiting Nomady Escrow payment).`;
      ensureListingConversation(req.user.id, listing.seller_id, listing.id, msgText);

      createdOrders.push(db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid));
    }

    db.exec('COMMIT;');
    txOpen = false;

    let checkout = null;
    if (initiate_checkout && createdOrders.length > 0) {
      checkout = await createEscrowCheckoutSession({
        orders: createdOrders,
        buyer: req.user,
        originUrl: req.get('origin') || origin,
        paymentMethod: cleanPayMethod,
      });
    }

    res.status(201).json({ orders: createdOrders, checkout });
  } catch (err) {
    if (txOpen) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
    }
    res.status(500).json({ error: err.message });
  }
});

router.get('/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare(`
      SELECT o.*,
             l.title_en, l.title_pl, l.images_json, l.district, l.category,
             buyer.name AS buyer_name, buyer.avatar_url AS buyer_avatar,
             seller.name AS seller_name, seller.avatar_url AS seller_avatar
      FROM orders o
      JOIN listings l ON l.id = o.listing_id
      JOIN users buyer ON buyer.id = o.buyer_id
      JOIN users seller ON seller.id = o.seller_id
      WHERE o.buyer_id = ? OR o.seller_id = ?
      ORDER BY o.created_at DESC
    `)
    .all(req.user.id, req.user.id);

  res.json({
    orders: rows.map((r) => ({
      ...r,
      images: (() => {
        try {
          return JSON.parse(r.images_json || '[]');
        } catch {
          return [];
        }
      })(),
    })),
  });
});

router.patch('/:id/status', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  const { status, reason } = req.body || {};
  const allowed = ['confirmed', 'active', 'completed', 'cancelled', 'disputed'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const isBuyer = order.buyer_id === req.user.id;
  const isSeller = order.seller_id === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isBuyer && !isSeller && !isAdmin) {
    return res.status(403).json({ error: 'Not authorized.' });
  }

  if ((order.status === 'completed' || order.status === 'cancelled') && !isAdmin) {
    return res.status(400).json({ error: 'Order is already finalized.' });
  }
  if (status === 'completed' && !isBuyer && !isAdmin) {
    return res.status(403).json({ error: 'Only the buyer or admin can confirm handover.' });
  }

  if (!isAdmin) {
    if (status === 'confirmed') {
      if (order.status !== 'pending' || !isSeller) {
        return res.status(403).json({ error: 'Only the seller can confirm a pending order request.' });
      }
      if (
        order.payment_method !== 'cash_escrow' &&
        ['awaiting_payment', 'pending', 'awaiting_seller_approval'].includes(order.payment_status)
      ) {
        return res.status(409).json({
          error: 'Buyer must complete Nomady Escrow payment before the seller can accept this order.',
        });
      }
    } else if (status === 'active') {
      if (!isSeller) {
        return res.status(403).json({ error: 'Only the seller can mark a confirmed order active.' });
      }
      if (order.status !== 'confirmed') {
        return res.status(400).json({ error: 'Order must be confirmed by the seller before marking active.' });
      }
      if (
        order.payment_method !== 'cash_escrow' &&
        !['held_in_escrow', 'held_awaiting_seller_payout'].includes(order.payment_status)
      ) {
        return res.status(409).json({ error: 'Escrow funds must be held before starting handover/rental.' });
      }
    } else if (status === 'completed') {
      if (!['confirmed', 'active'].includes(order.status)) {
        return res.status(400).json({ error: 'Seller must confirm the order before handover completion.' });
      }
    } else if (status === 'cancelled') {
      if (order.status === 'active') {
        return res.status(403).json({
          error: 'Active rentals cannot be cancelled directly. Please file a 48h handover claim/dispute.',
        });
      }
      if (order.status === 'disputed' || order.payment_status === 'disputed_held') {
        return res.status(403).json({
          error: 'Disputed orders can only be cancelled or refunded by Nomady moderators.',
        });
      }
      if (isBuyer && !isSeller) {
        const unpaidPending =
          order.status === 'pending' &&
          ['awaiting_payment', 'pending', 'pay_on_handover'].includes(order.payment_status);
        if (!unpaidPending) {
          return res.status(403).json({
            error: 'Paid or confirmed orders cannot be cancelled directly by the buyer. Open a 48h handover claim or ask the seller/support to cancel.',
          });
        }
      } else if (!['pending', 'confirmed'].includes(order.status)) {
        return res.status(400).json({ error: 'Cannot cancel this order in its current state.' });
      }
    } else if (status === 'disputed') {
      if (!isBuyer || !['confirmed', 'active'].includes(order.status)) {
        return res.status(403).json({ error: 'Only the buyer on a confirmed/active order can open a 48h handover claim.' });
      }
    }
  }

  let cleanReason = '';
  if (status === 'disputed') {
    cleanReason = clipText(reason || '', 1200);
    if (cleanReason.length < 10) {
      return res.status(400).json({ error: 'Please describe the handover issue in at least 10 characters.' });
    }
    const safeCheck = enforceTextSafety(req, { reason: cleanReason }, { actionType: 'order_claim', checkPhone: true });
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }
  }

  let txOpen = false;
  try {
    if (status === 'completed' && order.payment_method !== 'cash_escrow') {
      if (['awaiting_payment', 'pending'].includes(order.payment_status)) {
        return res.status(400).json({
          error: 'Payment must be completed into Nomady Escrow before confirming receipt and releasing payout.',
        });
      }
      const payoutRes = await releaseOrderPayoutToSeller(id, req.user.id, { forceAdmin: isAdmin });
      return res.json({ order: payoutRes.order, payout: payoutRes });
    }

    if (
      status === 'cancelled' &&
      (['held_in_escrow', 'disputed_held', 'refund_required', 'partially_refunded'].includes(order.payment_status) ||
        (isAdmin && order.payment_status === 'held_awaiting_seller_payout'))
    ) {
      const refundRes = await refundEscrowOrder(id, req.user.id, {
        note: `Order ${order.order_code} cancelled prior to handover — refunded from Nomady Escrow.`,
      });
      return res.json({ order: refundRes.order, refunded: true, refundAmountPln: refundRes.refundAmountPln });
    }

    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;

    const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(order.listing_id);

    if (status === 'confirmed') {
      if (order.order_type === 'buy') {
        if (!listing || listing.status !== 'active') {
          db.exec('ROLLBACK;');
          txOpen = false;
          return res.status(409).json({ error: 'Listing is no longer active and cannot be confirmed.' });
        }
        const activeRental = db
          .prepare(
            "SELECT id FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active') LIMIT 1"
          )
          .get(order.listing_id, id);
        if (activeRental) {
          db.exec('ROLLBACK;');
          txOpen = false;
          return res.status(409).json({ error: 'Listing has an active or confirmed rental booking and cannot be sold.' });
        }
        db.prepare("UPDATE listings SET status = 'sold' WHERE id = ?").run(order.listing_id);
        db.prepare(
          "UPDATE orders SET status = 'cancelled', payment_status = 'cancelled', payout_status = 'cancelled' WHERE listing_id = ? AND id != ? AND status = 'pending'"
        ).run(order.listing_id, id);
      } else if (order.order_type === 'rent') {
        const conflicts = db
          .prepare(
            "SELECT rent_start, rent_end FROM orders WHERE listing_id = ? AND id != ? AND order_type = 'rent' AND status IN ('confirmed', 'active')"
          )
          .all(order.listing_id, id);
        if (conflicts.some((c) => datesOverlap(order.rent_start, order.rent_end, c.rent_start, c.rent_end))) {
          db.exec('ROLLBACK;');
          txOpen = false;
          return res.status(409).json({ error: 'Rental dates conflict with an already confirmed booking.' });
        }
      }
    }

    const nextPaymentStatus =
      status === 'completed'
        ? 'paid'
        : status === 'cancelled'
          ? 'cancelled'
          : status === 'confirmed'
            ? order.payment_method === 'cash_escrow'
              ? 'pay_on_handover'
              : order.payment_status
            : status === 'disputed'
              ? ['held_in_escrow', 'held_awaiting_seller_payout'].includes(order.payment_status)
                ? 'disputed_held'
                : 'disputed'
              : order.payment_status;

    const nextPayoutStatus =
      status === 'completed' && order.payment_method === 'cash_escrow'
        ? 'cash_direct'
        : status === 'cancelled'
          ? 'cancelled'
          : status === 'disputed' && ['held_in_escrow', 'awaiting_seller_onboarding'].includes(order.payout_status)
            ? 'frozen'
            : order.payout_status;

    db.prepare('UPDATE orders SET status = ?, payment_status = ?, payout_status = ? WHERE id = ?').run(
      status,
      nextPaymentStatus,
      nextPayoutStatus,
      id
    );

    if (status === 'cancelled' && order.order_type === 'buy') {
      safeRelistBuyListingIfUnused(order.listing_id, order.id);
    }

    if (status === 'disputed') {
      db.prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, ?, ?, ?)').run(
        req.user.id,
        'order',
        id,
        `[48h Handover Claim · ${order.order_code}] ${cleanReason}`
      );
      recordLedgerEvent({
        orderId: order.id,
        orderCode: order.order_code,
        eventType: 'dispute_frozen',
        amountPln: order.total_pln,
        provider: order.payment_provider || 'nomady_demo_escrow',
        actorUserId: req.user.id,
        note: `48h handover claim opened; escrow payout frozen pending resolution: ${cleanReason.slice(0, 200)}`,
      });
    }

    if (status === 'confirmed') {
      ensureListingConversation(
        order.seller_id,
        order.buyer_id,
        order.listing_id,
        `Order ${order.order_code} has been confirmed by the seller. Coordinate handover at ${order.handover_spot}.`
      );
    }

    db.exec('COMMIT;');
    txOpen = false;
    res.json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(id) });
  } catch (err) {
    if (txOpen) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
