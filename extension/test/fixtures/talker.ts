/** A person who never stops talking with both hands. Measures false alarms per minute. */
import type { RawFrame } from '../../src/core/types.ts';
import { both, frameOf, seeded, type HandSpec } from './people.ts';

interface Key { x: number; y: number; roll: number; yaw: number; pitch: number; curl: [number, number, number, number]; thumb: HandSpec['thumb']; hidden: boolean }
const shapes: [number, (r: () => number) => [number, number, number, number]][] = [
  [0.45, (r) => { const c = 0.12 + 0.35 * r(); return [c * 0.8, c, c * 1.1, c * 1.15]; }],
  [0.2, (r) => { const c = 0.14 * r(); return [c, c, c, c]; }],
  [0.12, (r) => { const c = 0.6 + 0.4 * r(); return [0.05 * r(), c, c, c]; }],
  [0.13, (r) => { const c = 0.75 + 0.25 * r(); return [c, c, c, c]; }],
  [0.1, (r) => [0.45, 0.35 * r(), 0.3 * r(), 0.3 * r()]],
];
/**
 * One hand of a restless speaker: it jumps to a new place and shape, rests there for up to four seconds,
 * jumps again. Harsher than real speech, because shapes and places are picked at random.
 */
function restlessHand(seed: number, faceTouch: number) {
  const r = seeded(seed);
  const pick = (): Key => {
    let q = r();
    const shape = shapes.find(([p]) => (q -= p) < 0) ?? shapes[0]!;
    const touch = r() < faceTouch;
    const thumbs = ['out', 'along', 'tucked', 'opposed', 'out'] as const;
    return {
      x: touch ? 0.1 + 0.7 * r() : 0.3 + 1.7 * r(), y: touch ? 0.1 + 0.95 * r() : 0.75 + 1.7 * r(),
      roll: touch ? -40 + 70 * r() : -85 + 130 * r(), yaw: touch ? 100 + 90 * r() : 190 * r(), pitch: 55 * r(),
      curl: shape[1](r), thumb: thumbs[Math.floor(r() * 5)]!, hidden: r() < 0.25,
    };
  };
  let from = pick(), to = pick(), start = 0, move = 350, rest = 500;
  return (ms: number, side: 'Left' | 'Right'): HandSpec | null => {
    if (ms > start + move + rest) {
      from = to; to = pick(); start = ms; move = 220 + 300 * r();
      const q = r(); rest = q < 0.7 ? 500 * r() : q < 0.93 ? 500 + 900 * r() : 1400 + 2500 * r();
    }
    const u = Math.min(1, (ms - start) / move), k = u * u * (3 - 2 * u);
    if (from.hidden && to.hidden) return null;
    if (to.hidden && k > 0.6) return null;
    const mix = (a: number, b: number) => a + (b - a) * k;
    const sway = 0.03 * Math.sin(ms / 260);
    const sign = side === 'Left' ? 1 : -1;
    return { side, at: [sign * mix(from.x, to.x) + sway, mix(from.y, to.y) + sway], roll: -sign * mix(from.roll, to.roll), yaw: mix(from.yaw, to.yaw), pitch: mix(from.pitch, to.pitch), thumb: k > 0.5 ? to.thumb : from.thumb,
      curl: { index: mix(from.curl[0], to.curl[0]), middle: mix(from.curl[1], to.curl[1]), ring: mix(from.curl[2], to.curl[2]), pinky: mix(from.curl[3], to.curl[3]) } };
  };
}

const STEPS = [70, 95, 125, 80, 110];

/** `faceTouch`: share of moves that end on the face. */
export function* restlessTalker(seed: number, minutes: number, faceTouch: number): Generator<RawFrame> {
  const left = restlessHand(seed, faceTouch);
  const right = restlessHand(seed + 100, faceTouch);
  const random = seeded(seed);
  for (let ms = 0, i = 0; ms < minutes * 60_000; ms += STEPS[i++ % STEPS.length]!) {
    const wave = (hz: number) => Math.sin((ms / 1000) * hz * 2 * Math.PI);
    const hands = [left(ms, 'Left'), right(ms, 'Right')].filter((h) => h !== null);
    const shapes = {
      jawOpen: 0.05 + 0.4 * Math.max(0, wave(3.3)) * Math.max(0, wave(0.13)),
      ...both('mouthSmile', 0.3 + 0.3 * wave(0.07)), ...both('eyeSquint', 0.3 + 0.2 * wave(0.05)),
    };
    const face = { turn: 0.08 * wave(0.21), nod: 0.03 * wave(0.6), roll: 5 * wave(0.13), shapes };
    yield frameOf({ hands, face }, { fw: 170, ts: ms, jitter: 0.012, random });
  }
}
