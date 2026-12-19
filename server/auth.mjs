import { ALLOW_DEMO_AUTH, JWT_SECRET, IS_PROD } from './env.mjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { db } from './db.mjs';

export const COOKIE_NAME = 'nomady_token';
export const ADMIN_COOKIE_NAME = 'nomady_admin_token';
const JWT_ALGORITHM = 'HS256';

// Pre-computed dummy hash so login timing is identical for unknown emails (prevents account enumeration)
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = `${DUMMY_SALT}:${crypto.scryptSync('nomady-dummy-password', DUMMY_SALT, 64).toString('hex')}`;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function validatePasswordStrength(password) {
  const pw = String(password ?? '');
  if (pw.length < PASSWORD_MIN || pw.length > PASSWORD_MAX) {
    return { ok: false, error: `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters long.` };
  }
  if (!/[A-Za-z\u00C0-\u024F]/.test(pw) || !/\d/.test(pw)) {
    return { ok: false, error: 'Password must contain at least one letter and one number.' };
  }
  const lowered = pw.toLowerCase();
  if (['password1', 'password123', 'qwerty123', '12345678a', 'nomady123', 'warszawa1'].includes(lowered)) {
    return { ok: false, error: 'This password is too common. Please choose a stronger one.' };
  }
  return { ok: true };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  const target = stored && String(stored).includes(':') ? String(stored) : DUMMY_HASH;
  const [salt, keyHex] = target.split(':');
  const derived = crypto.scryptSync(String(password ?? '').slice(0, PASSWORD_MAX * 4), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  const match = crypto.timingSafeEqual(derived, keyBuf);
  return target === DUMMY_HASH ? false : match;
}

export function signToken(user) {
  return jwt.sign({ uid: user.id, role: user.role, tv: Number(user.token_version || 0) }, JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '7d',
  });
}

const COOKIE_SECURE = IS_PROD && process.env.INSECURE_COOKIES !== '1';

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/', httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE });
}

export function signAdminToken(user) {
  return jwt.sign(
    { uid: user.id, role: 'admin', scope: 'admin', atv: Number(user.admin_token_version || 0) },
    JWT_SECRET,
    { algorithm: JWT_ALGORITHM, expiresIn: '12h' }
  );
}

export function setAdminAuthCookie(res, token) {
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: 12 * 60 * 60 * 1000,
    path: '/api/admin',
  });
}

export function clearAdminAuthCookie(res) {
  res.clearCookie(ADMIN_COOKIE_NAME, { path: '/api/admin', httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE });
}

export function extractAdminToken(req) {
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function sanitizeUser(u) {
  if (!u) return null;
  // eslint-disable-next-line no-unused-vars
  const { password_hash, google_id, token_version, stripe_account_id, ...safe } = u;
  return {
    ...safe,
    has_password: Boolean(password_hash),
    has_google: Boolean(google_id),
    verified: Boolean(safe.verified),
    email_verified: Boolean(safe.email_verified),
    phone_verified: Boolean(safe.phone_verified),
    has_stripe_account: Boolean(stripe_account_id),
    stripe_onboarding_complete: Boolean(safe.stripe_onboarding_complete),
    stripe_charges_enabled: Boolean(safe.stripe_charges_enabled),
    stripe_payouts_enabled: Boolean(safe.stripe_payouts_enabled),
    payout_iban_last4: safe.payout_iban_last4 || '',
  };
}

export function extractToken(req) {
  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function optionalAuth(req, _res, next) {
  req.user = null;
  const token = extractToken(req);
  if (!token || token.length > 2048) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    const user = db.prepare('SELECT * FROM users WHERE id = ? AND status = ?').get(payload.uid, 'active');
    if (user && Number(user.token_version || 0) === Number(payload.tv ?? 0)) {
      req.user = sanitizeUser(user);
    }
  } catch {
    // invalid or expired token
  }
  next();
}

export function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    next();
  });
}

export function requireVerified(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user?.verified && req.user?.role !== 'admin') {
      return res.status(403).json({
        error: 'Please verify your account via email or SMS code before listing, selling, buying, or renting items.',
        code: 'VERIFICATION_REQUIRED',
      });
    }
    next();
  });
}

export function optionalAdminAuth(req, _res, next) {
  req.admin = null;
  const token = extractAdminToken(req);
  if (!token || token.length > 2048) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    if (payload.scope !== 'admin') return next();
    const user = db
      .prepare('SELECT * FROM users WHERE id = ? AND role = ? AND status = ?')
      .get(payload.uid, 'admin', 'active');
    if (user && Number(user.admin_token_version || 0) === Number(payload.atv ?? 0)) {
      req.admin = sanitizeUser(user);
      req.user = req.admin;
    }
  } catch {
    // invalid or expired admin token
  }
  next();
}

export function requireAdminSession(req, res, next) {
  optionalAdminAuth(req, res, () => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    next();
  });
}

export function requireAdmin(req, res, next) {
  optionalAdminAuth(req, res, () => {
    if (req.admin) return next();
    requireAuth(req, res, () => {
      if (req.user?.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
      }
      next();
    });
  });
}

export const GOOGLE_OAUTH_STATE_COOKIE = 'nomady_g_state';
export const GOOGLE_PENDING_COOKIE = 'nomady_g_pending';

export function setGoogleCookie(res, name, value, maxAgeMs) {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: maxAgeMs,
    path: '/api/auth/google',
  });
}

export function clearGoogleCookie(res, name) {
  res.clearCookie(name, {
    path: '/api/auth/google',
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
  });
}

export function signOAuthState(payload) {
  return jwt.sign({ ...payload, scope: 'google_oauth_state' }, JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '10m',
  });
}

export function verifyOAuthState(token) {
  if (!token || String(token).length > 2048) return null;
  try {
    const payload = jwt.verify(String(token), JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    if (payload?.scope !== 'google_oauth_state') return null;
    return payload;
  } catch {
    return null;
  }
}

export function signGooglePendingToken(profile) {
  return jwt.sign(
    {
      google_id: String(profile.google_id),
      email: String(profile.email).toLowerCase(),
      name: String(profile.name || ''),
      avatar_url: String(profile.avatar_url || ''),
      scope: 'google_pending_signup',
    },
    JWT_SECRET,
    { algorithm: JWT_ALGORITHM, expiresIn: '15m' }
  );
}

export function verifyGooglePendingToken(token) {
  if (!token || String(token).length > 2048) return null;
  try {
    const payload = jwt.verify(String(token), JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    if (payload?.scope !== 'google_pending_signup' || !payload?.google_id || !payload?.email) return null;
    return {
      google_id: String(payload.google_id),
      email: String(payload.email).toLowerCase(),
      name: String(payload.name || ''),
      avatar_url: String(payload.avatar_url || ''),
      email_verified: true,
    };
  } catch {
    return null;
  }
}

export function getGoogleOAuthConfig(req) {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const explicitRedirect = String(process.env.GOOGLE_REDIRECT_URI || '').trim();
  let baseUrl = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (req) {
    const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
    if (host && (!IS_PROD || !baseUrl)) {
      baseUrl = `${proto}://${host}`;
    }
  }
  if (!baseUrl) baseUrl = 'http://localhost:3000';
  const redirectUri = explicitRedirect || `${baseUrl}/api/auth/google/callback`;
  return {
    clientId,
    clientSecret,
    redirectUri,
    oauthFlowEnabled: Boolean(clientId && clientSecret),
    gsiEnabled: Boolean(clientId),
    demoMode: ALLOW_DEMO_AUTH && !clientId,
  };
}

let cachedGoogleJwks = null;
let cachedGoogleJwksExpiresAt = 0;

async function fetchGoogleJwks(forceRefresh = false) {
  if (!forceRefresh && cachedGoogleJwks && Date.now() < cachedGoogleJwksExpiresAt) {
    return cachedGoogleJwks;
  }
  const resp = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error('Failed to fetch Google JWKS');
  const body = await resp.json();
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  if (!keys.length) throw new Error('Empty Google JWKS');
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) * 1000 : 3600 * 1000;
  cachedGoogleJwks = keys;
  cachedGoogleJwksExpiresAt = Date.now() + ttlMs;
  return keys;
}

function timingSafeNonceEqual(actual, expected) {
  if (!expected) return true;
  if (!actual || typeof actual !== 'string') return false;
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mapGooglePayload(data) {
  const emailVerified = data?.email_verified === 'true' || data?.email_verified === true;
  if (!emailVerified || !data?.email || !data?.sub) return null;
  return {
    google_id: String(data.sub),
    email: String(data.email).toLowerCase(),
    name: data.name || String(data.email).split('@')[0],
    avatar_url: data.picture || '',
    email_verified: true,
  };
}

export async function verifyGoogleCredential(idToken, { expectedNonce } = {}) {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!clientId || !idToken || String(idToken).length > 4096) return null;

  let jwkUsed = false;
  try {
    const decoded = jwt.decode(String(idToken), { complete: true });
    const kid = decoded?.header?.kid;
    const alg = decoded?.header?.alg;
    if (kid && alg === 'RS256') {
      let keys = await fetchGoogleJwks(false);
      let jwk = keys.find((k) => k.kid === kid);
      if (!jwk) {
        keys = await fetchGoogleJwks(true);
        jwk = keys.find((k) => k.kid === kid);
      }
      if (jwk) {
        jwkUsed = true;
        const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
        const payload = jwt.verify(String(idToken), publicKey, {
          algorithms: ['RS256'],
          audience: clientId,
          issuer: ['accounts.google.com', 'https://accounts.google.com'],
        });
        if (!timingSafeNonceEqual(payload?.nonce, expectedNonce)) return null;
        return mapGooglePayload(payload);
      }
    }
  } catch {
    if (jwkUsed) return null;
  }

  try {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return null;
    const data = await resp.json();
    const issOk = data.iss === 'accounts.google.com' || data.iss === 'https://accounts.google.com';
    const notExpired = Number(data.exp) * 1000 > Date.now();
    if (data.aud !== clientId || !issOk || !notExpired) {
      return null;
    }
    if (!timingSafeNonceEqual(data.nonce, expectedNonce)) return null;
    return mapGooglePayload(data);
  } catch {
    return null;
  }
}

// ---- Per-account brute-force lockout (persisted, survives restarts) ----
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 8;
const LOCK_MS = 15 * 60 * 1000;

export function getLockRemainingMs(key) {
  const row = db.prepare('SELECT locked_until FROM auth_failures WHERE key = ?').get(key);
  if (!row) return 0;
  return Math.max(0, Number(row.locked_until) - Date.now());
}

export function recordAuthFailure(key) {
  const now = Date.now();
  const row = db.prepare('SELECT * FROM auth_failures WHERE key = ?').get(key);
  if (!row || now - Number(row.first_fail_at) > LOCK_WINDOW_MS) {
    db.prepare(`
      INSERT INTO auth_failures (key, fail_count, first_fail_at, locked_until) VALUES (?, 1, ?, 0)
      ON CONFLICT(key) DO UPDATE SET fail_count = 1, first_fail_at = excluded.first_fail_at, locked_until = 0
    `).run(key, now);
    return;
  }
  const next = Number(row.fail_count) + 1;
  const lockedUntil = next >= MAX_FAILS ? now + LOCK_MS : 0;
  db.prepare('UPDATE auth_failures SET fail_count = ?, locked_until = ? WHERE key = ?').run(next, lockedUntil, key);
}

export function clearAuthFailures(key) {
  db.prepare('DELETE FROM auth_failures WHERE key = ?').run(key);
}
