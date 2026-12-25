import { describe, expect, it } from 'vitest';
import { Baseline } from '../../../src/core/baseline.ts';
import { GESTURES } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { POSE_DATA } from '../../../src/ui/studio/stage/pose-data.ts';
import { film, type PoseSpec } from '../../fixtures/people.ts';
import { drawingOf } from '../../preview/drawings/drawing.ts';
import { DRAWINGS } from '../../preview/drawings/specs.ts';

/** Sits there for a moment, then does what the drawing shows. */
const readLast = (pose: PoseSpec) => {
  const reader = new GestureReader(Baseline.from(null), 'normal');
  const frames = film((ms) => (ms < 1500 ? {} : pose), 3000);
  return frames.map((frame) => reader.read(frame).gesture).filter(Boolean).at(-1);
};

describe('the drawings', () => {
  // A drawing stands still and applause does not, so nothing can be read from it.
  it.each(GESTURES.filter((g) => g.id !== 'clap').map((g) => g.id))('%s shows a pose that counts', (id) => {
    expect(readLast(DRAWINGS[id])).toBe(id);
  });

  it.each(GESTURES.map((g) => g.id))('%s ships as it was posed', (id) => {
    expect(POSE_DATA[id]).toEqual(drawingOf(id));
  });
});
