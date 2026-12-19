import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const MODEL_URL =
  process.env.NSFW_MODEL_URL ||
  'https://huggingface.co/onnx-community/nsfw_image_detection-ONNX/resolve/main/onnx/model_quantized.onnx';
const DATA_DIR = path.resolve(
  String(process.env.DATA_DIR || '').trim() || path.resolve(import.meta.dirname, '..', 'data')
);
const MODEL_DIR = path.resolve(DATA_DIR, 'models');
const MODEL_PATH = path.join(MODEL_DIR, 'nsfw_vit_int8.onnx');
const MIN_EXPECTED_BYTES = 50 * 1024 * 1024;

async function main() {
  fs.mkdirSync(MODEL_DIR, { recursive: true });
  if (fs.existsSync(MODEL_PATH)) {
    const stat = fs.statSync(MODEL_PATH);
    if (stat.size >= MIN_EXPECTED_BYTES) {
      console.log(`NSFW ONNX model already present (${(stat.size / 1048576).toFixed(1)} MB): ${MODEL_PATH}`);
      return;
    }
  }

  console.log(`Downloading quantized NSFW ViT ONNX model from ${MODEL_URL}...`);
  const res = await fetch(MODEL_URL, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download NSFW model: HTTP ${res.status}`);
  }

  const tmpPath = `${MODEL_PATH}.tmp`;
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));

  const stat = fs.statSync(tmpPath);
  if (stat.size < MIN_EXPECTED_BYTES) {
    fs.unlinkSync(tmpPath);
    throw new Error(`Downloaded model unexpectedly small (${stat.size} bytes).`);
  }

  fs.renameSync(tmpPath, MODEL_PATH);
  console.log(`Saved NSFW ONNX model (${(stat.size / 1048576).toFixed(1)} MB) -> ${MODEL_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
