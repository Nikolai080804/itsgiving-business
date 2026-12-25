/** Writes the numbers of all drawings into one file. */
import { writeFileSync } from 'node:fs';
import { GESTURES } from '../../../src/core/gestures/catalog.ts';
import { drawingOf } from './drawing.ts';

const rows = GESTURES.map(({ id }) => `  ${id}: ${JSON.stringify(drawingOf(id)).replace(/"(\w+)":/g, '$1:').replaceAll('"', "'")},`);

writeFileSync(
  process.argv[2]!,
  `/**
 * One figure per gesture, as landmarks in face widths from the point between the eyes, not mirrored.
 * Made by test/preview/drawings/make.mjs. Change the poses in specs.ts there, not the numbers here.
 */
import type { GestureId } from '../../../core/gestures/catalog.ts';

export interface PoseData {
  /** 21 points each, x and y in turn. */
  hands: { side: 'Left' | 'Right'; pts: number[] }[];
  /** The person's left and right arm: shoulder, elbow, wrist. */
  arms: number[][];
  mouth?: 'open' | 'laugh';
  eyes?: number;
  extras?: number[][];
}

export const POSE_DATA: Record<GestureId, PoseData> = {
${rows.join('\n')}
};
`,
);
