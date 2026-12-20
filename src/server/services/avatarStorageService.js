import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const AVATARS_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
const SAFE_STORAGE_KEY_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

const FORMAT_MIME_MAP = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function ensureAvatarsDir() {
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
}

/**
 * Inspects actual binary magic bytes to verify genuine JPEG, PNG, or WebP content.
 * Prevents disguised HTML, SVG, scripts, or executables renamed to image extensions.
 */
export function detectImageFormatFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mimeType: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }

  return null;
}

export function isValidAvatarStorageKey(storageKey) {
  return typeof storageKey === 'string' && SAFE_STORAGE_KEY_REGEX.test(storageKey);
}

export function resolveAvatarFilePath(storageKey) {
  if (!isValidAvatarStorageKey(storageKey)) {
    return null;
  }
  const resolved = path.resolve(AVATARS_DIR, storageKey);
  if (!resolved.startsWith(AVATARS_DIR + path.sep)) {
    return null;
  }
  const ext = storageKey.split('.').pop().toLowerCase();
  return {
    filePath: resolved,
    mimeType: FORMAT_MIME_MAP[ext] ?? 'application/octet-stream',
  };
}

export async function saveAvatarBuffer(buffer, format) {
  ensureAvatarsDir();
  const storageKey = `${crypto.randomUUID()}.${format.ext}`;
  const target = resolveAvatarFilePath(storageKey);
  if (!target) {
    throw new Error('Failed to generate safe avatar storage path.');
  }
  await fs.promises.writeFile(target.filePath, buffer);
  return {
    storageKey,
    avatarUrl: `/api/avatars/${storageKey}`,
    mimeType: format.mimeType,
  };
}

export async function deleteAvatarFileSafely(storageKey) {
  if (!storageKey) return;
  const resolved = resolveAvatarFilePath(storageKey);
  if (!resolved) return;
  try {
    await fs.promises.unlink(resolved.filePath);
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      console.error('Failed to remove old avatar file:', err?.message || err);
    }
  }
}
