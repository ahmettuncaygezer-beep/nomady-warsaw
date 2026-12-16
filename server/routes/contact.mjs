import express from 'express';
import { db, getSetting } from '../db.mjs';
import { DEFAULT_SITE_SETTINGS } from '../constants.mjs';
import { optionalAuth } from '../auth.mjs';
import { clipText } from '../security.mjs';
import { sendTransactionalEmail } from '../mailer.mjs';

const router = express.Router();

const TOPIC_LABELS = {
  general: 'General Question',
  support: 'Support & Listing Help',
  partnerships: 'Partnerships',
  other: 'Other',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveDestinationEmail(siteConfig) {
  const candidates = [
    process.env.CONTACT_EMAIL,
    siteConfig?.contact_email,
    DEFAULT_SITE_SETTINGS.contact_email,
    'hello@thenomady.com',
  ];
  for (const raw of candidates) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean && clean.length <= 254 && EMAIL_RE.test(clean)) {
      return clean;
    }
  }
  return 'hello@thenomady.com';
}

router.post('/', optionalAuth, async (req, res) => {
  try {
    const b = req.body || {};

    // Honeypot trap: silently succeed without storing or emailing
    if (String(b.website || '').trim()) {
      return res.status(201).json({
        ok: true,
        confirmation_id: 'MSG-OK',
        email_sent: false,
      });
    }

    const name = clipText(b.name || req.user?.name || '', 100);
    const email = String(b.email || req.user?.email || '').trim().toLowerCase();
    const rawTopic = String(b.topic || 'general').trim().toLowerCase();
    const topic = Object.prototype.hasOwnProperty.call(TOPIC_LABELS, rawTopic) ? rawTopic : 'general';
    const message = clipText(b.message || '', 3000);

    if (name.length < 2) {
      return res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    }
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (message.length < 10) {
      return res.status(400).json({ error: 'Please write a message (at least 10 characters).' });
    }

    const siteConfig = { ...DEFAULT_SITE_SETTINGS, ...getSetting('site_config', DEFAULT_SITE_SETTINGS) };
    const destination = resolveDestinationEmail(siteConfig);
    const ip = clipText(req.ip || req.socket?.remoteAddress || '', 64);

    const info = db
      .prepare(`
        INSERT INTO contact_messages (user_id, name, email, topic, message, ip)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(req.user?.id || null, name, email, topic, message, ip);

    const id = Number(info.lastInsertRowid);
    const confirmationId = `MSG-${id}`;
    const topicLabel = TOPIC_LABELS[topic] || 'General Question';
    const subject = `[Nomady Contact · ${topicLabel}] ${name}`;

    const text = [
      `Reference: ${confirmationId}`,
      `From: ${name} <${email}>`,
      `Topic: ${topicLabel}`,
      '',
      message,
    ].join('\n');

    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;line-height:1.55;color:#181614;">
        <p style="margin:0 0 12px;font-size:12px;color:#78716C;text-transform:uppercase;letter-spacing:0.08em;">
          Nomady Warsaw · ${escapeHtml(confirmationId)}
        </p>
        <p style="margin:0 0 6px;"><strong>From:</strong> ${escapeHtml(name)} (&lt;${escapeHtml(email)}&gt;)</p>
        <p style="margin:0 0 16px;"><strong>Topic:</strong> ${escapeHtml(topicLabel)}</p>
        <div style="padding:16px;border-radius:12px;background:#FAF9F6;border:1px solid #E5DFD5;white-space:pre-wrap;">${escapeHtml(message)}</div>
      </div>
    `.trim();

    const mailRes = await sendTransactionalEmail({
      to: destination,
      replyTo: email,
      subject,
      text,
      html,
    });

    if (mailRes.sent) {
      db.prepare('UPDATE contact_messages SET email_sent = 1 WHERE id = ?').run(id);
    }

    return res.status(201).json({
      ok: true,
      confirmation_id: confirmationId,
      email_sent: Boolean(mailRes.sent),
      destination,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
