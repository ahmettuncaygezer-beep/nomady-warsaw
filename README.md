# Nomady Warsaw (`thenomady.com`) — Platform & Deployment Guide

Circular nomad e-commerce (Buy / Sell / Rent), flexible rentals, live Warsaw Nomad Radar map, community events, bilingual Warsaw Journal (`EN` primary / `PL` secondary), personal Nomad Passport dashboard, real-time messaging, and executive Admin Console.

## Quick Start (Local Production Mode)
```bash
cd site
npm install
npm run build
npm start
# Open http://localhost:3000
```

## Sample Data (Auto-Seeding)
- The full sample catalog (14 products, 8 events, 8 Warsaw Journal articles, reviews, polls, and sample users) lives in `server/seed.mjs`, with all optimized photos already committed in `public/media/`.
- In local/dev mode (`NODE_ENV !== 'production'`), `server/index.mjs` automatically seeds an empty SQLite database on first `npm start` (or run `npm run seed` manually).
- In production (`NODE_ENV=production`), auto-seeding is disabled by default for safety. To populate the sample catalog on a fresh production database, set:
  ```env
  ALLOW_SEED_IN_PROD=1
  ADMIN_INITIAL_PASSWORD=your-strong-password-12-plus-chars
  ```
  (Remove `ALLOW_SEED_IN_PROD` after the first boot.)

## Media Pipeline (Non-Destructive)
- All raw source photography lives inside `source_media/` (`scenes/`, `products/`, `events/`, `journal/`) and is included in this repository.
- Processed web media is output to `public/media/`.
- To re-render images after updating files in `source_media/`, run:
  ```bash
  npm run media
  ```

## Environment & Google OAuth (`.env`)
Copy `.env.example` to `.env` inside `site/`:
```env
PORT=3000
NODE_ENV=production
JWT_SECRET=your-long-random-secret
GOOGLE_CLIENT_ID=your-google-oauth-web-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
SITE_URL=https://thenomady.com
```
Google Cloud Console setup (Web application OAuth client):
- **Authorized JavaScript origins**: `https://thenomady.com` (and `http://localhost:3000` for local testing)
- **Authorized redirect URIs**: `https://thenomady.com/api/auth/google/callback` (and `http://localhost:3000/api/auth/google/callback` locally, or override via `GOOGLE_REDIRECT_URI`)

Behavior by configuration:
- `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`: full OAuth 2.0 Authorization Code + PKCE (`S256`) + `nonce` redirect flow (`/api/auth/google/start` -> `/api/auth/google/callback`) plus RODO completion (`/register?google_complete=1`) for first-time users and Dashboard account linking/unlinking.
- `GOOGLE_CLIENT_ID` only: Google Identity Services (GSI) button verified via Google JWKS (`RS256`) on `POST /api/auth/google`.
- Omitted locally (`NODE_ENV !== 'production'`): interactive Local Google Account Picker (Demo mode) to test existing sign-in, new sign-up + RODO consent, and account linking.

## Stripe Escrow & Connect Setup (Platform-Held Funds)
Nomady uses **Stripe Connect Express (Separate Charges & Transfers)** so buyer payments stay safely in Nomady's own Stripe platform balance until the buyer confirms item receipt, at which point the payout automatically transfers to the seller's connected Express account:
1. Add your keys in `site/.env`:
   - `STRIPE_SECRET_KEY=sk_test_...` (or `sk_live_...`)
   - `STRIPE_PUBLISHABLE_KEY=pk_test_...`
   - `STRIPE_WEBHOOK_SECRET=whsec_...`
   - `STRIPE_CONNECT_COUNTRY=PL` (optional, defaults to `PL`)
2. Configure a Stripe Webhook pointing to `https://your-domain.com/api/payments/webhook` subscribed to:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.expired`
   - `checkout.session.async_payment_failed`
   - `charge.refunded`
   - `account.updated`
3. When `STRIPE_SECRET_KEY` is omitted locally (`NODE_ENV !== 'production'`), the platform automatically runs in **Nomady Demo Escrow Mode** with full on-site hold, confirmation, deferred payout, refund, and ledger simulation.

## Cloud Deployment (Real Full-Stack Backend)
Vercel serves only static files (`dist/`), so Express + `node:sqlite` (`/api/*`) will return `404` on Vercel (`vercel.json` only rewrites SPA client routes so `/marketplace` reloads do not 404). Deploy the real full-stack app (frontend + backend + SQLite on the same origin) with **Render**, **Railway**, or **Docker**:

### Option A: Render (Blueprint — `render.yaml`)
1. Connect `ahmettuncaygezer-beep/nomady-warsaw` in [Render Dashboard](https://dashboard.render.com/) → **New + → Blueprint**.
2. Render reads `render.yaml` (Node 24 Docker runtime, persistent 1 GB disk mounted at `/data`, auto-generated `JWT_SECRET`, `ALLOW_SEED_IN_PROD=1`, `/api/health` check).
3. Enter `ADMIN_INITIAL_PASSWORD` (min 12 chars) and optionally Stripe / Google / SMTP keys.
4. Once live, all 14 sample products, 8 events, and 8 journal articles are seeded automatically into `/data/nomady.db` on first boot (you can remove `ALLOW_SEED_IN_PROD` afterward).

### Option B: Railway (`railway.json`)
1. Connect the GitHub repo in [Railway](https://railway.com/) → **New Project → Deploy from GitHub repo** (auto-uses `Dockerfile` + `railway.json`).
2. Add a persistent **Volume** mounted at `/data`.
3. Set env vars: `NODE_ENV=production`, `PORT=3000`, `HOST=0.0.0.0`, `DATA_DIR=/data`, `TRUST_PROXY=1`, `FORCE_HTTPS=1`, `JWT_SECRET` (32+ random chars), `ALLOW_SEED_IN_PROD=1`, and `ADMIN_INITIAL_PASSWORD` (12+ chars). Railway automatically provides `RAILWAY_PUBLIC_DOMAIN`.

## Deploying to `thenomady.com` (PM2)
```bash
npm ci
npm run build
pm2 start ecosystem.config.cjs
```
Database (`site/data/nomady.db`) and uploaded listing photos (`site/data/uploads/`) are created and seeded automatically on first boot. Run `npm run seed -- --force` only if you want to reset demo data.

## Seeded Demo Accounts
- **Admin Console (`/admin`)**: `admin@thenomady.com` / `Admin123!`
- **Nomad User (`/dashboard`)**: `alex@thenomady.com` / `Nomady123!`
