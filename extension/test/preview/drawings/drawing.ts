/** From a pose to the numbers that ship. */
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import type { Pt } from '../../../src/core/types.ts';
import type { PoseData } from '../../../src/ui/studio/stage/pose-data.ts';
import { frameOf } from '../../fixtures/people.ts';
import { DRAWINGS } from './specs.ts';

const FACE_WIDTH = 100;
const EYES = { x: 1000, y: 1000 };
const flat = (pts: Pt[]): number[] => pts.flatMap(({ x, y }) => [(x - EYES.x) / FACE_WIDTH, (y - EYES.y) / FACE_WIDTH]).map((v) => Math.round(v * 100) / 100 + 0);

export function drawingOf(id: GestureId): PoseData {
  const spec = DRAWINGS[id];
  const { hands, body } = frameOf(spec, { fw: FACE_WIDTH, eyes: EYES, w: 2000, h: 2000 });
  return {
    hands: hands.map(({ side, pts }) => ({ side, pts: flat(pts) })),
    arms: [11, 12].map((shoulder) => flat([shoulder, shoulder + 2, shoulder + 4].map((i) => body!.pts[i]!))),
    ...(spec.mouth && { mouth: spec.mouth }),
    ...(spec.eyes && { eyes: spec.eyes }),
    ...(spec.extras && { extras: spec.extras.map((line) => line.flat()) }),
  };
}
