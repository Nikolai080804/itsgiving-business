import { describe, expect, it } from 'vitest';
import { Arming } from '../../../src/core/arming.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { film, frameOf, gaze, type FaceSpec, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

const read = (pose: PoseSpec) => new GestureReader('normal').read(frameOf(pose)).gesture;

describe('turning the head', () => {
  const eyes = gaze('Left', 0.85);
  /** Sits there for some seconds with the head turned like this, then looks aside. */
  const after = (usual: number, now: number) => {
    const reader = new GestureReader('normal');
    for (let ts = 0; ts <= 6000; ts += 100) reader.read(frameOf({ face: { turn: usual } }, { ts }));
    return reader.read(frameOf({ face: { turn: now, shapes: eyes } }, { ts: 6100 })).gesture;
  };

  it('is measured from where the head has been lately', () => {
    // The camera stands to the side: the face always looks turned.
    expect(after(0.08, 0.08)).toBe('side_eye');
    expect(after(0, 0.2)).toBeNull();
  });

  it.each([0.12, 0.2, 0.3])('eyes that come back from a second screen to the camera are no side eye, head turned by %s', (turn) => {
    const reader = new GestureReader('normal');
    const arming = new Arming('normal');
    const fired = [
      ...film({ face: {} }, 5000), ...film({ face: { turn } }, 20_000, { from: 5000 }),
      ...film({ face: { turn, shapes: gaze('Right', 0.75) } }, 2500, { from: 25_000 }),
    ].flatMap((frame) => arming.update(reader.read(frame).gesture, frame.ts).fired ?? []);
    expect(fired).toEqual([]);
  });

  it('works from the first look on', () => {
    expect(read({ face: { shapes: eyes } })).toBe('side_eye');
  });
});

describe('GestureReader with wanted gestures', () => {
  const reader = (...wanted: string[]) => {
    const r = new GestureReader('normal');
    r.setWanted(new Set(wanted));
    return r;
  };

  it('does not see a gesture nobody has given to a meme', () => {
    expect(reader('stop_palm').read(frameOf(POSES.thumb_up as PoseSpec)).gesture).toBeNull();
    expect(reader().read(frameOf(POSES.thumb_up as PoseSpec)).gesture).toBeNull();
  });

  it('lets a gesture through that an unused one with more priority would cover', () => {
    // Raised open hands are a stop sign for each hand and "arms up" for both.
    const pose = frameOf({ hands: [{ side: 'Right', at: [-1.65, -0.1], roll: -8 }, { side: 'Left', at: [1.65, -0.1], roll: 8 }] });
    expect(reader('arms_up', 'stop_palm').read(pose).gesture).toBe('arms_up');
    expect(reader('stop_palm').read(pose).gesture).toBe('stop_palm');
  });

  it('looks for all of them again when asked to', () => {
    const r = reader();
    r.setWanted(null);
    expect(r.read(frameOf(POSES.thumb_up as PoseSpec)).gesture).toBe('thumb_up');
  });
});

describe('a hand in space', () => {
  const aimed = (pitch: number, z = true) => {
    const frame = frameOf({ hands: [{ side: 'Right', at: [-1.1, 1], curl: { middle: 1, ring: 1, pinky: 1 }, thumb: 'tucked', pitch }] });
    if (!z) delete frame.hands[0]!.space;
    return new GestureReader('normal').read(frame).gesture;
  };

  it('tells a finger at the camera from a fist', () => {
    expect(aimed(85)).toBe('point');
    // Without depth it cannot be told, and nothing is better than a guess.
    expect(aimed(85, false)).toBeNull();
  });
});

describe('GestureReader', () => {
  it('remembers a face hidden by the hands for one second', () => {
    const reader = new GestureReader('normal');
    reader.read(frameOf({}, { ts: 0 }));
    const hidden = { ...(POSES.facepalm as PoseSpec), face: null };
    expect(reader.read(frameOf(hidden, { ts: 900 })).gesture).toBe('facepalm');
    expect(reader.read(frameOf(hidden, { ts: 1100 })).gesture).toBeNull();
  });

  it('works for hands in front of the chest when the face was never seen', () => {
    expect(read({ ...(POSES.thumb_up as PoseSpec), face: null })).toBe('thumb_up');
    expect(read({ ...(POSES.thumb_up as PoseSpec), face: null, body: null })).toBeNull();
  });

  it('survives a face without expression scores', () => {
    const frame = frameOf({});
    frame.face!.shapes = {};
    expect(new GestureReader('lively').read(frame).gesture).toBeNull();
  });

  it('shows what was nearly recognised and how far off it was', () => {
    const { gesture, debug } = new GestureReader('normal').read(frameOf({ face: { shapes: { jawOpen: 0.4 } } }));
    expect(gesture).toBeNull();
    expect(debug.nearest).toBe('jaw_drop');
    expect(debug.off).toBeCloseTo(0.1, 1);
    expect(debug).toMatchObject({ head: 'live', hands: 0, turn: 0, jaw: 0.4 });
  });

  it('takes a new sensitivity while running', () => {
    const reader = new GestureReader('calm');
    const frame = frameOf({ face: { shapes: { jawOpen: 0.41 } } });
    expect(reader.read(frame).gesture).toBeNull();
    reader.setSensitivity('lively');
    expect(reader.read({ ...frame, ts: 100 }).gesture).toBe('jaw_drop');
  });
});
