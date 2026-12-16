import express from 'express';
import { db } from '../db.mjs';
import { requireAuth } from '../auth.mjs';
import { hydrateListing } from './listings.mjs';

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM wishlists w
    JOIN listings l ON l.id = w.listing_id
    JOIN users u ON u.id = l.seller_id
    WHERE w.user_id = ?
    ORDER BY w.created_at DESC
  `).all(req.user.id);
  res.json({
    listingIds: rows.map((r) => r.id),
    listings: rows.map(hydrateListing),
  });
});

router.post('/toggle', requireAuth, (req, res) => {
  const listingId = Number(req.body?.listing_id);
  if (!Number.isInteger(listingId) || listingId <= 0) return res.status(400).json({ error: 'Valid listing_id required.' });
  const listing = db.prepare('SELECT id FROM listings WHERE id = ?').get(listingId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const exists = db.prepare('SELECT 1 FROM wishlists WHERE user_id = ? AND listing_id = ?').get(req.user.id, listingId);
  if (exists) {
    db.prepare('DELETE FROM wishlists WHERE user_id = ? AND listing_id = ?').run(req.user.id, listingId);
    return res.json({ saved: false, listing_id: listingId });
  }
  db.prepare('INSERT INTO wishlists (user_id, listing_id) VALUES (?, ?)').run(req.user.id, listingId);
  res.json({ saved: true, listing_id: listingId });
});

export default router;
