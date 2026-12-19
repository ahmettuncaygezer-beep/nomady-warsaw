import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BASE = 'http://localhost:3000';

async function req(path, opts = {}) {
  const { headers: optHeaders, ...rest } = opts;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...(optHeaders || {}) },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, data: json, headers: res.headers };
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  console.log('1. Health, Security Headers & Site Settings...');
  const healthRaw = await fetch(`${BASE}/api/health`);
  const h = { status: healthRaw.status, data: await healthRaw.json() };
  assert(h.status === 200 && h.data.ok && h.data.primaryLang === 'en' && h.data.secondaryLang === 'pl', 'Health check failed');
  assert(healthRaw.headers.get('x-content-type-options') === 'nosniff', 'Missing X-Content-Type-Options header');
  assert(Boolean(healthRaw.headers.get('content-security-policy')), 'Missing Content-Security-Policy header');
  assert(Boolean(healthRaw.headers.get('x-frame-options')), 'Missing X-Frame-Options header');

  for (const legalPath of ['/terms', '/privacy', '/cookies', '/refunds', '/dsa', '/accessibility']) {
    const lr = await fetch(`${BASE}${legalPath}`);
    assert(lr.status === 200, `Legal route ${legalPath} returned ${lr.status}`);
  }

  const robotsResp = await fetch(`${BASE}/robots.txt`);
  const robotsTxt = await robotsResp.text();
  assert(robotsResp.status === 200 && robotsTxt.includes('Disallow: /admin'), 'robots.txt must disallow /admin');

  const guestMe = await req('/api/auth/me');
  assert(guestMe.status === 200 && guestMe.data.user === null, 'Logged-out /api/auth/me must return 200 { user: null }');

  const s = await req('/api/site-settings');
  assert(
    s.status === 200 &&
      s.data.districts.length >= 18 &&
      s.data.hubs.length === 6 &&
      Boolean(s.data.settings?.legal_name) &&
      Boolean(s.data.settings?.dsa_email),
    '18+ Warsaw districts (incl. Powiśle neighborhood), 6 hubs & KSH/DSA corporate imprint required'
  );

  console.log('2. Media checks (4 scene plates WebP/JPG & OG poster)...');
  for (const file of [
    '/media/scenes/ch1_a.webp',
    '/media/scenes/ch1_b.webp',
    '/media/scenes/ch2_a.webp',
    '/media/scenes/ch3_a.webp',
    '/media/scenes/ch4_a.webp',
    '/media/products/prod_11.webp',
    '/media/products/prod_16.webp',
    '/media/videos/ch1-poster.jpg',
  ]) {
    const r = await fetch(`${BASE}${file}`);
    assert(r.status === 200, `Missing static asset ${file}`);
  }

  console.log('3. Register, Username Safety, RODO Consent, Password Policy, OTP, Token Revocation & Google Security...');
  const badNameReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'SexyDaddy69', email: `badname-${Date.now()}@thenomady.com`, password: 'Password123!', accepted_terms: true }),
  });
  assert(badNameReg.status === 400, 'Explicit/perverted username must be rejected (400)');

  const profNameReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'SapikAdam', email: `badname2-${Date.now()}@thenomady.com`, password: 'Password123!', accepted_terms: true }),
  });
  assert(profNameReg.status === 400, 'Profane TR username must be rejected (400)');

  const noTerms = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'No Terms', email: `noterms-${Date.now()}@thenomady.com`, password: 'Password123!' }),
  });
  assert(noTerms.status === 400, 'Registration without accepted_terms must be rejected (400)');

  const shortPw = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Short Pw', email: `short-${Date.now()}@thenomady.com`, password: '123456', accepted_terms: true }),
  });
  assert(shortPw.status === 400, 'Password under 8 chars must be rejected (400)');

  const uniqEmail = `tester-${Date.now()}@thenomady.com`;
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test Nomad', email: uniqEmail, password: 'Password123!', accepted_terms: true }),
  });
  assert(reg.status === 201 && reg.data.token, 'User registration failed');
  let userAuth = { Authorization: `Bearer ${reg.data.token}` };
  const oldUserAuth = { Authorization: `Bearer ${reg.data.token}` };

  // Unverified user must be blocked from creating listings or orders
  const unvList = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ title_en: 'Blocked Unverified', description_en: 'Should be rejected.', mode: 'buy', price_pln: 50 }),
  });
  assert(unvList.status === 403 && unvList.data.code === 'VERIFICATION_REQUIRED', 'Unverified user must get 403 VERIFICATION_REQUIRED on POST /api/listings');

  const unvOrder = await req('/api/orders', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ items: [{ listing_id: 1, order_type: 'buy' }] }),
  });
  assert(unvOrder.status === 403 && unvOrder.data.code === 'VERIFICATION_REQUIRED', 'Unverified user must get 403 VERIFICATION_REQUIRED on POST /api/orders');

  // Email OTP send & verify — MUST stay verified=false until Phone SMS is ALSO verified (A2 strict compliance)
  const otpSend = await req('/api/auth/send-otp', { method: 'POST', headers: userAuth });
  assert(otpSend.status === 200 && otpSend.data.devCode, 'OTP send failed');
  const otpVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ code: otpSend.data.devCode }),
  });
  assert(
    otpVer.status === 200 && otpVer.data.user.email_verified && !otpVer.data.user.verified,
    'Email OTP alone must verify email_verified without flipping full verified=true'
  );

  // Now verify SMS OTP on the same account -> both complete => verified=true
  const testPhone = `+4850${String(Date.now()).slice(-7)}`;
  const userSmsSend = await req('/api/auth/send-otp', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ channel: 'sms', phone: testPhone }),
  });
  assert(userSmsSend.status === 200 && userSmsSend.data.devCode, 'User SMS OTP send failed');
  const userSmsVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ channel: 'sms', phone: userSmsSend.data.phone, code: userSmsSend.data.devCode }),
  });
  assert(
    userSmsVer.status === 200 && userSmsVer.data.user.email_verified && userSmsVer.data.user.phone_verified && userSmsVer.data.user.verified,
    'Email + SMS OTP together must set verified=true'
  );

  // Phone / SMS OTP alone on throwaway account must NOT flip verified=true
  const smsEmail = `sms-${Date.now()}@thenomady.com`;
  const smsReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'SMS Verifier', email: smsEmail, password: 'Password123!', accepted_terms: true }),
  });
  assert(smsReg.status === 201 && smsReg.data.token, 'SMS test user registration failed');
  const smsAuth = { Authorization: `Bearer ${smsReg.data.token}` };
  const smsSend = await req('/api/auth/send-otp', {
    method: 'POST',
    headers: smsAuth,
    body: JSON.stringify({ channel: 'sms', phone: '+48 501 234 567' }),
  });
  assert(smsSend.status === 200 && smsSend.data.devCode && smsSend.data.phone === '+48501234567', 'SMS OTP send failed');
  const smsVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers: smsAuth,
    body: JSON.stringify({ channel: 'sms', phone: '+48501234567', code: smsSend.data.devCode }),
  });
  assert(
    smsVer.status === 200 && smsVer.data.user.phone_verified && !smsVer.data.user.verified,
    'SMS OTP alone must verify phone_verified without flipping full verified=true'
  );
  const smsDel = await req('/api/dashboard/account', {
    method: 'DELETE',
    headers: smsAuth,
    body: JSON.stringify({ password: 'Password123!' }),
  });
  assert(smsDel.status === 200, 'SMS throwaway user cleanup failed');

  // Change password revokes old token immediately
  const chg = await req('/api/auth/change-password', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' }),
  });
  assert(chg.status === 200 && chg.data.token, 'Change password failed');
  const revokedCheck = await req('/api/dashboard', { headers: oldUserAuth });
  assert(revokedCheck.status === 401, 'Old JWT must be revoked on protected routes after password change');
  userAuth = { Authorization: `Bearer ${chg.data.token}` };

  const fp = await req('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: uniqEmail }),
  });
  assert(fp.status === 200 && fp.data.devCode, 'Forgot password failed');
  const rp = await req('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email: uniqEmail, code: fp.data.devCode, newPassword: 'ResetPassword789!' }),
  });
  assert(rp.status === 200 && rp.data.token, 'Reset password failed');
  userAuth = { Authorization: `Bearer ${rp.data.token}` };

  const gAdminBlock = await req('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ demoProfile: { email: 'admin@thenomady.com', name: 'Marek Kowalski' } }),
  });
  assert(gAdminBlock.status === 403, 'Demo Google login must reject admin email with 403');

  const gDemo = await req('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ demoProfile: { email: 'alex@thenomady.com', name: 'Alex Rivera' } }),
  });
  assert(gDemo.status === 200 && gDemo.data.token, 'Google demo auth failed');
  const alexAuth = { Authorization: `Bearer ${gDemo.data.token}` };

  console.log('4. Public Profile & Create Listing...');
  const pubProf = await req(`/api/users/${gDemo.data.user.id}`);
  assert(pubProf.status === 200 && pubProf.data.user.name === 'Alex Rivera', 'Public profile failed');

  const badListing = await req('/api/listings/not-a-number');
  assert(badListing.status === 400, 'Invalid listing ID should return 400');

  const missingWl = await req('/api/wishlists/toggle', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({ listing_id: 999999 }),
  });
  assert(missingWl.status === 404, 'Nonexistent wishlist listing should return 404');

  const xssListing = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'Unsafe URL Test',
      description_en: 'Should reject javascript URL.',
      mode: 'buy',
      price_pln: 50,
      images: ['javascript:alert(1)'],
    }),
  });
  assert(xssListing.status === 400, 'Unsafe javascript: listing image URL must be rejected (400)');

  const extListing = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'External URL Bypass Test',
      description_en: 'Should reject external https image URL.',
      mode: 'buy',
      price_pln: 50,
      images: ['https://evil.example/unscanned.jpg'],
    }),
  });
  assert(extListing.status === 400, 'External https image URL must be rejected (400)');

  const phoneListing = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'Desk Lamp',
      description_en: 'Call me directly on +48 501 234 567 anytime.',
      mode: 'buy',
      price_pln: 90,
    }),
  });
  assert(phoneListing.status === 400, 'Listing containing phone number must be rejected (400)');

  const profListing = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'Kurwa Desk',
      description_en: 'Desk in Mokotow.',
      mode: 'buy',
      price_pln: 90,
    }),
  });
  assert(profListing.status === 400, 'Listing containing profanity must be rejected (400)');

  // Track uploads directory so rejected uploads leave zero stray temp files
  const uploadsDir = path.resolve(import.meta.dirname, '..', 'data', 'uploads');
  const uploadsBefore = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];

  // Fake image upload magic-byte rejection test
  const fakeForm = new FormData();
  fakeForm.append('files', new Blob(['<html><script>alert(1)</script></html>'], { type: 'image/jpeg' }), 'fake.jpg');
  const fakeUpResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: fakeForm,
  });
  assert(fakeUpResp.status === 400, `Fake JPEG magic-byte check should return 400, got ${fakeUpResp.status}`);

  // 1) Direct MP4 video upload must be rejected (400)
  const mp4Header = Buffer.from([
    0x00, 0x00, 0x00, 0x18,
    0x66, 0x74, 0x79, 0x70, // ftyp
    0x6d, 0x70, 0x34, 0x32, // mp42
    0x00, 0x00, 0x00, 0x00,
    0x6d, 0x70, 0x34, 0x32,
    0x69, 0x73, 0x6f, 0x6d,
  ]);
  const videoForm = new FormData();
  videoForm.append('files', new Blob([mp4Header], { type: 'video/mp4' }), 'clip.mp4');
  const videoUpResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: videoForm,
  });
  const videoUpData = await videoUpResp.json();
  assert(
    videoUpResp.status === 400 && /video|photo/i.test(String(videoUpData?.error || '')),
    `Direct video upload should return 400, got ${videoUpResp.status}: ${JSON.stringify(videoUpData)}`
  );

  // 2) Disguised MP4 renamed sneaky.jpg with image/jpeg MIME must be rejected (400 VIDEO_NOT_ALLOWED)
  const sneakyMp4Form = new FormData();
  sneakyMp4Form.append('files', new Blob([mp4Header], { type: 'image/jpeg' }), 'sneaky.jpg');
  const sneakyMp4Resp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: sneakyMp4Form,
  });
  const sneakyMp4Data = await sneakyMp4Resp.json();
  assert(
    sneakyMp4Resp.status === 400 && sneakyMp4Data?.code === 'VIDEO_NOT_ALLOWED',
    `Disguised MP4 should return 400 VIDEO_NOT_ALLOWED, got ${sneakyMp4Resp.status}: ${JSON.stringify(sneakyMp4Data)}`
  );

  // 3) Disguised WebM/MKV renamed sneaky.png with EBML magic bytes must be rejected (400 VIDEO_NOT_ALLOWED)
  const ebmlHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01]);
  const sneakyWebmForm = new FormData();
  sneakyWebmForm.append('files', new Blob([ebmlHeader], { type: 'image/png' }), 'sneaky.png');
  const sneakyWebmResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: sneakyWebmForm,
  });
  const sneakyWebmData = await sneakyWebmResp.json();
  assert(
    sneakyWebmResp.status === 400 && sneakyWebmData?.code === 'VIDEO_NOT_ALLOWED',
    `Disguised WebM should return 400 VIDEO_NOT_ALLOWED, got ${sneakyWebmResp.status}: ${JSON.stringify(sneakyWebmData)}`
  );

  // 4) Oversized (> 10 MB) photo upload must be rejected (400 with "10 MB" message)
  const hugeJpg = Buffer.alloc(10 * 1024 * 1024 + 256 * 1024);
  hugeJpg[0] = 0xff;
  hugeJpg[1] = 0xd8;
  hugeJpg[2] = 0xff;
  hugeJpg[3] = 0xe0;
  const hugeForm = new FormData();
  hugeForm.append('files', new Blob([hugeJpg], { type: 'image/jpeg' }), 'too-big.jpg');
  const hugeResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: hugeForm,
  });
  const hugeData = await hugeResp.json();
  assert(
    hugeResp.status === 400 && String(hugeData?.error || '').includes('10 MB'),
    `Oversized >10 MB upload should return 400 with 10 MB message, got ${hugeResp.status}: ${JSON.stringify(hugeData)}`
  );

  // Ensure rejected uploads cleaned up all temp files
  const uploadsAfterReject = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];
  assert(
    uploadsAfterReject.length === uploadsBefore.length,
    `Rejected uploads left stray files in uploadsDir: ${uploadsAfterReject.length} vs ${uploadsBefore.length}`
  );

  // 5) Real clean product photo (> 8 MB and < 10 MB uncompressed PNG) -> passes 10 MB limit, EXIF stripped + ViT NSFW passed
  const sampleImgPath = path.resolve(import.meta.dirname, '..', 'public', 'media', 'products', 'prod_01.jpg');
  const largeValidPng = await sharp(sampleImgPath)
    .resize(1750, 1750, { fit: 'cover' })
    .removeAlpha()
    .png({ compressionLevel: 0 })
    .toBuffer();
  assert(
    largeValidPng.length > 8 * 1024 * 1024 && largeValidPng.length < 10 * 1024 * 1024,
    `Test PNG size expected between 8 MB and 10 MB, got ${(largeValidPng.length / (1024 * 1024)).toFixed(2)} MB`
  );
  const largeForm = new FormData();
  largeForm.append('files', new Blob([largeValidPng], { type: 'image/png' }), 'prod_large.png');
  const largeUpResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: largeForm,
  });
  const largeUpData = await largeUpResp.json();
  assert(
    largeUpResp.status === 201 && largeUpData.urls?.[0]?.startsWith('/uploads/'),
    `Valid 8–10 MB photo upload should succeed (201), got ${largeUpResp.status}: ${JSON.stringify(largeUpData)}`
  );
  const largeUploadedPath = path.resolve(uploadsDir, path.basename(largeUpData.urls[0]));
  if (fs.existsSync(largeUploadedPath)) fs.unlinkSync(largeUploadedPath);

  // Real clean product photo upload -> EXIF stripped + ViT NSFW passed
  const cleanForm = new FormData();
  cleanForm.append('files', new Blob([fs.readFileSync(sampleImgPath)], { type: 'image/jpeg' }), 'prod_01.jpg');
  const cleanUpResp = await fetch(`${BASE}/api/upload`, {
    method: 'POST',
    headers: userAuth,
    body: cleanForm,
  });
  const cleanUpData = await cleanUpResp.json();
  assert(cleanUpResp.status === 201 && cleanUpData.urls?.[0]?.startsWith('/uploads/'), 'Clean JPEG upload failed NSFW/sanitization check');
  const uploadedDiskPath = path.resolve(uploadsDir, path.basename(cleanUpData.urls[0]));
  if (fs.existsSync(uploadedDiskPath)) fs.unlinkSync(uploadedDiskPath);

  const tooFewPhotos = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'Too Few Photos Lamp',
      description_en: 'Should reject fewer than 3 photos.',
      mode: 'buy',
      price_pln: 120,
      images: ['/media/products/prod_01.jpg', '/media/products/prod_02.jpg'],
    }),
  });
  assert(tooFewPhotos.status === 400, `Listing with <3 photos must be rejected (400), got ${tooFewPhotos.status}`);

  const newL = await req('/api/listings', {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({
      title_en: 'Test Warsaw Desk Lamp',
      description_en: 'Warm brass lamp in Mokotow.',
      mode: 'both',
      category: 'Study & Office',
      condition: 'Like New',
      brand: 'IKEA',
      dimensions: '40x20x20 cm',
      purchase_year: '2024',
      defects_note: 'Minor scuff on base',
      price_pln: 180,
      rent_daily_pln: 12,
      deposit_pln: 50,
      district: 'Mokotów',
      images: ['/media/products/prod_01.jpg', '/media/products/prod_02.jpg', '/media/products/prod_03.jpg'],
    }),
  });
  assert(
    newL.status === 201 &&
      newL.data.listing?.id &&
      newL.data.listing.brand === 'IKEA' &&
      newL.data.listing.dimensions === '40x20x20 cm' &&
      newL.data.listing.purchase_year === '2024',
    'Create listing with 2nd-hand specs failed'
  );
  const createdListingId = newL.data.listing.id;

  console.log('5. Rental Booking (28-day monthly rate), Tamper Prevention & State Machine...');
  const tamperBuy = await req('/api/orders', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({
      items: [{ listing_id: 4, order_type: 'donate' }],
    }),
  });
  assert(tamperBuy.status === 400, 'Sending order_type=donate for a buy listing must be rejected (400)');

  const idemKey = `verify-${Date.now()}`;
  const rentOk = await req('/api/orders', {
    method: 'POST',
    headers: { ...alexAuth, 'Idempotency-Key': idemKey },
    body: JSON.stringify({
      items: [{ listing_id: createdListingId, order_type: 'rent', rent_start: '2026-12-28', rent_end: '2027-01-25' }],
    }),
  });
  const expectedMonthly = Math.round(12 * 14);
  assert(
    rentOk.status === 201 && rentOk.data.orders?.[0]?.unit_price_pln === expectedMonthly,
    `28-day rental order failed or ignored monthly rate: ${JSON.stringify(rentOk.data)}`
  );
  const rentOrderId = rentOk.data.orders[0].id;

  const rentReplay = await req('/api/orders', {
    method: 'POST',
    headers: { ...alexAuth, 'Idempotency-Key': idemKey },
    body: JSON.stringify({
      items: [{ listing_id: createdListingId, order_type: 'rent', rent_start: '2026-12-28', rent_end: '2027-01-25' }],
    }),
  });
  assert(rentReplay.status === 200 && rentReplay.data.idempotent === true, 'Idempotency replay should return existing order');

  const sellerCompleteBlocked = await req(`/api/orders/${rentOrderId}/status`, {
    method: 'PATCH',
    headers: userAuth,
    body: JSON.stringify({ status: 'completed' }),
  });
  assert(sellerCompleteBlocked.status === 403, 'Seller cannot unilaterally complete buyer order (403)');

  const rentConflict = await req('/api/orders', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({
      items: [{ listing_id: createdListingId, order_type: 'rent', rent_start: '2026-12-30', rent_end: '2027-01-05' }],
    }),
  });
  assert(rentConflict.status === 409, 'Overlapping rental date should return 409 conflict');

  console.log('6. Wishlist, Review, Votes, Poll...');
  const wl = await req('/api/wishlists/toggle', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({ listing_id: createdListingId }),
  });
  assert(wl.status === 200 && wl.data.saved === true, 'Wishlist toggle failed');

  // Unconfirmed pending order cannot post a review (EU Omnibus A2 strict compliance)
  const unconfRv = await req('/api/reviews', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({
      target_type: 'listing',
      target_id: createdListingId,
      rating: 5,
      comment: 'Trying before payment confirmation.',
    }),
  });
  assert(unconfRv.status === 403, `Review before confirmed order must return 403, got ${unconfRv.status}`);

  // Fund rental order via Demo Escrow so status becomes confirmed + held_in_escrow
  const fundRent = await req('/api/payments/demo-pay', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({ order_ids: [rentOrderId] }),
  });
  assert(fundRent.status === 200 && fundRent.data.paid === true, 'Demo-pay funding rental order failed');

  const rv = await req('/api/reviews', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({
      target_type: 'listing',
      target_id: createdListingId,
      rating: 5,
      comment: 'Awesome lamp and super smooth Mokotow pickup!',
    }),
  });
  assert(rv.status === 201 && rv.data.review?.id, 'Review post failed');

  const detailCheck = await req(`/api/listings/${createdListingId}`);
  assert(
    detailCheck.status === 200 &&
      detailCheck.data.reviews?.some((r) => r.author_id === gDemo.data.user.id && r.verified_purchase === true),
    'Omnibus verified_purchase badge flag missing for confirmed buyer review'
  );

  // Unauthenticated Art. 16 DSA submission check (requires good_faith: true)
  const dsaBad = await req('/api/reports/dsa', {
    method: 'POST',
    body: JSON.stringify({
      target_url: `http://localhost:3000/listing/${createdListingId}`,
      category: 'Fraud or deceptive listing',
      reason: 'Missing good faith confirmation check',
      reporter_name: 'Guest Reporter',
      reporter_email: 'guest@example.com',
      good_faith: false,
    }),
  });
  assert(dsaBad.status === 400, 'DSA Art. 16 notice without good_faith must be rejected (400)');

  const dsaOk = await req('/api/reports/dsa', {
    method: 'POST',
    body: JSON.stringify({
      target_type: 'listing',
      target_id: createdListingId,
      target_url: `http://localhost:3000/listing/${createdListingId}`,
      category: 'Fraud or deceptive listing',
      reason: 'Test Art. 16 DSA notice submission by guest visitor',
      reporter_name: 'Guest Reporter',
      reporter_email: 'guest@example.com',
      good_faith: true,
    }),
  });
  assert(dsaOk.status === 201 && Boolean(dsaOk.data.confirmation_id), 'Guest DSA Art. 16 notice failed');
  const dsaNoticeId = dsaOk.data.notice.id;

  console.log('7. Dashboard Live Location ("Where am I right now?") -> Map check...');
  const locOn = await req('/api/dashboard/location', {
    method: 'PATCH',
    headers: userAuth,
    body: JSON.stringify({ location_shared: true, current_district: 'Powiśle', location_status: 'Drinking V60' }),
  });
  assert(locOn.status === 200 && Boolean(locOn.data.user.location_shared), 'Location share toggle ON failed');

  const mapData = await req('/api/map');
  assert(mapData.data.nomads.some((n) => n.name === 'Test Nomad' && n.current_district === 'Powiśle'), 'Shared nomad missing from /api/map');

  console.log('8. Messaging & Peers...');
  const peers = await req('/api/messages/peers', { headers: alexAuth });
  assert(peers.status === 200 && peers.data.peers.length > 0, 'Message peers fetch failed');

  const conv = await req('/api/messages/conversations', {
    method: 'POST',
    headers: alexAuth,
    body: JSON.stringify({ peer_id: reg.data.user.id, listing_id: createdListingId, initial_message: 'Hi! Meeting at Metro Świętokrzyska at 17:30.' }),
  });
  assert(conv.status === 201 && conv.data.conversation?.id, 'Create benign conversation failed');

  const phoneMsg = await req(`/api/messages/conversations/${conv.data.conversation.id}`, {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ body: 'Call me at 601-234-567 or wa.me/48601234567' }),
  });
  assert(phoneMsg.status === 400, 'Chat message with phone number must be rejected (400)');

  const profMsg = await req(`/api/messages/conversations/${conv.data.conversation.id}`, {
    method: 'POST',
    headers: userAuth,
    body: JSON.stringify({ body: 'siktir git buradan' }),
  });
  assert(profMsg.status === 400, 'Chat message with profanity must be rejected (400)');

  console.log('9. Event Create/Edit/Delete, RODO Data Export & Self-Service Account Deletion...');
  const admLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@thenomady.com', password: 'Admin123!' }),
  });
  assert(admLogin.status === 200 && admLogin.data.user.role === 'admin', 'Admin login failed');
  const admSessLogin = await fetch(`${BASE}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@thenomady.com', password: 'Admin123!' }),
  });
  assert(admSessLogin.status === 200, 'Admin isolated session login failed');
  const adminSetCookie = admSessLogin.headers.get('set-cookie') || '';
  const adminCookiePair = adminSetCookie.split(';')[0];
  assert(adminCookiePair.startsWith('nomady_admin_token='), 'Missing nomady_admin_token cookie');
  const adminAuth = {
    Authorization: `Bearer ${admLogin.data.token}`,
    Cookie: adminCookiePair,
  };

  const selfDemote = await req(`/api/admin/users/${admLogin.data.user.id}`, {
    method: 'PATCH',
    headers: adminAuth,
    body: JSON.stringify({ role: 'user' }),
  });
  assert(selfDemote.status === 400, 'Admin must not be able to demote their own active account');

  // Create temporary event, edit it cleanly, and delete it (never mutating seeded events)
  const tempEv = await req('/api/events', {
    method: 'POST',
    headers: adminAuth,
    body: JSON.stringify({
      title_en: 'Temporary Warsaw Verification Meetup',
      description_en: 'Temporary test event.',
      category: 'Social Mixer',
      district: 'Śródmieście',
      venue: 'Test Studio',
      address: 'ul. Mokotowska 1',
      start_at: '2026-12-29T18:00:00',
      end_at: '2026-12-29T20:00:00',
      capacity: 40,
    }),
  });
  assert(tempEv.status === 201 && tempEv.data.event?.id, 'Temp event create failed');
  const tempEvId = tempEv.data.event.id;
  const evEdit = await req(`/api/events/${tempEvId}`, {
    method: 'PATCH',
    headers: adminAuth,
    body: JSON.stringify({ capacity: 60 }),
  });
  assert(evEdit.status === 200 && evEdit.data.event?.capacity === 60, 'PATCH /api/events/:id failed');
  const delEv = await req(`/api/admin/events/${tempEvId}`, { method: 'DELETE', headers: adminAuth });
  assert(delEv.status === 200, 'Delete temp event failed');

  const ov = await req('/api/admin/overview', { headers: adminAuth });
  assert(ov.status === 200 && ov.data.kpis.activeListings > 0 && Array.isArray(ov.data.monthlySeries) && ov.data.monthlySeries.length === 6, 'Admin overview / dynamic monthlySeries failed');

  // PKE Art. 398 marketing consent toggle check
  const mktOn = await req('/api/dashboard/consents', {
    method: 'PATCH',
    headers: userAuth,
    body: JSON.stringify({ marketing_consent: true }),
  });
  assert(mktOn.status === 200 && Boolean(mktOn.data.user?.marketing_consent), 'PKE consent opt-in failed');
  const mktOff = await req('/api/dashboard/consents', {
    method: 'PATCH',
    headers: userAuth,
    body: JSON.stringify({ marketing_consent: false }),
  });
  assert(mktOff.status === 200 && !mktOff.data.user?.marketing_consent, 'PKE consent withdraw failed');

  // RODO Art. 15/20 data export check
  const rodoExport = await req('/api/dashboard/export', { headers: userAuth });
  assert(rodoExport.status === 200 && rodoExport.data.profile?.email === uniqEmail, 'RODO export failed');

  // Clean up test DSA notice & test moderation logs
  const delDsa = await req(`/api/admin/reports/dsa/${dsaNoticeId}`, { method: 'DELETE', headers: adminAuth });
  assert(delDsa.status === 200, 'Delete temp DSA notice failed');
  const modLogs = await req('/api/admin/moderation-logs', { headers: adminAuth });
  assert(modLogs.status === 200 && modLogs.data.logs?.length >= 4, 'Trust & Safety moderation logs missing entries');
  const clearModLogs = await req('/api/admin/moderation-logs', { method: 'DELETE', headers: adminAuth });
  assert(clearModLogs.status === 200, 'Clearing test moderation logs failed');

  // Cannot self-delete while open rental order exists
  const blockedDelete = await req('/api/dashboard/account', {
    method: 'DELETE',
    headers: userAuth,
    body: JSON.stringify({ password: 'ResetPassword789!' }),
  });
  assert(blockedDelete.status === 409, 'RODO account delete must block while open orders exist');

  // Cannot delete a listing that has order history (preserves tax/escrow trail)
  const delL = await req(`/api/admin/listings/${createdListingId}`, { method: 'DELETE', headers: adminAuth });
  assert(delL.status === 409, `Deleting listing with existing order should return 409, got ${delL.status}`);

  // Finalize/cancel the funded test order via seller (refunds buyer), then RODO Art. 17 self-service account deletion succeeds
  const buyerCancelBlocked = await req(`/api/orders/${rentOrderId}/status`, {
    method: 'PATCH',
    headers: alexAuth,
    body: JSON.stringify({ status: 'cancelled' }),
  });
  assert(buyerCancelBlocked.status === 403, `Buyer must not cancel a confirmed/funded order directly (403), got ${buyerCancelBlocked.status}`);

  const cancelOrd = await req(`/api/orders/${rentOrderId}/status`, {
    method: 'PATCH',
    headers: userAuth,
    body: JSON.stringify({ status: 'cancelled' }),
  });
  assert(cancelOrd.status === 200 && cancelOrd.data.refunded === true, 'Seller cancelling funded test order failed');

  const selfDelete = await req('/api/dashboard/account', {
    method: 'DELETE',
    headers: userAuth,
    body: JSON.stringify({ password: 'ResetPassword789!' }),
  });
  assert(selfDelete.status === 200 && selfDelete.data.ok === true, 'RODO self-service account deletion failed');

  const remReviews = await req(`/api/reviews?target_type=listing&target_id=${createdListingId}`);
  assert(remReviews.status === 200 && remReviews.data.reviews.length === 0, 'Orphaned listing reviews remained after account deletion');

  console.log('ALL API VERIFICATIONS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
