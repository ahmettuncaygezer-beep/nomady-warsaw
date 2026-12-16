export const MAX_PHOTO_SIZE_MB = 10;
export const MAX_PHOTO_SIZE_BYTES = MAX_PHOTO_SIZE_MB * 1024 * 1024;
export const PHOTO_ACCEPT_ATTR =
  'image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif';

const VIDEO_EXT_RE =
  /\.(mp4|mov|m4v|webm|avi|mkv|3gp|3g2|wmv|flv|mpeg|mpg|ogv|mts|m2ts|ts|vob|gif)$/i;
const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp|avif)$/i;
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif)$/i;

/**
 * Client-side pre-upload guard: enforces static photo formats only (blocks videos/GIFs)
 * and enforces the 10 MB per-photo size ceiling before hitting POST /api/upload.
 */
export function validatePhotoFiles(
  files: File[] | FileList,
  lang: 'en' | 'pl'
): { valid: File[]; error: string | null } {
  const list = Array.from(files || []);
  const valid: File[] = [];
  let error: string | null = null;

  for (const file of list) {
    const mime = String(file.type || '').toLowerCase();
    const name = String(file.name || '');

    if (mime.startsWith('video/') || mime === 'image/gif' || VIDEO_EXT_RE.test(name)) {
      error =
        lang === 'pl'
          ? 'Przesyłanie wideo jest zablokowane — tylko zdjęcia (JPG, PNG, WebP, maks. 10 MB).'
          : 'Video uploads are not allowed — photos only (JPG, PNG, WebP, max 10 MB).';
      continue;
    }

    const mimeOk = mime ? ALLOWED_IMAGE_MIME_RE.test(mime) : false;
    const extOk = ALLOWED_IMAGE_EXT_RE.test(name);
    if (!mimeOk && !extOk) {
      error =
        lang === 'pl'
          ? 'Dozwolone są wyłącznie statyczne zdjęcia (JPG, PNG, WebP, AVIF — maks. 10 MB).'
          : 'Only static photo files are allowed (JPG, PNG, WebP, AVIF — max 10 MB).';
      continue;
    }

    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      error =
        lang === 'pl'
          ? `Zdjęcie „${name}” przekracza limit ${MAX_PHOTO_SIZE_MB} MB.`
          : `Photo "${name}" exceeds the ${MAX_PHOTO_SIZE_MB} MB limit.`;
      continue;
    }

    valid.push(file);
  }

  return { valid, error };
}
