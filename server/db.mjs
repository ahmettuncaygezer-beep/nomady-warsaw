import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SAFE_HANDOVER_HUBS } from './constants.mjs';

const DATA_DIR = path.resolve(import.meta.dirname, '..', 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const DB_PATH = path.resolve(DATA_DIR, 'nomady.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      google_id TEXT,
      avatar_url TEXT,
      bio TEXT DEFAULT '',
      role TEXT DEFAULT 'user',
      verified INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      home_city TEXT DEFAULT 'Warsaw, Poland',
      current_city TEXT DEFAULT 'Warsaw',
      current_district TEXT DEFAULT 'Mokotów',
      current_lat REAL DEFAULT 52.2015,
      current_lng REAL DEFAULT 21.0075,
      location_shared INTEGER DEFAULT 0,
      location_status TEXT DEFAULT 'Open for coffee',
      location_updated_at TEXT,
      rating_avg REAL DEFAULT 5.0,
      rating_count INTEGER DEFAULT 0,
      response_rate INTEGER DEFAULT 99,
      response_time_en TEXT DEFAULT 'Within 1 hour',
      response_time_pl TEXT DEFAULT 'W ciągu 1 godziny',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_visited_cities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      visited_from TEXT,
      visited_to TEXT,
      note TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title_en TEXT NOT NULL,
      title_pl TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_pl TEXT NOT NULL,
      mode TEXT NOT NULL,
      category TEXT NOT NULL,
      condition TEXT NOT NULL,
      price_pln REAL NOT NULL DEFAULT 0,
      retail_price_pln REAL DEFAULT 0,
      rent_daily_pln REAL DEFAULT 0,
      rent_weekly_pln REAL DEFAULT 0,
      rent_monthly_pln REAL DEFAULT 0,
      deposit_pln REAL DEFAULT 0,
      district TEXT NOT NULL,
      handover_hub TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      images_json TEXT NOT NULL,
      tags_json TEXT DEFAULT '[]',
      fits_in_metro INTEGER DEFAULT 1,
      instant_book INTEGER DEFAULT 1,
      featured INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      rating_avg REAL DEFAULT 5.0,
      rating_count INTEGER DEFAULT 0,
      views_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, listing_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      order_type TEXT NOT NULL,
      rent_start TEXT,
      rent_end TEXT,
      quantity INTEGER DEFAULT 1,
      unit_price_pln REAL NOT NULL,
      deposit_pln REAL DEFAULT 0,
      service_fee_pln REAL DEFAULT 0,
      total_pln REAL NOT NULL,
      payment_method TEXT DEFAULT 'blik_escrow',
      delivery_method TEXT DEFAULT 'handover_hub',
      handover_spot TEXT DEFAULT '',
      status TEXT DEFAULT 'confirmed',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      seller_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL,
      accuracy_rating INTEGER DEFAULT 5,
      communication_rating INTEGER DEFAULT 5,
      handover_rating INTEGER DEFAULT 5,
      value_rating INTEGER DEFAULT 5,
      comment TEXT NOT NULL,
      helpful_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'published',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS votes (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      value INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title_en TEXT NOT NULL,
      title_pl TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_pl TEXT NOT NULL,
      category TEXT NOT NULL,
      district TEXT NOT NULL,
      venue TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 40,
      price_pln REAL DEFAULT 0,
      cover_image TEXT NOT NULL,
      upvotes_count INTEGER DEFAULT 0,
      featured INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS event_rsvps (
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT DEFAULT 'going',
      ticket_code TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title_en TEXT NOT NULL,
      title_pl TEXT NOT NULL,
      excerpt_en TEXT NOT NULL,
      excerpt_pl TEXT NOT NULL,
      body_en TEXT NOT NULL,
      body_pl TEXT NOT NULL,
      category TEXT NOT NULL,
      district TEXT DEFAULT 'Warsaw',
      cover_image TEXT NOT NULL,
      author_name TEXT NOT NULL,
      read_minutes INTEGER DEFAULT 5,
      upvotes_count INTEGER DEFAULT 0,
      featured INTEGER DEFAULT 0,
      published INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS article_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      question_en TEXT NOT NULL,
      question_pl TEXT NOT NULL,
      options_json TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
      event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
      last_message_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT DEFAULT 'open',
      admin_note TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS auth_codes (
      purpose TEXT NOT NULL,
      target_key TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (purpose, target_key)
    );

    CREATE TABLE IF NOT EXISTS dsa_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      target_type TEXT NOT NULL DEFAULT 'listing',
      target_id INTEGER,
      target_url TEXT NOT NULL,
      category TEXT NOT NULL,
      reason TEXT NOT NULL,
      reporter_name TEXT NOT NULL,
      reporter_email TEXT NOT NULL,
      good_faith INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open',
      admin_note TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS moderation_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      ip TEXT DEFAULT '',
      action_type TEXT NOT NULL,
      violation_type TEXT NOT NULL,
      detail TEXT DEFAULT '',
      snippet TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS auth_failures (
      key TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      first_fail_at INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT 'general',
      message TEXT NOT NULL,
      ip TEXT DEFAULT '',
      email_sent INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS escrow_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      order_code TEXT NOT NULL,
      event_type TEXT NOT NULL,
      amount_pln REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'PLN',
      provider TEXT NOT NULL DEFAULT 'nomady_demo_escrow',
      provider_ref TEXT DEFAULT '',
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      note TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stripe_webhook_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      processed_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const hasColumn = (table, col) =>
    db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);

  if (!hasColumn('users', 'token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'admin_token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN admin_token_version INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'phone')) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT '';");
  }
  if (!hasColumn('users', 'email_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'phone_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0;');
  }
  db.exec('UPDATE users SET email_verified = 1 WHERE verified = 1 AND email_verified = 0;');
  if (!hasColumn('users', 'terms_accepted_at')) {
    db.exec('ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;');
  }
  if (!hasColumn('users', 'marketing_consent')) {
    db.exec('ALTER TABLE users ADD COLUMN marketing_consent INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'marketing_consent_at')) {
    db.exec('ALTER TABLE users ADD COLUMN marketing_consent_at TEXT;');
  }
  if (!hasColumn('listings', 'seller_type')) {
    db.exec("ALTER TABLE listings ADD COLUMN seller_type TEXT NOT NULL DEFAULT 'private';");
  }
  if (!hasColumn('listings', 'brand')) {
    db.exec("ALTER TABLE listings ADD COLUMN brand TEXT DEFAULT '';");
  }
  if (!hasColumn('listings', 'dimensions')) {
    db.exec("ALTER TABLE listings ADD COLUMN dimensions TEXT DEFAULT '';");
  }
  if (!hasColumn('listings', 'purchase_year')) {
    db.exec("ALTER TABLE listings ADD COLUMN purchase_year TEXT DEFAULT '';");
  }
  if (!hasColumn('listings', 'defects_note')) {
    db.exec("ALTER TABLE listings ADD COLUMN defects_note TEXT DEFAULT '';");
  }
  if (!hasColumn('orders', 'payment_provider')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'escrow_pending';");
  }
  if (!hasColumn('orders', 'payment_status')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'pending';");
  }
  if (!hasColumn('orders', 'payment_ref')) {
    db.exec('ALTER TABLE orders ADD COLUMN payment_ref TEXT;');
  }
  if (!hasColumn('orders', 'idempotency_key')) {
    db.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT;');
  }
  if (!hasColumn('users', 'stripe_account_id')) {
    db.exec("ALTER TABLE users ADD COLUMN stripe_account_id TEXT DEFAULT '';");
  }
  if (!hasColumn('users', 'stripe_onboarding_complete')) {
    db.exec('ALTER TABLE users ADD COLUMN stripe_onboarding_complete INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'stripe_charges_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN stripe_charges_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'stripe_payouts_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN stripe_payouts_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('users', 'payout_iban_last4')) {
    db.exec("ALTER TABLE users ADD COLUMN payout_iban_last4 TEXT DEFAULT '';");
  }
  if (!hasColumn('orders', 'delivery_fee_pln')) {
    db.exec('ALTER TABLE orders ADD COLUMN delivery_fee_pln REAL NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('orders', 'seller_payout_pln')) {
    db.exec('ALTER TABLE orders ADD COLUMN seller_payout_pln REAL NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('orders', 'payout_status')) {
    db.exec("ALTER TABLE orders ADD COLUMN payout_status TEXT NOT NULL DEFAULT 'not_funded';");
  }
  if (!hasColumn('orders', 'stripe_checkout_session_id')) {
    db.exec('ALTER TABLE orders ADD COLUMN stripe_checkout_session_id TEXT;');
  }
  if (!hasColumn('orders', 'stripe_payment_intent_id')) {
    db.exec('ALTER TABLE orders ADD COLUMN stripe_payment_intent_id TEXT;');
  }
  if (!hasColumn('orders', 'stripe_charge_id')) {
    db.exec('ALTER TABLE orders ADD COLUMN stripe_charge_id TEXT;');
  }
  if (!hasColumn('orders', 'stripe_transfer_id')) {
    db.exec('ALTER TABLE orders ADD COLUMN stripe_transfer_id TEXT;');
  }
  if (!hasColumn('orders', 'stripe_refund_id')) {
    db.exec('ALTER TABLE orders ADD COLUMN stripe_refund_id TEXT;');
  }
  if (!hasColumn('orders', 'transfer_group')) {
    db.exec('ALTER TABLE orders ADD COLUMN transfer_group TEXT;');
  }
  if (!hasColumn('orders', 'paid_at')) {
    db.exec('ALTER TABLE orders ADD COLUMN paid_at TEXT;');
  }
  if (!hasColumn('orders', 'handover_confirmed_at')) {
    db.exec('ALTER TABLE orders ADD COLUMN handover_confirmed_at TEXT;');
  }
  if (!hasColumn('orders', 'released_at')) {
    db.exec('ALTER TABLE orders ADD COLUMN released_at TEXT;');
  }
  if (!hasColumn('orders', 'refund_amount_pln')) {
    db.exec('ALTER TABLE orders ADD COLUMN refund_amount_pln REAL NOT NULL DEFAULT 0;');
  }
  if (!hasColumn('orders', 'refunded_at')) {
    db.exec('ALTER TABLE orders ADD COLUMN refunded_at TEXT;');
  }
  if (!hasColumn('orders', 'escrow_release_error')) {
    db.exec("ALTER TABLE orders ADD COLUMN escrow_release_error TEXT DEFAULT '';");
  }
  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;'
  );
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL AND google_id != '';
    CREATE INDEX IF NOT EXISTS idx_orders_checkout_session ON orders (stripe_checkout_session_id);
    CREATE INDEX IF NOT EXISTS idx_orders_payment_intent ON orders (stripe_payment_intent_id);
    CREATE INDEX IF NOT EXISTS idx_escrow_ledger_order ON escrow_ledger (order_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_listings_browse ON listings (status, featured DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_listings_seller ON listings (seller_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders (buyer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders (seller_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_listing ON orders (listing_id, status);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages (conversation_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reviews_target ON reviews (target_type, target_id, status);
    CREATE INDEX IF NOT EXISTS idx_conversations_users ON conversations (user_a_id, user_b_id);
  `);
  db.prepare("UPDATE users SET avatar_url = '' WHERE avatar_url LIKE '%dicebear.com%'").run();

  const existingCfg = getSetting('site_config', null);
  if (existingCfg && typeof existingCfg === 'object') {
    const cleaned = { ...existingCfg };
    let changed = false;
    const legacyCleanups = [
      ['legal_name', 'Nomady Sp. z o.o.', 'Nomady spółka z ograniczoną odpowiedzialnością'],
      ['legal_address', 'ul. Marszałkowska 89, 00-693 Warszawa, Poland', ''],
      ['legal_court', 'Sąd Rejonowy dla m.st. Warszawy w Warszawie, XII Wydział Gospodarczy KRS', ''],
      ['legal_krs', 'Pending KRS registration', ''],
      ['legal_nip', 'Pending NIP registration', ''],
      ['legal_regon', 'Pending REGON registration', ''],
      ['legal_capital', '5 000,00 PLN (paid in full)', ''],
      ['dsa_email', 'dsa@thenomady.com', 'info@thenomady.com'],
    ];
    for (const [k, oldVal, nextVal] of legacyCleanups) {
      if (cleaned[k] === oldVal) {
        cleaned[k] = nextVal;
        changed = true;
      }
    }
    for (const k of ['legal_phone', 'payment_provider_name', 'terms_effective_date']) {
      if (cleaned[k] === undefined) {
        cleaned[k] = '';
        changed = true;
      }
    }
    if (changed) {
      setSetting('site_config', cleaned);
    }
  }
}

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value_json FROM site_settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return fallback;
  }
}

export function setSetting(key, val) {
  db.prepare(`
    INSERT INTO site_settings (key, value_json, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = CURRENT_TIMESTAMP
  `).run(key, JSON.stringify(val));
}

export function getHandoverHubs() {
  const custom = getSetting('handover_hubs', null);
  if (Array.isArray(custom) && custom.length > 0) {
    return custom;
  }
  return SAFE_HANDOVER_HUBS;
}

export function getAllSettings() {
  const rows = db.prepare('SELECT key, value_json FROM site_settings').all();
  const out = {};
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value_json);
    } catch {
      out[r.key] = r.value_json;
    }
  }
  return out;
}
