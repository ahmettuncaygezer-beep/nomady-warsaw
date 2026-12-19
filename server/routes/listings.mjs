import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, getHandoverHubs, UPLOADS_DIR } from '../db.mjs';
import { optionalAuth, requireAuth, requireVerified } from '../auth.mjs';
import { WARSAW_DISTRICTS, LISTING_CATEGORIES, LISTING_CONDITIONS } from '../constants.mjs';
import { cleanupUnreferencedUploads, clipText, isSafeMediaUrl } from '../security.mjs';
import { enforceTextSafety } from '../moderation.mjs';

const router = express.Router();

export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;
const VIDEO_EXT_RE = /\.(mp4|mov|m4v|webm|avi|mkv|3gp|3g2|wmv|flv|mpeg|mpg|ogv|mts|m2ts|ts|vob|gif)$/i;
const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp|avif)$/i;
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif)$/i;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_IMAGE_EXT_RE.test(rawExt) ? rawExt : '.jpg';
    cb(null, `nomady-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_PHOTO_SIZE_BYTES, files: 8 },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const origName = String(file.originalname || '');
    const ext = path.extname(origName).toLowerCase();
    if (mime.startsWith('video/') || mime === 'image/gif' || VIDEO_EXT_RE.test(origName)) {
      const err = new Error('Video uploads are not allowed. Please upload photos only (JPG, PNG, WebP, max 10 MB).');
      err.status = 400;
      return cb(err, false);
    }
    if (!ALLOWED_IMAGE_MIME_RE.test(mime) || (ext && !ALLOWED_IMAGE_EXT_RE.test(ext))) {
      const err = new Error('Only photo files (JPG, PNG, WebP, AVIF — max 10 MB) are allowed. Videos are not permitted.');
      err.status = 400;
      return cb(err, false);
    }
    return cb(null, true);
  },
});

export const uploadMiddleware = upload.array('files', 8);

// Privacy: public listing pins are snapped to a ~450 m grid so exact home addresses are never exposed
function snapCoord(v) {
  return Math.round(Number(v) / 0.004) * 0.004;
}

export function hydrateListing(row) {
  if (!row) return null;
  let images = [];
  let tags = [];
  try { images = JSON.parse(row.images_json || '[]'); } catch { images = []; }
  try { tags = JSON.parse(row.tags_json || '[]'); } catch { tags = []; }
  return {
    ...row,
    images,
    tags,
    fits_in_metro: Boolean(row.fits_in_metro),
    instant_book: Boolean(row.instant_book),
    featured: Boolean(row.featured),
    seller_verified: Boolean(row.seller_verified),
  };
}


router.get('/', optionalAuth, (req, res) => {
  try {
    const {
      q, mode, category, district, condition,
      minPrice, maxPrice, minRating, fitsInMetro,
      instantBook, verifiedOnly, featured, sort, limit,
    } = req.query;

    const where = ["l.status = 'active'", "u.status = 'active'", "l.mode IN ('buy', 'rent', 'both')"];
    const params = [];

    if (q && String(q).trim()) {
      const like = `%${String(q).trim().slice(0, 80).toLowerCase().replace(/[\\%_]/g, ' ')}%`;
      where.push(`(LOWER(l.title_en) LIKE ? OR LOWER(l.title_pl) LIKE ? OR LOWER(l.description_en) LIKE ? OR LOWER(l.description_pl) LIKE ? OR LOWER(l.district) LIKE ? OR LOWER(l.category) LIKE ? OR LOWER(l.brand) LIKE ?)`);
      params.push(like, like, like, like, like, like, like);
    }
    if (mode && mode !== 'all') {
      if (mode === 'buy') where.push("l.mode IN ('buy', 'both')");
      else if (mode === 'rent') where.push("l.mode IN ('rent', 'both')");
      else {
        where.push('l.mode = ?');
        params.push(String(mode));
      }
    }
    if (category && category !== 'all') {
      where.push('l.category = ?');
      params.push(String(category));
    }
    if (district && district !== 'all') {
      where.push('l.district = ?');
      params.push(String(district));
    }
    if (condition && condition !== 'all') {
      where.push('l.condition = ?');
      params.push(String(condition));
    }
    const priceFilterCol = mode === 'rent' ? 'l.rent_daily_pln' : 'l.price_pln';
    const minP = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : NaN;
    if (Number.isFinite(minP)) {
      where.push(`${priceFilterCol} >= ?`);
      params.push(minP);
    }
    const maxP = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : NaN;
    if (Number.isFinite(maxP)) {
      where.push(`${priceFilterCol} <= ?`);
      params.push(maxP);
    }
    const minR = minRating !== undefined && minRating !== '' ? Number(minRating) : NaN;
    if (Number.isFinite(minR) && minR > 0) {
      where.push('l.rating_avg >= ?');
      params.push(minR);
    }
    if (fitsInMetro === '1' || fitsInMetro === 'true') {
      where.push('l.fits_in_metro = 1');
    }
    if (instantBook === '1' || instantBook === 'true') {
      where.push('l.instant_book = 1');
    }
    if (verifiedOnly === '1' || verifiedOnly === 'true') {
      where.push('u.verified = 1');
    }
    if (featured === '1' || featured === 'true') {
      where.push('l.featured = 1');
    }

    let orderBy = 'l.featured DESC, l.created_at DESC';
    if (sort === 'price_asc') orderBy = mode === 'rent' ? 'l.rent_daily_pln ASC' : 'l.price_pln ASC';
    else if (sort === 'price_desc') orderBy = mode === 'rent' ? 'l.rent_daily_pln DESC' : 'l.price_pln DESC';
    else if (sort === 'rating') orderBy = 'l.rating_avg DESC, l.rating_count DESC';
    else if (sort === 'newest') orderBy = 'l.created_at DESC';

    const parsedLimit = limit ? Math.min(Math.max(Math.floor(Number(limit) || 24), 1), 100) : null;
    const limitSql = parsedLimit ? 'LIMIT ?' : '';
    if (parsedLimit) params.push(parsedLimit);

    const sql = `
      SELECT l.*,
             u.name AS seller_name,
             u.avatar_url AS seller_avatar,
             u.verified AS seller_verified,
             u.rating_avg AS seller_rating_avg,
             u.rating_count AS seller_rating_count
      FROM listings l
      JOIN users u ON u.id = l.seller_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}
      ${limitSql}
    `;

    const rows = db.prepare(sql).all(...params).map(hydrateListing);
    const totalActiveCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.status = 'active' AND u.status = 'active'")
      .get().cnt;
    res.json({ listings: rows, totalActiveCount, districts: WARSAW_DISTRICTS, hubs: getHandoverHubs() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', optionalAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid listing ID.' });
    }
    const row = db.prepare(`
      SELECT l.*,
             u.name AS seller_name,
             u.avatar_url AS seller_avatar,
             u.bio AS seller_bio,
             u.status AS seller_status,
             u.verified AS seller_verified,
             u.rating_avg AS seller_rating_avg,
             u.rating_count AS seller_rating_count,
             u.response_rate AS seller_response_rate,
             u.response_time_en AS seller_response_time_en,
             u.response_time_pl AS seller_response_time_pl,
             u.created_at AS seller_joined_at
      FROM listings l
      JOIN users u ON u.id = l.seller_id
      WHERE l.id = ?
    `).get(id);

    if (!row) return res.status(404).json({ error: 'Listing not found.' });
    if (
      (row.status === 'paused' || row.status === 'removed' || row.seller_status !== 'active') &&
      req.user?.id !== row.seller_id &&
      req.user?.role !== 'admin'
    ) {
      return res.status(404).json({ error: 'Listing not found.' });
    }

    db.prepare('UPDATE listings SET views_count = views_count + 1 WHERE id = ?').run(id);

    const bookedRanges = db.prepare(`
      SELECT rent_start, rent_end, status
      FROM orders
      WHERE listing_id = ? AND order_type = 'rent' AND status IN ('confirmed', 'active', 'pending')
        AND rent_start IS NOT NULL AND rent_end IS NOT NULL
    `).all(id);

    const reviews = db.prepare(`
      SELECT r.*, u.name AS author_name, u.avatar_url AS author_avatar, u.home_city AS author_city,
             EXISTS (
               SELECT 1 FROM orders o
               WHERE o.buyer_id = r.author_id AND o.listing_id = r.target_id AND o.status != 'cancelled'
             ) AS verified_purchase
      FROM reviews r
      JOIN users u ON u.id = r.author_id
      WHERE r.target_type = 'listing' AND r.target_id = ? AND r.status = 'published'
      ORDER BY r.created_at DESC
    `).all(id);

    let votedIds = [];
    if (req.user && reviews.length) {
      const votes = db.prepare(`
        SELECT target_id FROM votes WHERE user_id = ? AND target_type = 'review'
      `).all(req.user.id);
      votedIds = votes.map((v) => v.target_id);
    }

    const breakdown = reviews.length
      ? {
          accuracy: +(reviews.reduce((a, r) => a + r.accuracy_rating, 0) / reviews.length).toFixed(2),
          communication: +(reviews.reduce((a, r) => a + r.communication_rating, 0) / reviews.length).toFixed(2),
          handover: +(reviews.reduce((a, r) => a + r.handover_rating, 0) / reviews.length).toFixed(2),
          value: +(reviews.reduce((a, r) => a + r.value_rating, 0) / reviews.length).toFixed(2),
        }
      : { accuracy: 0, communication: 0, handover: 0, value: 0 };

    let canReview = false;
    if (req.user && req.user.id !== row.seller_id) {
      const hasOrder = db
        .prepare("SELECT 1 FROM orders WHERE buyer_id = ? AND listing_id = ? AND status IN ('confirmed', 'active', 'completed') LIMIT 1")
        .get(req.user.id, id);
      const alreadyReviewed = db
        .prepare("SELECT 1 FROM reviews WHERE author_id = ? AND target_type = 'listing' AND target_id = ? LIMIT 1")
        .get(req.user.id, id);
      canReview = Boolean(hasOrder && !alreadyReviewed);
    }

    res.json({
      listing: hydrateListing(row),
      bookedRanges,
      can_review: canReview,
      reviews: reviews.map((r) => ({
        ...r,
        verified_purchase: Boolean(r.verified_purchase),
        voted: votedIds.includes(r.id),
      })),
      breakdown,
      hubs: getHandoverHubs(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireVerified, (req, res) => {
  try {
    const b = req.body || {};
    const title_en = clipText(b.title_en || b.title || '', 160);
    const title_pl = clipText(b.title_pl || title_en, 160);
    const description_en = clipText(b.description_en || b.description || '', 3000);
    const description_pl = clipText(b.description_pl || description_en, 3000);
    const mode = ['buy', 'rent', 'both'].includes(b.mode) ? b.mode : 'buy';
    const seller_type = b.seller_type === 'business' ? 'business' : 'private';
    const category = clipText(b.category || 'Furniture', 60);
    const condition = clipText(b.condition || 'Excellent', 40);
    const district = clipText(b.district || 'Mokotów', 60);
    if (!LISTING_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid listing category.' });
    }
    if (!LISTING_CONDITIONS.includes(condition)) {
      return res.status(400).json({ error: 'Invalid listing condition.' });
    }
    if (!WARSAW_DISTRICTS.some((d) => d.name === district)) {
      return res.status(400).json({ error: 'Invalid Warsaw district.' });
    }
    const brand = clipText(b.brand || '', 80);
    const dimensions = clipText(b.dimensions || '', 100);
    const purchase_year = clipText(b.purchase_year || '', 20);
    const defects_note = clipText(b.defects_note || '', 500);

    if (!title_en || !description_en) {
      return res.status(400).json({ error: 'Title and description are required.' });
    }

    const safeCheck = enforceTextSafety(
      req,
      {
        title_en,
        title_pl,
        description_en,
        description_pl,
        brand,
        dimensions,
        defects_note,
        handover_hub: b.handover_hub || '',
        tags: Array.isArray(b.tags) ? b.tags : [],
      },
      { actionType: 'listing_create', checkPhone: true }
    );
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }

    if (!Array.isArray(b.images) || b.images.length < 3) {
      return res.status(400).json({ error: 'Please upload at least 3 clear photos of the item.' });
    }
    if (b.images.some((u) => !isSafeMediaUrl(u))) {
      return res.status(400).json({ error: 'All listing photos must be uploaded securely through Nomady (/uploads/ or /media/).' });
    }

    const distObj = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[0];
    const rawLat = Number(b.lat);
    const rawLng = Number(b.lng);
    const inWarsawBox =
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      rawLat >= 52.05 &&
      rawLat <= 52.42 &&
      rawLng >= 20.8 &&
      rawLng <= 21.35;
    const lat = snapCoord(inWarsawBox ? rawLat : distObj.lat + (Math.random() - 0.5) * 0.008);
    const lng = snapCoord(inWarsawBox ? rawLng : distObj.lng + (Math.random() - 0.5) * 0.01);
    const images = b.images.slice(0, 8);
    const tags = Array.isArray(b.tags) ? b.tags.slice(0, 10).map((t) => clipText(t, 40)) : [];

    const maxMoney = 250000;
    const safePrice = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(maxMoney, Number(v))) : 0);
    const price_pln = safePrice(b.price_pln);
    const retail_price_pln = b.retail_price_pln !== undefined && b.retail_price_pln !== ''
      ? safePrice(b.retail_price_pln)
      : Math.min(maxMoney, Math.round(price_pln * 2.2));
    const rent_daily_pln = safePrice(b.rent_daily_pln);
    if ((mode === 'buy' || mode === 'both') && price_pln < 1) {
      return res.status(400).json({ error: 'Sale price must be at least 1 PLN.' });
    }
    if ((mode === 'rent' || mode === 'both') && rent_daily_pln < 1) {
      return res.status(400).json({ error: 'Daily rental rate must be at least 1 PLN.' });
    }
    const rent_weekly_pln = b.rent_weekly_pln !== undefined && b.rent_weekly_pln !== ''
      ? safePrice(b.rent_weekly_pln)
      : Math.min(maxMoney, Math.round(rent_daily_pln * 5));
    const rent_monthly_pln = b.rent_monthly_pln !== undefined && b.rent_monthly_pln !== ''
      ? safePrice(b.rent_monthly_pln)
      : Math.min(maxMoney, Math.round(rent_daily_pln * 14));
    const deposit_pln = safePrice(b.deposit_pln);
    const cleanHub = clipText(b.handover_hub || getHandoverHubs()[0]?.name || 'UW Main Campus Gate', 120);

    const info = db.prepare(`
      INSERT INTO listings (
        seller_id, title_en, title_pl, description_en, description_pl,
        mode, seller_type, category, condition, price_pln, retail_price_pln,
        rent_daily_pln, rent_weekly_pln, rent_monthly_pln, deposit_pln,
        district, handover_hub, lat, lng, images_json, tags_json,
        fits_in_metro, instant_book, brand, dimensions, purchase_year, defects_note,
        featured, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active')
    `).run(
      req.user.id, title_en, title_pl, description_en, description_pl,
      mode, seller_type, category, condition, price_pln, retail_price_pln,
      rent_daily_pln, rent_weekly_pln, rent_monthly_pln, deposit_pln,
      district, cleanHub,
      lat, lng, JSON.stringify(images), JSON.stringify(tags),
      b.fits_in_metro ? 1 : 0, b.instant_book !== false ? 1 : 0,
      brand, dimensions, purchase_year, defects_note
    );

    const created = db.prepare(`
      SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
      FROM listings l JOIN users u ON u.id = l.seller_id WHERE l.id = ?
    `).get(info.lastInsertRowid);

    res.status(201).json({ listing: hydrateListing(created) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid listing ID.' });
    }
    const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Listing not found.' });
    if (existing.seller_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to edit this listing.' });
    }

    const b = req.body || {};
    const fields = [];
    const params = [];

    if (b.mode !== undefined && !['buy', 'rent', 'both'].includes(b.mode)) {
      return res.status(400).json({ error: 'Invalid listing mode.' });
    }
    if (b.seller_type !== undefined) {
      if (!['private', 'business'].includes(b.seller_type)) {
        return res.status(400).json({ error: 'Invalid seller_type.' });
      }
      fields.push('seller_type = ?');
      params.push(b.seller_type);
    }
    if (b.category !== undefined && !LISTING_CATEGORIES.includes(clipText(b.category, 60))) {
      return res.status(400).json({ error: 'Invalid listing category.' });
    }
    if (b.condition !== undefined && !LISTING_CONDITIONS.includes(clipText(b.condition, 40))) {
      return res.status(400).json({ error: 'Invalid listing condition.' });
    }
    if (b.district !== undefined && !WARSAW_DISTRICTS.some((d) => d.name === clipText(b.district, 60))) {
      return res.status(400).json({ error: 'Invalid Warsaw district.' });
    }
    if (b.status !== undefined) {
      const allowedStatuses = req.user.role === 'admin' ? ['active', 'paused', 'sold'] : ['active', 'paused'];
      if (!allowedStatuses.includes(b.status)) {
        return res.status(400).json({ error: 'Invalid status update.' });
      }
      if (existing.status === 'sold' && b.status !== 'sold' && req.user.role !== 'admin') {
        return res.status(409).json({ error: 'Sold listings cannot be relisted directly. Contact support if the sale was cancelled.' });
      }
    }
    const safeCheck = enforceTextSafety(
      req,
      {
        title_en: b.title_en,
        title_pl: b.title_pl,
        description_en: b.description_en,
        description_pl: b.description_pl,
        brand: b.brand,
        dimensions: b.dimensions,
        defects_note: b.defects_note,
        handover_hub: b.handover_hub,
        tags: Array.isArray(b.tags) ? b.tags : [],
      },
      { actionType: 'listing_edit', checkPhone: true }
    );
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }

    if (b.tags !== undefined && Array.isArray(b.tags)) {
      const cleanTags = b.tags.slice(0, 10).map((t) => clipText(t, 40)).filter(Boolean);
      fields.push('tags_json = ?');
      params.push(JSON.stringify(cleanTags));
    }

    let removedImages = [];
    if (b.images !== undefined) {
      if (!Array.isArray(b.images) || b.images.length < 3) {
        return res.status(400).json({ error: 'Please keep at least 3 clear photos on your listing.' });
      }
      if (b.images.some((u) => !isSafeMediaUrl(u))) {
        return res.status(400).json({ error: 'All listing photos must be uploaded securely through Nomady (/uploads/ or /media/).' });
      }
      const nextImages = b.images.slice(0, 8);
      try {
        const oldImages = JSON.parse(existing.images_json || '[]');
        removedImages = oldImages.filter((u) => !nextImages.includes(u));
      } catch {
        removedImages = [];
      }
      fields.push('images_json = ?');
      params.push(JSON.stringify(nextImages));
    }

    const textCaps = {
      title_en: 160,
      title_pl: 160,
      description_en: 3000,
      description_pl: 3000,
      category: 60,
      condition: 40,
      district: 60,
      handover_hub: 120,
      brand: 80,
      dimensions: 100,
      purchase_year: 20,
      defects_note: 500,
      mode: 20,
      status: 20,
    };
    for (const [key, maxLen] of Object.entries(textCaps)) {
      if (b[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(clipText(b[key], maxLen));
      }
    }

    const nextMode = b.mode || existing.mode;
    const effectivePrice = b.price_pln !== undefined ? Number(b.price_pln) : Number(existing.price_pln);
    const effectiveDaily = b.rent_daily_pln !== undefined ? Number(b.rent_daily_pln) : Number(existing.rent_daily_pln);
    if ((nextMode === 'buy' || nextMode === 'both') && (!Number.isFinite(effectivePrice) || effectivePrice < 1)) {
      return res.status(400).json({ error: 'Sale price must be at least 1 PLN.' });
    }
    if ((nextMode === 'rent' || nextMode === 'both') && (!Number.isFinite(effectiveDaily) || effectiveDaily < 1)) {
      return res.status(400).json({ error: 'Daily rental rate must be at least 1 PLN.' });
    }
    const numKeys = ['price_pln', 'retail_price_pln', 'rent_daily_pln', 'rent_weekly_pln', 'rent_monthly_pln', 'deposit_pln'];
    for (const key of numKeys) {
      if (b[key] !== undefined) {
        const val = Number(b[key]);
        if (!Number.isFinite(val) || val < 0 || val > 250000) {
          return res.status(400).json({ error: `Invalid value for ${key}.` });
        }
        fields.push(`${key} = ?`);
        params.push(val);
      }
    }
    if (b.rent_daily_pln !== undefined) {
      const d = Number(b.rent_daily_pln);
      if (b.rent_weekly_pln === undefined) {
        fields.push('rent_weekly_pln = ?');
        params.push(Math.round(d * 5));
      }
      if (b.rent_monthly_pln === undefined) {
        fields.push('rent_monthly_pln = ?');
        params.push(Math.round(d * 14));
      }
    }

    if (b.lat !== undefined && b.lng !== undefined) {
      const lat = Number(b.lat);
      const lng = Number(b.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 52.05 && lat <= 52.42 && lng >= 20.8 && lng <= 21.35) {
        fields.push('lat = ?', 'lng = ?');
        params.push(snapCoord(lat), snapCoord(lng));
      }
    }

    if (b.fits_in_metro !== undefined) {
      fields.push('fits_in_metro = ?');
      params.push(b.fits_in_metro ? 1 : 0);
    }
    if (b.instant_book !== undefined) {
      fields.push('instant_book = ?');
      params.push(b.instant_book ? 1 : 0);
    }

    if (!fields.length) return res.json({ listing: hydrateListing(existing) });
    params.push(id);
    db.prepare(`UPDATE listings SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    if (removedImages.length) {
      cleanupUnreferencedUploads(removedImages);
    }

    const updated = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
    res.json({ listing: hydrateListing(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid listing ID.' });
  }
  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Listing not found.' });
  if (existing.seller_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized.' });
  }
  const orderCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE listing_id = ?').get(id).cnt;
  if (orderCount > 0) {
    return res.status(409).json({ error: 'Cannot delete a listing with existing orders. Pause it instead to preserve transaction & tax history.' });
  }
  db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE target_type = 'listing' AND target_id = ?)").run(id);
  db.prepare("DELETE FROM reviews WHERE target_type = 'listing' AND target_id = ?").run(id);
  db.prepare("DELETE FROM reports WHERE target_type = 'listing' AND target_id = ?").run(id);
  db.prepare('DELETE FROM listings WHERE id = ?').run(id);
  try {
    cleanupUnreferencedUploads(JSON.parse(existing.images_json || '[]'));
  } catch { /* ignore */ }
  res.json({ ok: true });
});

export default router;
