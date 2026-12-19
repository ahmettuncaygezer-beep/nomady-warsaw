import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SITE_ROOT = path.resolve(import.meta.dirname, '..');
const ENV_PATH = path.join(SITE_ROOT, '.env');
export const DATA_DIR = path.resolve(
  String(process.env.DATA_DIR || '').trim() || path.join(SITE_ROOT, 'data')
);
const DEV_SECRET_FILE = path.join(DATA_DIR, '.dev_jwt_secret');

if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(ENV_PATH);
  } catch {
    // ignore malformed or unreadable local .env fallback errors in dev
  }
}

export const IS_PROD = process.env.NODE_ENV === 'production';
export const ALLOW_DEMO_AUTH = !IS_PROD && process.env.ALLOW_DEMO_AUTH !== 'false';

function resolveJwtSecret() {
  const envSecret = String(process.env.JWT_SECRET || '').trim();
  const isPlaceholder =
    !envSecret ||
    envSecret.length < 32 ||
    envSecret.includes('replace-with') ||
    envSecret.includes('change-in-prod');

  if (!isPlaceholder) {
    return envSecret;
  }

  if (IS_PROD) {
    throw new Error(
      'FATAL: Strong JWT_SECRET (min 32 random characters) is required when NODE_ENV=production.'
    );
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DEV_SECRET_FILE)) {
    const saved = fs.readFileSync(DEV_SECRET_FILE, 'utf8').trim();
    if (saved.length >= 32) return saved;
  }

  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(DEV_SECRET_FILE, generated, { mode: 0o600 });
  return generated;
}

export const JWT_SECRET = resolveJwtSecret();

function normalizeOrigin(raw) {
  try {
    return new URL(String(raw || '').trim()).origin;
  } catch {
    return null;
  }
}

const rawSiteUrl =
  String(process.env.SITE_URL || '').trim() ||
  String(process.env.RENDER_EXTERNAL_URL || '').trim() ||
  (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${String(process.env.RAILWAY_PUBLIC_DOMAIN).trim()}` : '');
export const RESOLVED_SITE_URL = rawSiteUrl.replace(/\/+$/, '');

const originSet = new Set();
const siteOrigin = normalizeOrigin(RESOLVED_SITE_URL);
if (siteOrigin) originSet.add(siteOrigin);

for (const item of String(process.env.ALLOWED_ORIGINS || '').split(',')) {
  const norm = normalizeOrigin(item);
  if (norm) originSet.add(norm);
}

if (!IS_PROD) {
  for (const devOrigin of [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]) {
    originSet.add(devOrigin);
  }
}

export const ALLOWED_ORIGINS = originSet;
