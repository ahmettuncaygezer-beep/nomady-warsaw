import { ALLOWED_ORIGINS, IS_PROD, RESOLVED_SITE_URL } from './env.mjs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { db, getSetting, getHandoverHubs, UPLOADS_DIR } from './db.mjs';
import { seedDatabase } from './seed.mjs';
import { DEFAULT_SITE_SETTINGS, WARSAW_DISTRICTS } from './constants.mjs';

import authRoutes from './routes/auth.mjs';
import listingsRoutes, { uploadMiddleware } from './routes/listings.mjs';
import ordersRoutes from './routes/orders.mjs';
import wishlistsRoutes from './routes/wishlists.mjs';
import reviewsRoutes, { pollsRouter } from './routes/reviews.mjs';
import eventsRoutes from './routes/events.mjs';
import journalRoutes from './routes/journal.mjs';
import mapRoutes from './routes/map.mjs';
import dashboardRoutes from './routes/dashboard.mjs';
import messagesRoutes from './routes/messages.mjs';
import reportsRoutes from './routes/reports.mjs';
import contactRoutes from './routes/contact.mjs';
import adminRoutes from './routes/admin.mjs';
import usersRoutes from './routes/users.mjs';
import paymentsRoutes, { stripeWebhookHandler } from './routes/payments.mjs';
import { getPaymentConfig } from './payments.mjs';
import { requireAuth } from './auth.mjs';
import { csrfOriginGuard, validateUploadedImages } from './security.mjs';
import { warmUpImageSafety } from './imageSafety.mjs';

seedDatabase();
warmUpImageSafety().catch((err) => console.error('[IMAGE SAFETY WARMUP ERROR]', err));

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const siteRoot = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(siteRoot, 'public');
const distDir = path.join(siteRoot, 'dist');

app.disable('x-powered-by');
if (IS_PROD || process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

// Never leak internal error text (stack/SQL/path details) to clients in production
if (IS_PROD) {
  app.use((req, res, next) => {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 500 && body && typeof body === 'object' && 'error' in body) {
        console.error('[API 5XX]', req.method, req.originalUrl, body.error);
        return origJson({ error: 'Internal server error. Please try again later.' });
      }
      return origJson(body);
    };
    next();
  });
}

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts:
      process.env.FORCE_HTTPS === '1'
        ? { maxAge: 63072000, includeSubDomains: true, preload: true }
        : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com', 'https://js.stripe.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://tile.openstreetmap.org',
          'https://*.tile.openstreetmap.org',
          'https://lh3.googleusercontent.com',
          'https://*.googleusercontent.com',
        ],
        mediaSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'https://oauth2.googleapis.com', 'https://www.googleapis.com', 'https://accounts.google.com', 'https://api.stripe.com'],
        frameSrc: ['https://accounts.google.com', 'https://js.stripe.com', 'https://checkout.stripe.com'],
        frameAncestors: ["'none'"],
        formAction: ["'self'", 'https://checkout.stripe.com', 'https://accounts.google.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
      },
    },
  })
);

app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(self "https://js.stripe.com" "https://checkout.stripe.com"), usb=(), geolocation=()');
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  })
);
// Stripe webhook requires raw body signature verification before express.json() & CSRF guard
const webhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: IS_PROD ? 600 : 10000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many webhook requests.' },
});
app.post('/api/payments/webhook', webhookLimiter, express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api', csrfOriginGuard);

// Global per-IP API throttle (DoS / scraping protection)
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: IS_PROD ? 1500 : 20000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests from this network. Please slow down.' },
  })
);

// All state-changing API calls (POST/PUT/PATCH/DELETE) get a stricter per-IP budget
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: IS_PROD ? 300 : 5000,
    skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many write requests. Please slow down and try again shortly.' },
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: IS_PROD ? 25 : 250,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: IS_PROD ? 60 : 400,
  skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

const msgLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: IS_PROD ? 60 : 300,
  skip: (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many messages sent. Please wait a moment.' },
});

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: IS_PROD ? 10 : 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many contact messages sent. Please try again later.' },
});

// Static media and user uploads (hardened against inline script execution)
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('Cache-Control', 'public, max-age=3600');
    },
  })
);
app.use('/media', express.static(path.join(publicDir, 'media'), { maxAge: '1d' }));
function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

app.get('/robots.txt', (_req, res) => {
  const robotsPath = path.join(publicDir, 'robots.txt');
  if (fs.existsSync(robotsPath)) {
    res.type('text/plain').sendFile(robotsPath);
  } else {
    res
      .type('text/plain')
      .send('User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /uploads/\nAllow: /\n\nSitemap: https://thenomady.com/sitemap.xml\n');
  }
});
app.get('/sitemap.xml', (_req, res) => {
  try {
    const baseUrl = (RESOLVED_SITE_URL || 'https://thenomady.com').replace(/\/+$/, '');
    const entries = [
      { loc: '/', changefreq: 'daily', priority: '1.0' },
      { loc: '/marketplace', changefreq: 'hourly', priority: '0.9' },
      { loc: '/map', changefreq: 'hourly', priority: '0.8' },
      { loc: '/events', changefreq: 'daily', priority: '0.8' },
      { loc: '/journal', changefreq: 'weekly', priority: '0.8' },
      { loc: '/contact', changefreq: 'monthly', priority: '0.6' },
      { loc: '/how-it-works', changefreq: 'weekly', priority: '0.8' },
      { loc: '/sell', changefreq: 'weekly', priority: '0.7' },
      { loc: '/terms', changefreq: 'monthly', priority: '0.4' },
      { loc: '/privacy', changefreq: 'monthly', priority: '0.4' },
      { loc: '/cookies', changefreq: 'monthly', priority: '0.3' },
      { loc: '/refunds', changefreq: 'monthly', priority: '0.4' },
      { loc: '/dsa', changefreq: 'monthly', priority: '0.3' },
      { loc: '/accessibility', changefreq: 'monthly', priority: '0.3' },
    ];

    const listings = db.prepare("SELECT id, created_at FROM listings WHERE status = 'active' ORDER BY id DESC LIMIT 500").all();
    for (const l of listings) {
      entries.push({
        loc: `/listing/${l.id}`,
        lastmod: l.created_at ? String(l.created_at).slice(0, 10) : undefined,
        changefreq: 'daily',
        priority: '0.7',
      });
    }

    const events = db.prepare("SELECT id, created_at FROM events WHERE status = 'active' ORDER BY start_at DESC LIMIT 200").all();
    for (const ev of events) {
      entries.push({
        loc: `/events/${ev.id}`,
        lastmod: ev.created_at ? String(ev.created_at).slice(0, 10) : undefined,
        changefreq: 'daily',
        priority: '0.7',
      });
    }

    const articles = db.prepare('SELECT slug, created_at FROM articles WHERE published = 1 ORDER BY created_at DESC LIMIT 200').all();
    for (const a of articles) {
      entries.push({
        loc: `/journal/${encodeURIComponent(a.slug)}`,
        lastmod: a.created_at ? String(a.created_at).slice(0, 10) : undefined,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }

    const urlTags = entries
      .map((u) => {
        const lastmod = u.lastmod ? `<lastmod>${escapeXml(u.lastmod)}</lastmod>` : '';
        return `  <url><loc>${escapeXml(`${baseUrl}${u.loc}`)}</loc>${lastmod}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlTags}\n</urlset>\n`;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('application/xml').send(xml);
  } catch (err) {
    res.status(500).type('text/plain').send(IS_PROD ? 'Internal server error' : err.message);
  }
});

app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT 1 AS ok').get();
    res.json({ ok: true, city: 'Warsaw', currency: 'PLN', primaryLang: 'en', secondaryLang: 'pl' });
  } catch {
    res.status(503).json({ ok: false, error: 'Database unavailable.' });
  }
});

app.get('/api/site-settings', (_req, res) => {
  const settings = { ...DEFAULT_SITE_SETTINGS, ...getSetting('site_config', DEFAULT_SITE_SETTINGS) };
  res.json({
    settings,
    districts: WARSAW_DISTRICTS,
    hubs: getHandoverHubs(),
    payments: getPaymentConfig(),
  });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/google', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/send-otp', authLimiter);
app.use('/api/auth/verify-otp', authLimiter);
app.use('/api/admin/auth/login', authLimiter);
app.use('/api/auth', authRoutes);

app.use('/api/upload', writeLimiter);
app.use('/api/orders', writeLimiter);
app.use('/api/reports', writeLimiter);
app.use('/api/messages/conversations', msgLimiter);
app.use(
  '/api/admin',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: IS_PROD ? 600 : 5000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many admin requests. Please slow down.' },
  })
);

app.post('/api/upload', requireAuth, uploadMiddleware, validateUploadedImages, (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'No image files uploaded.' });
  res.status(201).json({ urls: files.map((f) => `/uploads/${f.filename}`) });
});
app.use('/api/listings', listingsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', writeLimiter, paymentsRoutes);
app.use('/api/wishlists', wishlistsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/contact', contactLimiter, contactRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', usersRoutes);

// Dedicated alias for /api/polls and /api/votes directly
app.use('/api', pollsRouter);

// Unknown API routes return JSON 404 (never the SPA shell / HTML)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Serve Vite production build if present
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/media/')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, _next) => {
  for (const f of req?.files || []) {
    try {
      if (f?.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
    } catch {
      // ignore temp cleanup errors
    }
  }
  if (err?.message === 'Origin not allowed by CORS') {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  if (err?.name === 'MulterError') {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Photo is too large (max 10 MB per file).'
        : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many files uploaded (max 8).'
          : 'Invalid upload request.';
    return res.status(400).json({ error: msg });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  const status = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500;
  if (status >= 500) console.error('[SERVER ERROR]', err);
  const publicMsg =
    status >= 500 && IS_PROD ? 'Internal server error. Please try again later.' : err?.message || 'Request failed.';
  res.status(status).json({ error: publicMsg });
});

const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`Nomady Warsaw server listening on http://${HOST}:${PORT}`);
});
