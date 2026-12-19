import express from 'express';
import crypto from 'node:crypto';
import { ALLOW_DEMO_AUTH, IS_PROD, JWT_SECRET } from '../env.mjs';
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
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_PENDING_COOKIE,
  setGoogleCookie,
  clearGoogleCookie,
  signOAuthState,
  verifyOAuthState,
  signGooglePendingToken,
  verifyGooglePendingToken,
  getGoogleOAuthConfig,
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
  return crypto.createHmac('sha256', JWT_SECRET).update(`${purpose}:${targetKey}:${code}`).digest('hex');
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
  const code = String(crypto.randomInt(100000, 1_000_000));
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

router.get('/config', (req, res) => {
  const gCfg = getGoogleOAuthConfig(req);
  res.json({
    googleClientId: gCfg.clientId || null,
    googleOAuthEnabled: gCfg.oauthFlowEnabled,
    googleGsiEnabled: gCfg.gsiEnabled,
    googleDemoMode: gCfg.demoMode,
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
    const emailLockKey = `login_email:${cleanEmail}`;
    const lockMs = Math.max(getLockRemainingMs(lockKey), getLockRemainingMs(emailLockKey));
    if (lockMs > 0) {
      res.set('Retry-After', String(Math.ceil(lockMs / 1000)));
      return res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in a few minutes or reset your password.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    // Always run a scrypt comparison (dummy hash for unknown/Google-only accounts) to keep timing constant
    const passwordOk = verifyPassword(String(password), user?.password_hash || null);
    if (!user || !user.password_hash || !passwordOk) {
      recordAuthFailure(lockKey);
      recordAuthFailure(emailLockKey, 20, 15 * 60 * 1000);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is suspended. Contact info@thenomady.com.' });
    }
    clearAuthFailures(lockKey);
    clearAuthFailures(emailLockKey);
    const token = signToken(user);
    setAuthCookie(res, token);
    res.json({ user: sanitizeUser(user), token: IS_PROD ? undefined : token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function sanitizeReturnTo(raw, fallback = '/dashboard') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return fallback;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

function appendQueryParam(pathWithQuery, key, value) {
  const sep = pathWithQuery.includes('?') ? '&' : '?';
  return `${pathWithQuery}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

async function resolveGoogleProfileFromBody(req) {
  const { credential, demoProfile } = req.body || {};
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();

  if (clientId && credential) {
    const verified = await verifyGoogleCredential(credential);
    if (!verified) {
      return { ok: false, status: 401, error: 'Invalid Google credential.' };
    }
    return { ok: true, gUser: verified, isDemo: false };
  }

  if (ALLOW_DEMO_AUTH && !clientId && demoProfile?.email) {
    const email = String(demoProfile.email).trim().toLowerCase();
    if (!isValidEmail(email) || email.length > 254) {
      return { ok: false, status: 400, error: 'Valid Google email address required.' };
    }
    const existingRoleRow = db.prepare('SELECT role FROM users WHERE email = ?').get(email);
    if (existingRoleRow?.role === 'admin') {
      return { ok: false, status: 403, error: 'Demo Google sign-in cannot access admin accounts.' };
    }
    const rawName = clipText(demoProfile.name || email.split('@')[0], 80);
    const nameCheck = validateDisplayName(rawName);
    if (!nameCheck.ok) {
      logModerationEvent({
        ip: req.ip || '',
        actionType: 'google_demo_auth',
        violationType: nameCheck.violationType,
        detail: nameCheck.error,
        snippet: demoProfile.name || email,
      });
      return { ok: false, status: 400, error: nameCheck.error };
    }
    return {
      ok: true,
      gUser: {
        google_id: `demo-google-${email}`,
        email,
        name: rawName,
        avatar_url: '',
        email_verified: true,
      },
      isDemo: true,
    };
  }

  return { ok: false, status: 400, error: 'Google credential verification is required.' };
}

function resolveOrCreateGoogleUser({
  req,
  gUser,
  acceptedTerms = false,
  marketingConsent = false,
  displayNameOverride,
  homeCity,
  linkUserId = null,
}) {
  const cleanEmail = String(gUser.email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail) || cleanEmail.length > 254) {
    return { ok: false, status: 400, error: 'Valid Google email address required.' };
  }

  let finalName = clipText(displayNameOverride ?? gUser.name ?? cleanEmail.split('@')[0], 80);
  const nameCheck = validateDisplayName(finalName);
  if (!nameCheck.ok) {
    if (displayNameOverride !== undefined && String(displayNameOverride).trim() !== '') {
      logModerationEvent({
        ip: req.ip || '',
        actionType: 'google_register',
        violationType: nameCheck.violationType,
        detail: nameCheck.error,
        snippet: finalName,
      });
      return { ok: false, status: 400, error: nameCheck.error };
    }
    finalName = 'Warsaw Member';
  }

  const cleanCity = clipText(homeCity || 'Warsaw, Poland', 80) || 'Warsaw, Poland';
  if (homeCity !== undefined && String(homeCity).trim() !== '') {
    const cityCheck = enforceTextSafety(
      req,
      { home_city: cleanCity },
      { actionType: 'google_register_city', checkPhone: true }
    );
    if (!cityCheck.ok) {
      return { ok: false, status: cityCheck.status, code: cityCheck.code, error: cityCheck.error };
    }
  }

  const safeAvatar = isSafeOAuthAvatarUrl(gUser.avatar_url) ? gUser.avatar_url || '' : '';

  if (linkUserId) {
    const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(linkUserId);
    if (!targetUser || targetUser.status !== 'active') {
      return { ok: false, status: 404, error: 'Account not found.' };
    }
    if (targetUser.role === 'admin') {
      return { ok: false, status: 403, error: 'Administrator accounts cannot be linked to Google.' };
    }
    const existingGoogleOwner = db
      .prepare('SELECT id FROM users WHERE google_id = ? AND id != ?')
      .get(gUser.google_id, linkUserId);
    if (existingGoogleOwner) {
      return { ok: false, status: 409, error: 'This Google account is already linked to another Nomady account.' };
    }
    const existingEmailOwner = db
      .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
      .get(cleanEmail, linkUserId);
    if (existingEmailOwner) {
      return { ok: false, status: 409, error: 'This Google email belongs to another Nomady account.' };
    }
    if (targetUser.google_id && targetUser.google_id !== gUser.google_id) {
      return { ok: false, status: 409, error: 'Your account is already linked to a different Google account.' };
    }

    const emailMatches = cleanEmail === String(targetUser.email || '').toLowerCase();
    db.prepare(`
      UPDATE users
      SET google_id = ?,
          verified = CASE WHEN ? THEN 1 ELSE verified END,
          email_verified = CASE WHEN ? THEN 1 ELSE email_verified END,
          avatar_url = CASE WHEN COALESCE(avatar_url, '') = '' THEN ? ELSE avatar_url END
      WHERE id = ?
    `).run(gUser.google_id, emailMatches ? 1 : 0, emailMatches ? 1 : 0, safeAvatar, linkUserId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(linkUserId);
    return { ok: true, user: updated, isNewUser: false };
  }

  let user = db.prepare('SELECT * FROM users WHERE google_id = ?').get(gUser.google_id);
  if (!user) {
    user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  }
  if (user?.role === 'admin') {
    return {
      ok: false,
      status: 403,
      errorCode: 'admin_blocked',
      error: 'Administrator accounts must sign in with email and password.',
    };
  }
  if (user && user.google_id && user.google_id !== gUser.google_id) {
    return {
      ok: false,
      status: 403,
      errorCode: 'different_account',
      error: 'This email is linked to a different Google account.',
    };
  }
  if (user && user.status !== 'active') {
    return {
      ok: false,
      status: 403,
      errorCode: 'suspended',
      error: 'Account is suspended.',
    };
  }

  if (user) {
    if (!user.google_id) {
      if (!user.email_verified) {
        // Invalidate any unverified attacker-set password/sessions when Google verifies ownership first
        db.prepare(`
          UPDATE users
          SET google_id = ?,
              verified = 1,
              email_verified = 1,
              password_hash = NULL,
              token_version = COALESCE(token_version, 0) + 1,
              avatar_url = CASE WHEN COALESCE(avatar_url, '') = '' THEN ? ELSE avatar_url END
          WHERE id = ?
        `).run(gUser.google_id, safeAvatar, user.id);
      } else {
        db.prepare(`
          UPDATE users
          SET google_id = ?,
              verified = 1,
              email_verified = 1,
              avatar_url = CASE WHEN COALESCE(avatar_url, '') = '' THEN ? ELSE avatar_url END
          WHERE id = ?
        `).run(gUser.google_id, safeAvatar, user.id);
      }
    } else if (!user.avatar_url && safeAvatar) {
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(safeAvatar, user.id);
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    return { ok: true, user: updated, isNewUser: false };
  }

  if (acceptedTerms !== true) {
    return {
      ok: false,
      status: 400,
      code: 'TERMS_REQUIRED',
      error: 'You must confirm you are 18+ and accept the Terms of Service & Privacy Policy (RODO) to create an account.',
      profile: {
        name: finalName,
        email: cleanEmail,
        avatar_url: safeAvatar,
      },
    };
  }

  const mktConsent = marketingConsent === true ? 1 : 0;
  const mktAt = mktConsent ? new Date().toISOString() : null;
  const info = db.prepare(`
    INSERT INTO users (name, email, google_id, avatar_url, verified, email_verified, role, home_city, terms_accepted_at, marketing_consent, marketing_consent_at)
    VALUES (?, ?, ?, ?, 1, 1, 'user', ?, CURRENT_TIMESTAMP, ?, ?)
  `).run(finalName, cleanEmail, gUser.google_id, safeAvatar, cleanCity, mktConsent, mktAt);

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  return { ok: true, user: created, isNewUser: true };
}

router.post('/google', async (req, res) => {
  try {
    let gUser = null;
    let isDemo = false;

    if (req.body?.credential || req.body?.demoProfile) {
      const resolved = await resolveGoogleProfileFromBody(req);
      if (!resolved.ok) {
        return res.status(resolved.status).json({ error: resolved.error });
      }
      gUser = resolved.gUser;
      isDemo = resolved.isDemo;
    } else {
      const pending = verifyGooglePendingToken(req.cookies?.[GOOGLE_PENDING_COOKIE]);
      if (!pending) {
        return res.status(400).json({ error: 'Google credential verification is required.' });
      }
      gUser = pending;
    }

    const result = resolveOrCreateGoogleUser({
      req,
      gUser,
      acceptedTerms: req.body?.accepted_terms === true,
      marketingConsent: req.body?.marketing_consent === true,
      displayNameOverride: req.body?.name,
      homeCity: req.body?.home_city,
    });

    if (!result.ok) {
      if (result.code === 'TERMS_REQUIRED') {
        const pendingToken = signGooglePendingToken({
          ...gUser,
          name: result.profile.name,
          avatar_url: result.profile.avatar_url,
        });
        setGoogleCookie(res, GOOGLE_PENDING_COOKIE, pendingToken, 15 * 60 * 1000);
        return res.status(400).json({
          error: result.error,
          code: 'TERMS_REQUIRED',
          profile: result.profile,
        });
      }
      return res.status(result.status).json({ error: result.error, code: result.code });
    }

    clearGoogleCookie(res, GOOGLE_PENDING_COOKIE);
    const token = signToken(result.user);
    setAuthCookie(res, token);
    res.json({
      user: sanitizeUser(result.user),
      token: IS_PROD ? undefined : token,
      isNewUser: result.isNewUser,
      googleDemo: isDemo,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google/start', optionalAuth, (req, res) => {
  const cfg = getGoogleOAuthConfig(req);
  const rawMode = String(req.query?.mode || 'login');
  const mode = rawMode === 'register' || rawMode === 'link' ? rawMode : 'login';
  const defaultReturn = mode === 'link' ? '/dashboard?tab=account' : '/dashboard';
  const returnTo = sanitizeReturnTo(req.query?.returnTo, defaultReturn);

  if (!cfg.oauthFlowEnabled) {
    const errTarget = mode === 'link' ? '/dashboard?tab=account' : '/login';
    return res.redirect(appendQueryParam(errTarget, 'google_error', 'not_configured'));
  }

  if (mode === 'link' && !req.user?.id) {
    return res.redirect(`/login?returnTo=${encodeURIComponent('/dashboard?tab=account')}`);
  }

  const acceptedTerms = req.query?.accepted_terms === '1' || req.query?.accepted_terms === 'true';
  const marketingConsent = req.query?.marketing_consent === '1' || req.query?.marketing_consent === 'true';

  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');

  const stateToken = signOAuthState({
    state,
    codeVerifier,
    nonce,
    mode,
    returnTo,
    acceptedTerms,
    marketingConsent,
    linkUserId: mode === 'link' ? req.user.id : null,
  });

  setGoogleCookie(res, GOOGLE_OAUTH_STATE_COOKIE, stateToken, 10 * 60 * 1000);

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');

  return res.redirect(authUrl.toString());
});

router.get('/google/callback', optionalAuth, async (req, res) => {
  const stateCookie = req.cookies?.[GOOGLE_OAUTH_STATE_COOKIE];
  clearGoogleCookie(res, GOOGLE_OAUTH_STATE_COOKIE);
  const stateObj = verifyOAuthState(stateCookie);

  const fallbackTarget = stateObj?.mode === 'link' ? '/dashboard?tab=account' : '/login';
  const redirectWithError = (errCode, target = fallbackTarget) =>
    res.redirect(appendQueryParam(target, 'google_error', errCode));

  if (req.query?.error) {
    const code = req.query.error === 'access_denied' ? 'cancelled' : 'failed';
    return redirectWithError(code);
  }

  if (!stateObj || !req.query?.code || String(req.query?.state || '') !== stateObj.state) {
    return redirectWithError('invalid_state');
  }

  const cfg = getGoogleOAuthConfig(req);
  if (!cfg.oauthFlowEnabled) {
    return redirectWithError('not_configured');
  }

  try {
    const tokenParams = new URLSearchParams({
      code: String(req.query.code),
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: stateObj.codeVerifier,
    });

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString(),
      signal: AbortSignal.timeout(10000),
    });

    if (!tokenResp.ok) {
      return redirectWithError('failed');
    }

    const tokenData = await tokenResp.json();
    const gUser = await verifyGoogleCredential(tokenData?.id_token, { expectedNonce: stateObj.nonce });
    if (!gUser) {
      return redirectWithError('failed');
    }

    if (stateObj.mode === 'link') {
      if (!req.user?.id || req.user.id !== stateObj.linkUserId) {
        return redirectWithError('session_expired', '/login');
      }
      const linkRes = resolveOrCreateGoogleUser({
        req,
        gUser,
        linkUserId: stateObj.linkUserId,
      });
      if (!linkRes.ok) {
        const errCode = linkRes.status === 409 ? 'already_linked' : 'failed';
        return redirectWithError(errCode, '/dashboard?tab=account');
      }
      const target = sanitizeReturnTo(stateObj.returnTo, '/dashboard?tab=account');
      return res.redirect(appendQueryParam(target, 'google_linked', '1'));
    }

    const result = resolveOrCreateGoogleUser({
      req,
      gUser,
      acceptedTerms: stateObj.acceptedTerms === true,
      marketingConsent: stateObj.marketingConsent === true,
    });

    if (!result.ok) {
      if (result.code === 'TERMS_REQUIRED') {
        const pendingToken = signGooglePendingToken({
          ...gUser,
          name: result.profile.name,
          avatar_url: result.profile.avatar_url,
        });
        setGoogleCookie(res, GOOGLE_PENDING_COOKIE, pendingToken, 15 * 60 * 1000);
        const returnTo = sanitizeReturnTo(stateObj.returnTo, '/dashboard');
        return res.redirect(`/register?google_complete=1&returnTo=${encodeURIComponent(returnTo)}`);
      }
      return redirectWithError(result.errorCode || 'failed', '/login');
    }

    clearGoogleCookie(res, GOOGLE_PENDING_COOKIE);
    const token = signToken(result.user);
    setAuthCookie(res, token);
    const target = sanitizeReturnTo(stateObj.returnTo, '/dashboard');
    return res.redirect(appendQueryParam(target, 'google_auth', result.isNewUser ? 'welcome' : 'ok'));
  } catch {
    return redirectWithError('failed');
  }
});

router.get('/google/pending', (req, res) => {
  const pending = verifyGooglePendingToken(req.cookies?.[GOOGLE_PENDING_COOKIE]);
  if (!pending) {
    return res.json({ profile: null });
  }
  return res.json({
    profile: {
      name: pending.name,
      email: pending.email,
      avatar_url: isSafeOAuthAvatarUrl(pending.avatar_url) ? pending.avatar_url : '',
    },
  });
});

router.post('/google/complete', (req, res) => {
  try {
    const pending = verifyGooglePendingToken(req.cookies?.[GOOGLE_PENDING_COOKIE]);
    if (!pending) {
      return res.status(400).json({
        error: 'Your Google sign-up session expired. Please continue with Google again.',
      });
    }
    if (req.body?.accepted_terms !== true) {
      return res.status(400).json({
        error: 'You must confirm you are 18+ and accept the Terms of Service & Privacy Policy (RODO) to create an account.',
        code: 'TERMS_REQUIRED',
      });
    }

    const result = resolveOrCreateGoogleUser({
      req,
      gUser: pending,
      acceptedTerms: true,
      marketingConsent: req.body?.marketing_consent === true,
      displayNameOverride: req.body?.name,
      homeCity: req.body?.home_city,
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error, code: result.code });
    }

    clearGoogleCookie(res, GOOGLE_PENDING_COOKIE);
    const token = signToken(result.user);
    setAuthCookie(res, token);
    return res.json({
      user: sanitizeUser(result.user),
      token: IS_PROD ? undefined : token,
      isNewUser: result.isNewUser,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/google/cancel-pending', (_req, res) => {
  clearGoogleCookie(res, GOOGLE_PENDING_COOKIE);
  res.json({ ok: true });
});

router.post('/google/link', requireAuth, async (req, res) => {
  try {
    const resolved = await resolveGoogleProfileFromBody(req);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error });
    }
    const result = resolveOrCreateGoogleUser({
      req,
      gUser: resolved.gUser,
      linkUserId: req.user.id,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ user: sanitizeUser(result.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/google/link', requireAuth, (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!row) return res.status(404).json({ error: 'User not found.' });
    if (!row.google_id) {
      return res.json({ user: sanitizeUser(row) });
    }
    if (!row.password_hash) {
      return res.status(400).json({
        error: 'Set an account password before disconnecting Google so you do not get locked out.',
      });
    }
    db.prepare('UPDATE users SET google_id = NULL WHERE id = ?').run(req.user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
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
    db.prepare(
      'UPDATE users SET password_hash = ?, token_version = token_version + 1, admin_token_version = COALESCE(admin_token_version, 0) + 1 WHERE id = ?'
    ).run(nextHash, req.user.id);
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
    const smsCooldown = getOtpCooldownSeconds('verify_otp_sms', `${req.user.id}:${normalizedPhone}`, 60_000);
    if (smsCooldown > 0) {
      return res.status(429).json({ error: `Please wait ${smsCooldown}s before requesting another SMS code.` });
    }
    // Anti SMS-pumping cap per user per hour
    const recentSmsKey = `sms_send_cap:${req.user.id}`;
    if (getLockRemainingMs(recentSmsKey) > 0) {
      return res.status(429).json({ error: 'Too many SMS codes requested. Please try again later.' });
    }
    recordAuthFailure(recentSmsKey, 5, 60 * 60 * 1000);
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
    db.prepare(
      'UPDATE users SET phone = ?, phone_verified = 1, verified = CASE WHEN email_verified = 1 THEN 1 ELSE 0 END WHERE id = ?'
    ).run(normalizedPhone, req.user.id);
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
  db.prepare(
    'UPDATE users SET email_verified = 1, verified = CASE WHEN phone_verified = 1 THEN 1 ELSE 0 END WHERE id = ?'
  ).run(req.user.id);
  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  res.json({ user: updated });
});

router.post('/forgot-password', (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }
  const smtpReady = isSmtpConfigured();
  if (!smtpReady && !ALLOW_DEMO_AUTH) {
    return res.status(503).json({ error: 'Password reset email delivery (SMTP) is not yet configured.' });
  }
  const resetCooldown = getOtpCooldownSeconds('reset_password', cleanEmail, 60_000);
  if (resetCooldown > 0) {
    return res.json({
      ok: true,
      delivered: smtpReady,
      message: 'If an account exists for this email, a verification code has been issued.',
    });
  }
  const user = db.prepare("SELECT id, role FROM users WHERE email = ? AND status = 'active'").get(cleanEmail);
  let devCode;
  if (user && user.role !== 'admin') {
    const code = issueAuthCode('reset_password', cleanEmail);
    if (smtpReady) {
      // Send asynchronously to avoid response-time account enumeration
      sendTransactionalEmail({
        to: cleanEmail,
        subject: 'Nomady Warsaw — Password Reset Code / Reset hasła',
        text: `Your Nomady Warsaw password reset code is: ${code}\nIt expires in 10 minutes.\n\nTwój kod resetowania hasła Nomady Warszawa: ${code}\nKod wygasa za 10 minut.`,
      }).catch(() => {});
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
  const userCheck = db.prepare('SELECT id, status, role FROM users WHERE email = ?').get(cleanEmail);
  if (!userCheck || userCheck.status !== 'active' || userCheck.role === 'admin') {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }
  const nextHash = hashPassword(newPassword);
  db.prepare(
    'UPDATE users SET password_hash = ?, token_version = token_version + 1, admin_token_version = COALESCE(admin_token_version, 0) + 1 WHERE email = ?'
  ).run(nextHash, cleanEmail);
  const escapedEmail = cleanEmail.replace(/[\\%_]/g, '\\$&');
  db.prepare("DELETE FROM auth_failures WHERE key LIKE ? ESCAPE '\\'").run(`login:${escapedEmail}|%`);
  db.prepare('DELETE FROM auth_failures WHERE key = ?').run(`login_email:${cleanEmail}`);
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
