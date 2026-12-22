/** Sizes and file types for recordings. Pure. */

export type Format = '16:9' | '9:16';

export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

const even = (value: number): number => Math.floor(value / 2) * 2;

/** The largest middle part of the picture with that shape. Even numbers, video frames need them. */
export function cropFor(width: number, height: number, format: Format): Crop {
  const wanted = format === '16:9' ? 16 / 9 : 9 / 16;
  const w = even(Math.min(width, height * wanted));
  const h = even(Math.min(height, width / wanted));
  return { x: even((width - w) / 2), y: even((height - h) / 2), width: w, height: h };
}

/** Best first. MP4 can be posted anywhere without converting it. */
const TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,opus',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];

export const recordingType = (supported: (type: string) => boolean): string | null => TYPES.find(supported) ?? null;

export function recordingName(type: string, format: Format, now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return `giving-business-${day}-${time}-${format.replace(':', 'x')}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
}
