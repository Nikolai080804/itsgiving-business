import { describe, expect, it } from 'vitest';
import { Baseline } from '../../../src/core/baseline.ts';
import { GESTURES } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { fromSmall, toSmall } from '../../../src/core/recording.ts';
import { GestureCheck, REST_MS, TRY_MS } from '../../../src/ui/studio/stage/check.ts';
import { frameOf, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

const [first, second, third] = GESTURES as [typeof GESTURES[number], typeof GESTURES[number], typeof GESTURES[number]];
const start = (count = 3) => new GestureCheck([first, second, third].slice(0, count), 0);
const look = (check: GestureCheck, times = 5) => {
  for (let i = 0; i < times; i++) check.look(frameOf({}));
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
    check.step(third.id, 500);
    check.step(third.id, 600);
    expect(check.step(null, TRY_MS)).toMatchObject({ name: 'resting', outcome: 'missed' });
    expect(check.step(null, TRY_MS + REST_MS)).toEqual({ name: 'done' });
    expect(check.results).toMatchObject([{ outcome: 'missed', instead: [third.id] }]);
    expect(check.missed).toEqual([first]);
  });

  it('skips without counting it as missed', () => {
    const check = start(2);
    check.look(frameOf({}));
    check.skip(300);
    expect(check.step(null, 301)).toMatchObject({ name: 'trying', gesture: second });
    expect(check.results).toMatchObject([{ gesture: first.id, outcome: 'skipped', frames: [] }]);
    expect(check.missed).toEqual([]);
  });

  it('keeps only the last looks of each gesture', () => {
    const check = start(2);
    for (let ts = 0; ts < 150; ts++) check.look(frameOf({}, { ts }));
    check.step(first.id, 1);
    check.look(frameOf({}, { ts: 999 }));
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
