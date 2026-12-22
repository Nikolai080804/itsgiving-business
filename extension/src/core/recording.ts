/**
 * What the detector saw, small enough to keep and to send. Numbers only, never a picture, and of the
 * face just the points the gestures are measured with.
 */
import type { Pt, RawFace, RawFrame } from './types.ts';

/** Nose, forehead, lips, eyes, corners of the mouth, temples, chin and cheeks: see gestures/head.ts and baseline.ts. */
const NEEDED = [1, 10, 13, 14, 33, 61, 127, 152, 234, 263, 291, 356, 454];
const FACE_POINTS = 478;

type Row = [index: number, x: number, y: number];
export interface SmallFrame extends Omit<RawFrame, 'face'> {
  face: { points: Row[]; shapes: Record<string, number> } | null;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;
const pixel = (p: Pt): Pt => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });

function smallFace({ pts, shapes }: RawFace): SmallFrame['face'] {
  const ends = (['x', 'y'] as const).flatMap((axis) => {
    const order = pts.map((_, i) => i).sort((a, b) => pts[a]![axis] - pts[b]![axis]);
    return [order[0]!, order.at(-1)!];
  });
  // The outermost points give the width of the face, the ruler of everything else.
  const points = [...new Set([...NEEDED, ...ends])].filter((i) => pts[i]).map((i): Row => { const { x, y } = pixel(pts[i]!); return [i, x, y]; });
  return { points, shapes: Object.fromEntries(Object.entries(shapes).map(([name, value]) => [name, round(value)])) };
}

export function toSmall({ face, hands, body, ...rest }: RawFrame): SmallFrame {
  return {
    ...rest,
    ts: Math.round(rest.ts),
    face: face && smallFace(face),
    hands: hands.map((hand) => ({
      ...hand,
      shapeScore: round(hand.shapeScore),
      pts: hand.pts.map(pixel),
      ...(hand.space && { space: hand.space.map((p) => ({ x: round(p.x), y: round(p.y), z: round(p.z) })) }),
    })),
    body: body && { pts: body.pts.map(pixel), visibility: body.visibility.map(round) },
  };
}

/** Points that were left out lie on the nose, where they change nothing. */
export function fromSmall({ face, ...rest }: SmallFrame): RawFrame {
  if (!face) return { ...rest, face };
  const known = new Map(face.points.map(([i, x, y]) => [i, { x, y }]));
  const nose = known.get(1) ?? { x: 0, y: 0 };
  return { ...rest, face: { shapes: face.shapes, pts: Array.from({ length: FACE_POINTS }, (_, i) => known.get(i) ?? nose) } };
}
