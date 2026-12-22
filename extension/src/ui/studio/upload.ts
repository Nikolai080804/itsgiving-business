/**
 * Checks on files the user brings. The type is read from the first bytes, not from the name:
 * photos from phones are often HEIC with a .png or .jpg ending.
 */

export const IMAGE_LIMIT_MB = 15;
export const SOUND_LIMIT_MB = 10;
/** Bytes needed at the start of a file to tell its type. */
export const HEAD_BYTES = 64;

export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/avif' | 'image/gif';
export type AudioType = 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/mp4';
export type Check<T extends string> = { ok: true; type: T } | { ok: false; message: string };

const text = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
const starts = (bytes: Uint8Array, ...first: number[]): boolean => first.every((byte, i) => bytes[i] === byte);

/** Brands of an ISO media file (MP4, M4A, AVIF, HEIC), main brand first. */
function brands(bytes: Uint8Array): string[] {
  if (text(bytes, 4, 8) !== 'ftyp') return [];
  const size = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
  const out = [text(bytes, 8, 12)];
  for (let i = 16; i + 4 <= Math.min(size, bytes.length); i += 4) out.push(text(bytes, i, i + 4));
  return out;
}

export function sniffImage(bytes: Uint8Array): ImageType | 'image/heic' | null {
  if (starts(bytes, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(bytes, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(text(bytes, 0, 6))) return 'image/gif';
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP') return 'image/webp';
  const found = brands(bytes);
  if (found.some((b) => b === 'avif' || b === 'avis')) return 'image/avif';
  if (found.some((b) => /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(b))) return 'image/heic';
  return null;
}

export function sniffAudio(bytes: Uint8Array): AudioType | null {
  if (text(bytes, 0, 3) === 'ID3') return 'audio/mpeg';
  // MPEG audio frame without a tag: 11 sync bits, layer III.
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0 && (bytes[1]! & 0x06) === 0x02) return 'audio/mpeg';
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WAVE') return 'audio/wav';
  if (text(bytes, 0, 4) === 'OggS') return 'audio/ogg';
  if (/^(M4A |M4B |mp4[12]|isom|iso[2-6]|dash)$/.test(brands(bytes)[0] ?? '')) return 'audio/mp4';
  return null;
}

const tooLarge = (size: number, limit: number): string | null =>
  size > limit * 1024 * 1024 ? `This file has ${Math.ceil(size / 1024 / 1024)} MB. The limit is ${limit} MB.` : null;

/** GIFs are not scaled down, and every frame of a huge one would be drawn into the call. */
const GIF_MAX_SIDE = 3200;
const gifTooWide = (width: number, height: number): string | null =>
  Math.max(width, height) > GIF_MAX_SIDE ? `This GIF has ${width} x ${height} px. The limit is ${GIF_MAX_SIDE} px per side.` : null;

export function checkImage(size: number, head: Uint8Array): Check<ImageType> {
  if (size === 0) return { ok: false, message: 'This file is empty.' };
  const type = sniffImage(head);
  if (type === 'image/heic') return { ok: false, message: 'This is a HEIC photo. Export it as JPG first.' };
  if (!type) return { ok: false, message: 'This is not a picture we can show. Use PNG, JPG, WebP, AVIF or GIF.' };
  const wide = type === 'image/gif' ? gifTooWide(head[6]! | (head[7]! << 8), head[8]! | (head[9]! << 8)) : null;
  const large = tooLarge(size, IMAGE_LIMIT_MB) ?? wide;
  return large ? { ok: false, message: large } : { ok: true, type };
}

export function checkSound(size: number, head: Uint8Array): Check<AudioType> {
  if (size === 0) return { ok: false, message: 'This file is empty.' };
  const type = sniffAudio(head);
  if (!type) return { ok: false, message: 'This is not a sound we can play. Use MP3, WAV, OGG or M4A.' };
  const large = tooLarge(size, SOUND_LIMIT_MB);
  return large ? { ok: false, message: large } : { ok: true, type };
}

/** Names cameras, screenshots and browsers make up. They say nothing about the picture. */
const MEANINGLESS = /^(img|image|dsc[fn]?|pxl|mvi|vid|photo|screenshot|screen shot|bildschirmfoto|download|unnamed|untitled|audio|recording|whatsapp (image|audio))?[\s\d.:atumphv]*$/i;

/** "stonks_guy-FINAL (2).png" becomes "Stonks guy FINAL". */
export function titleFromName(name: string, fallback: string): string {
  const words = name
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_\-+]+|%20/g, ' ')
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s+copy(\s+\d+)?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words || MEANINGLESS.test(words)) return fallback;
  const title = words.charAt(0).toUpperCase() + words.slice(1);
  if (title.length <= 60) return title;
  return title.slice(0, 60).replace(/\s+\S*$/, '');
}

const MAX_SIDE = 1600;

export interface PreparedImage {
  file: Blob;
  width: number;
  height: number;
}

/** Checks and opens a picture. Throws an Error whose message can be shown as it is. */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const check = checkImage(file.size, new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
  if (!check.ok) throw new Error(check.message);
  const typed = file.slice(0, file.size, check.type);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(typed);
  } catch {
    throw new Error('This file is damaged and cannot be opened. Save it again and retry.');
  }
  const { width, height } = bitmap;
  const scale = MAX_SIDE / Math.max(width, height);
  try {
    // Again, because the size in the header can be smaller than the first frame.
    const wide = check.type === 'image/gif' ? gifTooWide(width, height) : null;
    if (wide) throw new Error(wide);
    // A video call shows far less than this. GIFs stay as they are, otherwise they would stop moving.
    if (scale >= 1 || check.type === 'image/gif') return { file: typed, width, height };
    const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const smaller = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
    return { file: smaller, width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
  }
}
