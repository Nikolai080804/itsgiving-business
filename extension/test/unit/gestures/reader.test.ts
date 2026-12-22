import { describe, expect, it } from 'vitest';
import { Baseline, BaselineCollector } from '../../../src/core/baseline.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { film, frameOf, gaze, type FaceSpec, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

function calibrated(face: FaceSpec): Baseline {
  const collector = new BaselineCollector();
  for (const frame of film({ face }, 5500)) collector.add(frame.face!);
  return Baseline.from(collector.finish(new Date(0)));
}
const read = (base: Baseline, pose: PoseSpec) => new GestureReader(base, 'normal').read(frameOf(pose)).gesture;

describe('GestureReader with a calibrated face', () => {
  it('leaves people alone whose mouth is open at rest', () => {
    const shapes = { jawOpen: 0.5 };
    expect(read(Baseline.from(null), { face: { shapes } })).toBe('jaw_drop');
    expect(read(calibrated({ shapes }), { face: { shapes } })).toBeNull();
  });

  it('measures turning from the usual position of the head', () => {
    // The camera stands to the side: the face always looks turned.
    const eyes = gaze('Left', 0.85);
    expect(read(calibrated({ turn: 0.2 }), { face: { turn: 0.2, shapes: eyes } })).toBe('side_eye');
    expect(read(calibrated({ turn: 0.2 }), { face: { turn: 0.02, shapes: eyes } })).toBeNull();
  });
});

describe('GestureReader with wanted gestures', () => {
  const reader = (...wanted: string[]) => {
    const r = new GestureReader(Baseline.from(null), 'normal');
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
    return new GestureReader(Baseline.from(null), 'normal').read(frame).gesture;
  };

  it('tells a finger at the camera from a fist', () => {
    expect(aimed(85)).toBe('point');
    // Without depth it cannot be told, and nothing is better than a guess.
    expect(aimed(85, false)).toBeNull();
  });
});

describe('GestureReader', () => {
  it('remembers a face hidden by the hands for one second', () => {
    const reader = new GestureReader(Baseline.from(null), 'normal');
    reader.read(frameOf({}, { ts: 0 }));
    const hidden = { ...(POSES.facepalm as PoseSpec), face: null };
    expect(reader.read(frameOf(hidden, { ts: 900 })).gesture).toBe('facepalm');
    expect(reader.read(frameOf(hidden, { ts: 1100 })).gesture).toBeNull();
  });

  it('works for hands in front of the chest when the face was never seen', () => {
    expect(read(Baseline.from(null), { ...(POSES.thumb_up as PoseSpec), face: null })).toBe('thumb_up');
    expect(read(Baseline.from(null), { ...(POSES.thumb_up as PoseSpec), face: null, body: null })).toBeNull();
  });

  it('survives a face without expression scores', () => {
    const frame = frameOf({});
    frame.face!.shapes = {};
    expect(new GestureReader(Baseline.from(null), 'lively').read(frame).gesture).toBeNull();
  });

  it('shows what was nearly recognised and how far off it was', () => {
    const { gesture, debug } = new GestureReader(Baseline.from(null), 'normal').read(frameOf({ face: { shapes: { jawOpen: 0.4 } } }));
    expect(gesture).toBeNull();
    expect(debug.nearest).toBe('jaw_drop');
    expect(debug.off).toBeCloseTo(0.1, 1);
    expect(debug).toMatchObject({ head: 'live', hands: 0, generic: true, turn: 0, jaw: 0.4 });
  });

  it('takes a new baseline and sensitivity while running', () => {
    const reader = new GestureReader(Baseline.from(null), 'calm');
    const frame = frameOf({ face: { shapes: { jawOpen: 0.41 } } });
    expect(reader.read(frame).gesture).toBeNull();
    reader.setSensitivity('lively');
    expect(reader.read({ ...frame, ts: 100 }).gesture).toBe('jaw_drop');
    reader.setBaseline(calibrated({ shapes: { jawOpen: 0.4 } }));
    expect(reader.read({ ...frame, ts: 200 }).gesture).toBeNull();
  });
});
