import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const siteDir = path.resolve(import.meta.dirname, '..');
const repoSourceDir = path.resolve(siteDir, 'source_media');
const parentSourceDir = path.resolve(siteDir, '..', 'source_media');
const sourceDir = fs.existsSync(repoSourceDir) ? repoSourceDir : parentSourceDir;
const outDir = path.resolve(siteDir, 'public', 'media');

const videosOut = path.join(outDir, 'videos');
const scenesOut = path.join(outDir, 'scenes');
const productsOut = path.join(outDir, 'products');
const eventsOut = path.join(outDir, 'events');
const journalOut = path.join(outDir, 'journal');

for (const d of [videosOut, scenesOut, productsOut, eventsOut, journalOut]) {
  fs.mkdirSync(d, { recursive: true });
}

const ACTIVE_CHAPTERS = ['ch1', 'ch2', 'ch3', 'ch4'];

function findSourceImage(dir, baseName) {
  for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
    const p = path.join(dir, `${baseName}${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function processPair(srcPath, dstBasePath, maxWidth, maxHeight) {
  const meta = await sharp(srcPath).metadata();
  const srcW = meta.width || maxWidth;
  const srcH = meta.height || maxHeight;
  // Preserve exact target aspect ratio without upscaling beyond source dimensions
  const ratio = Math.min(1, srcW / maxWidth, srcH / maxHeight);
  const w = Math.max(2, Math.floor((maxWidth * ratio) / 2) * 2);
  const h = Math.max(2, Math.floor((maxHeight * ratio) / 2) * 2);

  await sharp(srcPath)
    .rotate()
    .resize(w, h, { fit: 'cover', position: 'centre', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(`${dstBasePath}.webp`);

  await sharp(srcPath)
    .rotate()
    .resize(w, h, { fit: 'cover', position: 'centre', withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(`${dstBasePath}.jpg`);

  return { w, h };
}

async function buildScenes() {
  // Remove legacy heavy MP4 videos & stale ch5/ch6 posters
  for (const f of fs.readdirSync(videosOut)) {
    if (f.endsWith('.mp4') || f !== 'ch1-poster.jpg') {
      fs.unlinkSync(path.join(videosOut, f));
    }
  }

  const srcScenesDir = path.join(sourceDir, 'scenes');
  let built = 0;
  for (const ch of ACTIVE_CHAPTERS) {
    for (const plate of ['a', 'b']) {
      const src = findSourceImage(srcScenesDir, `${ch}_${plate}`);
      if (!src) {
        console.warn(`[WARN] Missing scene image ${ch}_${plate}`);
        continue;
      }
      await processPair(src, path.join(scenesOut, `${ch}_${plate}`), 1344, 756);
      built += 1;
      if (ch === 'ch1' && plate === 'a') {
        // Keep clean og:image poster in /media/videos/ch1-poster.jpg
        await sharp(src)
          .rotate()
          .resize(1200, 675, { fit: 'cover', withoutEnlargement: true })
          .jpeg({ quality: 84, mozjpeg: true })
          .toFile(path.join(videosOut, 'ch1-poster.jpg'));
      }
    }
  }
  console.log(`Built ${built} crisp WebP/JPEG scene plates into ${scenesOut}`);
}

async function optimizeFolder(srcFolder, dstFolder, width, height, { withThumb = false } = {}) {
  if (!fs.existsSync(srcFolder)) return;
  const files = fs.readdirSync(srcFolder).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  for (const file of files) {
    const srcPath = path.join(srcFolder, file);
    const base = path.parse(file).name;
    await processPair(srcPath, path.join(dstFolder, base), width, height);
    if (withThumb) {
      await sharp(srcPath)
        .rotate()
        .resize(640, 480, { fit: 'cover', position: 'centre', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(path.join(dstFolder, `${base}-sm.webp`));
    }
  }
  console.log(`Optimized ${files.length} WebP+JPEG images into ${dstFolder}`);
}

await buildScenes();
await optimizeFolder(path.join(sourceDir, 'products'), productsOut, 1152, 864, { withThumb: true });
await optimizeFolder(path.join(sourceDir, 'events'), eventsOut, 1200, 675);
await optimizeFolder(path.join(sourceDir, 'journal'), journalOut, 1200, 675);
console.log('Sharp WebP + JPEG lightweight media pipeline complete!');
