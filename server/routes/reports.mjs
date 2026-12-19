import express from 'express';
import { db } from '../db.mjs';
import { optionalAuth, requireAuth } from '../auth.mjs';
import { clipText } from '../security.mjs';

const router = express.Router();

const ALLOWED_REPORT_TARGETS = ['listing', 'event', 'user', 'review'];
const ALLOWED_DSA_TARGETS = ['listing', 'event', 'user', 'review', 'general'];

router.post('/', requireAuth, (req, res) => {
  const { target_type, target_id, reason } = req.body || {};
  const cleanTarget = String(target_type || '').trim();
  const tid = Number(target_id);
  const cleanReason = clipText(reason, 500);
  if (!ALLOWED_REPORT_TARGETS.includes(cleanTarget) || !Number.isInteger(tid) || tid <= 0 || !cleanReason) {
    return res.status(400).json({ error: 'Valid target_type, target_id, and reason (max 500 chars) are required.' });
  }
  const tableMap = {
    listing: 'listings',
    event: 'events',
    user: 'users',
    review: 'reviews',
  };
  const exists = db.prepare(`SELECT 1 FROM ${tableMap[cleanTarget]} WHERE id = ?`).get(tid);
  if (!exists) {
    return res.status(404).json({ error: 'Target item not found.' });
  }
  const info = db
    .prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, ?, ?, ?)')
    .run(req.user.id, cleanTarget, tid, cleanReason);
  res.status(201).json({ report: db.prepare('SELECT * FROM reports WHERE id = ?').get(info.lastInsertRowid) });
});

// EU Digital Services Act (DSA 2022/2065) Art. 16 Notice-and-Action endpoint (accessible to all visitors)
router.post('/dsa', optionalAuth, (req, res) => {
  const b = req.body || {};
  const cleanType = ALLOWED_DSA_TARGETS.includes(b.target_type) ? b.target_type : 'general';
  const tid = b.target_id && Number.isInteger(Number(b.target_id)) && Number(b.target_id) > 0 ? Number(b.target_id) : null;
  const targetUrl = clipText(b.target_url || '', 300);
  const category = clipText(b.category || '', 120);
  const reason = clipText(b.reason || '', 1500);
  const reporterName = clipText(b.reporter_name || req.user?.name || '', 100);
  const reporterEmail = String(b.reporter_email || req.user?.email || '').trim().toLowerCase();
  const goodFaith = b.good_faith === true;

  if (!targetUrl || !category || reason.length < 10) {
    return res.status(400).json({
      error: 'Target URL, legal category, and a reasoned explanation (10+ characters) are required under Art. 16 DSA.',
    });
  }
  let validTargetUrl = false;
  if (targetUrl.startsWith('/') && !targetUrl.startsWith('//') && !targetUrl.startsWith('/\\')) {
    validTargetUrl = true;
  } else {
    try {
      const parsed = new URL(targetUrl);
      validTargetUrl = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      validTargetUrl = false;
    }
  }
  if (!validTargetUrl) {
    return res.status(400).json({
      error: 'Target URL must be a valid relative path (/) or http(s) URL.',
    });
  }
  if (reporterName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
    return res.status(400).json({
      error: 'Reporter name and valid contact email are required under Art. 16(2)(c) DSA.',
    });
  }
  if (!goodFaith) {
    return res.status(400).json({
      error: 'Good-faith declaration under Art. 16(2)(d) DSA is required.',
    });
  }

  const info = db
    .prepare(`
      INSERT INTO dsa_notices (
        reporter_user_id, target_type, target_id, target_url,
        category, reason, reporter_name, reporter_email, good_faith
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(req.user?.id || null, cleanType, tid, targetUrl, category, reason, reporterName, reporterEmail);

  const notice = db.prepare('SELECT * FROM dsa_notices WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    notice,
    confirmation_id: `DSA-${info.lastInsertRowid}`,
  });
});

export default router;
