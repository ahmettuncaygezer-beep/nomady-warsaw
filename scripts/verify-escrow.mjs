import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '../data/nomady.db');
const BASE = 'http://localhost:3000';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ESCROW ASSERTION FAILED: ${msg}`);
  }
}

async function req(urlPath, opts = {}) {
  const { headers: optHeaders, ...rest } = opts;
  const res = await fetch(`${BASE}${urlPath}`, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...(optHeaders || {}) },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json, headers: res.headers };
}

async function registerAndVerify(name, email, password, phone, createdUserIds) {
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, accepted_terms: true }),
  });
  assert(reg.status === 201 && reg.data.token && reg.data.user?.id, `Register failed for ${email}: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);
  const headers = { Authorization: `Bearer ${reg.data.token}` };

  const otpReq = await req('/api/auth/send-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ channel: 'email' }),
  });
  assert(otpReq.status === 200 && otpReq.data.devCode, `Email OTP request failed for ${email}: ${JSON.stringify(otpReq.data)}`);

  const otpVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code: otpReq.data.devCode }),
  });
  assert(otpVer.status === 200 && otpVer.data.user?.email_verified && !otpVer.data.user?.verified, `Email OTP alone must not flip verified=true for ${email}`);

  const smsReq = await req('/api/auth/send-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ channel: 'sms', phone }),
  });
  assert(smsReq.status === 200 && smsReq.data.devCode, `SMS OTP request failed for ${email}: ${JSON.stringify(smsReq.data)}`);

  const smsVer = await req('/api/auth/verify-otp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ channel: 'sms', phone: smsReq.data.phone, code: smsReq.data.devCode }),
  });
  assert(smsVer.status === 200 && smsVer.data.user?.verified, `SMS OTP verify failed for ${email}`);
  return { user: smsVer.data.user, headers };
}

async function createListing(headers, payload) {
  const res = await req('/api/listings', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      description_en: 'Clean verified gear for escrow verification test suite.',
      category: 'Electronics',
      condition: 'Like New',
      district: 'Śródmieście',
      delivery_options: 'handover_hub,courier_warsaw',
      handover_spots: 'Metro Świętokrzyska Exit A',
      images: ['/media/products/prod_01.jpg', '/media/products/prod_02.jpg', '/media/products/prod_03.jpg'],
      ...payload,
    }),
  });
  assert(res.status === 201 && res.data.listing?.id, `Create listing failed: ${JSON.stringify(res.data)}`);
  return res.data.listing;
}

async function createOnlineOrder(headers, payload) {
  const res = await req('/api/orders', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      payment_method: 'card_escrow',
      delivery_method: 'handover_hub',
      handover_spot: 'Metro Świętokrzyska Exit A',
      initiate_checkout: true,
      ...payload,
    }),
  });
  assert(res.status === 201 && Array.isArray(res.data.orders) && res.data.orders.length === 1, `Order create failed: ${JSON.stringify(res.data)}`);
  return { order: res.data.orders[0], checkout: res.data.checkout };
}

async function run() {
  const ts = Date.now();
  const sellerEmail = `escrow.seller.${ts}@gmail.com`;
  const buyerEmail = `escrow.buyer.${ts}@gmail.com`;
  const pass = 'EscrowPass123!';
  const createdUserIds = [];

  try {
    console.log('0. Authenticating admin & registering verified seller + buyer...');
    const admSess = await fetch(`${BASE}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@thenomady.com', password: 'Admin123!' }),
    });
    assert(admSess.status === 200, 'Admin session login failed');
    const cookiePair = (admSess.headers.get('set-cookie') || '').split(';')[0];
    assert(cookiePair.startsWith('nomady_admin_token='), 'Missing nomady_admin_token cookie');
    const adminHeaders = { Cookie: cookiePair };

    const tail = String(ts).slice(-6);
    const seller = await registerAndVerify('Escrow Test Seller', sellerEmail, pass, `+48511${tail}`, createdUserIds);
    const buyer = await registerAndVerify('Escrow Test Buyer', buyerEmail, pass, `+48522${tail}`, createdUserIds);

    const buyItem1 = await createListing(seller.headers, {
      title_en: 'Escrow Sony Camera Alpha',
      mode: 'buy',
      price_pln: 500,
    });
    const buyItem2 = await createListing(seller.headers, {
      title_en: 'Escrow Keychron Keyboard Beta',
      mode: 'buy',
      price_pln: 300,
    });
    const rentItem = await createListing(seller.headers, {
      title_en: 'Escrow Tent Kit Gamma',
      mode: 'rent',
      rent_daily_pln: 40,
      rent_weekly_pln: 200,
      rent_monthly_pln: 600,
      deposit_pln: 250,
    });
    const buyItem3 = await createListing(seller.headers, {
      title_en: 'Escrow Cancel Item Delta',
      mode: 'buy',
      price_pln: 220,
    });
    const buyItem4 = await createListing(seller.headers, {
      title_en: 'Escrow Dispute Item Epsilon',
      mode: 'buy',
      price_pln: 400,
    });

    // 1. Online order starts awaiting_payment; listing stays active; premature complete blocked
    console.log('1. Checking awaiting_payment start & premature completion block...');
    const { order: ord1, checkout: chk1 } = await createOnlineOrder(buyer.headers, {
      items: [{ listing_id: buyItem1.id, order_type: 'buy' }],
      idempotency_key: `escrow-1-${ts}`,
    });
    assert(ord1.payment_status === 'awaiting_payment', `Expected awaiting_payment, got ${ord1.payment_status}`);
    assert(ord1.payout_status === 'not_funded', `Expected not_funded, got ${ord1.payout_status}`);
    assert(Number(ord1.service_fee_pln) === 15, `Expected 3% fee (15 PLN) on 500 PLN item, got ${ord1.service_fee_pln}`);
    assert(chk1?.mode === 'demo_escrow' && chk1?.sessionId, 'Missing demo_escrow checkout session');

    const listingCheck1 = await req(`/api/listings/${buyItem1.id}`);
    assert(listingCheck1.data.listing.status === 'active', 'Buy listing must stay active until funded in escrow');

    // K6: Seller MUST NOT confirm an unpaid online escrow order
    const acc1Blocked = await req(`/api/orders/${ord1.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'confirmed' }),
    });
    assert(acc1Blocked.status === 409, `Seller confirm on unpaid online order must return 409, got ${acc1Blocked.status}`);

    const prematureComplete = await req(`/api/orders/${ord1.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert(prematureComplete.status === 400, `Premature completion of unpaid order must return 400, got ${prematureComplete.status}`);

    // 2. demo-pay holds funds in platform escrow, marks buy listing sold, logs payment_held
    console.log('2. Funding order via Demo Escrow -> funds held on platform & listing locked...');
    const pay1 = await req('/api/payments/demo-pay', {
      method: 'POST',
      headers: buyer.headers,
      body: JSON.stringify({ order_ids: [ord1.id], session_id: chk1.sessionId }),
    });
    assert(pay1.status === 200 && pay1.data.paid === true, `Demo pay failed: ${JSON.stringify(pay1.data)}`);
    assert(pay1.data.orders[0].payment_status === 'held_in_escrow', 'Payment status must become held_in_escrow');
    assert(pay1.data.orders[0].payout_status === 'held_in_escrow', 'Payout status must become held_in_escrow');

    const listingCheck1Sold = await req(`/api/listings/${buyItem1.id}`);
    assert(listingCheck1Sold.data.listing.status === 'sold', 'Buy listing must become sold after escrow funding');

    const ledger1 = await req(`/api/payments/orders/${ord1.id}/ledger`, { headers: buyer.headers });
    assert(ledger1.status === 200 && ledger1.data.entries.some((e) => e.event_type === 'payment_held'), 'Missing payment_held ledger event');

    // 3. Seller blocked from completing/releasing order themselves (403)
    console.log('3. Ensuring seller cannot self-release escrow funds (403)...');
    const sellerSelfComplete = await req(`/api/orders/${ord1.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert(sellerSelfComplete.status === 403, `Seller self-completion must return 403, got ${sellerSelfComplete.status}`);

    // 4. Buyer confirms receipt BEFORE seller onboarding -> held_awaiting_seller_payout -> onboard auto-releases!
    console.log('4. Buyer confirms before seller onboarding -> deferred hold -> auto-release on onboarding...');
    const buyerComp1 = await req(`/api/orders/${ord1.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert(buyerComp1.status === 200 && buyerComp1.data.order.status === 'completed', 'Buyer handover confirm failed');
    assert(buyerComp1.data.order.payment_status === 'held_awaiting_seller_payout', `Expected held_awaiting_seller_payout, got ${buyerComp1.data.order.payment_status}`);
    assert(buyerComp1.data.order.payout_status === 'awaiting_seller_onboarding', `Expected awaiting_seller_onboarding, got ${buyerComp1.data.order.payout_status}`);

    const sellerDashPending = await req('/api/dashboard', { headers: seller.headers });
    assert(sellerDashPending.data.escrowSummary?.pending_claim_count >= 1, 'Seller dashboard must reflect pending onboarding claim');

    const onboardRes = await req('/api/payments/connect/onboard', {
      method: 'POST',
      headers: seller.headers,
      body: JSON.stringify({}),
    });
    assert(onboardRes.status === 200 && onboardRes.data.mode === 'demo' && onboardRes.data.releasedPendingCount >= 1, `Seller onboard failed: ${JSON.stringify(onboardRes.data)}`);

    const sellerDashAfter = await req('/api/dashboard', { headers: seller.headers });
    const releasedOrd1 = sellerDashAfter.data.soldOrRentedOut.find((o) => o.id === ord1.id);
    assert(releasedOrd1.payment_status === 'released_to_seller' && releasedOrd1.payout_status === 'released', 'Pending order did not auto-release on onboarding');
    assert(Boolean(releasedOrd1.stripe_transfer_id), 'Missing stripe_transfer_id after auto-release');

    // 5. Already-onboarded seller receives immediate transfer on buyer handover confirm
    console.log('5. Verifying immediate release for already-onboarded seller...');
    const { order: ord2, checkout: chk2 } = await createOnlineOrder(buyer.headers, {
      items: [{ listing_id: buyItem2.id, order_type: 'buy' }],
      delivery_method: 'courier_warsaw',
      handover_spot: 'Mokotów Courier Drop, ul. Puławska 10',
      idempotency_key: `escrow-2-${ts}`,
    });
    await req('/api/payments/demo-pay', {
      method: 'POST',
      headers: buyer.headers,
      body: JSON.stringify({ order_ids: [ord2.id], session_id: chk2.sessionId }),
    });
    await req(`/api/orders/${ord2.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'confirmed' }),
    });
    const buyerComp2 = await req(`/api/orders/${ord2.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert(buyerComp2.status === 200 && buyerComp2.data.order.payment_status === 'released_to_seller', 'Immediate release failed');
    assert(buyerComp2.data.order.payout_status === 'released', 'Expected payout_status=released');
    assert(
      Number(buyerComp2.data.order.seller_payout_pln) === Number(buyerComp2.data.order.unit_price_pln) + Number(buyerComp2.data.order.delivery_fee_pln),
      'Seller payout must equal unit_price_pln + delivery_fee_pln (platform keeps service_fee_pln)'
    );

    // 6. Rental order with deposit -> releases payout to seller AND logs deposit_refunded for buyer
    console.log('6. Verifying rental payout + automatic security deposit refund...');
    const startD = new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10);
    const endD = new Date(Date.now() + 86400000 * 13).toISOString().slice(0, 10);
    const { order: ordRent, checkout: chkRent } = await createOnlineOrder(buyer.headers, {
      items: [{ listing_id: rentItem.id, order_type: 'rent', rent_start: startD, rent_end: endD }],
      idempotency_key: `escrow-rent-${ts}`,
    });
    assert(Number(ordRent.deposit_pln) === 250, 'Rental order deposit_pln mismatch');
    await req('/api/payments/demo-pay', {
      method: 'POST',
      headers: buyer.headers,
      body: JSON.stringify({ order_ids: [ordRent.id], session_id: chkRent.sessionId }),
    });
    await req(`/api/orders/${ordRent.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'confirmed' }),
    });
    const rentComp = await req(`/api/orders/${ordRent.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'completed' }),
    });
    assert(rentComp.status === 200 && rentComp.data.order.payout_status === 'released', 'Rental payout release failed');

    const ledgerRent = await req(`/api/payments/orders/${ordRent.id}/ledger`, { headers: buyer.headers });
    const hasPayout = ledgerRent.data.entries.some((e) => e.event_type === 'payout_released' && Number(e.amount_pln) === Number(ordRent.seller_payout_pln));
    const hasDepRefund = ledgerRent.data.entries.some((e) => e.event_type === 'deposit_refunded' && Number(e.amount_pln) === 250);
    assert(hasPayout && hasDepRefund, 'Rental ledger missing payout_released or deposit_refunded entry');

    // 7. C1: buyer blocked from cancelling funded/confirmed order; seller cancel refunds buyer & reactivates listing
    console.log('7. Verifying C1 buyer-cancel block & full refund + listing reactivation on seller cancel...');
    const { order: ord3, checkout: chk3 } = await createOnlineOrder(buyer.headers, {
      items: [{ listing_id: buyItem3.id, order_type: 'buy' }],
      idempotency_key: `escrow-3-${ts}`,
    });
    await req('/api/payments/demo-pay', {
      method: 'POST',
      headers: buyer.headers,
      body: JSON.stringify({ order_ids: [ord3.id], session_id: chk3.sessionId }),
    });
    const buyerCancel3Blocked = await req(`/api/orders/${ord3.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'cancelled' }),
    });
    assert(buyerCancel3Blocked.status === 403, `Buyer cancel on paid/confirmed order must return 403, got ${buyerCancel3Blocked.status}`);

    const cancel3 = await req(`/api/orders/${ord3.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'cancelled' }),
    });
    assert(cancel3.status === 200 && cancel3.data.order.payment_status === 'refunded', 'Cancelled funded order must become refunded');
    assert(Number(cancel3.data.order.refund_amount_pln) === Number(ord3.total_pln), 'Refund amount must equal total_pln');
    const listing3After = await req(`/api/listings/${buyItem3.id}`);
    assert(listing3After.data.listing.status === 'active', 'Buy listing must reactivate after cancellation refund');

    // 8. 48h dispute freezes payout -> admin manual refund works cleanly
    console.log('8. Verifying 48h dispute freeze & admin manual refund...');
    const { order: ord4, checkout: chk4 } = await createOnlineOrder(buyer.headers, {
      items: [{ listing_id: buyItem4.id, order_type: 'buy' }],
      idempotency_key: `escrow-4-${ts}`,
    });
    await req('/api/payments/demo-pay', {
      method: 'POST',
      headers: buyer.headers,
      body: JSON.stringify({ order_ids: [ord4.id], session_id: chk4.sessionId }),
    });
    await req(`/api/orders/${ord4.id}/status`, {
      method: 'PATCH',
      headers: seller.headers,
      body: JSON.stringify({ status: 'confirmed' }),
    });
    const disp4 = await req(`/api/orders/${ord4.id}/status`, {
      method: 'PATCH',
      headers: buyer.headers,
      body: JSON.stringify({ status: 'disputed', reason: 'Wrong power adapter included in handover box.' }),
    });
    assert(disp4.status === 200 && disp4.data.order.payment_status === 'disputed_held', 'Dispute must set payment_status=disputed_held');
    assert(disp4.data.order.payout_status === 'frozen', 'Dispute must freeze payout');

    const admRefund = await req(`/api/admin/orders/${ord4.id}/refund`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ note: 'Verified defect in 48h claim' }),
    });
    assert(admRefund.status === 200 && admRefund.data.order.payment_status === 'refunded', `Admin refund failed: ${JSON.stringify(admRefund.data)}`);

    // 9. Webhook signature verification rejects invalid/unconfigured calls
    console.log('9. Checking webhook signature rejection...');
    const wh = await fetch(`${BASE}/api/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=123,v1=forged' },
      body: JSON.stringify({ id: 'evt_forged', type: 'checkout.session.completed' }),
    });
    assert(wh.status === 400 || wh.status === 503, `Webhook must reject unsigned/unconfigured requests, got ${wh.status}`);

    // 10. Dashboard escrowSummary + Admin overview & system diagnostics
    console.log('10. Checking Buyer/Seller Dashboard & Admin Overview/System escrow metrics...');
    const buyerDash = await req('/api/dashboard', { headers: buyer.headers });
    const sellerDash = await req('/api/dashboard', { headers: seller.headers });
    assert(typeof buyerDash.data.escrowSummary?.held_as_buyer_pln === 'number', 'Buyer escrowSummary missing');
    assert(Number(sellerDash.data.escrowSummary?.released_total_pln) > 0, 'Seller released_total_pln must be > 0');

    const admOverview = await req('/api/admin/overview', { headers: adminHeaders });
    assert(admOverview.status === 200 && typeof admOverview.data.kpis?.escrowHeldPln === 'number' && Number(admOverview.data.kpis?.payoutsReleasedPln) > 0, 'Admin overview escrow KPIs missing');

    const admSystem = await req('/api/admin/system', { headers: adminHeaders });
    assert(admSystem.status === 200 && admSystem.data.payments?.stripeMode === 'demo' && admSystem.data.payments?.demoEscrowEnabled === true, 'Admin system payments diagnostics missing');

    console.log('ALL ESCROW PAYMENT & PAYOUT VERIFICATIONS PASSED (10/10)!');
  } finally {
    const db = new DatabaseSync(DB_PATH);
    const staleIds = db
      .prepare("SELECT id FROM users WHERE email LIKE 'escrow.seller.%@gmail.com' OR email LIKE 'escrow.buyer.%@gmail.com'")
      .all()
      .map((r) => r.id);
    const allIds = [...new Set([...createdUserIds, ...staleIds])];
    if (allIds.length) {
      const ph = allIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM escrow_ledger WHERE order_id IN (SELECT id FROM orders WHERE buyer_id IN (${ph}) OR seller_id IN (${ph}))`).run(...allIds, ...allIds);
      db.prepare(`DELETE FROM orders WHERE buyer_id IN (${ph}) OR seller_id IN (${ph})`).run(...allIds, ...allIds);
      db.prepare(`DELETE FROM messages WHERE sender_id IN (${ph})`).run(...allIds);
      db.prepare(`DELETE FROM conversations WHERE user_a_id IN (${ph}) OR user_b_id IN (${ph})`).run(...allIds, ...allIds);
      db.prepare(`DELETE FROM moderation_events WHERE user_id IN (${ph})`).run(...allIds);
      db.prepare(`DELETE FROM listings WHERE seller_id IN (${ph})`).run(...allIds);
      db.prepare(`DELETE FROM users WHERE id IN (${ph})`).run(...allIds);
      console.log('Cleaned up isolated escrow verification users & rows from nomady.db.');
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
