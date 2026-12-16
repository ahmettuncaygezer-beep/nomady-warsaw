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

## Media Pipeline (Non-Destructive)
- All raw source photography lives untouched inside `../source_media/` (`scenes/`, `products/`, `events/`, `journal/`).
- Processed web media & the 6 scroll-triggered looping H.264 MP4 chapters (`ch1-hero-warsaw.mp4` .. `ch6-journal-circular.mp4`) are output to `site/public/media/`.
- To re-render videos or images after updating files in `source_media/`, run:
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
SITE_URL=https://thenomady.com
```
When `GOOGLE_CLIENT_ID` is omitted locally, Google Sign-In automatically runs in interactive Demo mode; setting `GOOGLE_CLIENT_ID` enables real Google ID token verification via `POST /api/auth/google`.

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
