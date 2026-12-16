import express from 'express';
import { db } from '../db.mjs';
import { optionalAuth } from '../auth.mjs';
import { hydrateListing } from './listings.mjs';

const router = express.Router();

router.get('/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }
  const user = db.prepare(`
    SELECT id, name, avatar_url, bio, verified, home_city, location_shared,
           CASE WHEN location_shared = 1 THEN current_city ELSE 'Warsaw' END AS current_city,
           CASE WHEN location_shared = 1 THEN current_district ELSE 'Warsaw' END AS current_district,
           CASE WHEN location_shared = 1 THEN location_status ELSE '' END AS location_status,
           rating_avg, rating_count, response_rate,
           response_time_en, response_time_pl, created_at
    FROM users
    WHERE id = ? AND status = 'active'
  `).get(id);

  if (!user) return res.status(404).json({ error: 'Member not found.' });

  const canSeePrivateDetails = Boolean(
    user.location_shared || req.user?.id === id || req.user?.role === 'admin'
  );
  const visitedCities = db
    .prepare('SELECT id, user_id, city, country, visited_from, visited_to, note FROM user_visited_cities WHERE user_id = ? ORDER BY id ASC')
    .all(id)
    .map((c) => (canSeePrivateDetails ? c : { ...c, note: '' }));

  const listings = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM listings l JOIN users u ON u.id = l.seller_id
    WHERE l.seller_id = ? AND l.status = 'active'
    ORDER BY l.created_at DESC
  `).all(id).map(hydrateListing);

  const reviewsReceived = db.prepare(`
    SELECT rv.*, u.name AS author_name, u.avatar_url AS author_avatar
    FROM reviews rv JOIN users u ON u.id = rv.author_id
    WHERE rv.seller_id = ? AND rv.status = 'published'
    ORDER BY rv.created_at DESC
  `).all(id);

  res.json({
    user: { ...user, verified: Boolean(user.verified), location_shared: Boolean(user.location_shared) },
    visitedCities,
    listings,
    reviewsReceived,
  });
});

export default router;
