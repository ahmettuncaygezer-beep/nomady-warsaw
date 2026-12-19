import express from 'express';
import { db } from '../db.mjs';
import { optionalAuth, requireAuth, requireVerified } from '../auth.mjs';
import { clipText } from '../security.mjs';
import { enforceTextSafety } from '../moderation.mjs';

const router = express.Router();
export const pollsRouter = express.Router();

export function recalculateRatings(targetType, targetId, sellerId) {
  if (targetType === 'listing') {
    const stats = db.prepare(`
      SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_r
      FROM reviews WHERE target_type = 'listing' AND target_id = ? AND status = 'published'
    `).get(targetId);
    db.prepare('UPDATE listings SET rating_avg = ?, rating_count = ? WHERE id = ?')
      .run(stats.cnt > 0 ? Math.round(stats.avg_r * 100) / 100 : 0, stats.cnt, targetId);
  }
  if (sellerId) {
    const sStats = db.prepare(`
      SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_r
      FROM reviews WHERE seller_id = ? AND status = 'published'
    `).get(sellerId);
    db.prepare('UPDATE users SET rating_avg = ?, rating_count = ? WHERE id = ?')
      .run(sStats.cnt > 0 ? Math.round(sStats.avg_r * 100) / 100 : 0, sStats.cnt, sellerId);
  }
}

router.get('/', optionalAuth, (req, res) => {
  const { target_type, target_id } = req.query;
  const where = ["r.status = 'published'"];
  const params = [];
  if (target_type) { where.push('r.target_type = ?'); params.push(String(target_type)); }
  if (target_id) { where.push('r.target_id = ?'); params.push(Number(target_id)); }

  const rows = db.prepare(`
    SELECT r.*, u.name AS author_name, u.avatar_url AS author_avatar, u.home_city AS author_city
    FROM reviews r
    JOIN users u ON u.id = r.author_id
    WHERE ${where.join(' AND ')}
    ORDER BY r.created_at DESC
  `).all(...params);
  res.json({ reviews: rows });
});

router.post('/', requireVerified, (req, res) => {
  try {
    const b = req.body || {};
    const targetType = ['listing', 'event', 'seller'].includes(b.target_type) ? b.target_type : 'listing';
    const targetId = Number(b.target_id);
    const parseRating = (raw, fallback) => {
      if (raw === undefined || raw === null || raw === '') return fallback;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 5) return null;
      return n;
    };
    const rating = parseRating(b.rating, null);
    if (rating === null) {
      return res.status(400).json({ error: 'Overall rating must be an integer between 1 and 5.' });
    }
    const accuracy = parseRating(b.accuracy_rating, rating);
    const communication = parseRating(b.communication_rating, rating);
    const handover = parseRating(b.handover_rating, rating);
    const value = parseRating(b.value_rating, rating);
    if ([accuracy, communication, handover, value].some((v) => v === null)) {
      return res.status(400).json({ error: 'Category ratings must be integers between 1 and 5.' });
    }
    const comment = clipText(b.comment || '', 1500);

    if (!Number.isInteger(targetId) || targetId <= 0 || !comment) {
      return res.status(400).json({ error: 'Target and comment are required.' });
    }
    const safeCheck = enforceTextSafety(req, { comment }, { actionType: 'review_create', checkPhone: true });
    if (!safeCheck.ok) {
      return res.status(safeCheck.status).json({ error: safeCheck.error, code: safeCheck.code });
    }

    let sellerId = null;
    if (targetType === 'listing') {
      const l = db.prepare("SELECT seller_id, status FROM listings WHERE id = ?").get(targetId);
      if (!l || l.status === 'paused' || l.status === 'removed') {
        return res.status(404).json({ error: 'Listing not found.' });
      }
      sellerId = l.seller_id;
    } else if (targetType === 'event') {
      const e = db.prepare("SELECT organizer_id, status FROM events WHERE id = ?").get(targetId);
      if (!e || e.status !== 'active') return res.status(404).json({ error: 'Event not found.' });
      sellerId = e.organizer_id;
    } else if (targetType === 'seller') {
      const u = db.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").get(targetId);
      if (!u) return res.status(404).json({ error: 'User not found.' });
      sellerId = targetId;
    }

    if (sellerId && sellerId === req.user.id) {
      return res.status(400).json({ error: 'You cannot review your own listing, event, or profile.' });
    }

    // EU Omnibus / lawyerTerms.ts: reviews restricted to verified completed/confirmed transactions or event RSVPs
    if (targetType === 'listing') {
      const hasOrder = db
        .prepare("SELECT 1 FROM orders WHERE buyer_id = ? AND listing_id = ? AND status IN ('confirmed', 'active', 'completed') LIMIT 1")
        .get(req.user.id, targetId);
      if (!hasOrder) {
        return res.status(403).json({
          error: 'Only verified buyers or renters with a confirmed/completed order can leave a review for this listing.',
        });
      }
    } else if (targetType === 'seller') {
      const hasOrder = db
        .prepare("SELECT 1 FROM orders WHERE buyer_id = ? AND seller_id = ? AND status IN ('confirmed', 'active', 'completed') LIMIT 1")
        .get(req.user.id, targetId);
      if (!hasOrder) {
        return res.status(403).json({
          error: 'Only verified buyers or renters who transacted with this seller can leave a review.',
        });
      }
    } else if (targetType === 'event') {
      const hasRsvp = db
        .prepare('SELECT 1 FROM event_rsvps WHERE user_id = ? AND event_id = ? LIMIT 1')
        .get(req.user.id, targetId);
      if (!hasRsvp) {
        return res.status(403).json({
          error: 'Only attendees who reserved a spot (RSVP) can review this event.',
        });
      }
    }

    const dup = db
      .prepare('SELECT id FROM reviews WHERE author_id = ? AND target_type = ? AND target_id = ?')
      .get(req.user.id, targetType, targetId);
    if (dup) {
      return res.status(409).json({ error: 'You have already reviewed this item.' });
    }

    const info = db.prepare(`
      INSERT INTO reviews (
        author_id, target_type, target_id, seller_id, rating,
        accuracy_rating, communication_rating, handover_rating, value_rating, comment
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.user.id, targetType, targetId, sellerId, rating, accuracy, communication, handover, value, comment);

    recalculateRatings(targetType, targetId, sellerId);

    const created = db.prepare(`
      SELECT r.*, u.name AS author_name, u.avatar_url AS author_avatar, u.home_city AS author_city
      FROM reviews r JOIN users u ON u.id = r.author_id WHERE r.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json({ review: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

pollsRouter.get('/polls', optionalAuth, (req, res) => {
  const { scope } = req.query;
  const rows = scope
    ? db.prepare('SELECT * FROM polls WHERE active = 1 AND scope = ?').all(String(scope))
    : db.prepare('SELECT * FROM polls WHERE active = 1').all();

  let userVotes = {};
  if (req.user) {
    const vRows = db.prepare("SELECT target_id, value FROM votes WHERE user_id = ? AND target_type = 'poll'").all(req.user.id);
    for (const v of vRows) userVotes[v.target_id] = v.value;
  }

  res.json({
    polls: rows.map((p) => {
      let options = [];
      try { options = JSON.parse(p.options_json || '[]'); } catch { options = []; }
      return {
        ...p,
        options,
        user_voted: userVotes[p.id] !== undefined,
      };
    }),
  });
});

pollsRouter.post('/votes', requireAuth, (req, res) => {
  let txOpen = false;
  try {
    const { target_type, target_id, option_id } = req.body || {};
    const tid = Number(target_id);
    if (!target_type || !Number.isInteger(tid) || tid <= 0) {
      return res.status(400).json({ error: 'target_type and target_id required.' });
    }

    if (target_type === 'poll') {
      db.exec('BEGIN IMMEDIATE;');
      txOpen = true;
      const poll = db.prepare('SELECT * FROM polls WHERE id = ? AND active = 1').get(tid);
      if (!poll) {
        db.exec('ROLLBACK;');
        txOpen = false;
        return res.status(404).json({ error: 'Poll not found or closed.' });
      }
      const existingVote = db.prepare("SELECT 1 FROM votes WHERE user_id = ? AND target_type = 'poll' AND target_id = ?").get(req.user.id, tid);
      if (existingVote) {
        db.exec('ROLLBACK;');
        txOpen = false;
        return res.status(409).json({ error: 'You already voted in this poll.' });
      }
      let opts = [];
      try { opts = JSON.parse(poll.options_json || '[]'); } catch { opts = []; }
      const found = opts.find((o) => o.id === option_id);
      if (!found) {
        db.exec('ROLLBACK;');
        txOpen = false;
        return res.status(400).json({ error: 'Invalid poll option.' });
      }
      found.votes = Number(found.votes || 0) + 1;
      db.prepare('UPDATE polls SET options_json = ? WHERE id = ?').run(JSON.stringify(opts), tid);
      db.prepare("INSERT INTO votes (user_id, target_type, target_id, value) VALUES (?, 'poll', ?, 1)").run(req.user.id, tid);
      db.exec('COMMIT;');
      txOpen = false;
      return res.json({ poll: { ...poll, options: opts, user_voted: true } });
    }

    if (!['review', 'event', 'article'].includes(target_type)) {
      return res.status(400).json({ error: 'Unsupported vote target.' });
    }
    const targetTable = target_type === 'review' ? 'reviews' : target_type === 'event' ? 'events' : 'articles';
    db.exec('BEGIN IMMEDIATE;');
    txOpen = true;
    if (!db.prepare(`SELECT 1 FROM ${targetTable} WHERE id = ?`).get(tid)) {
      db.exec('ROLLBACK;');
      txOpen = false;
      return res.status(404).json({ error: 'Vote target not found.' });
    }

    const exists = db.prepare('SELECT 1 FROM votes WHERE user_id = ? AND target_type = ? AND target_id = ?').get(req.user.id, target_type, tid);
    const delta = exists ? -1 : 1;
    if (exists) {
      db.prepare('DELETE FROM votes WHERE user_id = ? AND target_type = ? AND target_id = ?').run(req.user.id, target_type, tid);
    } else {
      db.prepare('INSERT INTO votes (user_id, target_type, target_id, value) VALUES (?, ?, ?, 1)').run(req.user.id, target_type, tid);
    }

    if (target_type === 'review') {
      db.prepare('UPDATE reviews SET helpful_count = MAX(0, helpful_count + ?) WHERE id = ?').run(delta, tid);
      const row = db.prepare('SELECT helpful_count FROM reviews WHERE id = ?').get(tid);
      db.exec('COMMIT;');
      txOpen = false;
      return res.json({ voted: !exists, count: row?.helpful_count || 0 });
    }
    if (target_type === 'event') {
      db.prepare('UPDATE events SET upvotes_count = MAX(0, upvotes_count + ?) WHERE id = ?').run(delta, tid);
      const row = db.prepare('SELECT upvotes_count FROM events WHERE id = ?').get(tid);
      db.exec('COMMIT;');
      txOpen = false;
      return res.json({ voted: !exists, count: row?.upvotes_count || 0 });
    }
    if (target_type === 'article') {
      db.prepare('UPDATE articles SET upvotes_count = MAX(0, upvotes_count + ?) WHERE id = ?').run(delta, tid);
      const row = db.prepare('SELECT upvotes_count FROM articles WHERE id = ?').get(tid);
      db.exec('COMMIT;');
      txOpen = false;
      return res.json({ voted: !exists, count: row?.upvotes_count || 0 });
    }

    db.exec('ROLLBACK;');
    txOpen = false;
    res.status(400).json({ error: 'Unsupported vote target.' });
  } catch (err) {
    if (txOpen) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
