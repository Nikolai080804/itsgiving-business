/** Nobody holds a pose twice the same way, and nobody talks without moving. */
import { describe, expect, it } from 'vitest';
import { Arming } from '../../../src/core/arming.ts';
import { Baseline } from '../../../src/core/baseline.ts';
import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import type { RawFrame, Sensitivity } from '../../../src/core/types.ts';
import { film, seeded, type HandSpec, type PoseSpec } from '../../fixtures/people.ts';
import { POSES, STILLS } from '../../fixtures/poses.ts';
import { restlessTalker } from '../../fixtures/talker.ts';

function fired(frames: Iterable<RawFrame>, sensitivity: Sensitivity = 'normal'): GestureId[] {
  const reader = new GestureReader(Baseline.from(null), sensitivity);
  const arming = new Arming(sensitivity);
  const out: GestureId[] = [];
  for (const frame of frames) {
    const now = arming.update(reader.read(frame).gesture, frame.ts).fired;
    if (now) out.push(now);
  }
  return out;
}

/** Shifts, turns, scales and loosens the hands and tilts the head, all at random. */
const varied = (r: () => number) => {
  const k = (s: number) => (r() * 2 - 1) * s;
  const dx = k(0.1), dy = k(0.12), roll = k(12), yaw = k(15), scale = 1 + k(0.18), curl = r() * 0.08, face = k(6);
  return (p: PoseSpec): PoseSpec => ({
    ...p,
    face: p.face === null ? null : { ...p.face, roll: (p.face?.roll ?? 0) + face },
    hands: p.hands?.map((h, i): HandSpec => {
      const flip = i ? -1 : 1;
      const open = (c: number) => Math.min(1, Math.max(0, c > 0.5 ? c - curl : c + curl));
      const c = h.curl;
      return { ...h, at: [h.at[0] + dx * (h.anchor === undefined ? flip : 0.5 * flip), h.at[1] + dy * (h.anchor === undefined ? 1 : 0.5)], roll: (h.roll ?? 0) + roll * flip, yaw: (h.yaw ?? 0) + yaw, scale: (h.scale ?? 1) * scale,
        curl: typeof c === 'number' || c === undefined ? open(c ?? 0) : { index: open(c.index ?? 0), middle: open(c.middle ?? 0), ring: open(c.ring ?? 0), pinky: open(c.pinky ?? 0) } };
    }),
  });
};

const TRIES = 15;
const results = (pose: PoseSpec | ((ms: number) => PoseSpec), ms: number) => Array.from({ length: TRIES }, (_, i) => {
  const change = varied(seeded(i * 97 + 3));
  return fired(film((t) => change(typeof pose === 'function' ? pose(t) : pose), ms, { seed: i }));
});

describe('poses held a little differently every time', () => {
  it.each(Object.entries(POSES))('%s is still recognised', (id, pose) => {
    const got = results(pose, 2600);
    expect(got.filter((g) => g.join() === id).length / TRIES).toBeGreaterThanOrEqual(0.7);
    expect(got.filter((g) => g.some((x) => x !== id)).length / TRIES).toBeLessThanOrEqual(0.1);
  });

  it.each(Object.entries(STILLS))('%s still fires nothing', (_, pose) => {
    expect(results(pose, 2600).flat().length).toBeLessThanOrEqual(1);
  });
});

describe('ten minutes of restless talking', () => {
  // One in four shapes the talker rests in is a stretched index finger or a fist, so most of these are true
  // signs: pointing, a fist on the chest. The limits guard against getting worse. Real people who talk are
  // measured in test/bench, and there nothing may fire at all.
  it.each([['calm', 0.5], ['normal', 1.4], ['lively', 2.8]] as const)('stays under the limit when %s', (sensitivity, perMinute) => {
    const all = [1, 2].flatMap((seed) => fired(restlessTalker(seed, 5, 0), sensitivity));
    expect(all.length / 10, all.join(' ')).toBeLessThanOrEqual(perMinute);
  });

  it('stays under the limit with hands on the face', () => {
    const all = [3, 4].flatMap((seed) => fired(restlessTalker(seed, 5, 0.2)));
    expect(all.length / 10, all.join(' ')).toBeLessThanOrEqual(1.4);
  });
});
