import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaPipeDetector } from '../../../src/engine/detector.ts';
import { gapWhileDrawing, Pace, pauseFor } from '../../../src/engine/pace.ts';
import { atReadingWidth } from '../../../src/engine/sight.ts';
import { fakeBitmap } from './helpers.ts';

const calls: { task: string; ts: number }[] = [];
const made: { task: string; delegate: string; path: string }[] = [];
/** How wide the last picture for each task was. */
const widths = new Map<string, number>();
let gpuWorks = true;
/** Corners of the face and of each hand, 0..1. Null: the single points from below. */
let seen: { face: number[][]; hands: number[][][] } | null = null;
const corners = (list: number[][]) => list.map(([x, y]) => ({ x, y, z: 0, visibility: 0.9 }));

vi.mock('@mediapipe/tasks-vision', () => {
  const point = { x: 0.5, y: 0.25, z: 0, visibility: 0.9 };
  const task = (name: string, method: string, result: object) => ({
    createFromOptions: async (_files: unknown, o: { baseOptions: { delegate: string; modelAssetPath: string } }) => {
      made.push({ task: name, delegate: o.baseOptions.delegate, path: o.baseOptions.modelAssetPath });
      if (o.baseOptions.delegate === 'GPU' && !gpuWorks) throw new Error('no GPU');
      return {
        [method]: (source: { width: number }, ts: number, callback?: (r: object) => void) => {
          calls.push({ task: name, ts });
          widths.set(name, source.width);
          callback?.(result);
          if (seen && name === 'face') return { ...result, faceLandmarks: [corners(seen.face)] };
          if (seen && name === 'hands') return { ...result, landmarks: seen.hands.map(corners) };
          return result;
        },
        close: () => {},
      };
    },
  });
  return {
    FilesetResolver: { forVisionTasks: async (path: string) => ({ path }) },
    FaceLandmarker: task('face', 'detectForVideo', {
      faceLandmarks: [[point]],
      faceBlendshapes: [{ categories: [{ categoryName: 'jawOpen', score: 0.4 }] }],
    }),
    GestureRecognizer: task('hands', 'recognizeForVideo', {
      landmarks: [[point], [point]],
      worldLandmarks: [[{ x: 0.01, y: -0.02, z: 0.03 }], [{ x: 0.01, y: -0.02, z: 0.03 }]],
      handedness: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]],
      gestures: [[{ categoryName: 'Thumb_Up', score: 0.8 }], []],
    }),
    PoseLandmarker: task('body', 'detectForVideo', { landmarks: [[point]] }),
    ImageSegmenter: task('person', 'segmentForVideo', {
      confidenceMasks: [{ width: 2, height: 1, getAsFloat32Array: () => new Float32Array([1, 0]) }],
    }),
  };
});

const everything = { face: true, hands: true, body: true };
const picture = fakeBitmap('frame', 640, 360);

beforeAll(() => vi.stubGlobal('OffscreenCanvas', class { constructor(readonly width: number, readonly height: number) {} getContext() { return { fillRect() {}, drawImage() {} }; } }));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  calls.length = made.length = 0;
  gpuWorks = true;
  seen = null;
});

async function loaded(): Promise<MediaPipeDetector> {
  const detector = new MediaPipeDetector((path) => `ext/${path}`);
  await detector.load();
  await new Promise((resolve) => setTimeout(resolve, 1)); // the mask model comes last, by itself
  return detector;
}

describe('MediaPipeDetector', () => {
  it('loads our own files once and warms every model up', async () => {
    const detector = await loaded();
    await detector.load();
    expect(detector.state).toBe('ready');
    expect(made.map((m) => m.path)).toEqual([
      'ext/models/face_landmarker.task',
      'ext/models/gesture_recognizer.task',
      'ext/models/pose_landmarker_lite.task',
      'ext/models/selfie_segmenter.tflite',
    ]);
    expect(calls.map((c) => c.task)).toEqual(['face', 'hands', 'body', 'person']);
    expect(detector.averageMs).toBe(0);
  });

  it('falls back to the processor when the graphics card does not work', async () => {
    gpuWorks = false;
    const detector = await loaded();
    expect(detector.state).toBe('ready');
    expect(made.slice(0, 2).map((m) => m.delegate)).toEqual(['GPU', 'CPU']);
  });

  it('gives pixels of the picture it was given, and the hand in space in centimetres', async () => {
    const frame = (await loaded()).look(picture, 5000, everything);
    expect(frame).toMatchObject({ w: 640, h: 360, face: { pts: [{ x: 320, y: 90 }], shapes: { jawOpen: 0.4 } } });
    const space = [{ x: 1, y: -2, z: 3 }];
    expect(frame.hands).toEqual([
      { pts: [{ x: 320, y: 90 }], space, side: 'Left', shape: 'Thumb_Up', shapeScore: 0.8 },
      { pts: [{ x: 320, y: 90 }], space, side: 'Right', shape: 'None', shapeScore: 0 },
    ]);
    expect(frame.body).toEqual({ pts: [{ x: 320, y: 90 }], visibility: [0.9] });
  });

  it('never repeats a timestamp, whatever the clock says', async () => {
    const detector = await loaded();
    calls.length = 0;
    for (const now of [9000, 9000, 9000.2, 8000]) detector.look(picture, now, { ...everything, body: false });
    const stamps = calls.filter((c) => c.task === 'face').map((c) => c.ts);
    expect(stamps).toEqual([9000, 9001, 9002, 9003]);
  });

  it('runs only what is asked for', async () => {
    const detector = await loaded();
    calls.length = 0;
    const frame = detector.look(picture, 5000, { face: true, hands: false, body: false });
    expect(calls.map((c) => c.task)).toEqual(['face']);
    expect(frame).toMatchObject({ hands: [], body: null });
  });

  it('drops a tiny hand on the nose, and makes the model forget it, but not every time', async () => {
    const detector = await loaded();
    calls.length = 0;
    const real = [[0.7, 0.4], [0.85, 0.8]];
    seen = { face: [[0.4, 0.2], [0.6, 0.7]], hands: [[[0.47, 0.4], [0.53, 0.5]], real] };
    const looks = [5000, 5100, 5200, 5900].map((now) => {
      const before = calls.length;
      const { hands } = detector.look(picture, now, { ...everything, body: false });
      return [hands.map((one) => one.pts[0]!.x), calls.slice(before).map((one) => one.task).join(' ')];
    });
    expect(looks).toEqual([[[448], 'face hands hands'], [[448], 'face hands'], [[448], 'face hands'], [[448], 'face hands hands']]);
  });

  it('makes the model forget a hand that it has been following twice, so that it finds the other one', async () => {
    const detector = await loaded();
    const hand = (dy: number) => Array.from({ length: 21 }, (_, i) => [0.2 + 0.01 * i, 0.3 + dy]);
    seen = { face: [[0.4, 0.2], [0.6, 0.7]], hands: [hand(0), hand(0.02)] };
    const tasks = (now: number) => {
      const before = calls.length;
      detector.look(picture, now, { ...everything, body: false });
      return calls.slice(before).map((one) => one.task).join(' ');
    };
    expect([5000, 5200, 5400, 5500].map(tasks)).toEqual(['face hands', 'face hands', 'face hands hands', 'face hands']);
    seen.hands[1] = hand(0.4);
    expect([6300, 6900].map(tasks)).toEqual(['face hands', 'face hands']);
  });

  it('hands over the mask', async () => {
    const use = vi.fn();
    expect((await loaded()).person(picture, 5000, use)).toBe(true);
    expect(use).toHaveBeenCalledWith(new Float32Array([1, 0]), 2, 1);
  });

  it('cuts the person out of a small copy, because the mask is as large as the picture', async () => {
    const detector = await loaded();
    detector.person(fakeBitmap('large', 1280, 720), 5000, () => {});
    expect(widths.get('person')).toBe(512);
    detector.look(fakeBitmap('large', 1280, 720), 5100, everything);
    expect(widths.get('face')).toBe(1280);
  });
});

describe('Pace', () => {
  it('looks at the body every time while that is fast', () => {
    const pace = new Pace();
    pace.add(20, 10);
    expect([0, 70, 140].map((now) => pace.bodyIsDue(false, now))).toEqual([true, true, true]);
  });

  it('looks at it every second time when a look takes over 45 ms, and stays there', () => {
    const pace = new Pace();
    pace.add(35, 20);
    const due = Array.from({ length: 6 }, (_, i) => {
      const now = pace.bodyIsDue(false, i * 100);
      pace.add(35, now ? 20 : null);
      return now;
    });
    expect(due).toEqual([false, true, false, true, false, true]);
    expect(pace.averageMs).toBeCloseTo(55);
  });

  it('looks at the body every time while hands are around, even when slow and when they blur for a moment', () => {
    const pace = new Pace();
    pace.add(35, 20);
    expect([0, 100, 200].map((now) => pace.bodyIsDue(now === 0, now))).toEqual([true, true, true]);
    expect([1300, 1400].map((now) => pace.bodyIsDue(false, now))).toEqual([false, true]);
  });

  it('looks more often while hands are in the picture', () => {
    expect(pauseFor(20, true)).toBe(25);
    expect(pauseFor(50, true)).toBe(40);
    expect(pauseFor(900, true)).toBe(200);
  });

  it('asks for longer pauses only when slow', () => {
    expect(pauseFor(45)).toBeUndefined();
    expect(pauseFor(60)).toBe(150);
    expect(pauseFor(900)).toBe(400);
    expect(gapWhileDrawing(10, true)).toBe(0);
    expect(gapWhileDrawing(30, true)).toBe(45);
    expect(gapWhileDrawing(10, false)).toBe(90);
  });
});

it('gives the gesture reader the same numbers for a small and a full picture', async () => {
  const detector = await loaded();
  const small = detector.look(picture, 5000, everything);
  const full = detector.look(fakeBitmap('full', 1280, 720), 5000, everything);
  expect(full.hands[0]?.pts[0]).toEqual({ x: 640, y: 180 });
  expect({ ...atReadingWidth(full), ts: 0 }).toEqual({ ...small, ts: 0 });
  expect(atReadingWidth(small)).toBe(small);
});
