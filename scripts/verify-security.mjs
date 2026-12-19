import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '../data/nomady.db');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
let passed = 0;

function ok(cond, msg) {
  if (!cond) throw new Error(`SECURITY CHECK FAILED: ${msg}`);
  passed += 1;
}

async function req(path, { headers, ...rest } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...(headers || {}) },
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, data, headers: res.headers };
}

const b64url = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

async function run() {
  console.log('1. Security headers & information leakage...');
  const h = await fetch(`${BASE}/api/health`);
  ok(Boolean(h.headers.get('content-security-policy')), 'CSP header missing');
  ok(/frame-ancestors 'none'/.test(h.headers.get('content-security-policy')), 'CSP frame-ancestors none missing');
  ok(/form-action 'self'/.test(h.headers.get('content-security-policy')), 'CSP form-action missing');
  ok(h.headers.get('x-content-type-options') === 'nosniff', 'nosniff missing');
  ok(!h.headers.get('x-powered-by'), 'X-Powered-By must be hidden');
  ok(Boolean(h.headers.get('permissions-policy')), 'Permissions-Policy missing');
  ok(Boolean(h.headers.get('cross-origin-opener-policy')), 'COOP missing');
  ok(Boolean(h.headers.get('cross-origin-resource-policy')), 'CORP missing');
  ok(/no-store/.test(h.headers.get('cache-control') || ''), 'API responses must be Cache-Control: no-store');

  const nf = await req('/api/does-not-exist');
  ok(nf.status === 404 && typeof nf.data === 'object', 'Unknown /api route must return JSON 404');

  console.log('2. Input handling (malformed JSON, oversized body, SQLi probes)...');
  const badJson = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email": "x@y.z", ',
  });
  ok(badJson.status === 400, `Malformed JSON should be 400, got ${badJson.status}`);
  const huge = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(400_000) }),
  });
  ok(huge.status === 413, `Oversized body should be 413, got ${huge.status}`);
  const sqli = await req(`/api/listings?q=${encodeURIComponent("' OR 1=1; DROP TABLE users;--")}&district=${encodeURIComponent("x' OR '1'='1")}`);
  ok(sqli.status === 200 && Array.isArray(sqli.data.listings) && sqli.data.listings.length === 0, 'SQLi probe must not alter query logic');
  const usersStill = await req('/api/users/2');
  ok(usersStill.status === 200, 'users table must still exist after SQLi probe');

  console.log('3. Path traversal & static file protection...');
  for (const p of ['/uploads/..%2f..%2fnomady.db', '/media/..%2f..%2f..%2f.env', '/uploads/%2e%2e/%2e%2e/server/index.mjs', '/.env', '/server/index.mjs', '/data/nomady.db']) {
    const r = await fetch(`${BASE}${p}`);
    const body = await r.text();
    ok(!body.includes('SQLite format') && !body.includes('JWT_SECRET') && !body.includes("import express"), `Traversal leak via ${p}`);
  }

  console.log('4. Password policy & brute-force protections...');
  const email = `sec-${Date.now()}@example.com`;
  for (const weak of ['aaaaaaaa', '12345678', 'short1', 'x'.repeat(200) + '1']) {
    const r = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Weak Pw', email: `w${Date.now()}@example.com`, password: weak, accepted_terms: true }),
    });
    ok(r.status === 400, `Weak password "${weak.slice(0, 12)}" must be rejected`);
  }
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Security Tester', email, password: 'StrongPass123!', accepted_terms: true }),
  });
  ok(reg.status === 201 && reg.data.token, 'registration for tests failed');
  const auth = { Authorization: `Bearer ${reg.data.token}` };

  const bruteEmail = `brute-${Date.now()}@example.com`;
  let locked = false;
  for (let i = 0; i < 12; i += 1) {
    const r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: bruteEmail, password: `Wrong${i}pass1` }) });
    if (r.status === 429) {
      locked = true;
      break;
    }
    ok(r.status === 401, `bad login should be 401, got ${r.status}`);
  }
  ok(locked, 'Repeated failed logins must trigger account lockout (429)');
  const lockedReal = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: bruteEmail, password: 'StrongPass123!' }) });
  ok(lockedReal.status === 429, 'Locked key must stay locked');

  console.log('5. JWT forgery & session handling...');
  const noneToken = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ uid: 1, role: 'admin', tv: 0 })}.`;
  const forgedWrong = jwtSign({ uid: 1, role: 'admin', tv: 0 }, 'attacker-secret-attacker-secret-0000');
  for (const t of [noneToken, forgedWrong, 'garbage', `${noneToken}x`]) {
    const r = await req('/api/admin/overview', { headers: { Authorization: `Bearer ${t}` } });
    ok(r.status === 401, 'Forged/none-alg JWT must be rejected with 401');
  }
  const asUser = await req('/api/admin/overview', { headers: auth });
  ok(asUser.status === 401 || asUser.status === 403, `Normal user must get 401/403 on admin API, got ${asUser.status}`);
  const anon = await req('/api/admin/users');
  ok(anon.status === 401, 'Anonymous must get 401 on admin API');

  const me = await req('/api/auth/me', { headers: auth });
  ok(me.status === 200 && me.data.user, 'auth/me failed');
  for (const secret of ['password_hash', 'google_id', 'token_version']) {
    ok(!(secret in me.data.user), `auth/me must not expose ${secret}`);
  }

  const logoutTok = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'StrongPass123!' }) });
  ok(logoutTok.status === 200, 'login for logout test failed');
  const lAuth = { Authorization: `Bearer ${logoutTok.data.token}` };
  ok((await req('/api/dashboard', { headers: lAuth })).status === 200, 'session should be valid before logout');
  await req('/api/auth/logout', { method: 'POST', headers: lAuth });
  ok((await req('/api/dashboard', { headers: lAuth })).status === 401, 'Token must be revoked server-side after logout');
  ok((await req('/api/dashboard', { headers: auth })).status === 401, 'All sessions are revoked on logout');
  const relog = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'StrongPass123!' }) });
  ok(relog.status === 200, 're-login after logout failed');
  const tAuth = { Authorization: `Bearer ${relog.data.token}` };

  console.log('6. CSRF origin guard...');
  const csrf = await fetch(`${BASE}/api/dashboard/consents`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Cookie: `nomady_token=${relog.data.token}` },
    body: JSON.stringify({ marketing_consent: true }),
  });
  ok(csrf.status === 403, `Cross-origin state-changing request must be 403, got ${csrf.status}`);

  console.log('7. Authorization (IDOR) checks...');
  ok((await req('/api/messages/conversations/1', { headers: tAuth })).status === 404, 'Must not read another user\'s conversation');
  ok((await req('/api/messages/conversations/1', { method: 'POST', headers: tAuth, body: JSON.stringify({ body: 'hello there' }) })).status === 404, 'Must not post into another user\'s conversation');
  const patchOthersOrder = await req('/api/orders/1/status', { method: 'PATCH', headers: tAuth, body: JSON.stringify({ status: 'cancelled' }) });
  ok(patchOthersOrder.status === 403, 'Must not modify someone else\'s order');
  const patchOthersListing = await req('/api/listings/1', { method: 'PATCH', headers: tAuth, body: JSON.stringify({ price_pln: 1 }) });
  ok(patchOthersListing.status === 403, 'Must not edit someone else\'s listing');
  const delOthersListing = await req('/api/listings/1', { method: 'DELETE', headers: tAuth });
  ok(delOthersListing.status === 403, 'Must not delete someone else\'s listing');
  const patchOthersEvent = await req('/api/events/1', { method: 'PATCH', headers: tAuth, body: JSON.stringify({ capacity: 5 }) });
  ok(patchOthersEvent.status === 403, 'Must not edit someone else\'s event');
  const roleEsc = await req('/api/dashboard/profile', { method: 'PATCH', headers: tAuth, body: JSON.stringify({ name: 'Security Tester', role: 'admin', verified: 1 }) });
  ok(roleEsc.status === 200, 'profile patch failed');
  const meAfter = await req('/api/auth/me', { headers: tAuth });
  ok(meAfter.data.user.role === 'user', 'Mass-assignment of role must be ignored');
  ok(!meAfter.data.user.verified, 'Mass-assignment of verified must be ignored');
  const voteGhost = await req('/api/votes', { method: 'POST', headers: tAuth, body: JSON.stringify({ target_type: 'review', target_id: 99999999 }) });
  ok(voteGhost.status === 404, 'Votes on nonexistent targets must be rejected');
  const uploadAnon = await fetch(`${BASE}/api/upload`, { method: 'POST' });
  ok(uploadAnon.status === 401, 'Upload must require authentication');

  console.log('8. Privacy: location & profile exposure...');
  const priv = await req('/api/users/' + me.data.user.id);
  ok(priv.status === 200 && priv.data.user.current_district === 'Warsaw' && priv.data.user.location_status === '', 'Non-shared users must not expose district/status');
  ok(!('email' in priv.data.user) && !('phone' in priv.data.user) && !('password_hash' in priv.data.user), 'Public profile must not expose email/phone/hash');
  const locOn = await req('/api/dashboard/location', {
    method: 'PATCH',
    headers: tAuth,
    body: JSON.stringify({ location_shared: true, current_district: 'Wola', location_status: 'Open for coffee', current_lat: 52.123456, current_lng: 21.123456 }),
  });
  ok(locOn.status === 200, 'location share failed');
  const mapData = await req('/api/map');
  const pin = mapData.data.nomads.find((n) => n.id === me.data.user.id);
  ok(pin && Math.abs(pin.current_lat - 52.123456) > 0.01, 'Client-supplied exact coordinates must be ignored for live pins');
  const mapUserKeys = Object.keys(mapData.data.nomads[0] || {});
  ok(!mapUserKeys.includes('email') && !mapUserKeys.includes('phone') && !mapUserKeys.includes('password_hash'), '/api/map must not expose email/phone/hash');

  const unverifiedCreate = await req('/api/listings', {
    method: 'POST',
    headers: tAuth,
    body: JSON.stringify({ title_en: 'Unverified Gate Test', description_en: 'Should require OTP verification.', mode: 'buy', price_pln: 100 }),
  });
  ok(unverifiedCreate.status === 403 && unverifiedCreate.data.code === 'VERIFICATION_REQUIRED', 'Unverified user must be blocked from posting listings');

  const unverifiedOrder = await req('/api/orders', {
    method: 'POST',
    headers: tAuth,
    body: JSON.stringify({ items: [{ listing_id: 1, order_type: 'buy' }] }),
  });
  ok(unverifiedOrder.status === 403 && unverifiedOrder.data.code === 'VERIFICATION_REQUIRED', 'Unverified user must be blocked from placing orders');

  const secOtp = await req('/api/auth/send-otp', { method: 'POST', headers: tAuth });
  ok(secOtp.status === 200 && secOtp.data.devCode, 'Security test Email OTP send failed');
  const secVer = await req('/api/auth/verify-otp', { method: 'POST', headers: tAuth, body: JSON.stringify({ code: secOtp.data.devCode }) });
  ok(secVer.status === 200 && secVer.data.user.email_verified && !secVer.data.user.verified, 'Email OTP alone must not flip full verified=true');

  const secPhone = `+4853${String(Date.now()).slice(-7)}`;
  const secSms = await req('/api/auth/send-otp', { method: 'POST', headers: tAuth, body: JSON.stringify({ channel: 'sms', phone: secPhone }) });
  ok(secSms.status === 200 && secSms.data.devCode, 'Security test SMS OTP send failed');
  const secSmsVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers: tAuth,
    body: JSON.stringify({ channel: 'sms', phone: secSms.data.phone, code: secSms.data.devCode }),
  });
  ok(secSmsVer.status === 200 && secSmsVer.data.user.verified, 'Email + SMS OTP verify failed');

  const newListing = await req('/api/listings', {
    method: 'POST',
    headers: tAuth,
    body: JSON.stringify({
      title_en: 'Privacy Snap Desk',
      description_en: 'Wooden desk near Wola.',
      mode: 'buy',
      price_pln: 100,
      district: 'Wola',
      lat: 52.2371234,
      lng: 20.9811234,
      images: ['/media/products/prod_01.jpg', '/media/products/prod_02.jpg', '/media/products/prod_03.jpg'],
    }),
  });
  ok(newListing.status === 201, 'listing create failed');
  const snappedLat = newListing.data.listing.lat;
  ok(Math.abs(snappedLat / 0.004 - Math.round(snappedLat / 0.004)) < 1e-6 && Math.abs(snappedLat - 52.2371234) > 0.00001, 'Listing coordinates must be snapped (~450 m) to protect exact address');
  const delOwn = await req(`/api/listings/${newListing.data.listing.id}`, { method: 'DELETE', headers: tAuth });
  ok(delOwn.status === 200, 'cleanup listing failed');

  console.log('9. Stored XSS payload handling (stored raw, rendered escaped by React/escapeHtml)...');
  const xssProfile = await req('/api/dashboard/profile', {
    method: 'PATCH',
    headers: tAuth,
    body: JSON.stringify({ name: 'Security Tester', bio: '<img src=x onerror=alert(1)>', avatar_url: 'javascript:alert(1)' }),
  });
  ok(xssProfile.status === 400, 'javascript: avatar URL must be rejected');

  console.log('10. Cleanup...');
  const del = await req('/api/dashboard/account', { method: 'DELETE', headers: tAuth, body: JSON.stringify({ password: 'StrongPass123!' }) });
  ok(del.status === 200, 'cleanup account deletion failed');

  console.log(`ALL ${passed} SECURITY CHECKS PASSED!`);
}

function jwtSign(payload, secret) {
  const head = b64url({ alg: 'HS256', typ: 'JWT' });
  const body = b64url({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 });
  const sig = crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

run()
  .finally(() => {
    try {
      const db = new DatabaseSync(DB_PATH);
      db.prepare("DELETE FROM auth_codes WHERE target_key IN (SELECT CAST(id AS TEXT) FROM users WHERE email LIKE 'sec-%@example.com') OR target_key LIKE 'sec-%@example.com'").run();
      db.prepare("DELETE FROM users WHERE email LIKE 'sec-%@example.com'").run();
      db.prepare("DELETE FROM auth_failures WHERE key LIKE 'login:brute-%@example.com%' OR key LIKE 'login_email:brute-%@example.com%'").run();
    } catch {
      // ignore cleanup error
    }
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
