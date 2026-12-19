import express from 'express';
import { db, getHandoverHubs } from '../db.mjs';
import { WARSAW_DISTRICTS } from '../constants.mjs';
import { hydrateListing } from './listings.mjs';

const router = express.Router();

router.get('/', (_req, res) => {
  const listings = db.prepare(`
    SELECT l.*, u.name AS seller_name, u.avatar_url AS seller_avatar, u.verified AS seller_verified
    FROM listings l
    JOIN users u ON u.id = l.seller_id
    WHERE l.status = 'active' AND u.status = 'active' AND l.mode IN ('buy', 'rent', 'both')
    ORDER BY l.featured DESC, l.created_at DESC
  `).all().map(hydrateListing);

  const nomads = db.prepare(`
    SELECT id, name, avatar_url, bio, verified, home_city, current_city, current_district,
           current_lat, current_lng, location_status, location_updated_at, rating_avg
    FROM users
    WHERE location_shared = 1 AND status = 'active'
    ORDER BY location_updated_at DESC
  `).all().map((n) => ({ ...n, verified: Boolean(n.verified) }));

  const events = db.prepare(`
    SELECT e.*, u.name AS organizer_name, u.avatar_url AS organizer_avatar,
           (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE e.status = 'active' AND u.status = 'active' AND e.start_at >= date('now')
    ORDER BY e.start_at ASC
  `).all();

  res.json({
    listings,
    nomads,
    events,
    hubs: getHandoverHubs(),
    districts: WARSAW_DISTRICTS,
  });
});

export default router;
