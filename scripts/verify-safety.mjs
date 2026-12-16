import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { sanitizeAndScanImage, warmUpImageSafety } from '../server/imageSafety.mjs';
import { detectContactSharing, detectProfanity, validateDisplayName } from '../server/moderation.mjs';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`SAFETY ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  console.log('1. Warming up local ONNX ViT NSFW detector...');
  await warmUpImageSafety();

  console.log('2. Scanning all seeded product & event photos (must have 0% false positives)...');
  const mediaDirs = [
    path.resolve(import.meta.dirname, '..', 'public', 'media', 'products'),
    path.resolve(import.meta.dirname, '..', 'public', 'media', 'events'),
  ];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomady-safety-'));
  try {
    let scannedCount = 0;
    for (const dir of mediaDirs) {
      for (const file of fs.readdirSync(dir)) {
        if (!/\.(jpe?g|png|webp)$/i.test(file)) continue;
        const src = path.join(dir, file);
        const dst = path.join(tmpDir, file);
        fs.copyFileSync(src, dst);
        const res = await sanitizeAndScanImage(dst, path.extname(file).toLowerCase());
        scannedCount += 1;
        assert(res.ok, `False positive on clean image ${file}: ${JSON.stringify(res)}`);
      }
    }
    console.log(`   Scanned ${scannedCount} clean marketplace/event photos -> 100% passed (0 false positives).`);

    console.log('3. Testing EXIF / GPS metadata stripping...');
    const exifSrc = path.join(mediaDirs[0], fs.readdirSync(mediaDirs[0]).find((f) => /\.jpe?g$/i.test(f)));
    const exifCopy = path.join(tmpDir, 'with-exif.jpg');
    await sharp(exifSrc)
      .withMetadata({ exif: { IFD0: { ImageDescription: 'Secret Home Camera GPS 52.2319 21.0067' } } })
      .jpeg()
      .toFile(exifCopy);
    const metaBefore = await sharp(exifCopy).metadata();
    assert(Boolean(metaBefore.exif), 'Test fixture did not embed EXIF');
    const scanClean = await sanitizeAndScanImage(exifCopy, '.jpg');
    assert(scanClean.ok, 'Clean image with EXIF failed scan');
    const metaAfter = await sharp(exifCopy).metadata();
    assert(!metaAfter.exif, 'EXIF metadata was not stripped during image sanitization');
    console.log('   EXIF/GPS metadata stripped completely.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('4. Testing multi-language (EN/PL/TR) profanity & evasion filter...');
  const blockedTexts = [
    'what the fuck man',
    'f.u.c.k you',
    'fuuuuck',
    'k4rwa mac',
    'k u r w a',
    'pierdol sie',
    's1kt1r git',
    'o.r.o.s.p.u cocugu',
    'yarrak kafa',
    'аmсık', // with Cyrillic homoglyphs
  ];
  for (const txt of blockedTexts) {
    assert(detectProfanity(txt).flagged, `Profanity should be blocked: "${txt}"`);
  }

  console.log('5. Testing strict display name / username safety...');
  const badNames = [
    'SexyDaddy69',
    'SapikAdam',
    'KurwaUser',
    'ZboczeniecPL',
    'Admin Official',
    'Nomady Support',
    'Jan 501234567',
    'https://bad.site',
  ];
  for (const nm of badNames) {
    assert(!validateDisplayName(nm).ok, `Bad username should be blocked: "${nm}"`);
  }
  const goodNames = [
    'Marek Kowalski',
    'Zofia Wiśniewska',
    'Ömer Çelik',
    'Jean-Luc Picard',
    'Anna Maria Nowak',
    'Wojciech Gola',
    'Jan Pustelnik',
    'Alex Sussex',
    'Adam Nagi',
  ];
  for (const nm of goodNames) {
    assert(validateDisplayName(nm).ok, `Valid display name falsely blocked: "${nm}"`);
  }

  console.log('6. Testing anti-phone & contact sharing filter...');
  const blockedContacts = [
    'Call me +48 501 234 567',
    'My number is 601-234-567',
    'Ara beni +90 532 123 45 67',
    'Telefon 05321234567',
    '5️⃣0️⃣1️⃣ 2️⃣3️⃣4️⃣ 5️⃣6️⃣7️⃣',
    'Napisz 5O1 234 567',
    'Message me at wa.me/48501234567',
    'Join t.me/warsawdeals',
    'call five zero one two three four five six seven',
    'WhatsApp @my_private_handle',
  ];
  for (const c of blockedContacts) {
    assert(detectContactSharing(c).flagged, `Contact sharing should be blocked: "${c}"`);
  }

  console.log('7. Testing false-positive resistance on normal Warsaw listings & messages...');
  const benignTexts = [
    'Solid Oak Desk 140x70cm for 460 PLN at Metro Świętokrzyska.',
    'Plac Sikorskiego 12, 00-693 Warszawa — pickup 2026-12-26 at 17:30.',
    'Classic picture frame, analytics hub, picnic blanket — order NMD-26-1088.',
    'Płytki kuchenne, gotówka przy odbiorze, kurczak curry obiad, 1,150 zł.',
    'Meeting at Bulwar Wiślany tomorrow around 19:00, thanks!',
    'Hi, I am interested in your oak desk!',
    'I got this chair in Mokotow',
    'Can you send me one more pic?',
    'City bicycle with aluminum pedals',
    'Puste mieszkanie w centrum, bok biurka zadbany',
    'Sony A7 Mk III camera body',
    'Meet at 10 am near Metro Politechnika',
    'IKEA Bekant 10472591 desk',
  ];
  for (const b of benignTexts) {
    assert(!detectProfanity(b).flagged, `False positive profanity on benign text: "${b}"`);
    assert(!detectContactSharing(b).flagged, `False positive phone detection on benign text: "${b}"`);
  }

  console.log('ALL SAFETY ENGINE VERIFICATIONS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
