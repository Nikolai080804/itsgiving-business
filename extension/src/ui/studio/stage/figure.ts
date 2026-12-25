/** Turns the landmarks of a pose into the lines of a drawing. Pure. Unit: face widths from the eyes. */
import type { PoseData } from './pose-data.ts';
import { FINGERTIPS, HAND_BONES } from './technical/bones.ts';

export interface Figure {
  /** Shoulders and chest, filled. */
  chest: string;
  arms: string[];
  hands: { side: 'Left' | 'Right'; palm: string; bones: string; tips: [number, number][] }[];
  extras: string[];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The person whole: from above raised arms down to the chest. */
const WHOLE: Box = { x: -2.45, y: -1.35, w: 4.9, h: 3.5 };
/** Nearer, for signs that are made with the face alone. */
const FACE: Box = { x: -1.4, y: -0.72, w: 2.8, h: 2 };
const BOTTOM = 3.2;

export const frameFor = ({ hands }: PoseData): Box => (hands.length ? WHOLE : FACE);

const line = (pts: readonly number[], order?: readonly number[]): string => {
  const at = order ?? Array.from({ length: pts.length / 2 }, (_, i) => i);
  return at.map((i, n) => `${n ? 'L' : 'M'}${pts[2 * i]} ${pts[2 * i + 1]}`).join('');
};

export function figureOf({ hands, arms, extras = [] }: PoseData): Figure {
  const [left, right] = arms as [number[], number[]];
  const [lx, ly, rx, ry] = [left[0]!, left[1]!, right[0]!, right[1]!];
  return {
    // Neck, slope to the shoulders, sides.
    chest: `M-.24 .6 L-.26 ${ry - 0.42} Q-.3 ${ry - 0.24} ${rx + 0.2} ${ry - 0.16} Q${rx - 0.12} ${ry - 0.08} ${rx - 0.12} ${ry + 0.3} L${rx + 0.12} ${BOTTOM} L${lx - 0.12} ${BOTTOM} L${lx + 0.12} ${ly + 0.3} Q${lx + 0.12} ${ly - 0.08} ${lx - 0.2} ${ly - 0.16} Q.3 ${ly - 0.24} .26 ${ly - 0.42} L.24 .6Z`,
    arms: arms.map((arm) => line(arm)),
    hands: hands.map(({ side, pts }) => ({
      side,
      palm: `${line(pts, [0, 1, 2, 5, 9, 13, 17])}Z`,
      bones: HAND_BONES.map((bone) => line(pts, bone)).join(''),
      tips: FINGERTIPS.map((i) => [pts[2 * i]!, pts[2 * i + 1]!]),
    })),
    extras: extras.map((one) => line(one)),
  };
}

/** A single hand in a small picture could be anywhere. With the near side of the chin in it, one sees where it is held. */
const CHIN_SIDE = 0.16;
const CHIN_HEIGHT = 0.52;

/** The part that matters in a small picture: the hands, or the face when there are none. Always square. */
export function closeUp({ hands, extras = [] }: PoseData): Box {
  if (!hands.length) return { x: -0.6, y: -0.44, w: 1.2, h: 1.2 };
  const pts = [...hands.map((hand) => hand.pts), ...extras].flat();
  if (hands.length === 1) pts.push(Math.sign(hands[0]!.pts[0]!) * CHIN_SIDE, CHIN_HEIGHT);
  const xs = pts.filter((_, i) => i % 2 === 0);
  const ys = pts.filter((_, i) => i % 2 === 1);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) + 0.36;
  return { x: (x0 + x1 - size) / 2, y: (y0 + y1 - size) / 2, w: size, h: size };
}
