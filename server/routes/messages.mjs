import express from 'express';
import { db } from '../db.mjs';
import { requireAuth } from '../auth.mjs';
import { clipText } from '../security.mjs';
import { enforceTextSafety } from '../moderation.mjs';

const router = express.Router();

function hydrateConversationRow(r, uid) {
  const isA = r.user_a_id === uid;
  const peer = {
    id: isA ? r.user_b_id : r.user_a_id,
    name: isA ? r.user_b_name : r.user_a_name,
    avatar_url: isA ? r.user_b_avatar : r.user_a_avatar,
    verified: Boolean(isA ? r.user_b_verified : r.user_a_verified),
    district: isA ? r.user_b_district : r.user_a_district,
  };
  let listingImage = null;
  if (r.listing_images_json) {
    try { listingImage = JSON.parse(r.listing_images_json)[0] || null; } catch { listingImage = null; }
  }
  return {
    id: r.id,
    peer,
    listing_id: r.listing_id,
    listing_title_en: r.listing_title_en,
    listing_title_pl: r.listing_title_pl,
    listing_price_pln: r.listing_price_pln,
    listing_image: listingImage,
    event_id: r.event_id,
    event_title_en: r.event_title_en,
    event_title_pl: r.event_title_pl,
    last_message: r.last_message || '',
    last_message_at: r.last_message_at,
    unread_count: r.unread_count || 0,
  };
}

router.get('/unread-count', requireAuth, (req, res) => {
  const row = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    JOIN users ua ON ua.id = c.user_a_id
    JOIN users ub ON ub.id = c.user_b_id
    WHERE (c.user_a_id = ? OR c.user_b_id = ?)
      AND ua.status = 'active' AND ub.status = 'active'
      AND m.sender_id != ?
      AND m.read_at IS NULL
  `).get(req.user.id, req.user.id, req.user.id);
  res.json({ unread: row?.cnt || 0 });
});

router.get('/peers', requireAuth, (req, res) => {
  const peers = db.prepare(`
    SELECT u.id, u.name, u.avatar_url, u.verified,
           CASE WHEN u.location_shared = 1 THEN u.current_district ELSE 'Warsaw' END AS current_district,
           CASE WHEN u.location_shared = 1 THEN u.location_status ELSE '' END AS location_status,
           u.location_shared
    FROM users u
    WHERE u.id != ? AND u.status = 'active'
      AND (
        u.verified = 1
        OR u.location_shared = 1
        OR EXISTS (SELECT 1 FROM conversations c WHERE (c.user_a_id = u.id AND c.user_b_id = ?) OR (c.user_b_id = u.id AND c.user_a_id = ?))
      )
    ORDER BY u.verified DESC, u.location_shared DESC, u.name ASC
    LIMIT 200
  `).all(req.user.id, req.user.id, req.user.id).map((p) => ({
    ...p,
    verified: Boolean(p.verified),
    location_shared: Boolean(p.location_shared),
  }));
  res.json({ peers });
});

router.get('/conversations', requireAuth, (req, res) => {
  const uid = req.user.id;
  const rows = db.prepare(`
    SELECT c.*,
           ua.name AS user_a_name, ua.avatar_url AS user_a_avatar, ua.verified AS user_a_verified, CASE WHEN ua.location_shared = 1 THEN ua.current_district ELSE 'Warsaw' END AS user_a_district,
           ub.name AS user_b_name, ub.avatar_url AS user_b_avatar, ub.verified AS user_b_verified, CASE WHEN ub.location_shared = 1 THEN ub.current_district ELSE 'Warsaw' END AS user_b_district,
           l.title_en AS listing_title_en, l.title_pl AS listing_title_pl, l.price_pln AS listing_price_pln, l.images_json AS listing_images_json,
           e.title_en AS event_title_en, e.title_pl AS event_title_pl,
           (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
           (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.read_at IS NULL) AS unread_count
    FROM conversations c
    JOIN users ua ON ua.id = c.user_a_id
    JOIN users ub ON ub.id = c.user_b_id
    LEFT JOIN listings l ON l.id = c.listing_id
    LEFT JOIN events e ON e.id = c.event_id
    WHERE (c.user_a_id = ? OR c.user_b_id = ?)
      AND ua.status = 'active' AND ub.status = 'active'
    ORDER BY c.last_message_at DESC, c.id DESC
  `).all(uid, uid, uid);

  res.json({ conversations: rows.map((r) => hydrateConversationRow(r, uid)) });
});

router.post('/conversations', requireAuth, (req, res) => {
  const { peer_id, listing_id = null, event_id = null, initial_message } = req.body || {};
  const peerId = Number(peer_id);
  if (!peerId || peerId === req.user.id) {
    return res.status(400).json({ error: 'Valid peer_id required.' });
  }
  const peer = db.prepare("SELECT id FROM users WHERE id = ? AND status = 'active'").get(peerId);
  if (!peer) return res.status(404).json({ error: 'Recipient user not found.' });

  const cleanInit = initial_message && String(initial_message).trim() ? clipText(initial_message, 2000) : '';
  if (cleanInit) {
    const safeMsg = enforceTextSafety(req, { message: cleanInit }, { actionType: 'message_create', checkPhone: true });
    if (!safeMsg.ok) {
      return res.status(safeMsg.status).json({ error: safeMsg.error, code: safeMsg.code });
    }
  }

  let conv = db.prepare(`
    SELECT * FROM conversations
    WHERE ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
      AND (listing_id IS ? OR listing_id = ?)
      AND (event_id IS ? OR event_id = ?)
  `).get(req.user.id, peerId, peerId, req.user.id, listing_id, listing_id, event_id, event_id);

  if (!conv) {
    const info = db.prepare(`
      INSERT INTO conversations (user_a_id, user_b_id, listing_id, event_id, last_message_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(req.user.id, peerId, listing_id || null, event_id || null);
    conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(info.lastInsertRowid);
  }

  if (cleanInit) {
    db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)')
      .run(conv.id, req.user.id, cleanInit);
    db.prepare('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?').run(conv.id);
  }

  const full = db.prepare(`
    SELECT c.*,
           ua.name AS user_a_name, ua.avatar_url AS user_a_avatar, ua.verified AS user_a_verified, CASE WHEN ua.location_shared = 1 THEN ua.current_district ELSE 'Warsaw' END AS user_a_district,
           ub.name AS user_b_name, ub.avatar_url AS user_b_avatar, ub.verified AS user_b_verified, CASE WHEN ub.location_shared = 1 THEN ub.current_district ELSE 'Warsaw' END AS user_b_district,
           l.title_en AS listing_title_en, l.title_pl AS listing_title_pl, l.price_pln AS listing_price_pln, l.images_json AS listing_images_json,
           e.title_en AS event_title_en, e.title_pl AS event_title_pl,
           (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
           (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.read_at IS NULL) AS unread_count
    FROM conversations c
    JOIN users ua ON ua.id = c.user_a_id
    JOIN users ub ON ub.id = c.user_b_id
    LEFT JOIN listings l ON l.id = c.listing_id
    LEFT JOIN events e ON e.id = c.event_id
    WHERE c.id = ?
  `).get(req.user.id, conv.id);

  res.status(201).json({ conversation: hydrateConversationRow(full, req.user.id) });
});

router.get('/conversations/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv || (conv.user_a_id !== req.user.id && conv.user_b_id !== req.user.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }

  const peerId = conv.user_a_id === req.user.id ? conv.user_b_id : conv.user_a_id;
  const peerRow = db.prepare('SELECT status FROM users WHERE id = ?').get(peerId);

  db.prepare(`
    UPDATE messages SET read_at = CURRENT_TIMESTAMP
    WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL
  `).run(id, req.user.id);

  const messages = db.prepare(`
    SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ?
    ORDER BY m.id ASC
  `).all(id);

  res.json({ conversation: conv, messages, peer_inactive: peerRow?.status !== 'active' });
});

router.post('/conversations/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv || (conv.user_a_id !== req.user.id && conv.user_b_id !== req.user.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const peerId = conv.user_a_id === req.user.id ? conv.user_b_id : conv.user_a_id;
  const peerRow = db.prepare('SELECT status FROM users WHERE id = ?').get(peerId);
  if (!peerRow || peerRow.status !== 'active') {
    return res.status(403).json({ error: 'Cannot send messages because the other account is inactive.' });
  }
  const body = clipText(req.body?.body || '', 2000);
  if (!body) return res.status(400).json({ error: 'Message body required.' });
  const safeMsg = enforceTextSafety(req, { message: body }, { actionType: 'message_send', checkPhone: true });
  if (!safeMsg.ok) {
    return res.status(safeMsg.status).json({ error: safeMsg.error, code: safeMsg.code });
  }

  const info = db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)').run(id, req.user.id, body);
  db.prepare('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);
  const msg = db.prepare(`
    SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar
    FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
  `).get(info.lastInsertRowid);
  res.status(201).json({ message: msg });
});

export default router;
