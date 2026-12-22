/** Runs in a browser page: the extension's own detector over single pictures, 100 ms apart. */
import type { RawFrame } from '../../src/core/types.ts';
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
Object.assign(window, { extract, averageMs: () => detector.averageMs });
