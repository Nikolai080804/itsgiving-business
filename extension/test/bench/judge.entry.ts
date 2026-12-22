/** Reads what extract.mjs wrote and says which gestures fire. Runs in Node, in seconds. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arming } from '../../src/core/arming.ts';
import { Baseline, BaselineCollector } from '../../src/core/baseline.ts';
import { GESTURES } from '../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../src/core/gestures/classify.ts';
import { loadPackSync } from './pack-gestures.ts';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import type { Pt, RawFace, RawFrame, Sensitivity } from '../../src/core/types.ts';

const FRAMES = join(process.argv[2]!, 'frames');
const LEVELS: Sensitivity[] = ['calm', 'normal', 'lively'];
const used = loadPackSync();

interface Hit {
  id: string;
  at: number;
}

function run(frames: RawFrame[], level: Sensitivity, baseline = Baseline.from(null)): { hits: Hit[]; seen: Record<string, number>; near: string } {
  const reader = new GestureReader(baseline, level);
  const arming = new Arming(level);
  const hits: Hit[] = [];
  const seen: Record<string, number> = {};
  let near = '';
  for (const frame of frames) {
    const { gesture, debug } = reader.read(frame);
    if (gesture) seen[gesture] = (seen[gesture] ?? 0) + 1;
    near = `${String(debug.nearest)} ${String(debug.off)}`;
    const { fired } = arming.update(gesture, frame.ts);
    if (fired) hits.push({ id: fired, at: (frame.ts - frames[0]!.ts) / 1000 });
  }
  return { hits, seen, near };
}

/** As if "Learn my face" had been run: from the moments with the mouth shut. */
function ownFace(frames: RawFrame[]): Baseline {
  const collector = new BaselineCollector();
  const faces = frames.flatMap((one) => one.face ?? []).sort((a, b) => (a.shapes.jawOpen ?? 0) - (b.shapes.jawOpen ?? 0));
  for (const face of faces.slice(0, 80)) collector.add(face);
  return Baseline.from(collector.finish(new Date()));
}

/**
 * A hand over the face hides it from the face model. In a call it was visible just before, in a photo never.
 * So somebody else's resting face is shown first, in the place where the body model expects the head.
 */
function withFaceBefore(frames: RawFrame[], face: RawFace): RawFrame[] {
  const [first] = frames;
  const head = first && !first.face && first.body ? headFromBody(first.body) : null;
  if (!first || !head) return frames;
  const from = headFromFace(face, Baseline.from(null));
  const move = <P extends Pt>(p: P): P => ({ ...p, x: head.eyes.x + ((p.x - from.eyes.x) * head.w) / from.w, y: head.eyes.y + ((p.y - from.eyes.y) * head.w) / from.w });
  const before = { ...first, hands: [], face: { ...face, pts: face.pts.map(move) } };
  return [...Array.from({ length: 6 }, (_, i) => ({ ...before, ts: first.ts - 600 + i * 100 })), ...frames];
}

const read = <T>(...path: string[]): T => JSON.parse(readFileSync(join(FRAMES, ...path), 'utf8')) as T;
const list = (name: string) => {
  try {
    return readdirSync(join(FRAMES, name)).filter((one) => one.endsWith('.json'));
  } catch {
    return [];
  }
};

console.log('TALKING: everything here is a false alarm');
for (const learned of [false, true]) {
  for (const level of LEVELS) {
    let minutes = 0;
    const all: string[] = [];
    for (const film of list('talking')) {
      const frames = read<RawFrame[]>('talking', film);
      minutes += (frames.at(-1)!.ts - frames[0]!.ts) / 60_000;
      const { hits } = run(frames, level, learned ? ownFace(frames) : undefined);
      all.push(...hits.map((one) => `${one.id}${used.has(one.id) ? '' : '*'}@${film.slice(0, 9)}:${one.at.toFixed(0)}s`));
    }
    console.log(`  ${learned ? 'face learned' : 'new user    '} ${level.padEnd(6)} ${(all.length / minutes).toFixed(1)}/min  ${all.join(' ')}`);
  }
}

const resting = list('talking').flatMap((film) => read<RawFrame[]>('talking', film)).flatMap((one) => one.face ?? []).sort((a, b) => (a.shapes.jawOpen ?? 0) - (b.shapes.jawOpen ?? 0))[0];
console.log('\nPOSES: photo held for two seconds, normal');
const wrong: string[] = [];
for (const file of list('poses')) {
  const pose = file.replace('.json', '');
  const photos = Object.entries(read<Record<string, RawFrame[]>>('poses', file));
  let right = 0;
  const others: string[] = [];
  for (const [photo, frames] of photos) {
    const { hits, near } = run(resting ? withFaceBefore(frames, resting) : frames, 'normal');
    const first = hits[0]?.id;
    if (pose === 'none' ? !first : first === pose) right += 1;
    else others.push(`${photo.replace('.jpg', '')}:${first ?? `- (${near}${frames.at(-1)!.hands.length ? '' : ', no hand'}${frames.at(-1)!.face ? '' : ', no face'})`}`);
  }
  console.log(`  ${pose.padEnd(18)} ${right}/${photos.length}  ${others.join('  ')}`);
  wrong.push(...others);
}
const known = new Set(GESTURES.map((one) => one.id as string));
for (const pose of list('poses').map((one) => one.replace('.json', ''))) if (pose !== 'none' && !known.has(pose)) console.log(`  ? ${pose} is no gesture`);
