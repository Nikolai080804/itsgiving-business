// Parts adapted from Overreact (MIT, Taradepan R and contributors)

/** Timing and stable randomness. Everything is a function of elapsed time and seed. */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (x: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 below a, 1 above b, smooth in between. */
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Overshoots 1 a little, then settles. */
export function outBack(t: number, amount = 1.7): number {
  const x = clamp(t) - 1;
  return 1 + (amount + 1) * x * x * x + amount * x * x;
}

export const outCubic = (t: number): number => 1 - (1 - clamp(t)) ** 3;

/** Stable number in [0, 1) for a showing and an index. The seed may be a fraction or any integer. */
export function rand(seed: number, index = 0): number {
  const whole = Math.floor(seed);
  let h = (whole ^ Math.floor((seed - whole) * 0x7fffffff) ^ Math.imul(index + 1, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function pick<T>(list: readonly T[], seed: number, index = 0): T | undefined {
  return list[Math.floor(rand(seed, index) * list.length)];
}

export interface Pose {
  scale: number;
  alpha: number;
}

export const POP_MS = 230;
export const LEAVE_MS = 160;

/** Quick pop with a slight overshoot on arrival, quick shrink on the way out. */
export function pop(elapsed: number, remaining: number, from = 0.6): Pose {
  const leave = clamp(remaining / LEAVE_MS);
  return {
    scale: lerp(from, 1, outBack(elapsed / POP_MS)) * lerp(0.92, 1, leave),
    alpha: clamp(elapsed / 90) * leave,
  };
}

/** Share of the way to the target after dt, independent of the frame rate. */
export const ease = (dt: number, tau: number): number => 1 - Math.exp(-Math.max(0, dt) / tau);

/** Tilt in radians, 1 to 3 degrees to either side. */
export function tiltOf(seed: number): number {
  return (rand(seed, 901) < 0.5 ? -1 : 1) * lerp(1, 3, rand(seed, 902)) * DEG;
}

/** Which picture of an animation is due. */
export function frameAt(delays: readonly number[], elapsed: number): number {
  const time = (d: number): number => (d >= 20 ? d : 100);
  const total = delays.reduce((sum, d) => sum + time(d), 0);
  if (delays.length < 2 || total <= 0) return 0;
  let left = Math.max(0, elapsed) % total;
  for (let i = 0; i < delays.length; i++) {
    left -= time(delays[i] ?? 0);
    if (left < 0) return i;
  }
  return delays.length - 1;
}
