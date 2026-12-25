/** Runs in a browser page: the extension's own detector over single pictures. */
import type { RawFrame } from '../../src/core/types.ts';
import { Baseline } from '../../src/core/baseline.ts';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import { MediaPipeDetector } from '../../src/engine/detector.ts';

const detector = new MediaPipeDetector((path) => `/ext/${path}`);
let clock = 1000;

const round = (value: number) => Math.round(value * 1000) / 1000;

/** `steps`: milliseconds between two pictures, one for all or one for each. */
async function extract(pictures: string[], steps: number | number[] = 100): Promise<RawFrame[]> {
  await detector.load();
  clock = Math.max(clock, performance.now()) + 5000; // a new clip has nothing to do with the last one
  const frames: RawFrame[] = [];
  for (const [i, address] of pictures.entries()) {
    const picture = await createImageBitmap(await (await fetch(address)).blob());
    frames.push(detector.look(picture, (clock += typeof steps === 'number' ? steps : steps[i]!), { face: true, hands: true, body: true }));
    picture.close();
  }
  return JSON.parse(JSON.stringify(frames, (_, value: unknown) => (typeof value === 'number' ? round(value) : value))) as RawFrame[];
}
/** Where the head is in a photo and how wide the face is, in pixels. */
async function locate(address: string): Promise<{ x: number; y: number; w: number } | null> {
  const frame = (await extract([address, address])).at(-1)!;
  const head = frame.face ? headFromFace(frame.face, Baseline.from(null)) : frame.body ? headFromBody(frame.body) : null;
  return head && { ...head.eyes, w: head.w };
}
Object.assign(window, { extract, locate, averageMs: () => detector.averageMs });
