import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_ORIGINS, IS_PROD } from './env.mjs';
import { db, UPLOADS_DIR } from './db.mjs';
import { sanitizeAndScanImage } from './imageSafety.mjs';
import { logModerationEvent } from './moderation.mjs';

export function isSafeMediaUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/[\s<>"'`]/.test(trimmed)) return false;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/media/')) {
    return !trimmed.includes('..');
  }
  return false;
}

export function isSafeOAuthAvatarUrl(url) {
  if (!url) return true;
  if (isSafeMediaUrl(url)) return true;
  try {
    const parsed = new URL(String(url).trim());
    return parsed.protocol === 'https:' && /^lh[3-6]\.googleusercontent\.com$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function clipText(val, maxLen = 500) {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function detectImageType(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(32);
    const bytesRead = fs.readSync(fd, buf, 0, 32, 0);
    if (bytesRead < 6) return { ok: false, isVideo: false, ext: '' };

    const tag4 = bytesRead >= 8 ? buf.toString('ascii', 4, 8) : '';

    // ISO BMFF containers (MP4/MOV/3GP vs static AVIF)
    if (bytesRead >= 12 && tag4 === 'ftyp') {
      const brand = buf.toString('ascii', 8, 12);
      const compat = bytesRead > 16 ? buf.toString('ascii', 16, bytesRead) : '';
      if (compat.includes('avis')) {
        return { ok: false, isVideo: true, ext: '' };
      }
      if (brand === 'avif' || (brand === 'mif1' && compat.includes('avif'))) {
        return { ok: true, isVideo: false, ext: '.avif' };
      }
      return { ok: false, isVideo: true, ext: '' };
    }

    // QuickTime top-level atoms
    if (['moov', 'mdat', 'wide', 'free'].includes(tag4)) {
      return { ok: false, isVideo: true, ext: '' };
    }

    // WebM / Matroska EBML header
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { ok: false, isVideo: true, ext: '' };
    }

    // AVI: RIFF....AVI 
    if (bytesRead >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'AVI ') {
      return { ok: false, isVideo: true, ext: '' };
    }

    // FLV / Ogg / ASF-WMV / MPEG video streams
    if (
      buf.toString('ascii', 0, 3) === 'FLV' ||
      buf.toString('ascii', 0, 4) === 'OggS' ||
      (buf[0] === 0x30 && buf[1] === 0x26 && buf[2] === 0xb2 && buf[3] === 0x75) ||
      (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && (buf[3] === 0xba || buf[3] === 0xb3))
    ) {
      return { ok: false, isVideo: true, ext: '' };
    }

    // Reject animated GIF clips
    const sig6 = buf.toString('ascii', 0, 6);
    if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
      return { ok: false, isVideo: true, ext: '' };
    }

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { ok: true, isVideo: false, ext: '.jpg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return { ok: true, isVideo: false, ext: '.png' };
    }
    // WebP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return { ok: true, isVideo: false, ext: '.webp' };
    }
    return { ok: false, isVideo: false, ext: '' };
  } catch {
    return { ok: false, isVideo: false, ext: '' };
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close error
      }
    }
  }
}

export async function validateUploadedImages(req, res, next) {
  const files = req.files || [];
  if (!files.length) return next();

  const cleanupAll = () => {
    for (const f of files) {
      try {
        if (f?.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
      } catch {
        // ignore unlink errors
      }
    }
  };

  const userId = req.user?.id || null;
  const ip = req.ip || req.socket?.remoteAddress || '';

  for (const f of files) {
    const detected = detectImageType(f.path);
    if (!detected.ok) {
      cleanupAll();
      if (detected.isVideo) {
        return res.status(400).json({
          code: 'VIDEO_NOT_ALLOWED',
          error: 'Video uploads are not allowed. Please upload photos only (JPG, PNG, WebP, max 10 MB).',
        });
      }
      return res.status(400).json({
        code: 'INVALID_IMAGE',
        error: 'Uploaded file is not a valid photo (JPG, PNG, WebP, AVIF — max 10 MB).',
      });
    }
    const currentExt = path.extname(f.filename).toLowerCase();
    if (currentExt !== detected.ext) {
      const nextFilename = `${path.basename(f.filename, currentExt)}${detected.ext}`;
      const nextPath = path.join(path.dirname(f.path), nextFilename);
      try {
        fs.renameSync(f.path, nextPath);
        f.filename = nextFilename;
        f.path = nextPath;
      } catch {
        cleanupAll();
        return res.status(500).json({ error: 'Failed to store uploaded image securely.' });
      }
    }

    const scan = await sanitizeAndScanImage(f.path, detected.ext);
    if (!scan.ok) {
      cleanupAll();
      if (scan.reason === 'nsfw_image') {
        const highConfidence = (scan.nsfwScore ?? 0) >= 0.75;
        logModerationEvent({
          userId,
          ip,
          actionType: 'image_upload',
          violationType: highConfidence ? 'nsfw_image_high' : 'nsfw_image',
          detail: `NSFW score=${(scan.nsfwScore ?? 0).toFixed(3)}`,
          snippet: f.originalname || f.filename,
        });
        if (highConfidence && userId && req.user?.role !== 'admin') {
          const strikes = db
            .prepare(`
              SELECT COUNT(*) AS cnt FROM moderation_events
              WHERE user_id = ? AND violation_type = 'nsfw_image_high'
                AND created_at >= datetime('now', '-1 hour')
            `)
            .get(userId).cnt;
          if (strikes >= 5) {
            db.prepare("UPDATE users SET status = 'suspended', token_version = token_version + 1 WHERE id = ?").run(userId);
          }
        }
        return res.status(400).json({
          code: 'NSFW_BLOCKED',
          error: 'Image rejected: nudity or sexually explicit content is strictly prohibited on Nomady Warsaw.',
        });
      }
      if (scan.reason === 'animated_media') {
        return res.status(400).json({
          code: 'VIDEO_NOT_ALLOWED',
          error: 'Videos and animated clips are not allowed. Please upload static photos only (max 10 MB).',
        });
      }
      if (scan.reason === 'scanner_error') {
        return res.status(503).json({
          code: 'SCANNER_UNAVAILABLE',
          error: 'Image safety verification is temporarily unavailable. Upload rejected.',
        });
      }
      return res.status(400).json({ error: 'Uploaded image could not be decoded safely.' });
    }
  }

  return next();
}

export function csrfOriginGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const hasAuthCookie = Boolean(req.cookies?.nomady_token || req.cookies?.nomady_admin_token);
  if (!hasAuthCookie) return next();

  const originHdr = req.get('origin');
  const refererHdr = req.get('referer');
  const candidate = originHdr || refererHdr;

  if (!candidate) {
    if (IS_PROD) {
      return res.status(403).json({ error: 'Forbidden origin.' });
    }
    return next();
  }

  try {
    const parsed = new URL(candidate);
    const reqHost = req.get('host');
    if (ALLOWED_ORIGINS.has(parsed.origin) || (!IS_PROD && reqHost && parsed.host === reqHost)) {
      return next();
    }
  } catch {
    // malformed origin/referer header rejected below
  }

  return res.status(403).json({ error: 'Forbidden origin.' });
}

export function cleanupUnreferencedUploads(urls) {
  if (!Array.isArray(urls) || !urls.length) return;
  for (const raw of urls) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/uploads/') || trimmed.includes('..')) continue;
    const basename = path.basename(trimmed);
    if (!basename) continue;
    try {
      const escapedLike = trimmed.replace(/[\\%_]/g, '\\$&');
      const refListings = db.prepare("SELECT 1 FROM listings WHERE images_json LIKE ? ESCAPE '\\' LIMIT 1").get(`%${escapedLike}%`);
      const refEvents = db.prepare('SELECT 1 FROM events WHERE cover_image = ? LIMIT 1').get(trimmed);
      const refArticles = db.prepare('SELECT 1 FROM articles WHERE cover_image = ? LIMIT 1').get(trimmed);
      const refUsers = db.prepare('SELECT 1 FROM users WHERE avatar_url = ? LIMIT 1').get(trimmed);
      if (refListings || refEvents || refArticles || refUsers) continue;
      const diskPath = path.resolve(UPLOADS_DIR, basename);
      const uploadsRoot = path.resolve(UPLOADS_DIR) + path.sep;
      if (diskPath.startsWith(uploadsRoot) && fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
    } catch {
      // ignore upload cleanup errors
    }
  }
}
