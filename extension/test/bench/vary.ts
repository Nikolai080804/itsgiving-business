/**
 * The same clip as if somebody else sat there on another day: another camera height and distance, longer arms, a
 * tilted laptop, left-handed, a slower computer, a hand the model loses now and then.
 */
import type { Pt, RawFrame } from '../../src/core/types.ts';

export type Random = () => number;
export function seeded(seed: number): Random {
  let state = (seed % 2147483646) + 1;
  for (let i = 0; i < 5; i++) state = (state * 48271) % 2147483647;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

const BODY_PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]] as const;
const FACE_PAIRS = [[33, 263], [61, 291], [127, 356], [234, 454]] as const;
const swapped = <T>(list: readonly T[], pairs: readonly (readonly [number, number])[]): T[] => {
  const out = [...list];
  for (const [a, b] of pairs) if (a < out.length && b < out.length) [out[a], out[b]] = [out[b]!, out[a]!];
  return out;
};

export function mirrored(frame: RawFrame): RawFrame {
  const flip = <P extends Pt>(p: P): P => ({ ...p, x: frame.w - p.x });
  const { face, body } = frame;
  return {
    ...frame,
    face: face && {
      pts: swapped(face.pts, FACE_PAIRS).map(flip),
      shapes: Object.fromEntries(Object.entries(face.shapes).map(([name, v]) => [name.endsWith('Left') ? name.replace(/Left$/, 'Right') : name.replace(/Right$/, 'Left'), v])),
    },
    hands: frame.hands.map((hand) => ({ ...hand, side: hand.side === 'Left' ? 'Right' : 'Left', pts: hand.pts.map(flip), ...(hand.space && { space: hand.space.map((p) => ({ ...p, x: -p.x })) }) })),
    body: body && { pts: swapped(body.pts, BODY_PAIRS).map(flip), visibility: swapped(body.visibility, BODY_PAIRS) },
  };
}

export interface Strength {
  /** 1 is what a week of different days looks like. */
  by?: number;
}

export function change(frames: readonly RawFrame[], random: Random, { by = 1 }: Strength = {}): RawFrame[] {
  const between = (a: number, b: number) => a + (b - a) * random();
  const spread = (width: number) => by * between(-width, width);
  const flip = random() < 0.5;
  const [tilt, tall, zoom, arms, hand] = [spread(0.14), 1 + spread(0.07), 1 + spread(0.2), 1 + spread(0.1), 1 + spread(0.12)];
  const [dx, dy, noise] = [spread(0.12), spread(0.12), between(0, 0.012 * by)];
  const keep = between(0.55, 1);
  const turn = spread(0.25);
  let lost = 0;
  let eyes: Pt | null = null;
  let width = 0;
  return frames.filter((_, i) => i === 0 || random() < keep).map((frame) => {
    const { w, h } = frame;
    if (frame.face) {
      const [a, b, l, r] = [33, 263, 234, 454].map((i) => frame.face!.pts[i]!) as [Pt, Pt, Pt, Pt];
      eyes = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      width = Math.max(Math.hypot(r.x - l.x, r.y - l.y), 1);
    }
    const from = eyes ?? { x: w / 2, y: h * 0.4 };
    const unit = width || w / 6;
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    /** The camera: nearer or farther, a little tilted, looking up at the person. */
    const camera = (p: Pt): Pt => {
      const [x, y] = [(p.x - from.x) * zoom, (p.y - from.y) * zoom * tall];
      return { x: from.x + x * c - y * s, y: from.y + x * s + y * c };
    };
    const shake = (p: Pt): Pt => ({ x: p.x + (random() + random() - 1) * noise * unit * zoom, y: p.y + (random() + random() - 1) * noise * unit * zoom });
    const reach = (p: Pt): Pt => ({ x: from.x + (p.x - from.x) * arms + dx * unit, y: from.y + (p.y - from.y) * arms + dy * unit });
    lost = lost > 0 ? lost - 1 : random() < 0.02 * by ? Math.ceil(random() * 4) : 0;
    const hands = frame.hands.flatMap((one, i) => {
      const at = one.pts[9]!;
      const [k, q] = [Math.cos(turn), Math.sin(turn)];
      const to = reach(at);
      const pts = one.pts.map((p) => {
        const [x, y] = [(p.x - at.x) * hand, (p.y - at.y) * hand];
        return shake(camera({ x: to.x + x * k - y * q, y: to.y + x * q + y * k }));
      });
      const palm = pts[9]!;
      if (palm.x < 0 || palm.y < 0 || palm.x > w || palm.y > h || (lost > 0 && i === 0)) return [];
      return [{ ...one, pts, ...(one.space && { space: one.space.map((p) => ({ x: p.x * k - p.y * q, y: p.x * q + p.y * k, z: p.z })) }) }];
    });
    const ARMS = new Set([13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
    const out: RawFrame = {
      ...frame,
      face: frame.face && { ...frame.face, pts: frame.face.pts.map(camera) },
      hands,
      body: frame.body && { ...frame.body, pts: frame.body.pts.map((p, i) => shake(camera(ARMS.has(i) ? reach(p) : p))) },
    };
    return flip ? mirrored(out) : out;
  });
}
