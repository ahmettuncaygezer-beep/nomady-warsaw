import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.mjs';
import { optionalAuth, requireAuth, requireVerified } from '../auth.mjs';
import { WARSAW_DISTRICTS } from '../constants.mjs';
import { cleanupUnreferencedUploads, clipText, isSafeMediaUrl } from '../security.mjs';
import { enforceTextSafety } from '../moderation.mjs';

const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  const { category, district, when, q } = req.query;
  const where = ["e.status = 'active'"];
  const params = [];

  if (q && String(q).trim()) {
    const like = `%${String(q).trim().slice(0, 80).toLowerCase().replace(/[\\%_]/g, ' ')}%`;
    where.push('(LOWER(e.title_en) LIKE ? OR LOWER(e.title_pl) LIKE ? OR LOWER(e.description_en) LIKE ? OR LOWER(e.description_pl) LIKE ? OR LOWER(e.venue) LIKE ? OR LOWER(e.district) LIKE ? OR LOWER(e.category) LIKE ?)');
    params.push(like, like, like, like, like, like, like);
  }
  if (category && category !== 'all') {
    where.push('e.category = ?');
    params.push(String(category));
  }
  if (district && district !== 'all') {
    where.push('e.district = ?');
    params.push(String(district));
  }
  if (when === 'upcoming') {
    where.push("e.start_at >= date('now')");
  } else if (when === 'past') {
    where.push("e.start_at < date('now')");
  }

  const orderSql = when === 'past' ? 'e.start_at DESC' : 'e.featured DESC, e.start_at ASC';
  const rows = db.prepare(`
    SELECT e.*,
           u.name AS organizer_name,
           u.avatar_url AS organizer_avatar,
           u.verified AS organizer_verified,
           (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderSql}
  `).all(...params);

  let myRsvps = new Map();
  let votedIds = new Set();
  if (req.user) {
    const rsvps = db.prepare('SELECT event_id, ticket_code, status FROM event_rsvps WHERE user_id = ?').all(req.user.id);
    for (const r of rsvps) myRsvps.set(r.event_id, r);
    const votes = db.prepare("SELECT target_id FROM votes WHERE user_id = ? AND target_type = 'event'").all(req.user.id);
    for (const v of votes) votedIds.add(v.target_id);
  }

  res.json({
    events: rows.map((ev) => ({
      ...ev,
      user_rsvp: myRsvps.get(ev.id) || null,
      voted: votedIds.has(ev.id),
    })),
  });
});

router.get('/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid event ID.' });
  }
  const ev = db.prepare(`
    SELECT e.*,
           u.name AS organizer_name,
           u.avatar_url AS organizer_avatar,
           u.verified AS organizer_verified,
           u.bio AS organizer_bio
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE e.id = ?
  `).get(id);
  if (!ev) return res.status(404).json({ error: 'Event not found.' });

  const attendees = db.prepare(`
    SELECT u.id, u.name, u.avatar_url, u.verified,
           CASE WHEN u.location_shared = 1 THEN u.current_district ELSE 'Warsaw' END AS current_district,
           r.status, r.created_at
    FROM event_rsvps r
    JOIN users u ON u.id = r.user_id
    WHERE r.event_id = ?
    ORDER BY r.created_at DESC
  `).all(id);

  const reviews = db.prepare(`
    SELECT rv.*, u.name AS author_name, u.avatar_url AS author_avatar
    FROM reviews rv
    JOIN users u ON u.id = rv.author_id
    WHERE rv.target_type = 'event' AND rv.target_id = ? AND rv.status = 'published'
    ORDER BY rv.created_at DESC
  `).all(id);

  let userRsvp = null;
  let voted = false;
  let canReview = false;
  if (req.user) {
    userRsvp = db.prepare('SELECT ticket_code, status FROM event_rsvps WHERE event_id = ? AND user_id = ?').get(id, req.user.id) || null;
    voted = Boolean(db.prepare("SELECT 1 FROM votes WHERE user_id = ? AND target_type = 'event' AND target_id = ?").get(req.user.id, id));
    const alreadyReviewed = Boolean(
      db.prepare("SELECT 1 FROM reviews WHERE author_id = ? AND target_type = 'event' AND target_id = ? LIMIT 1").get(req.user.id, id)
    );
    canReview = Boolean(userRsvp && req.user.id !== ev.organizer_id && !alreadyReviewed);
  }

  res.json({
    event: { ...ev, rsvp_count: attendees.length, user_rsvp: userRsvp, voted },
    can_review: canReview,
    attendees: req.user ? attendees : [],
    reviews,
  });
});

router.post('/', requireVerified, (req, res) => {
  try {
    const b = req.body || {};
    const title_en = clipText(b.title_en || b.title || '', 160);
    const title_pl = clipText(b.title_pl || title_en, 160);
    const description_en = clipText(b.description_en || b.description || '', 3000);
    const description_pl = clipText(b.description_pl || description_en, 3000);
    const category = clipText(b.category || 'Social Mixer', 60);
    const district = clipText(b.district || 'Śródmieście', 60);
    if (!WARSAW_DISTRICTS.some((d) => d.name === district)) {
      return res.status(400).json({ error: 'Invalid Warsaw district.' });
    }
    const venue = clipText(b.venue || 'Warsaw Nomad Hub', 120);
    const address = clipText(b.address || `${district}, Warsaw`, 180);
    const defaultStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const defaultEnd = new Date(defaultStart.getTime() + 3 * 60 * 60 * 1000);
    const start_at = clipText(b.start_at || defaultStart.toISOString().slice(0, 19), 40);
    const end_at = clipText(b.end_at || defaultEnd.toISOString().slice(0, 19), 40);
    const startDate = new Date(start_at);
    const endDate = new Date(end_at);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ error: 'Valid event start and end dates are required (end must be after start).' });
    }
    const capacity = Math.min(500, Math.max(5, Number(b.capacity) || 40));
    const price_pln = Math.max(0, Number(b.price_pln) || 0);
    const cover_image = b.cover_image || '/media/events/ev_01.jpg';

    if (!title_en || !description_en) {
      return res.status(400).json({ error: 'Event title and description are required.' });
    }
    const safeCheck = enforceTextSafety(
      req,
      { title_en, title_pl, description_en, description_pl, venue, address },
      { actionType: 'event_create', checkPhone: true }
    );
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }
    if (!isSafeMediaUrl(cover_image)) {
      return res.status(400).json({ error: 'Cover image must be uploaded securely through Nomady (/uploads/ or /media/).' });
    }

    const dObj = WARSAW_DISTRICTS.find((d) => d.name === district) || WARSAW_DISTRICTS[0];
    const lat = Number(b.lat) || dObj.lat + (Math.random() - 0.5) * 0.008;
    const lng = Number(b.lng) || dObj.lng + (Math.random() - 0.5) * 0.01;

    const info = db.prepare(`
      INSERT INTO events (
        organizer_id, title_en, title_pl, description_en, description_pl,
        category, district, venue, address, lat, lng,
        start_at, end_at, capacity, price_pln, cover_image, featured, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active')
    `).run(
      req.user.id, title_en, title_pl, description_en, description_pl,
      category, district, venue, address, lat, lng,
      start_at, end_at, capacity, price_pln, cover_image
    );

    const ticketCode = `NMD-EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare('INSERT INTO event_rsvps (event_id, user_id, status, ticket_code) VALUES (?, ?, ?, ?)')
      .run(info.lastInsertRowid, req.user.id, 'going', ticketCode);

    const created = db.prepare('SELECT * FROM events WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ event: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/rsvp', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid event ID.' });
  }
  let txOpen = false;
  try {
    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;
    const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!ev) {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(404).json({ error: 'Event not found.' });
    }

    const existing = db.prepare('SELECT * FROM event_rsvps WHERE event_id = ? AND user_id = ?').get(id, req.user.id);
    if (existing) {
      db.prepare('DELETE FROM event_rsvps WHERE event_id = ? AND user_id = ?').run(id, req.user.id);
      const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM event_rsvps WHERE event_id = ?').get(id).cnt;
      db.exec('COMMIT;');
      txOpen = false;
      return res.json({ going: false, rsvp_count: cnt, ticket_code: null });
    }
    if (ev.status !== 'active') {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(409).json({ error: 'This event is no longer open for RSVPs.' });
    }
    // Interpret naive timestamps in Europe/Warsaw context by falling back to Warsaw today/now comparison
    const warsawNowIso = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }).replace(' ', 'T');
    const eventStart = String(ev.start_at || '');
    const isPast = /[Z+-]\d{2}:?\d{2}$/.test(eventStart)
      ? new Date(eventStart).getTime() < Date.now()
      : eventStart.slice(0, 19) < warsawNowIso;
    if (isPast) {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(409).json({ error: 'This event has already taken place.' });
    }

    const cntBefore = db.prepare('SELECT COUNT(*) AS cnt FROM event_rsvps WHERE event_id = ?').get(id).cnt;
    if (cntBefore >= ev.capacity) {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(409).json({ error: 'Event has reached capacity.' });
    }

    const ticketCode = `NMD-${id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare('INSERT INTO event_rsvps (event_id, user_id, status, ticket_code) VALUES (?, ?, ?, ?)')
      .run(id, req.user.id, 'going', ticketCode);
    db.exec('COMMIT;');
    txOpen = false;
    res.json({ going: true, rsvp_count: cntBefore + 1, ticket_code: ticketCode });
  } catch (err) {
    if (txOpen) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
    }
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid event ID.' });
    }
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Event not found.' });
    if (existing.organizer_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to edit this event.' });
    }

    const b = req.body || {};
    const safeCheck = enforceTextSafety(
      req,
      {
        title_en: b.title_en,
        title_pl: b.title_pl,
        description_en: b.description_en,
        description_pl: b.description_pl,
        venue: b.venue,
        address: b.address,
      },
      { actionType: 'event_edit', checkPhone: true }
    );
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }
    if (b.cover_image !== undefined && !isSafeMediaUrl(b.cover_image)) {
      return res.status(400).json({ error: 'Invalid cover image URL.' });
    }
    if (b.district !== undefined && !WARSAW_DISTRICTS.some((d) => d.name === clipText(b.district, 60))) {
      return res.status(400).json({ error: 'Invalid Warsaw district.' });
    }
    if (b.start_at !== undefined || b.end_at !== undefined) {
      const nextStart = new Date(clipText(b.start_at ?? existing.start_at, 40));
      const nextEnd = new Date(clipText(b.end_at ?? existing.end_at, 40));
      if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime()) || nextEnd <= nextStart) {
        return res.status(400).json({ error: 'Valid event start and end dates are required (end must be after start).' });
      }
    }

    const fields = [];
    const params = [];
    const textCaps = {
      title_en: 160,
      title_pl: 160,
      description_en: 3000,
      description_pl: 3000,
      category: 60,
      district: 60,
      venue: 120,
      address: 180,
      start_at: 40,
      end_at: 40,
      cover_image: 1000,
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

    res.json({ event: db.prepare('SELECT * FROM events WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid event ID.' });
  }
  const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!ev) return res.status(404).json({ error: 'Event not found.' });
  if (ev.organizer_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized.' });
  }
  db.prepare("DELETE FROM votes WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare("DELETE FROM votes WHERE target_type = 'review' AND target_id IN (SELECT id FROM reviews WHERE target_type = 'event' AND target_id = ?)").run(id);
  db.prepare("DELETE FROM reviews WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare("DELETE FROM reports WHERE target_type = 'event' AND target_id = ?").run(id);
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
  cleanupUnreferencedUploads([ev.cover_image]);
  res.json({ ok: true });
});

export default router;
