import { describe, expect, it } from 'vitest';
import { GESTURES } from '../../../src/core/gestures/catalog.ts';
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import type { TaughtSign } from '../../../src/core/gestures/taught.ts';
import { HOLD_MS, POSE_MS, REST_MS, Teaching, withSign } from '../../../src/ui/studio/stage/teach.ts';
import type { Look } from '../../../src/ui/studio/stage/technical/trace.ts';
import { frameOf } from '../../fixtures/people.ts';

const clap = GESTURES.find((one) => one.id === 'clap')!;
const ALL = REST_MS + POSE_MS + HOLD_MS;
/** `rowAt`: what is seen at which moment, null for nothing. */
function taught(rowAt: (at: number) => number | null, gesture: GestureId | null = null, { possible = true, again = 1 } = {}) {
  const teaching = new Teaching(clap, 1000, () => again);
  for (let at = 0; at < ALL; at += 100) {
    const value = rowAt(at);
    const look: Look = { frame: frameOf({}), reading: { gesture: at > REST_MS ? gesture : null, debug: {}, fits: [], possible: new Set(possible ? [clap.id] : []), row: value === null ? null : Float32Array.of(value, 0.12345) } };
    teaching.look(look, 1000 + at);
  }
  return teaching;
}

describe('teaching a sign', () => {
  it('goes from sitting still over the pose to holding it', () => {
    const teaching = new Teaching(clap, 0, () => 1);
    expect(teaching.step(0)).toEqual({ name: 'showing', part: 'rest', left: 1 });
    expect(teaching.step(REST_MS + POSE_MS / 2)).toEqual({ name: 'showing', part: 'pose', left: 0.5 });
    expect(teaching.step(REST_MS + POSE_MS)).toMatchObject({ part: 'hold', left: 1 });
  });

  it('keeps what was held apart from what was before, and the way there out', () => {
    const lesson = taught((at) => (at < 900 ? 9 : at < REST_MS ? 0 : at < REST_MS + POSE_MS + 400 ? 5 : 1)).step(1000 + ALL);
    if (lesson.name !== 'learned') throw new Error(lesson.name);
    expect(lesson.sign.gesture).toBe('clap');
    expect(new Set(lesson.sign.rest.map((row) => row[0]))).toEqual(new Set([0]));
    expect(new Set(lesson.sign.held.map((row) => row[0]))).toEqual(new Set([1]));
    expect(lesson.sign.held.length).toBeLessThanOrEqual(24);
    expect(lesson.sign.held[0]![1]).toBe(0.123);
  });

  it('says so when nobody was seen', () => {
    expect(taught(() => null).step(1000 + ALL)).toMatchObject({ name: 'failed' });
  });

  it('does not take the meme away from another sign', () => {
    expect(taught(() => 1, 'heart').step(1000 + ALL)).toEqual({ name: 'failed', why: 'That looks like Heart. Show it a little differently.' });
    expect(taught(() => 1, 'clap').step(1000 + ALL).name).toBe('learned');
  });

  it('teaches nothing that would never fire, or fire all the time', () => {
    const why = (lesson: ReturnType<Teaching['step']>) => (lesson.name === 'failed' ? lesson.why : lesson.name);
    expect(why(taught((at) => (at < REST_MS ? null : 1)).step(1000 + ALL))).toContain('sitting still');
    expect(why(taught(() => 1, null, { again: 0.1 }).step(1000 + ALL))).toContain('no difference');
    expect(why(taught(() => 1, null, { possible: false }).step(1000 + ALL))).toContain('too far');
  });

  it('replaces the sign from before', () => {
    const sign = (gesture: GestureId, made: string): TaughtSign => ({ gesture, made, features: 1, held: [], rest: [] });
    expect(withSign([sign('clap', 'a'), sign('heart', 'a')], sign('clap', 'b')).map((one) => one.gesture + one.made)).toEqual(['hearta', 'clapb']);
  });
});
