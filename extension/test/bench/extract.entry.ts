/** Runs in a browser page: the extension's own detector over single pictures, 100 ms apart. */
import type { RawFrame } from '../../src/core/types.ts';
import { Baseline } from '../../src/core/baseline.ts';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import { MediaPipeDetector } from '../../src/engine/detector.ts';

const detector = new MediaPipeDetector((path) => `/ext/${path}`);
const STEP_MS = 100;
let clock = 1000;

const round = (value: number) => Math.round(value * 1000) / 1000;

async function extract(pictures: string[]): Promise<RawFrame[]> {
  await detector.load();
  clock = Math.max(clock, performance.now()) + 5000; // a new clip has nothing to do with the last one
  const frames: RawFrame[] = [];
  for (const address of pictures) {
    const picture = await createImageBitmap(await (await fetch(address)).blob());
    frames.push(detector.look(picture, (clock += STEP_MS), { face: true, hands: true, body: true }));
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
