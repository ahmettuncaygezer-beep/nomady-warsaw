import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DB_PATH, UPLOADS_DIR, getHandoverHubs, getSetting, setSetting } from '../db.mjs';
import { IS_PROD } from '../env.mjs';
import {
  clearAdminAuthCookie,
  clearAuthFailures,
  getGoogleOAuthConfig,
  getLockRemainingMs,
  hashPassword,
  optionalAdminAuth,
  recordAuthFailure,
  requireAdminSession,
  sanitizeUser,
  setAdminAuthCookie,
  signAdminToken,
  validatePasswordStrength,
  verifyPassword,
} from '../auth.mjs';
import {
  DEFAULT_SITE_SETTINGS,
  LISTING_CATEGORIES,
  LISTING_CONDITIONS,
  SAFE_HANDOVER_HUBS,
  WARSAW_DISTRICTS,
} from '../constants.mjs';
import {
  cleanupUnreferencedUploads,
  clipText,
  isSafeMediaUrl,
  validateUploadedImages,
} from '../security.mjs';
import { isSmtpConfigured } from '../mailer.mjs';
import { isSmsConfigured } from '../sms.mjs';
import {
  getPaymentConfig,
  recordLedgerEvent,
  refundEscrowOrder,
  releaseOrderPayoutToSeller,
  safeRelistBuyListingIfUnused,
} from '../payments.mjs';
import { hydrateListing, uploadMiddleware } from './listings.mjs';
import { recalculateRatings } from './reviews.mjs';

const router = express.Router();

function snapCoord(v) {
  return Math.round(Number(v) / 0.004) * 0.004;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

// ---------------------------------------------------------------------------
// Isolated Admin Session Auth (strictly separate from public nomady_token)
// ---------------------------------------------------------------------------

router.post('/auth/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail) || !password || typeof password !== 'string' || cleanEmail.length > 254) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const lockKey = `admin_login:${cleanEmail}|${req.ip || 'unknown'}`;
    const lockMs = getLockRemainingMs(lockKey);
    if (lockMs > 0) {
      res.set('Retry-After', String(Math.ceil(lockMs / 1000)));
      return res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in a few minutes.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    const passwordOk = verifyPassword(String(password), user?.password_hash || null);
    if (!user || !user.password_hash || !passwordOk) {
      recordAuthFailure(lockKey);
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }
    if (user.role !== 'admin') {
      recordAuthFailure(lockKey);
      return res.status(403).json({ error: 'Administrator privileges are required.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Administrator account is suspended.' });
    }

    clearAuthFailures(lockKey);
    const token = signAdminToken(user);
    setAdminAuthCookie(res, token);
    res.json({ admin: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/auth/me', optionalAdminAuth, (req, res) => {
  res.json({ admin: req.admin || null });
});

router.post('/auth/logout', optionalAdminAuth, (req, res) => {
  if (req.admin?.id) {
    db.prepare('UPDATE users SET admin_token_version = COALESCE(admin_token_version, 0) + 1 WHERE id = ?').run(req.admin.id);
  }
  clearAdminAuthCookie(res);
  res.json({ ok: true });
});

// All routes below require an isolated admin session cookie/token
router.use(requireAdminSession);

router.post('/auth/change-password', (req, res) => {
  try {
    const lockKey = `admin_chgpw:${req.admin.id}`;
    if (getLockRemainingMs(lockKey) > 0) {
      return res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    }
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.ok) {
      return res.status(400).json({ error: pwCheck.error });
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.admin.id);
    if (!row || !row.password_hash || !verifyPassword(String(currentPassword), row.password_hash)) {
      recordAuthFailure(lockKey);
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    clearAuthFailures(lockKey);

    const nextHash = hashPassword(String(newPassword));
    db.prepare(
      'UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1, admin_token_version = COALESCE(admin_token_version, 0) + 1 WHERE id = ?'
    ).run(nextHash, req.admin.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.admin.id);
    const freshToken = signAdminToken(updated);
    setAdminAuthCookie(res, freshToken);
    res.json({ ok: true, admin: sanitizeUser(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/upload', uploadMiddleware, validateUploadedImages, (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'No image files uploaded.' });
  res.status(201).json({ urls: files.map((f) => `/uploads/${f.filename}`) });
});

// ---------------------------------------------------------------------------
// Overview & Analytics
// ---------------------------------------------------------------------------

router.get('/overview', (_req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  const verifiedUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE verified = 1').get().cnt;
  const suspendedUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE status = 'suspended'").get().cnt;
  const activeNomads = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE location_shared = 1 AND status = 'active'").get().cnt;

  const activeListings = db.prepare("SELECT COUNT(*) AS cnt FROM listings WHERE status = 'active'").get().cnt;
  const pausedListings = db.prepare("SELECT COUNT(*) AS cnt FROM listings WHERE status = 'paused'").get().cnt;
  const soldListings = db.prepare("SELECT COUNT(*) AS cnt FROM listings WHERE status = 'sold'").get().cnt;

  const totalOrders = db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status != 'cancelled'").get().cnt;
  const pendingOrders = db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'pending'").get().cnt;
  const disputedOrders = db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'disputed'").get().cnt;
  const gmvTotal = db.prepare("SELECT COALESCE(SUM(total_pln), 0) AS total FROM orders WHERE status != 'cancelled'").get().total;
  const escrowHeldRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_pln), 0) AS total FROM orders WHERE payment_status IN ('held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held')"
    )
    .get();
  const payoutsReleasedPln = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN seller_payout_pln > 0 THEN seller_payout_pln ELSE unit_price_pln + delivery_fee_pln END), 0) AS total FROM orders WHERE payout_status = 'released'"
    )
    .get().total;
  const awaitingOnboardingPln = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN seller_payout_pln > 0 THEN seller_payout_pln ELSE unit_price_pln + delivery_fee_pln END), 0) AS total FROM orders WHERE payout_status = 'awaiting_seller_onboarding'"
    )
    .get().total;
  const refundedTotalPln = db
    .prepare("SELECT COALESCE(SUM(refund_amount_pln), 0) AS total FROM orders WHERE payment_status = 'refunded'")
    .get().total;

  const upcomingEvents = db.prepare("SELECT COUNT(*) AS cnt FROM events WHERE status = 'active' AND start_at >= date('now')").get().cnt;
  const totalEvents = db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt;
  const publishedArticles = db.prepare('SELECT COUNT(*) AS cnt FROM articles WHERE published = 1').get().cnt;
  const totalArticles = db.prepare('SELECT COUNT(*) AS cnt FROM articles').get().cnt;
  const activePolls = db.prepare('SELECT COUNT(*) AS cnt FROM polls WHERE active = 1').get().cnt;

  const openLegacyReports = db.prepare("SELECT COUNT(*) AS cnt FROM reports WHERE status = 'open'").get().cnt;
  const openDsaNotices = db.prepare("SELECT COUNT(*) AS cnt FROM dsa_notices WHERE status = 'open'").get().cnt;
  const openReports = openLegacyReports + openDsaNotices;
  const blockedAttempts24h = db
    .prepare("SELECT COUNT(*) AS cnt FROM moderation_events WHERE created_at >= datetime('now', '-24 hours')")
    .get().cnt;

  const byDistrict = db.prepare(`
    SELECT district, COUNT(*) AS count
    FROM listings WHERE status = 'active'
    GROUP BY district
    ORDER BY count DESC
  `).all();

  const byCategory = db.prepare(`
    SELECT category, COUNT(*) AS count
    FROM listings WHERE status = 'active'
    GROUP BY category
    ORDER BY count DESC
  `).all();

  const orderBuckets = db.prepare(`
    SELECT strftime('%Y-%m', created_at) AS ym,
           order_type,
           COALESCE(SUM(total_pln), 0) AS total
    FROM orders
    WHERE status != 'cancelled'
    GROUP BY ym, order_type
  `).all();

  const bucketMap = new Map();
  for (const row of orderBuckets) {
    if (!row.ym) continue;
    if (!bucketMap.has(row.ym)) bucketMap.set(row.ym, { buy: 0, rent: 0 });
    const entry = bucketMap.get(row.ym);
    if (row.order_type === 'rent') entry.rent += Math.round(row.total);
    else entry.buy += Math.round(row.total);
  }

  const now = new Date();
  const monthlySeries = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const ym = d.toISOString().slice(0, 7);
    const label = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    const vals = bucketMap.get(ym) || { buy: 0, rent: 0 };
    monthlySeries.push({ month: label, buy: vals.buy, rent: vals.rent });
  }

  const recentOrders = db.prepare(`
    SELECT o.id, o.order_code, o.order_type, o.total_pln, o.status, o.payment_status, o.created_at,
           l.title_en, l.title_pl, buyer.name AS buyer_name, seller.name AS seller_name
    FROM orders o
    JOIN listings l ON l.id = o.listing_id
    JOIN users buyer ON buyer.id = o.buyer_id
    JOIN users seller ON seller.id = o.seller_id
    ORDER BY o.created_at DESC
    LIMIT 5
  `).all();

  const recentUsers = db
    .prepare('SELECT id, name, email, role, verified, status, current_district, created_at FROM users ORDER BY created_at DESC LIMIT 5')
    .all()
    .map((u) => ({ ...u, verified: Boolean(u.verified) }));

  const recentModeration = db
    .prepare('SELECT id, action_type, violation_type, detail, created_at FROM moderation_events ORDER BY id DESC LIMIT 5')
    .all();

  res.json({
    kpis: {
      totalUsers,
      verifiedUsers,
      suspendedUsers,
      activeNomads,
      activeListings,
      pausedListings,
      soldListings,
      totalOrders,
      pendingOrders,
      disputedOrders,
      gmvTotal: Math.round(gmvTotal),
      escrowHeldPln: Math.round(Number(escrowHeldRow?.total || 0)),
      escrowHeldCount: Number(escrowHeldRow?.cnt || 0),
      payoutsReleasedPln: Math.round(Number(payoutsReleasedPln || 0)),
      awaitingOnboardingPln: Math.round(Number(awaitingOnboardingPln || 0)),
      refundedTotalPln: Math.round(Number(refundedTotalPln || 0)),
      upcomingEvents,
      totalEvents,
      publishedArticles,
      totalArticles,
      activePolls,
      openReports,
      openDsaNotices,
      openLegacyReports,
      blockedAttempts24h,
    },
    byDistrict,
    byCategory,
    monthlySeries,
    recentOrders,
    recentUsers,
    recentModeration,
  });
});

// ---------------------------------------------------------------------------
// Listings CRUD
// ---------------------------------------------------------------------------

router.get('/listings', (_req, res) => {
  const rows = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.email AS seller_email, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM listings l JOIN users u ON u.id = l.seller_id
    ORDER BY l.created_at DESC
  `).all().map(hydrateListing);
  res.json({ listings: rows });
});

router.post('/listings', (req, res) => {
  try {
    const b = req.body || {};
    const title_en = clipText(b.title_en || '', 160);
    const title_pl = clipText(b.title_pl || title_en, 160);
    const description_en = clipText(b.description_en || '', 3000);
    const description_pl = clipText(b.description_pl || description_en, 3000);
    const mode = ['buy', 'rent', 'both'].includes(b.mode) ? b.mode : 'buy';
    const seller_type = b.seller_type === 'business' ? 'business' : 'private';
    const category = clipText(b.category || 'Furniture', 60);
    const condition = clipText(b.condition || 'Excellent', 40);
    const district = clipText(b.district || 'Śródmieście', 60);
    const status = ['active', 'paused', 'sold'].includes(b.status) ? b.status : 'active';

    if (!title_en || !description_en) {
      return res.status(400).json({ error: 'English title and description are required.' });
    }
    if (!LISTING_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid listing category.' });
    }
    if (!LISTING_CONDITIONS.includes(condition)) {
      return res.status(400).json({ error: 'Invalid listing condition.' });
    }
    if (!WARSAW_DISTRICTS.some((d) => d.name === district)) {
      return res.status(400).json({ error: 'Invalid Warsaw district.' });
    }

    const sellerId = Number(b.seller_id) || req.admin.id;
    const sellerExists = db.prepare('SELECT id FROM users WHERE id = ?').get(sellerId);
    if (!sellerExists) {
      return res.status(400).json({ error: 'Selected seller does not exist.' });
    }

    const images = Array.isArray(b.images) && b.images.length ? b.images : ['/media/products/prod_01.jpg'];
    if (images.some((u) => !isSafeMediaUrl(u))) {
      return res.status(400).json({ error: 'All listing photos must use safe /uploads/ or /media/ paths.' });
    }

    const distObj = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[0];
    const lat = snapCoord(distObj.lat + (Math.random() - 0.5) * 0.008);
    const lng = snapCoord(distObj.lng + (Math.random() - 0.5) * 0.01);

    const price_pln = Math.max(0, Number(b.price_pln) || 0);
    const retail_price_pln = Math.max(0, Number(b.retail_price_pln) || Math.round(price_pln * 2));
    const rent_daily_pln = Math.max(0, Number(b.rent_daily_pln) || 0);
    if ((mode === 'buy' || mode === 'both') && price_pln < 1) {
      return res.status(400).json({ error: 'Sale price must be at least 1 PLN.' });
    }
    if ((mode === 'rent' || mode === 'both') && rent_daily_pln < 1) {
      return res.status(400).json({ error: 'Daily rental rate must be at least 1 PLN.' });
    }
    const rent_weekly_pln = Math.max(0, Number(b.rent_weekly_pln) || Math.round(rent_daily_pln * 5));
    const rent_monthly_pln = Math.max(0, Number(b.rent_monthly_pln) || Math.round(rent_daily_pln * 14));
    const deposit_pln = Math.max(0, Number(b.deposit_pln) || 0);
    const tags = Array.isArray(b.tags) ? b.tags.slice(0, 12).map((t) => clipText(t, 40)).filter(Boolean) : [];
    const hubs = getHandoverHubs();
    const handoverHub = clipText(b.handover_hub || hubs[0]?.name || 'UW Main Campus Gate', 120);

    const info = db.prepare(`
      INSERT INTO listings (
        seller_id, title_en, title_pl, description_en, description_pl,
        mode, seller_type, category, condition, price_pln, retail_price_pln,
        rent_daily_pln, rent_weekly_pln, rent_monthly_pln, deposit_pln,
        district, handover_hub, lat, lng, images_json, tags_json,
        fits_in_metro, instant_book, brand, dimensions, purchase_year, defects_note,
        featured, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sellerId,
      title_en,
      title_pl,
      description_en,
      description_pl,
      mode,
      seller_type,
      category,
      condition,
      price_pln,
      retail_price_pln,
      rent_daily_pln,
      rent_weekly_pln,
      rent_monthly_pln,
      deposit_pln,
      district,
      handoverHub,
      lat,
      lng,
      JSON.stringify(images),
      JSON.stringify(tags),
      b.fits_in_metro ? 1 : 0,
      b.instant_book !== false ? 1 : 0,
      clipText(b.brand || '', 80),
      clipText(b.dimensions || '', 100),
      clipText(b.purchase_year || '', 20),
      clipText(b.defects_note || '', 500),
      b.featured ? 1 : 0,
      status
    );

    const created = db.prepare(`
      SELECT l.*, u.name AS seller_name, u.email AS seller_email, u.avatar_url AS seller_avatar, u.verified AS seller_verified
      FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ listing: hydrateListing(created) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/listings/:id', (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Listing not found.' });

  const fields = [];
  const params = [];

  if (b.status !== undefined) {
    if (!['active', 'paused', 'sold'].includes(b.status)) {
      return res.status(400).json({ error: 'Invalid listing status.' });
    }
    fields.push('status = ?');
    params.push(b.status);
  }
  if (b.mode !== undefined) {
    if (!['buy', 'rent', 'both'].includes(b.mode)) {
      return res.status(400).json({ error: 'Invalid listing mode.' });
    }
    fields.push('mode = ?');
    params.push(b.mode);
  }
  if (b.seller_type !== undefined) {
    fields.push('seller_type = ?');
    params.push(b.seller_type === 'business' ? 'business' : 'private');
  }
  if (b.category !== undefined) {
    if (!LISTING_CATEGORIES.includes(b.category)) {
      return res.status(400).json({ error: 'Invalid listing category.' });
    }
    fields.push('category = ?');
    params.push(b.category);
  }
  if (b.condition !== undefined) {
    if (!LISTING_CONDITIONS.includes(b.condition)) {
      return res.status(400).json({ error: 'Invalid listing condition.' });
    }
    fields.push('condition = ?');
    params.push(b.condition);
  }
  if (b.district !== undefined) {
    const distObj = WARSAW_DISTRICTS.find((d) => d.name === b.district);
    if (!distObj) return res.status(400).json({ error: 'Invalid Warsaw district.' });
    fields.push('district = ?');
    params.push(b.district);
    if (b.district !== existing.district) {
      fields.push('lat = ?', 'lng = ?');
      params.push(snapCoord(distObj.lat + (Math.random() - 0.5) * 0.008), snapCoord(distObj.lng + (Math.random() - 0.5) * 0.01));
    }
  }

  const textCaps = {
    title_en: 160,
    title_pl: 160,
    description_en: 3000,
    description_pl: 3000,
    handover_hub: 120,
    brand: 80,
    dimensions: 100,
    purchase_year: 20,
    defects_note: 500,
  };
  for (const [k, maxLen] of Object.entries(textCaps)) {
    if (b[k] !== undefined) {
      fields.push(`${k} = ?`);
      params.push(clipText(b[k], maxLen));
    }
  }

  const numFields = ['price_pln', 'retail_price_pln', 'rent_daily_pln', 'rent_weekly_pln', 'rent_monthly_pln', 'deposit_pln'];
  for (const nf of numFields) {
    if (b[nf] !== undefined) {
      const val = Number(b[nf]);
      if (!Number.isFinite(val) || val < 0 || val > 250000) return res.status(400).json({ error: `Invalid ${nf}.` });
      fields.push(`${nf} = ?`);
      params.push(val);
    }
  }
  const nextMode = b.mode || existing.mode;
  const effPrice = b.price_pln !== undefined ? Number(b.price_pln) : Number(existing.price_pln);
  const effDaily = b.rent_daily_pln !== undefined ? Number(b.rent_daily_pln) : Number(existing.rent_daily_pln);
  if ((nextMode === 'buy' || nextMode === 'both') && (!Number.isFinite(effPrice) || effPrice < 1)) {
    return res.status(400).json({ error: 'Sale price must be at least 1 PLN.' });
  }
  if ((nextMode === 'rent' || nextMode === 'both') && (!Number.isFinite(effDaily) || effDaily < 1)) {
    return res.status(400).json({ error: 'Daily rental rate must be at least 1 PLN.' });
  }

  if (b.featured !== undefined) { fields.push('featured = ?'); params.push(b.featured ? 1 : 0); }
  if (b.fits_in_metro !== undefined) { fields.push('fits_in_metro = ?'); params.push(b.fits_in_metro ? 1 : 0); }
  if (b.instant_book !== undefined) { fields.push('instant_book = ?'); params.push(b.instant_book ? 1 : 0); }

  let removedImages = [];
  if (Array.isArray(b.images)) {
    if (!b.images.length) return res.status(400).json({ error: 'At least one listing image is required.' });
    if (b.images.some((u) => !isSafeMediaUrl(u))) {
      return res.status(400).json({ error: 'Invalid image URL.' });
    }
    try {
      const oldImages = JSON.parse(existing.images_json || '[]');
      removedImages = oldImages.filter((u) => !b.images.includes(u));
    } catch {
      removedImages = [];
    }
    fields.push('images_json = ?');
    params.push(JSON.stringify(b.images.slice(0, 8)));
  }
  if (Array.isArray(b.tags)) {
    const cleanTags = b.tags.slice(0, 12).map((t) => clipText(t, 40)).filter(Boolean);
    fields.push('tags_json = ?');
    params.push(JSON.stringify(cleanTags));
  }

  if (fields.length) {
    params.push(id);
    db.prepare(`UPDATE listings SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    if (removedImages.length) {
      cleanupUnreferencedUploads(removedImages);
    }
  }
  const updated = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.email AS seller_email, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ?
  `).get(id);
  res.json({ listing: hydrateListing(updated) });
});

router.delete('/listings/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT images_json FROM listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Listing not found.' });
  const orderCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE listing_id = ?').get(id).cnt;
  if (orderCount > 0) {
    return res.status(409).json({ error: 'Cannot delete a listing with existing order records. Pause or mark sold instead.' });
  }
  db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE target_type = 'listing' AND target_id = ?)").run(id);
  db.prepare("DELETE FROM reviews WHERE target_type = 'listing' AND target_id = ?").run(id);
  db.prepare("DELETE FROM reports WHERE target_type = 'listing' AND target_id = ?").run(id);
  db.prepare('DELETE FROM listings WHERE id = ?').run(id);
  try { cleanupUnreferencedUploads(JSON.parse(existing.images_json || '[]')); } catch { /* ignore */ }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Orders Management
// ---------------------------------------------------------------------------

router.get('/orders', (_req, res) => {
  const rows = db.prepare(`
    SELECT o.*, l.title_en, l.title_pl, l.district AS listing_district, l.images_json AS listing_images_json,
           buyer.name AS buyer_name, buyer.email AS buyer_email,
           seller.name AS seller_name, seller.email AS seller_email,
           seller.stripe_payouts_enabled AS seller_stripe_ready,
           seller.stripe_account_id AS seller_stripe_account_id
    FROM orders o
    JOIN listings l ON l.id = o.listing_id
    JOIN users buyer ON buyer.id = o.buyer_id
    JOIN users seller ON seller.id = o.seller_id
    ORDER BY o.created_at DESC
  `).all();
  res.json({ orders: rows });
});

router.get('/orders/:id/ledger', (req, res) => {
  const id = Number(req.params.id);
  const entries = db.prepare('SELECT * FROM escrow_ledger WHERE order_id = ? ORDER BY id ASC').all(id);
  res.json({ entries });
});

router.post('/orders/:id/release-payout', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await releaseOrderPayoutToSeller(id, req.admin.id, { forceAdmin: true });
    const updated = db.prepare(`
      SELECT o.*, l.title_en, l.title_pl, l.district AS listing_district, l.images_json AS listing_images_json,
             buyer.name AS buyer_name, buyer.email AS buyer_email,
             seller.name AS seller_name, seller.email AS seller_email,
             seller.stripe_payouts_enabled AS seller_stripe_ready,
             seller.stripe_account_id AS seller_stripe_account_id
      FROM orders o
      JOIN listings l ON l.id = o.listing_id
      JOIN users buyer ON buyer.id = o.buyer_id
      JOIN users seller ON seller.id = o.seller_id
      WHERE o.id = ?
    `).get(id);
    res.json({ ...result, order: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/orders/:id/refund', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const amountPln = req.body?.amount_pln !== undefined ? Number(req.body.amount_pln) : null;
    const note = clipText(req.body?.note || '', 300);
    const result = await refundEscrowOrder(id, req.admin.id, {
      amountPln: Number.isFinite(amountPln) && amountPln > 0 ? amountPln : null,
      note: note || 'Admin escrow refund executed.',
    });
    const updated = db.prepare(`
      SELECT o.*, l.title_en, l.title_pl, l.district AS listing_district, l.images_json AS listing_images_json,
             buyer.name AS buyer_name, buyer.email AS buyer_email,
             seller.name AS seller_name, seller.email AS seller_email,
             seller.stripe_payouts_enabled AS seller_stripe_ready,
             seller.stripe_account_id AS seller_stripe_account_id
      FROM orders o
      JOIN listings l ON l.id = o.listing_id
      JOIN users buyer ON buyer.id = o.buyer_id
      JOIN users seller ON seller.id = o.seller_id
      WHERE o.id = ?
    `).get(id);
    res.json({ ...result, order: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.patch('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  const { status, payment_status, handover_spot } = req.body || {};
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Order not found.' });

  const heldEscrowStates = [
    'held_in_escrow',
    'held_awaiting_seller_payout',
    'disputed_held',
    'partially_refunded',
    'refund_required',
  ];
  if (
    (status === 'completed' || status === 'cancelled') &&
    heldEscrowStates.includes(existing.payment_status)
  ) {
    return res.status(409).json({
      error:
        status === 'completed'
          ? 'This order holds escrow funds. Use "Release Payout" to transfer funds safely to the seller.'
          : 'This order holds escrow funds. Use "Refund Buyer" to cancel and refund funds safely.',
    });
  }

  let nextStatus = existing.status;
  if (status !== undefined) {
    if (!['pending', 'confirmed', 'active', 'completed', 'cancelled', 'disputed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }
    nextStatus = status;
  }

  let nextPayStatus = existing.payment_status;
  if (payment_status !== undefined) {
    if (
      ![
        'pending',
        'awaiting_payment',
        'held_in_escrow',
        'held_awaiting_seller_payout',
        'released_to_seller',
        'disputed_held',
        'partially_refunded',
        'refund_required',
        'paid',
        'pay_on_handover',
        'refunded',
        'cancelled',
      ].includes(payment_status)
    ) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }
    nextPayStatus = payment_status;
  } else if (status !== undefined) {
    nextPayStatus = status === 'completed' ? 'paid' : status === 'cancelled' ? 'cancelled' : existing.payment_status;
  }

  const nextSpot = handover_spot !== undefined ? clipText(handover_spot, 180) : existing.handover_spot;

  db.prepare('UPDATE orders SET status = ?, payment_status = ?, handover_spot = ? WHERE id = ?')
    .run(nextStatus, nextPayStatus, nextSpot, id);

  if (nextPayStatus !== existing.payment_status) {
    recordLedgerEvent({
      orderId: existing.id,
      orderCode: existing.order_code,
      eventType: 'admin_status_override',
      amountPln: existing.total_pln,
      provider: existing.payment_provider || 'nomady_admin',
      actorUserId: req.admin.id,
      note: `Admin manually updated payment_status: ${existing.payment_status} -> ${nextPayStatus}`,
    });
  }

  if (status === 'cancelled' && existing.order_type === 'buy') {
    safeRelistBuyListingIfUnused(existing.listing_id, existing.id);
  }
  const updated = db.prepare(`
    SELECT o.*, l.title_en, l.title_pl, l.district AS listing_district, l.images_json AS listing_images_json,
           buyer.name AS buyer_name, buyer.email AS buyer_email,
           seller.name AS seller_name, seller.email AS seller_email
    FROM orders o
    JOIN listings l ON l.id = o.listing_id
    JOIN users buyer ON buyer.id = o.buyer_id
    JOIN users seller ON seller.id = o.seller_id
    WHERE o.id = ?
  `).get(id);
  res.json({ order: updated });
});

// ---------------------------------------------------------------------------
// Users CRUD
// ---------------------------------------------------------------------------

router.get('/users', (_req, res) => {
  const rows = db.prepare(`
    SELECT u.*,
           (SELECT COUNT(*) FROM listings l WHERE l.seller_id = u.id) AS listings_count,
           (SELECT COUNT(*) FROM orders o WHERE o.buyer_id = u.id OR o.seller_id = u.id) AS orders_count,
           (SELECT COUNT(*) FROM reviews r WHERE r.author_id = u.id) AS reviews_count
    FROM users u
    ORDER BY u.created_at DESC
  `).all().map(sanitizeUser);
  res.json({ users: rows });
});

router.post('/users', (req, res) => {
  try {
    const b = req.body || {};
    const name = clipText(b.name || '', 80);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const role = b.role === 'admin' ? 'admin' : 'user';
    const verified = b.verified ? 1 : 0;
    const home_city = clipText(b.home_city || 'Warsaw, Poland', 80);
    const current_district = clipText(b.current_district || 'Śródmieście', 60);
    const bio = clipText(b.bio || '', 600);

    if (name.length < 2 || !isValidEmail(email) || email.length > 254) {
      return res.status(400).json({ error: 'Name (2+ chars) and valid email are required.' });
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.ok) {
      return res.status(400).json({ error: pwCheck.error });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const dist = WARSAW_DISTRICTS.find((d) => d.name === current_district) || WARSAW_DISTRICTS[0];
    const hash = hashPassword(password);
    const info = db.prepare(`
      INSERT INTO users (
        name, email, password_hash, avatar_url, bio, role, verified, email_verified, status,
        home_city, current_city, current_district, current_lat, current_lng, terms_accepted_at
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, 'active', ?, 'Warsaw', ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(name, email, hash, bio, role, verified, verified, home_city, dist.name, dist.lat, dist.lng);

    const created = db.prepare(`
      SELECT u.*, 0 AS listings_count, 0 AS orders_count, 0 AS reviews_count
      FROM users u WHERE u.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ user: sanitizeUser(created) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });
  const b = req.body || {};

  if (id === req.admin.id && (b.role === 'user' || b.status === 'suspended')) {
    return res.status(400).json({ error: 'Cannot demote or suspend your own active admin account.' });
  }

  const fields = [];
  const params = [];

  if (b.name !== undefined) {
    const cleanName = clipText(b.name, 80);
    if (cleanName.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    fields.push('name = ?');
    params.push(cleanName);
  }
  let bumpTokens = Boolean(b.force_logout);
  if (b.email !== undefined) {
    const cleanEmail = String(b.email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail) || cleanEmail.length > 254) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(cleanEmail, id);
    if (conflict) return res.status(409).json({ error: 'Email is already in use by another account.' });
    fields.push('email = ?');
    params.push(cleanEmail);
    if (cleanEmail !== String(existing.email || '').toLowerCase()) {
      if (b.email_verified === undefined) {
        fields.push('email_verified = 0');
      }
      if (b.verified === undefined) {
        fields.push('verified = 0');
      }
      bumpTokens = true;
    }
  }
  if (b.bio !== undefined) { fields.push('bio = ?'); params.push(clipText(b.bio, 600)); }
  if (b.home_city !== undefined) { fields.push('home_city = ?'); params.push(clipText(b.home_city, 80)); }
  if (b.phone !== undefined) { fields.push('phone = ?'); params.push(clipText(b.phone, 40)); }
  if (b.location_status !== undefined) { fields.push('location_status = ?'); params.push(clipText(b.location_status, 80)); }
  if (b.current_district !== undefined) {
    const dist = WARSAW_DISTRICTS.find((d) => d.name === b.current_district);
    if (!dist) return res.status(400).json({ error: 'Invalid Warsaw district.' });
    fields.push('current_district = ?', 'current_lat = ?', 'current_lng = ?');
    params.push(dist.name, dist.lat, dist.lng);
  }
  if (b.location_shared !== undefined) {
    fields.push('location_shared = ?');
    params.push(b.location_shared ? 1 : 0);
  }
  if (b.verified !== undefined) { fields.push('verified = ?'); params.push(b.verified ? 1 : 0); }
  if (b.email_verified !== undefined) { fields.push('email_verified = ?'); params.push(b.email_verified ? 1 : 0); }
  if (b.phone_verified !== undefined) { fields.push('phone_verified = ?'); params.push(b.phone_verified ? 1 : 0); }
  if (b.role !== undefined && ['user', 'admin'].includes(b.role)) { fields.push('role = ?'); params.push(b.role); }

  if (b.status !== undefined && ['active', 'suspended'].includes(b.status)) {
    fields.push('status = ?');
    params.push(b.status);
    if (b.status === 'suspended') bumpTokens = true;
  }

  if (b.new_password !== undefined && String(b.new_password).trim() !== '') {
    const pwCheck = validatePasswordStrength(b.new_password);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
    fields.push('password_hash = ?');
    params.push(hashPassword(String(b.new_password)));
    bumpTokens = true;
  }

  if (bumpTokens) {
    fields.push('token_version = COALESCE(token_version, 0) + 1');
    fields.push('admin_token_version = COALESCE(admin_token_version, 0) + 1');
  }

  if (fields.length) {
    params.push(id);
    db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  }

  const updated = db.prepare(`
    SELECT u.*,
           (SELECT COUNT(*) FROM listings l WHERE l.seller_id = u.id) AS listings_count,
           (SELECT COUNT(*) FROM orders o WHERE o.buyer_id = u.id OR o.seller_id = u.id) AS orders_count,
           (SELECT COUNT(*) FROM reviews r WHERE r.author_id = u.id) AS reviews_count
    FROM users u WHERE u.id = ?
  `).get(id);
  res.json({ user: sanitizeUser(updated) });
});

router.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }
  if (id === req.admin.id) {
    return res.status(400).json({ error: 'Cannot delete your own active admin account.' });
  }
  const row = db.prepare('SELECT id, email FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'User not found.' });
  const openOrders = db
    .prepare(`
      SELECT COUNT(*) AS cnt FROM orders
      WHERE (buyer_id = ? OR seller_id = ?)
        AND (
          status IN ('pending', 'confirmed', 'active', 'disputed')
          OR payment_status IN ('held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held', 'partially_refunded', 'refund_required')
        )
    `)
    .get(id, id).cnt;
  if (openOrders > 0) {
    return res.status(409).json({ error: 'Cannot delete user while active, pending, disputed, or escrow-held orders exist.' });
  }
  let txOpen = false;
  try {
    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;
    db.prepare("DELETE FROM auth_codes WHERE target_key = ? OR target_key = ? OR target_key LIKE ?").run(String(id), row.email, `${id}:%`);
    db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE author_id = ?)").run(id);
    db.prepare("DELETE FROM votes WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(id);
    db.prepare("DELETE FROM reviews WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(id);
    db.prepare("DELETE FROM reports WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(id);
    db.prepare("DELETE FROM votes WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(id);
    db.prepare("DELETE FROM reviews WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(id);
    db.prepare("DELETE FROM reports WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(id);
    db.prepare('DELETE FROM reviews WHERE author_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    db.exec('COMMIT;');
    txOpen = false;
    res.json({ ok: true });
  } catch (err) {
    if (txOpen) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
    }
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Events CRUD & Attendees
// ---------------------------------------------------------------------------

router.get('/events', (_req, res) => {
  const rows = db.prepare(`
    SELECT e.*, u.name AS organizer_name,
           (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count
    FROM events e JOIN users u ON u.id = e.organizer_id
    ORDER BY e.start_at DESC
  `).all();
  res.json({ events: rows });
});

router.get('/events/:id/attendees', (req, res) => {
  const id = Number(req.params.id);
  const ev = db.prepare('SELECT id, title_en, title_pl FROM events WHERE id = ?').get(id);
  if (!ev) return res.status(404).json({ error: 'Event not found.' });
  const attendees = db.prepare(`
    SELECT r.user_id, r.ticket_code, r.status, r.created_at, u.name, u.email, u.avatar_url, u.verified
    FROM event_rsvps r
    JOIN users u ON u.id = r.user_id
    WHERE r.event_id = ?
    ORDER BY r.created_at DESC
  `).all(id);
  res.json({ event: ev, attendees });
});

router.post('/events', (req, res) => {
  try {
    const b = req.body || {};
    const title_en = clipText(b.title_en || '', 160);
    const title_pl = clipText(b.title_pl || title_en, 160);
    const description_en = clipText(b.description_en || '', 3000);
    const description_pl = clipText(b.description_pl || description_en, 3000);
    const category = clipText(b.category || 'Social Mixer', 60);
    const district = clipText(b.district || 'Śródmieście', 60);
    const venue = clipText(b.venue || 'Warsaw Nomad Hub', 120);
    const address = clipText(b.address || `${district}, Warsaw`, 180);
    const start_at = clipText(b.start_at || '', 40);
    const end_at = clipText(b.end_at || '', 40);
    const startDate = new Date(start_at);
    const endDate = new Date(end_at);
    if (!title_en || !description_en) {
      return res.status(400).json({ error: 'Event title and description are required.' });
    }
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ error: 'Valid event start and end dates are required (end must be after start).' });
    }
    const capacity = Math.min(500, Math.max(5, Number(b.capacity) || 40));
    const price_pln = Math.max(0, Number(b.price_pln) || 0);
    const cover_image = b.cover_image || '/media/events/ev_01.jpg';
    if (!isSafeMediaUrl(cover_image)) {
      return res.status(400).json({ error: 'Cover image must use /uploads/ or /media/.' });
    }
    const status = ['active', 'cancelled', 'completed'].includes(b.status) ? b.status : 'active';
    const dObj = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[0];
    const lat = dObj.lat + (Math.random() - 0.5) * 0.008;
    const lng = dObj.lng + (Math.random() - 0.5) * 0.01;

    const info = db.prepare(`
      INSERT INTO events (
        organizer_id, title_en, title_pl, description_en, description_pl,
        category, district, venue, address, lat, lng,
        start_at, end_at, capacity, price_pln, cover_image, featured, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.admin.id, title_en, title_pl, description_en, description_pl,
      category, dObj.name, venue, address, lat, lng,
      start_at, end_at, capacity, price_pln, cover_image, b.featured ? 1 : 0, status
    );

    const created = db.prepare(`
      SELECT e.*, u.name AS organizer_name, 0 AS rsvp_count
      FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ event: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/events/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Event not found.' });
  const b = req.body || {};

  if (b.cover_image !== undefined && b.cover_image !== '' && !isSafeMediaUrl(b.cover_image)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }

  const nextStart = b.start_at !== undefined ? clipText(b.start_at, 40) : existing.start_at;
  const nextEnd = b.end_at !== undefined ? clipText(b.end_at, 40) : existing.end_at;
  if (b.start_at !== undefined || b.end_at !== undefined) {
    const sDate = new Date(nextStart);
    const eDate = new Date(nextEnd);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime()) || eDate <= sDate) {
      return res.status(400).json({ error: 'Invalid start/end date range.' });
    }
  }

  const fields = [];
  const params = [];

  if (b.status !== undefined) {
    if (!['active', 'cancelled', 'completed'].includes(b.status)) {
      return res.status(400).json({ error: 'Invalid event status.' });
    }
    fields.push('status = ?');
    params.push(b.status);
  }
  if (b.featured !== undefined) { fields.push('featured = ?'); params.push(b.featured ? 1 : 0); }

  if (b.district !== undefined) {
    const dObj = WARSAW_DISTRICTS.find((d) => d.name === b.district);
    if (!dObj) return res.status(400).json({ error: 'Invalid Warsaw district.' });
    fields.push('district = ?');
    params.push(dObj.name);
    if (dObj.name !== existing.district) {
      fields.push('lat = ?', 'lng = ?');
      params.push(dObj.lat + (Math.random() - 0.5) * 0.008, dObj.lng + (Math.random() - 0.5) * 0.01);
    }
  }

  const textCaps = {
    title_en: 160,
    title_pl: 160,
    description_en: 3000,
    description_pl: 3000,
    category: 60,
    venue: 120,
    address: 180,
    start_at: 40,
    end_at: 40,
    cover_image: 500,
  };
  for (const [k, maxLen] of Object.entries(textCaps)) {
    if (b[k] !== undefined) {
      fields.push(`${k} = ?`);
      params.push(clipText(b[k], maxLen));
    }
  }

  if (b.capacity !== undefined) {
    fields.push('capacity = ?');
    params.push(Math.min(500, Math.max(5, Number(b.capacity) || 40)));
  }
  if (b.price_pln !== undefined) {
    fields.push('price_pln = ?');
    params.push(Math.max(0, Number(b.price_pln) || 0));
  }

  if (fields.length) {
    params.push(id);
    db.prepare(`UPDATE events SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  }

  const updated = db.prepare(`
    SELECT e.*, u.name AS organizer_name,
           (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count
    FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id = ?
  `).get(id);
  res.json({ event: updated });
});

router.delete('/events/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT cover_image FROM events WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Event not found.' });
  db.prepare("DELETE FROM votes WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE target_type = 'event' AND target_id = ?)").run(id);
  db.prepare("DELETE FROM reviews WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare("DELETE FROM reports WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
  cleanupUnreferencedUploads([existing.cover_image]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Journal Articles & Comments CRUD
// ---------------------------------------------------------------------------

router.get('/articles', (_req, res) => {
  const rows = db.prepare(`
    SELECT a.*, (SELECT COUNT(*) FROM article_comments c WHERE c.article_id = a.id) AS comments_count
    FROM articles a
    ORDER BY a.created_at DESC
  `).all();
  res.json({ articles: rows });
});

router.post('/articles', (req, res) => {
  const b = req.body || {};
  const title_en = clipText(b.title_en || '', 180);
  if (!title_en) {
    return res.status(400).json({ error: 'Article title (EN) is required.' });
  }
  const coverImage = b.cover_image || '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg';
  if (!isSafeMediaUrl(coverImage)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }
  let slug =
    String(b.slug || title_en || `guide-${Date.now()}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || `guide-${Date.now()}`;
  const slugConflict = db.prepare('SELECT id FROM articles WHERE slug = ?').get(slug);
  if (slugConflict) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const info = db.prepare(`
    INSERT INTO articles (
      slug, title_en, title_pl, excerpt_en, excerpt_pl, body_en, body_pl,
      category, district, cover_image, author_name, read_minutes, featured, published
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    title_en,
    clipText(b.title_pl || title_en, 180),
    clipText(b.excerpt_en || '', 500),
    clipText(b.excerpt_pl || b.excerpt_en || '', 500),
    clipText(b.body_en || '', 12000),
    clipText(b.body_pl || b.body_en || '', 12000),
    clipText(b.category || 'Districts', 60),
    clipText(b.district || 'Śródmieście', 60),
    coverImage,
    clipText(b.author_name || req.admin.name, 80),
    Math.min(60, Math.max(1, Number(b.read_minutes) || 5)),
    b.featured ? 1 : 0,
    b.published !== false && b.published !== 0 ? 1 : 0
  );
  const created = db.prepare('SELECT *, 0 AS comments_count FROM articles WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ article: created });
});

router.patch('/articles/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM articles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Article not found.' });
  const b = req.body || {};
  if (b.cover_image !== undefined && b.cover_image !== '' && !isSafeMediaUrl(b.cover_image)) {
    return res.status(400).json({ error: 'Invalid cover image URL.' });
  }
  const textCaps = {
    title_en: 180,
    title_pl: 180,
    excerpt_en: 500,
    excerpt_pl: 500,
    body_en: 12000,
    body_pl: 12000,
    category: 60,
    district: 60,
    cover_image: 500,
    author_name: 80,
  };
  const fields = [];
  const params = [];
  for (const [k, maxLen] of Object.entries(textCaps)) {
    if (b[k] !== undefined) {
      fields.push(`${k} = ?`);
      params.push(clipText(b[k], maxLen));
    }
  }
  if (b.read_minutes !== undefined) {
    const mins = Math.min(60, Math.max(1, Number(b.read_minutes) || 5));
    fields.push('read_minutes = ?');
    params.push(mins);
  }
  if (b.published !== undefined) {
    fields.push('published = ?');
    params.push(b.published ? 1 : 0);
  }
  if (b.featured !== undefined) {
    fields.push('featured = ?');
    params.push(b.featured ? 1 : 0);
  }
  if (fields.length) {
    params.push(id);
    db.prepare(`UPDATE articles SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  }
  const updated = db.prepare(`
    SELECT a.*, (SELECT COUNT(*) FROM article_comments c WHERE c.article_id = a.id) AS comments_count
    FROM articles a WHERE a.id = ?
  `).get(id);
  res.json({ article: updated });
});

router.delete('/articles/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, cover_image FROM articles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Article not found.' });
  db.prepare('DELETE FROM article_comments WHERE article_id = ?').run(id);
  db.prepare("DELETE FROM votes WHERE target_type = 'article' AND target_id = ?").run(id);
  db.prepare("DELETE FROM reports WHERE target_type = 'article' AND target_id = ?").run(id);
  db.prepare('DELETE FROM articles WHERE id = ?').run(id);
  cleanupUnreferencedUploads([existing.cover_image]);
  res.json({ ok: true });
});

router.get('/articles/:id/comments', (req, res) => {
  const id = Number(req.params.id);
  const article = db.prepare('SELECT id, title_en, title_pl FROM articles WHERE id = ?').get(id);
  if (!article) return res.status(404).json({ error: 'Article not found.' });
  const comments = db.prepare(`
    SELECT c.*, u.name AS author_name, u.email AS author_email
    FROM article_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.article_id = ?
    ORDER BY c.created_at DESC
  `).all(id);
  res.json({ article, comments });
});

router.delete('/article-comments/:commentId', (req, res) => {
  const commentId = Number(req.params.commentId);
  const existing = db.prepare('SELECT id FROM article_comments WHERE id = ?').get(commentId);
  if (!existing) return res.status(404).json({ error: 'Comment not found.' });
  db.prepare('DELETE FROM article_comments WHERE id = ?').run(commentId);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Community Polls CRUD
// ---------------------------------------------------------------------------

function sanitizePollOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) return [];
  const out = [];
  for (let i = 0; i < rawOptions.length; i += 1) {
    const o = rawOptions[i];
    const label_en = clipText(o?.label_en || '', 160);
    const label_pl = clipText(o?.label_pl || label_en, 160);
    if (!label_en) continue;
    const rawId = clipText(o?.id || '', 60)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    out.push({
      id: rawId || `opt-${i + 1}-${crypto.randomBytes(2).toString('hex')}`,
      label_en,
      label_pl,
      votes: Math.max(0, Math.floor(Number(o?.votes) || 0)),
    });
  }
  return out;
}

router.get('/polls', (_req, res) => {
  const rows = db.prepare('SELECT * FROM polls ORDER BY created_at DESC, id DESC').all();
  res.json({
    polls: rows.map((p) => {
      let options = [];
      try { options = JSON.parse(p.options_json || '[]'); } catch { options = []; }
      return { ...p, active: Boolean(p.active), options };
    }),
  });
});

router.post('/polls', (req, res) => {
  const b = req.body || {};
  const scope = ['events', 'journal', 'marketplace'].includes(b.scope) ? b.scope : 'events';
  const question_en = clipText(b.question_en || '', 240);
  const question_pl = clipText(b.question_pl || question_en, 240);
  const options = sanitizePollOptions(b.options);
  if (!question_en || options.length < 2) {
    return res.status(400).json({ error: 'Poll question and at least 2 options are required.' });
  }
  const active = b.active === false || b.active === 0 ? 0 : 1;
  const info = db
    .prepare('INSERT INTO polls (scope, question_en, question_pl, options_json, active) VALUES (?, ?, ?, ?, ?)')
    .run(scope, question_en, question_pl, JSON.stringify(options), active);
  const created = db.prepare('SELECT * FROM polls WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ poll: { ...created, active: Boolean(created.active), options } });
});

router.patch('/polls/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM polls WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Poll not found.' });
  const b = req.body || {};
  const fields = [];
  const params = [];

  if (b.scope !== undefined && ['events', 'journal', 'marketplace'].includes(b.scope)) {
    fields.push('scope = ?');
    params.push(b.scope);
  }
  if (b.question_en !== undefined) {
    const qEn = clipText(b.question_en, 240);
    if (!qEn) return res.status(400).json({ error: 'Question (EN) cannot be empty.' });
    fields.push('question_en = ?');
    params.push(qEn);
  }
  if (b.question_pl !== undefined) {
    fields.push('question_pl = ?');
    params.push(clipText(b.question_pl, 240));
  }
  if (b.options !== undefined) {
    const options = sanitizePollOptions(b.options);
    if (options.length < 2) return res.status(400).json({ error: 'At least 2 poll options are required.' });
    fields.push('options_json = ?');
    params.push(JSON.stringify(options));
  }
  if (b.active !== undefined) {
    fields.push('active = ?');
    params.push(b.active ? 1 : 0);
  }

  if (fields.length) {
    params.push(id);
    db.prepare(`UPDATE polls SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  }
  const updated = db.prepare('SELECT * FROM polls WHERE id = ?').get(id);
  let options = [];
  try { options = JSON.parse(updated.options_json || '[]'); } catch { options = []; }
  res.json({ poll: { ...updated, active: Boolean(updated.active), options } });
});

router.delete('/polls/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM polls WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Poll not found.' });
  db.prepare("DELETE FROM votes WHERE target_type = 'poll' AND target_id = ?").run(id);
  db.prepare('DELETE FROM polls WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Reviews, Reports, DSA Notices & Moderation Logs
// ---------------------------------------------------------------------------

router.get('/reviews', (_req, res) => {
  const rows = db.prepare(`
    SELECT r.*, u.name AS author_name, u.email AS author_email
    FROM reviews r JOIN users u ON u.id = r.author_id
    ORDER BY r.created_at DESC
  `).all();
  res.json({ reviews: rows });
});

router.patch('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  if (!['published', 'hidden'].includes(status)) {
    return res.status(400).json({ error: 'Invalid review status.' });
  }
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Review not found.' });
  db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(status, id);
  recalculateRatings(existing.target_type, existing.target_id, existing.seller_id);
  res.json({ review: db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) });
});

router.delete('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Review not found.' });
  db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id = ?").run(id);
  db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  recalculateRatings(existing.target_type, existing.target_id, existing.seller_id);
  res.json({ ok: true });
});

router.get('/reports', (_req, res) => {
  const rows = db.prepare(`
    SELECT rp.*, u.name AS reporter_name, u.email AS reporter_email
    FROM reports rp JOIN users u ON u.id = rp.reporter_id
    ORDER BY rp.created_at DESC
  `).all();
  const dsaNotices = db.prepare('SELECT * FROM dsa_notices ORDER BY created_at DESC').all();
  res.json({ reports: rows, dsaNotices });
});

router.patch('/reports/dsa/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM dsa_notices WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'DSA notice not found.' });
  const { status, admin_note } = req.body || {};
  const cleanStatus = status || 'resolved';
  if (!['open', 'resolved', 'dismissed'].includes(cleanStatus)) {
    return res.status(400).json({ error: 'Invalid DSA notice status.' });
  }
  db.prepare('UPDATE dsa_notices SET status = ?, admin_note = ? WHERE id = ?')
    .run(cleanStatus, clipText(admin_note || '', 500), id);
  res.json({ notice: db.prepare('SELECT * FROM dsa_notices WHERE id = ?').get(id) });
});

router.delete('/reports/dsa/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM dsa_notices WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'DSA notice not found.' });
  db.prepare('DELETE FROM dsa_notices WHERE id = ?').run(id);
  res.json({ ok: true });
});

router.patch('/reports/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM reports WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Report not found.' });
  const { status, admin_note } = req.body || {};
  const cleanStatus = status || 'resolved';
  if (!['open', 'resolved', 'dismissed'].includes(cleanStatus)) {
    return res.status(400).json({ error: 'Invalid report status.' });
  }
  db.prepare('UPDATE reports SET status = ?, admin_note = ? WHERE id = ?')
    .run(cleanStatus, String(admin_note || '').slice(0, 500), id);
  res.json({ report: db.prepare('SELECT * FROM reports WHERE id = ?').get(id) });
});

router.delete('/reports/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM reports WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Report not found.' });
  db.prepare('DELETE FROM reports WHERE id = ?').run(id);
  res.json({ ok: true });
});

router.get('/moderation-logs', (_req, res) => {
  const logs = db
    .prepare(`
      SELECT me.*, u.name AS user_name, u.email AS user_email
      FROM moderation_events me
      LEFT JOIN users u ON u.id = me.user_id
      ORDER BY me.id DESC
      LIMIT 150
    `)
    .all();
  res.json({ logs });
});

router.delete('/moderation-logs', (_req, res) => {
  db.prepare('DELETE FROM moderation_events').run();
  res.json({ ok: true });
});

router.get('/contact-messages', (_req, res) => {
  const messages = db
    .prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200')
    .all();
  res.json({ messages });
});

router.patch('/contact-messages/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM contact_messages WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Contact message not found.' });
  const status = String(req.body?.status || 'resolved').trim();
  if (!['open', 'resolved', 'archived'].includes(status)) {
    return res.status(400).json({ error: 'Invalid contact message status.' });
  }
  db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(status, id);
  res.json({ message: db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id) });
});

router.delete('/contact-messages/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM contact_messages WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Contact message not found.' });
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Site CMS & Handover Hubs
// ---------------------------------------------------------------------------

router.get('/site-settings', (_req, res) => {
  const settings = { ...DEFAULT_SITE_SETTINGS, ...getSetting('site_config', DEFAULT_SITE_SETTINGS) };
  res.json({
    settings,
    districts: WARSAW_DISTRICTS,
    hubs: getHandoverHubs(),
    categories: LISTING_CATEGORIES,
    conditions: LISTING_CONDITIONS,
  });
});

router.put('/site-settings', (req, res) => {
  const current = { ...DEFAULT_SITE_SETTINGS, ...getSetting('site_config', DEFAULT_SITE_SETTINGS) };
  const b = req.body || {};
  const commissionRaw = b.commission_rate !== undefined ? Number(b.commission_rate) : Number(current.commission_rate ?? 0);
  const eurRaw = b.eur_rate !== undefined ? Number(b.eur_rate) : Number(current.eur_rate ?? 4.3);
  const defaultChapters = DEFAULT_SITE_SETTINGS.chapters || [];
  const chapterCount = defaultChapters.length;
  const baseChapters =
    Array.isArray(current.chapters) && current.chapters.length === chapterCount ? current.chapters : defaultChapters;
  const sanitizedChapters =
    Array.isArray(b.chapters) && b.chapters.length >= chapterCount
      ? defaultChapters.map((def, idx) => {
          const ch = b.chapters[idx];
          const curCh = baseChapters[idx] || def;
          const rawHref = String(ch?.href ?? curCh.href ?? '/marketplace').trim();
          const safeHref =
            rawHref.startsWith('/') && !rawHref.startsWith('//') && !rawHref.startsWith('/\\')
              ? rawHref.slice(0, 120)
              : (curCh.href || '/marketplace');
          return {
            id: Number(def.id || idx + 1),
            eyebrow_en: clipText(ch?.eyebrow_en ?? curCh.eyebrow_en ?? '', 120),
            eyebrow_pl: clipText(ch?.eyebrow_pl ?? curCh.eyebrow_pl ?? '', 120),
            title_en: clipText(ch?.title_en ?? curCh.title_en ?? '', 200),
            title_pl: clipText(ch?.title_pl ?? curCh.title_pl ?? '', 200),
            body_en: clipText(ch?.body_en ?? curCh.body_en ?? '', 400),
            body_pl: clipText(ch?.body_pl ?? curCh.body_pl ?? '', 400),
            cta_en: clipText(ch?.cta_en ?? curCh.cta_en ?? '', 80),
            cta_pl: clipText(ch?.cta_pl ?? curCh.cta_pl ?? '', 80),
            href: safeHref,
          };
        })
      : baseChapters;

  const cleanEmailSetting = (raw, fallback) => {
    const val = clipText(raw ?? fallback ?? '', 120).trim();
    return !val || isValidEmail(val) ? val : fallback || '';
  };
  const sanitized = {
    ...current,
    hero_eyebrow_en: clipText(b.hero_eyebrow_en ?? current.hero_eyebrow_en ?? '', 120),
    hero_eyebrow_pl: clipText(b.hero_eyebrow_pl ?? current.hero_eyebrow_pl ?? '', 120),
    hero_title_en: clipText(b.hero_title_en ?? current.hero_title_en, 240),
    hero_title_pl: clipText(b.hero_title_pl ?? current.hero_title_pl, 240),
    hero_subtitle_en: clipText(b.hero_subtitle_en ?? current.hero_subtitle_en, 240),
    hero_subtitle_pl: clipText(b.hero_subtitle_pl ?? current.hero_subtitle_pl, 240),
    chapters: sanitizedChapters,
    legal_name: clipText(b.legal_name ?? current.legal_name, 160),
    legal_address: clipText(b.legal_address ?? current.legal_address, 200),
    legal_court: clipText(b.legal_court ?? current.legal_court, 200),
    legal_krs: clipText(b.legal_krs ?? current.legal_krs, 100),
    legal_nip: clipText(b.legal_nip ?? current.legal_nip, 100),
    legal_regon: clipText(b.legal_regon ?? current.legal_regon, 100),
    legal_capital: clipText(b.legal_capital ?? current.legal_capital, 120),
    legal_phone: clipText(b.legal_phone ?? current.legal_phone ?? '', 60),
    legal_email: cleanEmailSetting(b.legal_email, current.legal_email),
    dsa_email: cleanEmailSetting(b.dsa_email, current.dsa_email),
    contact_email: cleanEmailSetting(b.contact_email, current.contact_email ?? DEFAULT_SITE_SETTINGS.contact_email),
    partners_email: cleanEmailSetting(b.partners_email, current.partners_email ?? DEFAULT_SITE_SETTINGS.partners_email),
    support_hours: clipText(b.support_hours ?? current.support_hours ?? DEFAULT_SITE_SETTINGS.support_hours, 120),
    social_instagram: sanitizeHttpsUrl(
      b.social_instagram ?? current.social_instagram ?? DEFAULT_SITE_SETTINGS.social_instagram,
      current.social_instagram ?? DEFAULT_SITE_SETTINGS.social_instagram
    ),
    social_facebook: sanitizeHttpsUrl(
      b.social_facebook ?? current.social_facebook ?? DEFAULT_SITE_SETTINGS.social_facebook,
      current.social_facebook ?? DEFAULT_SITE_SETTINGS.social_facebook
    ),
    payment_provider_name: clipText(b.payment_provider_name ?? current.payment_provider_name ?? '', 200),
    terms_effective_date: clipText(b.terms_effective_date ?? current.terms_effective_date ?? '', 40),
    commission_rate: Number.isFinite(commissionRaw) ? Math.max(0, Math.min(20, Math.round(commissionRaw * 100) / 100)) : 3,
    eur_rate: Number.isFinite(eurRaw) ? Math.max(1, Math.min(20, Math.round(eurRaw * 100) / 100)) : 4.3,
    announcement_enabled: b.announcement_enabled === true,
    announcement_en: clipText(b.announcement_en ?? current.announcement_en ?? '', 220),
    announcement_pl: clipText(b.announcement_pl ?? current.announcement_pl ?? '', 220),
  };
  setSetting('site_config', sanitized);
  res.json({ settings: sanitized });
});

router.put('/handover-hubs', (req, res) => {
  const raw = req.body?.hubs;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 40) {
    return res.status(400).json({ error: 'Provide between 1 and 40 handover hubs.' });
  }
  const cleaned = [];
  for (let i = 0; i < raw.length; i += 1) {
    const h = raw[i];
    const name = clipText(h?.name || '', 120);
    const name_pl = clipText(h?.name_pl || name, 120);
    const district = clipText(h?.district || 'Śródmieście', 60);
    const address = clipText(h?.address || '', 180);
    const hours = clipText(h?.hours || '08:00 – 20:00', 80);
    const transit = clipText(h?.transit || '', 120);
    const distMatch = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[0];
    const lat = Number(h?.lat);
    const lng = Number(h?.lng);
    if (!name || !address) {
      return res.status(400).json({ error: `Hub #${i + 1} requires both a name and an address.` });
    }
    const rawId = clipText(h?.id || '', 60)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    cleaned.push({
      id: rawId || `hub-${i + 1}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      name_pl,
      district: distMatch.name,
      address,
      lat: Number.isFinite(lat) && lat >= 51.5 && lat <= 53.0 ? lat : distMatch.lat,
      lng: Number.isFinite(lng) && lng >= 20.0 && lng <= 22.0 ? lng : distMatch.lng,
      hours,
      transit,
    });
  }
  setSetting('handover_hubs', cleaned);
  res.json({ hubs: cleaned });
});

router.post('/handover-hubs/reset', (_req, res) => {
  setSetting('handover_hubs', SAFE_HANDOVER_HUBS);
  res.json({ hubs: SAFE_HANDOVER_HUBS });
});

// ---------------------------------------------------------------------------
// System Diagnostics & Database Backups
// ---------------------------------------------------------------------------

function listDatabaseBackups() {
  const backupDir = path.resolve(path.dirname(DB_PATH), 'backups');
  if (!fs.existsSync(backupDir)) return [];
  return fs
    .readdirSync(backupDir)
    .filter((f) => /^nomady-.*\.db$/i.test(f))
    .sort()
    .reverse()
    .map((f) => {
      const fullPath = path.join(backupDir, f);
      const st = fs.statSync(fullPath);
      return {
        filename: f,
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
      };
    });
}

function sanitizeHttpsUrl(input, fallback = '') {
  const raw = clipText(input, 240);
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

router.get('/system', (req, res) => {
  const gCfg = getGoogleOAuthConfig(req);
  const dbBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
  let uploadsCount = 0;
  let uploadsBytes = 0;
  if (fs.existsSync(UPLOADS_DIR)) {
    for (const f of fs.readdirSync(UPLOADS_DIR)) {
      const full = path.join(UPLOADS_DIR, f);
      try {
        const st = fs.statSync(full);
        if (st.isFile()) {
          uploadsCount += 1;
          uploadsBytes += st.size;
        }
      } catch {
        // ignore stat errors
      }
    }
  }
  const nsfwModelPath = path.resolve(path.dirname(DB_PATH), 'models', 'nsfw_vit_int8.onnx');

  const payCfg = getPaymentConfig();
  const escrowHeldRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_pln), 0) AS total FROM orders WHERE payment_status IN ('held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held')"
    )
    .get();
  const awaitingOnboardingCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE payout_status = 'awaiting_seller_onboarding'")
    .get().cnt;

  res.json({
    runtime: {
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      isProd: IS_PROD,
      dbBytes,
      uploadsCount,
      uploadsBytes,
    },
    integrations: {
      smtpConfigured: isSmtpConfigured(),
      smsConfigured: isSmsConfigured(),
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      googleOAuth: {
        clientIdConfigured: Boolean(gCfg.clientId),
        clientSecretConfigured: Boolean(gCfg.clientSecret),
        mode: gCfg.oauthFlowEnabled
          ? 'OAuth 2.0 + PKCE'
          : gCfg.gsiEnabled
            ? 'GSI Only'
            : gCfg.demoMode
              ? 'Demo Mode'
              : 'Not configured',
        redirectUri: gCfg.redirectUri,
      },
      stripeConfigured: payCfg.stripeConfigured,
      nsfwModelPresent: fs.existsSync(nsfwModelPath),
    },
    payments: {
      ...payCfg,
      escrowHeldPln: Math.round(Number(escrowHeldRow?.total || 0) * 100) / 100,
      escrowHeldCount: Number(escrowHeldRow?.cnt || 0),
      awaitingOnboardingCount: Number(awaitingOnboardingCount || 0),
    },
    backups: listDatabaseBackups(),
  });
});

router.post('/system/backup', (_req, res) => {
  try {
    const backupDir = path.resolve(path.dirname(DB_PATH), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `nomady-${stamp}.db`;
    const outFile = path.join(backupDir, filename);
    const escaped = outFile.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}';`);

    const all = fs
      .readdirSync(backupDir)
      .filter((f) => /^nomady-.*\.db$/i.test(f))
      .sort()
      .reverse();
    for (const old of all.slice(10)) {
      try {
        fs.unlinkSync(path.join(backupDir, old));
      } catch {
        // ignore cleanup errors
      }
    }

    const st = fs.statSync(outFile);
    res.status(201).json({
      backup: {
        filename,
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
      },
      backups: listDatabaseBackups(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
