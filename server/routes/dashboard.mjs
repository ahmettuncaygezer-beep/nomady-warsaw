import express from 'express';
import { db, getSetting } from '../db.mjs';
import { requireAuth, sanitizeUser, verifyPassword, clearAuthCookie, getLockRemainingMs, recordAuthFailure, clearAuthFailures } from '../auth.mjs';
import { DEFAULT_SITE_SETTINGS, WARSAW_DISTRICTS } from '../constants.mjs';
import { hydrateListing } from './listings.mjs';
import { cleanupUnreferencedUploads, clipText, isSafeOAuthAvatarUrl } from '../security.mjs';
import { enforceTextSafety, logModerationEvent, validateDisplayName } from '../moderation.mjs';
import { getSellerPayoutSummary } from '../payments.mjs';

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const uid = req.user.id;
  const user = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(uid));
  const visitedCities = db.prepare('SELECT * FROM user_visited_cities WHERE user_id = ? ORDER BY id ASC').all(uid);

  const myListings = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM listings l JOIN users u ON u.id = l.seller_id
    WHERE l.seller_id = ?
    ORDER BY l.created_at DESC
  `).all(uid).map(hydrateListing);

  const orders = db.prepare(`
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
  `).all(uid, uid).map((o) => ({
    ...o,
    images: (() => { try { return JSON.parse(o.images_json || '[]'); } catch { return []; } })(),
  }));

  const boughtOrRented = orders.filter((o) => o.buyer_id === uid);
  const soldOrRentedOut = orders.filter((o) => o.seller_id === uid);

  const myEvents = db.prepare(`
    SELECT e.*, r.status AS rsvp_status, r.ticket_code,
           u.name AS organizer_name,
           (SELECT COUNT(*) FROM event_rsvps er WHERE er.event_id = e.id) AS rsvp_count
    FROM event_rsvps r
    JOIN events e ON e.id = r.event_id
    JOIN users u ON u.id = e.organizer_id
    WHERE r.user_id = ?
    ORDER BY e.start_at DESC
  `).all(uid);

  const wishlist = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM wishlists w
    JOIN listings l ON l.id = w.listing_id
    JOIN users u ON u.id = l.seller_id
    WHERE w.user_id = ?
    ORDER BY w.created_at DESC
  `).all(uid).map(hydrateListing);

  const reviewsReceived = db.prepare(`
    SELECT rv.*, u.name AS author_name, u.avatar_url AS author_avatar
    FROM reviews rv JOIN users u ON u.id = rv.author_id
    WHERE rv.seller_id = ? AND rv.status = 'published'
    ORDER BY rv.created_at DESC
  `).all(uid);

  const reviewsGiven = db.prepare(`
    SELECT rv.*
    FROM reviews rv
    WHERE rv.author_id = ?
    ORDER BY rv.created_at DESC
  `).all(uid);

  const retailSaved = db.prepare(`
    SELECT COALESCE(SUM(MAX(0, l.retail_price_pln - o.unit_price_pln)), 0) AS saved
    FROM orders o JOIN listings l ON l.id = o.listing_id
    WHERE o.buyer_id = ? AND o.status != 'cancelled'
  `).get(uid).saved;

  const sellerPayoutSummary = getSellerPayoutSummary(uid);
  const heldAsBuyerPln = Math.round(
    boughtOrRented
      .filter((o) => ['held_in_escrow', 'disputed_held'].includes(o.payment_status))
      .reduce((acc, o) => acc + Number(o.total_pln || 0), 0) * 100
  ) / 100;

  res.json({
    user,
    visitedCities,
    myListings,
    boughtOrRented,
    soldOrRentedOut,
    myEvents,
    wishlist,
    reviewsReceived,
    reviewsGiven,
    escrowSummary: {
      ...sellerPayoutSummary,
      held_as_buyer_pln: heldAsBuyerPln,
    },
    stats: {
      citiesCount: visitedCities.length,
      boughtCount: boughtOrRented.length,
      soldCount: soldOrRentedOut.length,
      eventsCount: myEvents.length,
      savedPln: Math.round(retailSaved),
    },
  });
});

router.patch('/location', requireAuth, (req, res) => {
  const b = req.body || {};
  const shared = b.location_shared ? 1 : 0;
  const district = String(b.current_district || req.user.current_district || 'Mokotów');
  const dObj = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[1];
  // Never trust client-supplied coordinates: presence pins are always district-level (approximate)
  const lat = dObj.lat + (Math.random() - 0.5) * 0.006;
  const lng = dObj.lng + (Math.random() - 0.5) * 0.008;
  const statusText = String(b.location_status || 'Open for coffee').slice(0, 80);
  const stCheck = enforceTextSafety(req, { location_status: statusText }, { actionType: 'location_status', checkPhone: true });
  if (!stCheck.ok) {
    return res.status(stCheck.status).json({ error: stCheck.error, code: stCheck.code });
  }

  db.prepare(`
    UPDATE users
    SET location_shared = ?, current_city = 'Warsaw', current_district = ?,
        current_lat = ?, current_lng = ?, location_status = ?, location_updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(shared, dObj.name, lat, lng, statusText, req.user.id);

  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  res.json({ user: updated });
});

router.patch('/profile', requireAuth, (req, res) => {
  const b = req.body || {};
  const name = clipText(b.name || req.user.name, 80);
  const bio = clipText(b.bio ?? req.user.bio ?? '', 500);
  const home_city = clipText(b.home_city || req.user.home_city || 'Warsaw, Poland', 80);
  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }
  const nameCheck = validateDisplayName(name, { isAdmin: req.user.role === 'admin' });
  if (!nameCheck.ok) {
    logModerationEvent({
      userId: req.user.id,
      ip: req.ip || '',
      actionType: 'profile_name',
      violationType: nameCheck.violationType,
      detail: nameCheck.error,
      snippet: name,
    });
    return res.status(400).json({ error: nameCheck.error });
  }
  const profileTextCheck = enforceTextSafety(
    req,
    { bio, home_city },
    { actionType: 'profile_update', checkPhone: true }
  );
  if (!profileTextCheck.ok) {
    return res.status(profileTextCheck.status).json({ error: profileTextCheck.error, code: profileTextCheck.code });
  }
  let avatar_url = req.user.avatar_url;
  if (b.avatar_url !== undefined) {
    if (b.avatar_url === '' || b.avatar_url === null) {
      avatar_url = '';
    } else if (isSafeOAuthAvatarUrl(b.avatar_url)) {
      avatar_url = b.avatar_url.trim();
    } else {
      return res.status(400).json({ error: 'Invalid avatar URL.' });
    }
  }
  const prevAvatar = req.user.avatar_url;
  db.prepare('UPDATE users SET name = ?, bio = ?, home_city = ?, avatar_url = ? WHERE id = ?')
    .run(name, bio, home_city, avatar_url, req.user.id);
  if (prevAvatar && prevAvatar !== avatar_url) {
    cleanupUnreferencedUploads([prevAvatar]);
  }
  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  res.json({ user: updated });
});

router.post('/cities', requireAuth, (req, res) => {
  const { city, country, visited_from, visited_to, note, lat, lng } = req.body || {};
  const cleanCity = clipText(city || '', 80);
  const cleanCountry = clipText(country || '', 80);
  const cleanFrom = clipText(visited_from || '', 30);
  const cleanTo = clipText(visited_to || '', 30);
  const cleanNote = clipText(note || '', 240);
  if (!cleanCity || !cleanCountry) return res.status(400).json({ error: 'City and country are required.' });
  const cityTextCheck = enforceTextSafety(
    req,
    { city: cleanCity, country: cleanCountry, visited_from: cleanFrom, visited_to: cleanTo, note: cleanNote },
    { actionType: 'visited_city', checkPhone: true }
  );
  if (!cityTextCheck.ok) {
    return res.status(cityTextCheck.status).json({ error: cityTextCheck.error, code: cityTextCheck.code });
  }
  const latVal = Number.isFinite(Number(lat)) && Math.abs(Number(lat)) <= 90 ? Number(lat) : 52.2297;
  const lngVal = Number.isFinite(Number(lng)) && Math.abs(Number(lng)) <= 180 ? Number(lng) : 21.0122;
  const info = db.prepare(`
    INSERT INTO user_visited_cities (user_id, city, country, lat, lng, visited_from, visited_to, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(req.user.id, cleanCity, cleanCountry, latVal, lngVal, cleanFrom, cleanTo, cleanNote);
  res.status(201).json({ city: db.prepare('SELECT * FROM user_visited_cities WHERE id = ?').get(info.lastInsertRowid) });
});

router.delete('/cities/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid city ID.' });
  }
  db.prepare('DELETE FROM user_visited_cities WHERE id = ? AND user_id = ?').run(id, req.user.id);
  res.json({ ok: true });
});

router.patch('/consents', requireAuth, (req, res) => {
  const optIn = req.body?.marketing_consent === true ? 1 : 0;
  const ts = optIn ? new Date().toISOString() : null;
  db.prepare('UPDATE users SET marketing_consent = ?, marketing_consent_at = ? WHERE id = ?').run(
    optIn,
    ts,
    req.user.id
  );
  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  res.json({ user: updated });
});

router.get('/export', requireAuth, (req, res) => {
  const uid = req.user.id;
  const profile = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(uid));
  const visitedCities = db.prepare('SELECT city, country, lat, lng, visited_from, visited_to, note FROM user_visited_cities WHERE user_id = ?').all(uid);
  const listings = db.prepare('SELECT id, title_en, title_pl, mode, category, condition, price_pln, rent_daily_pln, district, status, created_at FROM listings WHERE seller_id = ?').all(uid);
  const orders = db.prepare('SELECT id, order_code, buyer_id, seller_id, listing_id, order_type, rent_start, rent_end, total_pln, payment_method, delivery_method, handover_spot, status, created_at FROM orders WHERE buyer_id = ? OR seller_id = ?').all(uid, uid);
  const events = db.prepare(`
    SELECT e.id, e.title_en, e.title_pl, e.start_at, e.venue, r.status AS rsvp_status, r.ticket_code
    FROM event_rsvps r JOIN events e ON e.id = r.event_id WHERE r.user_id = ?
  `).all(uid);
  const messagesSent = db.prepare('SELECT id, conversation_id, body, created_at FROM messages WHERE sender_id = ? ORDER BY created_at DESC').all(uid);
  const messagesReceived = db.prepare(`
    SELECT m.id, m.conversation_id, m.sender_id, m.body, m.created_at
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE (c.user_a_id = ? OR c.user_b_id = ?) AND m.sender_id != ?
    ORDER BY m.created_at DESC
  `).all(uid, uid, uid);
  const reviewsAuthored = db.prepare('SELECT id, target_type, target_id, rating, comment, created_at FROM reviews WHERE author_id = ?').all(uid);
  const wishlists = db.prepare('SELECT listing_id, created_at FROM wishlists WHERE user_id = ?').all(uid);
  const articleComments = db.prepare('SELECT id, article_id, content, created_at FROM article_comments WHERE user_id = ? ORDER BY created_at DESC').all(uid);
  const reportsFiled = db.prepare('SELECT id, target_type, target_id, reason, status, created_at FROM reports WHERE reporter_id = ? ORDER BY created_at DESC').all(uid);
  const dsaNotices = db.prepare('SELECT id, target_type, target_id, target_url, category, reason, status, created_at FROM dsa_notices WHERE reporter_user_id = ? ORDER BY created_at DESC').all(uid);
  const escrowLedger = db.prepare(`
    SELECT el.id, el.order_id, el.order_code, el.event_type, el.amount_pln, el.currency, el.provider, el.note, el.created_at
    FROM escrow_ledger el
    JOIN orders o ON o.id = el.order_id
    WHERE o.buyer_id = ? OR o.seller_id = ?
    ORDER BY el.id DESC
  `).all(uid, uid);
  const contactMessages = db.prepare('SELECT id, topic, message, status, created_at FROM contact_messages WHERE user_id = ? ORDER BY created_at DESC').all(uid);

  const cfg = { ...DEFAULT_SITE_SETTINGS, ...getSetting('site_config', DEFAULT_SITE_SETTINGS) };
  res.setHeader('Content-Disposition', 'attachment; filename="nomady-rodo-data.json"');
  res.json({
    exported_at: new Date().toISOString(),
    controller: [cfg.legal_name, cfg.legal_address || 'Warsaw, Poland'].filter(Boolean).join(', '),
    legal_basis: 'GDPR / RODO Art. 15 & Art. 20',
    profile,
    visited_cities: visitedCities,
    listings,
    orders,
    escrow_ledger: escrowLedger,
    events,
    messages_sent: messagesSent,
    messages_received: messagesReceived,
    reviews_authored: reviewsAuthored,
    wishlists,
    article_comments: articleComments,
    reports_filed: reportsFiled,
    dsa_notices: dsaNotices,
    contact_messages: contactMessages,
  });
});

router.delete('/account', requireAuth, (req, res) => {
  const uid = req.user.id;
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  if (!row) return res.status(404).json({ error: 'Account not found.' });

  if (row.password_hash) {
    const lockKey = `delacct:${uid}`;
    if (getLockRemainingMs(lockKey) > 0) {
      return res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    }
    const pwd = String(req.body?.password || '');
    if (!pwd || !verifyPassword(pwd, row.password_hash)) {
      recordAuthFailure(lockKey);
      return res.status(401).json({ error: 'Current password is required to delete your account.' });
    }
    clearAuthFailures(lockKey);
  } else {
    const confirmEmail = String(req.body?.confirm_email || '').trim().toLowerCase();
    const confirmDelete = req.body?.confirm_delete === true;
    if (!confirmDelete && confirmEmail !== String(row.email || '').toLowerCase()) {
      return res.status(400).json({ error: 'Please confirm account deletion by entering your account email or checking confirm_delete.' });
    }
  }

  if (row.role === 'admin') {
    const otherAdmins = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND status = 'active' AND id != ?").get(uid).cnt;
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Cannot delete the sole active administrator account.' });
    }
  }

  const openOrders = db
    .prepare(`
      SELECT COUNT(*) AS cnt FROM orders
      WHERE (buyer_id = ? OR seller_id = ?)
        AND (
          status IN ('pending', 'confirmed', 'active', 'disputed')
          OR payment_status IN ('held_in_escrow', 'held_awaiting_seller_payout', 'disputed_held', 'partially_refunded', 'refund_required')
        )
    `)
    .get(uid, uid).cnt;
  if (openOrders > 0) {
    return res.status(409).json({ error: 'Please resolve all open, disputed, or escrow-held orders before deleting your account.' });
  }

  const userListingImgs = db.prepare('SELECT images_json FROM listings WHERE seller_id = ?').all(uid);
  const userEventImgs = db.prepare('SELECT cover_image FROM events WHERE organizer_id = ?').all(uid);
  const candidateUploads = [row.avatar_url];
  for (const r of userListingImgs) {
    try { candidateUploads.push(...JSON.parse(r.images_json || '[]')); } catch { /* ignore */ }
  }
  for (const r of userEventImgs) candidateUploads.push(r.cover_image);

  let txOpen = false;
  try {
    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;
    db.prepare("DELETE FROM auth_codes WHERE target_key = ? OR target_key = ? OR target_key LIKE ?").run(String(uid), row.email, `${uid}:%`);
    db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE author_id = ?)").run(uid);
    db.prepare("DELETE FROM votes WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(uid);
    db.prepare("DELETE FROM reviews WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(uid);
    db.prepare("DELETE FROM reports WHERE target_type = 'listing' AND target_id IN (SELECT id FROM listings WHERE seller_id = ?)").run(uid);
    db.prepare("DELETE FROM votes WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(uid);
    db.prepare("DELETE FROM reviews WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(uid);
    db.prepare("DELETE FROM reports WHERE target_type = 'event' AND target_id IN (SELECT id FROM events WHERE organizer_id = ?)").run(uid);
    db.prepare('DELETE FROM reviews WHERE author_id = ?').run(uid);
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    db.exec('COMMIT;');
    txOpen = false;
    cleanupUnreferencedUploads(candidateUploads);
    clearAuthCookie(res);
    res.json({ ok: true });
  } catch (err) {
    if (txOpen) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
