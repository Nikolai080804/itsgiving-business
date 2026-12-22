/** Cutting a sound and writing it as WAV. Pure, works on plain samples. */

export const MAX_SECONDS = 10;
export const MIN_SECONDS = 0.1;
const FADE_SECONDS = 0.005;

/** One channel, because the call gets one channel anyway. */
export function mixDown(channels: Float32Array[]): Float32Array<ArrayBuffer> {
  const length = channels[0]?.length ?? 0;
  const out = new Float32Array(length);
  for (const channel of channels) for (let i = 0; i < length; i++) out[i]! += channel[i]! / channels.length;
  return out;
}

/** The part between two times, with very short fades so that a cut in the middle of a wave does not click. */
export function cut(samples: Float32Array, rate: number, from: number, to: number): Float32Array<ArrayBuffer> {
  const start = Math.max(0, Math.round(from * rate));
  const end = Math.min(samples.length, Math.round(to * rate));
  const out = new Float32Array(samples.subarray(start, Math.max(start, end)));
  const fade = Math.min(Math.round(FADE_SECONDS * rate), out.length >> 1);
  for (let i = 0; i < fade; i++) {
    out[i]! *= i / fade;
    out[out.length - 1 - i]! *= i / fade;
  }
  return out;
}

/** 16 bit mono WAV. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const word = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
  }
  return buffer;
}

/** Loudest value per bar, 0..1, for the waveform. */
export function peaks(samples: Float32Array, bars: number): number[] {
  const out: number[] = [];
  const step = samples.length / bars;
  for (let bar = 0; bar < bars; bar++) {
    let top = 0;
    const end = Math.min(samples.length, Math.floor((bar + 1) * step));
    for (let i = Math.floor(bar * step); i < end; i++) top = Math.max(top, Math.abs(samples[i]!));
    out.push(Math.min(1, top));
  }
  return out;
}

export interface Selection {
  start: number;
  end: number;
}

const between = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Moves one handle. The other one follows when the part would get longer than allowed. */
export function moveHandle(now: Selection, handle: 'start' | 'end', to: number, duration: number): Selection {
  const least = Math.min(MIN_SECONDS, duration);
  if (handle === 'start') {
    const start = between(to, 0, duration - least);
    return { start, end: between(now.end, start + least, Math.min(duration, start + MAX_SECONDS)) };
  }
  const end = between(to, least, duration);
  return { start: between(now.start, Math.max(0, end - MAX_SECONDS), end - least), end };
}

export const firstSelection = (duration: number): Selection => ({ start: 0, end: Math.min(duration, MAX_SECONDS) });
