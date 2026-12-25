import { describe, expect, it } from 'vitest';
import { Baseline } from '../../../src/core/baseline.ts';
import { GESTURES, type GestureId } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { fromSmall, toSmall } from '../../../src/core/recording.ts';
import { GestureCheck, REST_MS, TRY_MS } from '../../../src/ui/studio/stage/check.ts';
import type { Look } from '../../../src/ui/studio/stage/technical/trace.ts';
import { frameOf, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

const [first, second, third] = GESTURES as [typeof GESTURES[number], typeof GESTURES[number], typeof GESTURES[number]];
const start = (count = 3) => new GestureCheck([first, second, third].slice(0, count), 0);
const seeing = (spec: PoseSpec = {}, gesture: GestureId | null = null, share = 0, ts = 0): Look => ({
  frame: frameOf(spec, { ts }),
  reading: { gesture, debug: {}, fits: [{ id: first.id, share }] },
});
const look = (check: GestureCheck, times = 5, what = seeing()) => {
  for (let i = 0; i < times; i++) check.look(what, i * 70);
};

describe('GestureCheck', () => {
  it('goes on to the next gesture when one was seen, after a moment for the meme', () => {
    const check = start();
    expect(check.step(null, 100)).toMatchObject({ name: 'trying', gesture: first, number: 1, left: TRY_MS - 100 });
    look(check);
    expect(check.step(first.id, 2000)).toMatchObject({ name: 'resting', outcome: 'seen' });
    expect(check.step(first.id, 2000 + REST_MS - 1)).toMatchObject({ name: 'resting', number: 1 });
    expect(check.step(null, 2000 + REST_MS)).toMatchObject({ name: 'trying', gesture: second, number: 2, left: TRY_MS });
    expect(check.results).toMatchObject([{ gesture: first.id, outcome: 'seen', ms: 2000, instead: [] }]);
  });

  it('a pose that was already held when it is asked for counts after a few looks', () => {
    const check = start(1);
    look(check, 4);
    expect(check.step(first.id, 300)).toMatchObject({ name: 'trying' });
    look(check, 1);
    expect(check.step(first.id, 380)).toMatchObject({ name: 'resting', outcome: 'seen' });
    expect(check.results[0]!.instead).toEqual([]);
  });

  it('gives up after a while and remembers what was read instead', () => {
    const check = start(1);
    check.step(null, 100);
    check.step(third.id, 500);
    check.step(third.id, 600);
    expect(check.step(null, TRY_MS)).toMatchObject({ name: 'resting', outcome: 'missed' });
    expect(check.step(null, TRY_MS + REST_MS)).toEqual({ name: 'done' });
    expect(check.results).toMatchObject([{ outcome: 'missed', instead: [third.id] }]);
    expect(check.missed).toEqual([first]);
  });

  it('stops the clock while the camera stands still', () => {
    const check = start(1);
    check.look(seeing(), 0);
    check.step(null, 80);
    // Nothing arrives for four seconds: the computer was busy.
    for (let now = 160; now <= 4000; now += 80) check.step(null, now);
    check.look(seeing(), 4000);
    const next = check.step(null, 4080);
    expect(next).toMatchObject({ name: 'trying' });
    expect((next as { left: number }).left).toBeGreaterThan(TRY_MS - 1000);
  });

  it('gives up at last when the camera never comes back', () => {
    const check = start(1);
    check.look(seeing(), 0);
    expect(check.step(null, 2 * TRY_MS + 100)).toMatchObject({ name: 'resting', outcome: 'missed' });
  });

  it('does not give up on a gesture that is just being held', () => {
    const check = start(1);
    for (let now = 0; now < TRY_MS; now += 100) check.look(seeing(), now);
    check.look(seeing({}, first.id, 1), TRY_MS - 50);
    expect(check.step(null, TRY_MS)).toMatchObject({ name: 'trying', left: 0 });
    expect(check.step(first.id, TRY_MS + 300)).toMatchObject({ name: 'resting', outcome: 'seen' });
  });

  it('does not wait for ever for one that never gets there', () => {
    const check = start(1);
    for (let now = 0; now < TRY_MS + 1500; now += 100) check.look(seeing({}, first.id, 1), now);
    expect(check.step(null, TRY_MS + 1600)).toMatchObject({ name: 'resting', outcome: 'missed' });
  });

  it('does not hold the gesture from before against the next one', () => {
    const check = start(1);
    look(check, 20, seeing({}, third.id));
    check.step(third.id, 100);
    check.step(third.id, 900);
    check.step(null, 1500);
    check.step(null, 2 * TRY_MS + 1500);
    expect(check.results).toMatchObject([{ outcome: 'missed', instead: [], why: null }]);
  });

  it('counts the gesture from before when it is made again', () => {
    const check = start(1);
    for (const fired of [third.id, null, third.id]) check.step(fired, 100);
    check.step(null, TRY_MS);
    expect(check.results[0]!.instead).toEqual([third.id]);
  });

  it('says why a gesture was missed, how close it came and how bright the picture was', () => {
    const check = start(1);
    check.step(null, 0);
    for (let i = 0; i < 30; i++) check.look(seeing({ body: null }, null, i === 9 ? 0.7 : 0.2), i * 70, 20.4);
    expect(check.step(null, 2100)).toMatchObject({ name: 'trying', hint: 'Too dark, no hand found.' });
    for (let now = 2100; now < TRY_MS; now += 400) check.look(seeing({ body: null }), now, 20.4);
    expect(check.step(null, TRY_MS)).toMatchObject({ name: 'resting', why: 'Too dark, no hand found' });
    expect(check.results).toMatchObject([{ closest: 0.7, light: 20 }]);
  });

  it('skips without counting it as missed', () => {
    const check = start(2);
    look(check, 1);
    check.skip(300);
    expect(check.step(null, 301)).toMatchObject({ name: 'trying', gesture: second });
    expect(check.results).toMatchObject([{ gesture: first.id, outcome: 'skipped', frames: [] }]);
    expect(check.missed).toEqual([]);
  });

  it('keeps only the last looks of each gesture', () => {
    const check = start(2);
    for (let ts = 0; ts < 150; ts++) check.look(seeing({}, null, 0, ts), ts);
    check.step(first.id, 1);
    check.look(seeing({}, null, 0, 999), 999);
    expect(check.results[0]!.frames).toHaveLength(100);
    expect(check.results[0]!.frames.at(-1)!.ts).toBe(149);
  });
});

describe('a recorded look', () => {
  it.each(Object.entries(POSES).filter(([, pose]) => typeof pose !== 'function'))('still reads as %s', (id, pose) => {
    const read = (again: boolean) => {
      const reader = new GestureReader(Baseline.from(null), 'normal');
      let last: string | null = null;
      for (let ts = 0; ts < 1500; ts += 70) {
        const frame = frameOf(pose as PoseSpec, { ts });
        last = reader.read(again ? fromSmall(JSON.parse(JSON.stringify(toSmall(frame)))) : frame).gesture;
      }
      return last;
    };
    expect(read(true)).toBe(read(false));
    if (id !== 'shrug') expect(read(true)).toBe(id);
  });

  it('holds only a few points of the face and stays small', () => {
    const small = toSmall(frameOf(POSES.thumb_up as PoseSpec));
    expect(small.face!.points.length).toBeLessThanOrEqual(17);
    expect(JSON.stringify(small).length).toBeLessThan(8000);
  });
});
