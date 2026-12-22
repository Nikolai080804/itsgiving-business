import { describe, expect, it } from 'vitest';
import { Baseline, BaselineCollector } from '../../../src/core/baseline.ts';
import { GestureReader } from '../../../src/core/gestures/classify.ts';
import { both, film, frameOf, type FaceSpec, type PoseSpec } from '../../fixtures/people.ts';
import { POSES } from '../../fixtures/poses.ts';

function calibrated(face: FaceSpec): Baseline {
  const collector = new BaselineCollector();
  for (const frame of film({ face }, 5500)) collector.add(frame.face!);
  return Baseline.from(collector.finish(new Date(0)));
}
const read = (base: Baseline, pose: PoseSpec) => new GestureReader(base, 'normal').read(frameOf(pose)).gesture;

describe('GestureReader with a calibrated face', () => {
  it('sees a squint that is too small for the generic face', () => {
    const pose = { face: { turn: 0.16, shapes: both('eyeSquint', 0.42) } };
    expect(read(Baseline.from(null), pose)).toBeNull();
    expect(read(calibrated({}), pose)).toBe('squint');
  });

  it('leaves people alone whose eyes are narrow at rest', () => {
    const shapes = { ...both('eyeSquint', 0.75), ...both('browDown', 0.4) };
    expect(read(Baseline.from(null), { face: { shapes } })).toBe('squint');
    expect(read(calibrated({ shapes }), { face: { shapes } })).toBeNull();
  });

  it('measures turning from the usual position of the head', () => {
    // The camera stands to the side: the face always looks turned.
    const base = calibrated({ turn: 0.2 });
    const eyes = both('eyeSquint', 0.42);
    expect(read(base, { face: { turn: 0.2, shapes: eyes } })).toBeNull();
    expect(read(base, { face: { turn: 0.02, shapes: eyes } })).toBe('squint');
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
