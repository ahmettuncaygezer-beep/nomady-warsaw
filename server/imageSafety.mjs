import fs from 'node:fs';
import path from 'node:path';
import ort from 'onnxruntime-node';
import sharp from 'sharp';
import { DATA_DIR } from './env.mjs';

sharp.cache(false);

const MODEL_PATH = path.resolve(DATA_DIR, 'models', 'nsfw_vit_int8.onnx');
const MODEL_SIZE = 224;
const MAX_INPUT_PIXELS = 25_000_000;
const MAX_DIMENSION = 10_000;
const RAW_THRESHOLD = Number(process.env.NSFW_THRESHOLD);
const NSFW_THRESHOLD = Number.isFinite(RAW_THRESHOLD)
  ? Math.max(0.25, Math.min(0.85, RAW_THRESHOLD))
  : 0.45;

let sessionPromise = null;

async function getSession() {
  if (!sessionPromise) {
    if (!fs.existsSync(MODEL_PATH)) {
      throw new Error(`NSFW safety model not found at ${MODEL_PATH}. Run "npm run setup:safety".`);
    }
    sessionPromise = ort.InferenceSession.create(MODEL_PATH, {
      executionProviders: ['cpu'],
    }).catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }
  return sessionPromise;
}

export async function warmUpImageSafety() {
  await getSession();
}

function softmax(logits) {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const val = Math.exp(logits[i] - maxVal);
    exps[i] = val;
    sum += val;
  }
  return exps.map((v) => v / sum);
}

/**
 * Validates dimensions, strips all EXIF/GPS metadata by re-encoding safely,
 * and scores the image with the local quantized ViT NSFW model (fail-closed).
 */
export async function sanitizeAndScanImage(filePath, ext = '.jpg') {
  let meta;
  try {
    meta = await sharp(filePath, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    return { ok: false, reason: 'invalid_image' };
  }

  if (
    !meta ||
    !meta.width ||
    !meta.height ||
    meta.width < 8 ||
    meta.height < 8 ||
    meta.width > MAX_DIMENSION ||
    meta.height > MAX_DIMENSION
  ) {
    return { ok: false, reason: 'invalid_image' };
  }

  if ((meta.pages || 1) > 1) {
    return { ok: false, reason: 'animated_media' };
  }

  if (!['jpeg', 'png', 'webp', 'heif', 'avif'].includes(String(meta.format || '').toLowerCase())) {
    return { ok: false, reason: 'invalid_image' };
  }

  // Re-encode safely without EXIF/GPS/XMP metadata
  const cleanTmp = `${filePath}.clean`;
  try {
    let pipeline = sharp(filePath, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true });

    if (ext === '.png') {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else if (ext === '.webp') {
      pipeline = pipeline.webp({ quality: 88 });
    } else if (ext === '.avif') {
      pipeline = pipeline.avif({ quality: 80 });
    } else {
      pipeline = pipeline.jpeg({ quality: 88, mozjpeg: true });
    }

    await pipeline.toFile(cleanTmp);
    fs.renameSync(cleanTmp, filePath);
  } catch {
    try {
      if (fs.existsSync(cleanTmp)) fs.unlinkSync(cleanTmp);
    } catch {
      // ignore cleanup error
    }
    return { ok: false, reason: 'invalid_image' };
  }

  // Run local ViT NSFW inference on 224x224 RGB NCHW Float32 tensor
  try {
    const session = await getSession();
    const { data } = await sharp(filePath, { limitInputPixels: MAX_INPUT_PIXELS })
      .resize(MODEL_SIZE, MODEL_SIZE, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const planeSize = MODEL_SIZE * MODEL_SIZE;
    const floatValues = new Float32Array(3 * planeSize);
    for (let i = 0; i < planeSize; i++) {
      // preprocessor_config: rescale 1/255, mean=0.5, std=0.5 => (px / 127.5) - 1.0
      floatValues[i] = data[i * 3] / 127.5 - 1.0;
      floatValues[planeSize + i] = data[i * 3 + 1] / 127.5 - 1.0;
      floatValues[2 * planeSize + i] = data[i * 3 + 2] / 127.5 - 1.0;
    }

    const inputName = session.inputNames?.[0] || 'pixel_values';
    const outputName = session.outputNames?.[0] || 'logits';
    const tensor = new ort.Tensor('float32', floatValues, [1, 3, MODEL_SIZE, MODEL_SIZE]);
    const results = await session.run({ [inputName]: tensor });
    const logits = Array.from(results[outputName].data);
    const probs = softmax(logits);
    const normalScore = Number(probs[0] ?? 0);
    const nsfwScore = Number(probs[1] ?? 0);

    if (nsfwScore >= NSFW_THRESHOLD) {
      return {
        ok: false,
        reason: 'nsfw_image',
        normalScore,
        nsfwScore,
      };
    }

    return {
      ok: true,
      normalScore,
      nsfwScore,
    };
  } catch (err) {
    console.error('[IMAGE SAFETY ERROR]', err);
    return { ok: false, reason: 'scanner_error' };
  }
}
