import express from 'express';
import crypto from 'node:crypto';
import { ALLOW_DEMO_AUTH, IS_PROD } from '../env.mjs';
import { db } from '../db.mjs';
import {
  hashPassword,
  verifyPassword,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  sanitizeUser,
  optionalAuth,
  requireAuth,
  verifyGoogleCredential,
  validatePasswordStrength,
  getLockRemainingMs,
  recordAuthFailure,
  clearAuthFailures,
} from '../auth.mjs';
import { clipText, isSafeOAuthAvatarUrl } from '../security.mjs';
import { enforceTextSafety, logModerationEvent, validateDisplayName } from '../moderation.mjs';
import { isSmtpConfigured, sendTransactionalEmail } from '../mailer.mjs';
import { isSmsConfigured, sendVerificationSms } from '../sms.mjs';

const router = express.Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function normalizePhone(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  const normalized = /^[4-9]\d{8}$/.test(cleaned) ? `+48${cleaned}` : cleaned;
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null;
}

function hashAuthCode(purpose, targetKey, code) {
  return crypto.createHash('sha256').update(`${purpose}:${targetKey}:${code}`).digest('hex');
}

function getOtpCooldownSeconds(purpose, targetKey, cooldownMs = 30_000) {
  const row = db
    .prepare('SELECT expires_at FROM auth_codes WHERE purpose = ? AND target_key = ?')
    .get(purpose, targetKey);
  if (!row) return 0;
  const issuedAt = Number(row.expires_at) - OTP_TTL_MS;
  const elapsed = Date.now() - issuedAt;
  if (elapsed >= 0 && elapsed < cooldownMs) {
    return Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000));
  }
  return 0;
}

function issueAuthCode(purpose, targetKey) {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashAuthCode(purpose, targetKey, code);
  const expiresAt = Date.now() + OTP_TTL_MS;
  db.prepare(`
    INSERT INTO auth_codes (purpose, target_key, code_hash, attempts, expires_at)
    VALUES (?, ?, ?, 0, ?)
    ON CONFLICT(purpose, target_key) DO UPDATE SET
      code_hash = excluded.code_hash,
      attempts = 0,
      expires_at = excluded.expires_at,
      created_at = CURRENT_TIMESTAMP
  `).run(purpose, targetKey, codeHash, expiresAt);
  return code;
}

function verifyAndConsumeAuthCode(purpose, targetKey, code) {
  const row = db
    .prepare('SELECT * FROM auth_codes WHERE purpose = ? AND target_key = ?')
    .get(purpose, targetKey);
  if (!row) return { ok: false, reason: 'missing' };

  if (Date.now() > Number(row.expires_at)) {
    db.prepare('DELETE FROM auth_codes WHERE purpose = ? AND target_key = ?').run(purpose, targetKey);
    return { ok: false, reason: 'expired' };
  }

  const expectedHash = hashAuthCode(purpose, targetKey, String(code || '').trim());
  const matches = crypto.timingSafeEqual(
    Buffer.from(row.code_hash, 'hex'),
    Buffer.from(expectedHash, 'hex')
  );

  if (!matches) {
    const nextAttempts = Number(row.attempts || 0) + 1;
    if (nextAttempts >= MAX_CODE_ATTEMPTS) {
      db.prepare('DELETE FROM auth_codes WHERE purpose = ? AND target_key = ?').run(purpose, targetKey);
      return { ok: false, reason: 'locked' };
    }
    db.prepare('UPDATE auth_codes SET attempts = ? WHERE purpose = ? AND target_key = ?')
      .run(nextAttempts, purpose, targetKey);
    return { ok: false, reason: 'mismatch' };
  }

  db.prepare('DELETE FROM auth_codes WHERE purpose = ? AND target_key = ?').run(purpose, targetKey);
  return { ok: true };
}

router.get('/config', (_req, res) => {
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    googleDemoMode: ALLOW_DEMO_AUTH && !process.env.GOOGLE_CLIENT_ID,
    smtpConfigured: isSmtpConfigured(),
    smsConfigured: isSmsConfigured(),
    devOtpMode: ALLOW_DEMO_AUTH,
  });
});

router.post('/register', (req, res) => {
  try {
    const { name, email, password, home_city, accepted_terms, marketing_consent } = req.body || {};
    const cleanName = clipText(name, 80);
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2 || !isValidEmail(cleanEmail) || cleanEmail.length > 254 || !password) {
      return res.status(400).json({ error: 'Name (2+ chars), valid email, and a password are required.' });
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.ok) {
      return res.status(400).json({ error: pwCheck.error });
    }
    if (accepted_terms !== true) {
      return res.status(400).json({ error: 'You must accept the Terms of Service and Privacy Policy (RODO).' });
    }
    const nameCheck = validateDisplayName(cleanName);
    if (!nameCheck.ok) {
      logModerationEvent({
        ip: req.ip || '',
        actionType: 'register',
        violationType: nameCheck.violationType,
        detail: nameCheck.error,
        snippet: cleanName,
      });
      return res.status(400).json({ error: nameCheck.error });
    }
    const cityCheck = enforceTextSafety(req, { home_city: home_city || '' }, { actionType: 'register_city', checkPhone: true });
    if (!cityCheck.ok) {
      return res.status(cityCheck.status).json({ error: cityCheck.error, code: cityCheck.code });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const hash = hashPassword(String(password));
    const mktConsent = marketing_consent === true ? 1 : 0;
    const mktAt = mktConsent ? new Date().toISOString() : null;
    const info = db.prepare(`
      INSERT INTO users (name, email, password_hash, avatar_url, home_city, verified, role, terms_accepted_at, marketing_consent, marketing_consent_at)
      VALUES (?, ?, ?, '', ?, 0, 'user', CURRENT_TIMESTAMP, ?, ?)
    `).run(cleanName, cleanEmail, hash, clipText(home_city || 'Warsaw, Poland', 80), mktConsent, mktAt);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    const token = signToken(user);
    setAuthCookie(res, token);
    res.status(201).json({ user: sanitizeUser(user), token: IS_PROD ? undefined : token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail) || !password || typeof password !== 'string' || cleanEmail.length > 254) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const lockKey = `login:${cleanEmail}|${req.ip || 'unknown'}`;
    const lockMs = getLockRemainingMs(lockKey);
    if (lockMs > 0) {
      res.set('Retry-After', String(Math.ceil(lockMs / 1000)));
      return res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in a few minutes or reset your password.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    // Always run a scrypt comparison (dummy hash for unknown/Google-only accounts) to keep timing constant
    const passwordOk = verifyPassword(String(password), user?.password_hash || null);
    if (!user || !user.password_hash || !passwordOk) {
      recordAuthFailure(lockKey);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is suspended. Contact info@thenomady.com.' });
    }
    clearAuthFailures(lockKey);
    const token = signToken(user);
    setAuthCookie(res, token);
    res.json({ user: sanitizeUser(user), token: IS_PROD ? undefined : token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/google', async (req, res) => {
  try {
    const { credential, demoProfile } = req.body || {};
    let gUser = null;

    if (process.env.GOOGLE_CLIENT_ID && credential) {
      gUser = await verifyGoogleCredential(credential);
      if (!gUser) {
        return res.status(401).json({ error: 'Invalid Google credential.' });
      }
    } else if (ALLOW_DEMO_AUTH && !process.env.GOOGLE_CLIENT_ID && demoProfile?.email) {
      const email = String(demoProfile.email).trim().toLowerCase();
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Valid Google email address required.' });
      }
      const existingRoleRow = db.prepare('SELECT role FROM users WHERE email = ?').get(email);
      if (existingRoleRow?.role === 'admin') {
        return res.status(403).json({ error: 'Demo Google sign-in cannot access admin accounts.' });
      }
      const nameCheck = validateDisplayName(clipText(demoProfile.name || email.split('@')[0], 80));
      if (!nameCheck.ok) {
        logModerationEvent({
          ip: req.ip || '',
          actionType: 'google_demo_auth',
          violationType: nameCheck.violationType,
          detail: nameCheck.error,
          snippet: demoProfile.name || email,
        });
        return res.status(400).json({ error: nameCheck.error });
      }
      const name = clipText(demoProfile.name || email.split('@')[0], 80);
      gUser = {
        google_id: `demo-google-${email}`,
        email,
        name,
        avatar_url: '',
      };
    } else {
      return res.status(400).json({ error: 'Google credential verification is required.' });
    }

    if (!validateDisplayName(gUser.name).ok) {
      gUser.name = 'Warsaw Member';
    }
    const safeAvatar = isSafeOAuthAvatarUrl(gUser.avatar_url) ? gUser.avatar_url || '' : '';

    let user = db.prepare('SELECT * FROM users WHERE email = ?').get(gUser.email.toLowerCase());
    if (user?.role === 'admin') {
      return res.status(403).json({ error: 'Administrator accounts must sign in with email and password.' });
    }
    if (user && user.google_id && user.google_id !== gUser.google_id) {
      return res.status(403).json({ error: 'This email is linked to a different Google account.' });
    }
    if (!user) {
      if (req.body?.accepted_terms !== true) {
        return res.status(400).json({
          error: 'You must confirm you are 18+ and accept the Terms of Service & Privacy Policy (RODO) to create an account.',
          code: 'TERMS_REQUIRED',
        });
      }
      const mktConsent = req.body?.marketing_consent === true ? 1 : 0;
      const mktAt = mktConsent ? new Date().toISOString() : null;
      const info = db.prepare(`
        INSERT INTO users (name, email, google_id, avatar_url, verified, email_verified, role, home_city, terms_accepted_at, marketing_consent, marketing_consent_at)
        VALUES (?, ?, ?, ?, 1, 1, 'user', 'Warsaw, Poland', CURRENT_TIMESTAMP, ?, ?)
      `).run(gUser.name, gUser.email.toLowerCase(), gUser.google_id, safeAvatar, mktConsent, mktAt);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    } else if (!user.google_id) {
      if (!user.email_verified) {
        // Invalidate any unverified attacker-set password/sessions when Google verifies ownership first
        db.prepare(
          'UPDATE users SET google_id = ?, verified = 1, email_verified = 1, password_hash = NULL, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?'
        ).run(gUser.google_id, user.id);
      } else {
        db.prepare('UPDATE users SET google_id = ?, verified = 1, email_verified = 1 WHERE id = ?').run(
          gUser.google_id,
          user.id
        );
      }
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    }

    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is suspended.' });
    }

    const token = signToken(user);
    setAuthCookie(res, token);
    res.json({ user: sanitizeUser(user), token: IS_PROD ? undefined : token, googleDemo: ALLOW_DEMO_AUTH && !process.env.GOOGLE_CLIENT_ID });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/change-password', requireAuth, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword) {
      return res.status(400).json({ error: 'New password is required.' });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.ok) {
      return res.status(400).json({ error: pwCheck.error });
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!row) return res.status(404).json({ error: 'User not found.' });

    const lockKey = `chgpw:${req.user.id}`;
    if (getLockRemainingMs(lockKey) > 0) {
      return res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    }
    if (row.password_hash) {
      if (!currentPassword || !verifyPassword(String(currentPassword), row.password_hash)) {
        recordAuthFailure(lockKey);
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
      clearAuthFailures(lockKey);
    }
    const nextHash = hashPassword(String(newPassword));
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(
      nextHash,
      req.user.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const freshToken = signToken(updated);
    setAuthCookie(res, freshToken);
    res.json({ ok: true, user: sanitizeUser(updated), token: IS_PROD ? undefined : freshToken });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/send-otp', requireAuth, async (req, res) => {
  const channel = req.body?.channel === 'sms' ? 'sms' : 'email';

  if (channel === 'sms') {
    const normalizedPhone = normalizePhone(req.body?.phone);
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Enter a valid mobile number (e.g. +48 501 234 567).' });
    }
    const existingOwner = db
      .prepare('SELECT id FROM users WHERE phone = ? AND phone_verified = 1 AND id != ?')
      .get(normalizedPhone, req.user.id);
    if (existingOwner) {
      return res.status(409).json({ error: 'This mobile number is already linked to another verified account.' });
    }
    const smsReady = isSmsConfigured();
    if (!smsReady && !ALLOW_DEMO_AUTH) {
      return res.status(503).json({
        error: 'SMS delivery is not yet configured on this server. Please verify via email instead.',
      });
    }
    const smsCooldown = getOtpCooldownSeconds('verify_otp_sms', `${req.user.id}:${normalizedPhone}`);
    if (smsCooldown > 0) {
      return res.status(429).json({ error: `Please wait ${smsCooldown}s before requesting another SMS code.` });
    }
    const code = issueAuthCode('verify_otp_sms', `${req.user.id}:${normalizedPhone}`);
    let smsRes = null;
    if (smsReady) {
      smsRes = await sendVerificationSms({
        to: normalizedPhone,
        body: `Nomady Warsaw verification code: ${code} (expires in 10 min).`,
      });
      if (!smsRes.sent && !ALLOW_DEMO_AUTH) {
        return res.status(503).json({ error: 'Failed to send verification SMS. Please try again or use email.' });
      }
    }
    return res.json({
      ok: true,
      channel: 'sms',
      phone: normalizedPhone,
      delivered: Boolean(smsRes?.sent),
      message: smsRes?.sent ? '6-digit verification SMS sent.' : '6-digit SMS code generated.',
      devCode: ALLOW_DEMO_AUTH && !smsReady ? code : undefined,
    });
  }

  const smtpReady = isSmtpConfigured();
  if (!smtpReady && !ALLOW_DEMO_AUTH) {
    return res.status(503).json({ error: 'Email delivery (SMTP) is not yet configured on this server.' });
  }
  const emailCooldown = getOtpCooldownSeconds('verify_otp', String(req.user.id));
  if (emailCooldown > 0) {
    return res.status(429).json({ error: `Please wait ${emailCooldown}s before requesting another email code.` });
  }
  const code = issueAuthCode('verify_otp', String(req.user.id));
  let mailRes = null;
  if (smtpReady) {
    mailRes = await sendTransactionalEmail({
      to: req.user.email,
      subject: 'Nomady Warsaw — Verification Code / Kod weryfikacyjny',
      text: `Your Nomady Warsaw 6-digit verification code is: ${code}\nIt expires in 10 minutes.\n\nTwój 6-cyfrowy kod weryfikacyjny Nomady Warszawa: ${code}\nKod wygasa za 10 minut.`,
    });
    if (!mailRes.sent && !ALLOW_DEMO_AUTH) {
      return res.status(503).json({ error: 'Failed to send verification email. Please try again later.' });
    }
  }
  res.json({
    ok: true,
    channel: 'email',
    delivered: Boolean(mailRes?.sent),
    message: mailRes?.sent ? '6-digit verification code emailed.' : '6-digit verification code generated.',
    devCode: ALLOW_DEMO_AUTH && !smtpReady ? code : undefined,
  });
});

router.post('/verify-otp', requireAuth, (req, res) => {
  const code = String(req.body?.code || '').trim();
  const channel = req.body?.channel === 'sms' ? 'sms' : 'email';

  if (channel === 'sms') {
    const normalizedPhone = normalizePhone(req.body?.phone);
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Valid phone number required.' });
    }
    const existingOwner = db
      .prepare('SELECT id FROM users WHERE phone = ? AND phone_verified = 1 AND id != ?')
      .get(normalizedPhone, req.user.id);
    if (existingOwner) {
      return res.status(409).json({ error: 'This mobile number is already linked to another verified account.' });
    }
    const check = verifyAndConsumeAuthCode('verify_otp_sms', `${req.user.id}:${normalizedPhone}`, code);
    if (!check.ok) {
      const msg =
        check.reason === 'locked'
          ? 'Too many invalid attempts. Please request a new 6-digit SMS code.'
          : 'Invalid or expired 6-digit SMS verification code.';
      return res.status(400).json({ error: msg });
    }
    db.prepare('UPDATE users SET phone = ?, phone_verified = 1, verified = 1 WHERE id = ?').run(
      normalizedPhone,
      req.user.id
    );
    const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
    return res.json({ user: updated });
  }

  const check = verifyAndConsumeAuthCode('verify_otp', String(req.user.id), code);
  if (!check.ok) {
    const msg =
      check.reason === 'locked'
        ? 'Too many invalid attempts. Please request a new 6-digit code.'
        : 'Invalid or expired 6-digit verification code.';
    return res.status(400).json({ error: msg });
  }
  db.prepare('UPDATE users SET email_verified = 1, verified = 1 WHERE id = ?').run(req.user.id);
  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  res.json({ user: updated });
});

router.post('/forgot-password', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }
  const smtpReady = isSmtpConfigured();
  if (!smtpReady && !ALLOW_DEMO_AUTH) {
    return res.status(503).json({ error: 'Password reset email delivery (SMTP) is not yet configured.' });
  }
  const user = db.prepare('SELECT id FROM users WHERE email = ? AND status = ?').get(cleanEmail, 'active');
  let devCode;
  if (user) {
    const code = issueAuthCode('reset_password', cleanEmail);
    if (smtpReady) {
      const mailRes = await sendTransactionalEmail({
        to: cleanEmail,
        subject: 'Nomady Warsaw — Password Reset Code / Reset hasła',
        text: `Your Nomady Warsaw password reset code is: ${code}\nIt expires in 10 minutes.\n\nTwój kod resetowania hasła Nomady Warszawa: ${code}\nKod wygasa za 10 minut.`,
      });
      if (!mailRes.sent && !ALLOW_DEMO_AUTH) {
        return res.status(503).json({ error: 'Failed to send password reset email. Please try again later.' });
      }
    } else if (ALLOW_DEMO_AUTH) {
      devCode = code;
    }
  }
  res.json({
    ok: true,
    delivered: smtpReady,
    message: 'If an account exists for this email, a verification code has been issued.',
    devCode,
  });
});

router.post('/reset-password', (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Valid email and new password required.' });
  }
  const pwCheck = validatePasswordStrength(newPassword);
  if (!pwCheck.ok) {
    return res.status(400).json({ error: pwCheck.error });
  }
  const check = verifyAndConsumeAuthCode('reset_password', cleanEmail, code);
  if (!check.ok) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }
  const userCheck = db.prepare('SELECT id, status FROM users WHERE email = ?').get(cleanEmail);
  if (!userCheck || userCheck.status !== 'active') {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }
  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE email = ?').run(
    nextHash,
    cleanEmail
  );
  const escapedEmail = cleanEmail.replace(/[\\%_]/g, '\\$&');
  db.prepare("DELETE FROM auth_failures WHERE key LIKE ? ESCAPE '\\'").run(`login:${escapedEmail}|%`);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ user: sanitizeUser(user), token: IS_PROD ? undefined : token });
});

router.post('/logout', optionalAuth, (req, res) => {
  if (req.user?.id) {
    // Revoke every outstanding session token for this account (server-side logout)
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.user.id);
  }
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', optionalAuth, (req, res) => {
  res.json({ user: req.user || null });
});

export default router;
