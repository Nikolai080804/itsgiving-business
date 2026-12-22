/** Reads what extract.mjs wrote and says which gestures fire. Runs in Node, in seconds. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arming } from '../../src/core/arming.ts';
import { Baseline, BaselineCollector } from '../../src/core/baseline.ts';
import { GestureReader } from '../../src/core/gestures/classify.ts';
import { usedGestures } from './pack-gestures.ts';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import type { Pt, RawFace, RawFrame, Sensitivity } from '../../src/core/types.ts';

const FRAMES = join(process.argv[2]!, 'frames');
const LEVELS: Sensitivity[] = ['calm', 'normal', 'lively'];
const used = usedGestures();
/** Folders with another name than their gesture. Folders of signs we do not have must stay quiet. */
const SAME: Record<string, string> = { hands_up: 'arms_up', chest_thump: 'fist_on_chest', two_finger_guns: 'finger_guns', point_at_camera: 'point', point_side: 'point', chest_beat: 'fist_on_chest' };
const expected = (folder: string): string | null => {
  const id = SAME[folder] ?? folder;
  return used.has(id) ? id : null;
};

interface Hit {
  id: string;
  at: number;
}

function run(frames: RawFrame[], level: Sensitivity, baseline = Baseline.from(null)): { hits: Hit[]; seen: Record<string, number>; near: string } {
  const reader = new GestureReader(baseline, level);
  reader.setWanted(used);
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
      all.push(...hits.map((one) => `${one.id}@${film.slice(0, 9)}:${one.at.toFixed(0)}s`));
    }
    console.log(`  ${learned ? 'face learned' : 'new user    '} ${level.padEnd(6)} ${(all.length / minutes).toFixed(1)}/min  ${all.join(' ')}`);
  }
}

const resting = list('talking').flatMap((film) => read<RawFrame[]>('talking', film)).flatMap((one) => one.face ?? []).sort((a, b) => (a.shapes.jawOpen ?? 0) - (b.shapes.jawOpen ?? 0))[0];
const why = (near: string, frames: RawFrame[]) => {
  const last = frames.at(-1)!;
  return `(${near}, ${last.hands.length} hands${last.face ? '' : ', no face'}${last.body ? '' : ', no body'})`;
};
const line = (folder: string, right: number, count: number, others: string[]) => console.log(`  ${(expected(folder) ? '' : 'not ') + folder} `.padEnd(24), `${right}/${count}  ${others.join('  ')}`);

console.log('\nPOSES: photo held for two seconds, normal');
for (const file of list('poses')) {
  const folder = file.replace('.json', '');
  const wanted = expected(folder);
  const photos = Object.entries(read<Record<string, RawFrame[]>>('poses', file));
  let right = 0;
  const others: string[] = [];
  for (const [photo, frames] of photos) {
    const { hits, near } = run(resting ? withFaceBefore(frames, resting) : frames, 'normal');
    const first = hits[0]?.id ?? null;
    if (first === wanted) right += 1;
    else others.push(`${photo.replace('.jpg', '')}:${first ?? `- ${why(near, frames)}`}`);
  }
  line(folder, right, photos.length, others);
}

console.log('\nFILMS: seconds at which something fires, normal');
for (const file of list('films')) {
  const folder = file.replace('.json', '');
  for (const [film, frames] of Object.entries(read<Record<string, RawFrame[]>>('films', file))) {
    const { hits } = run(frames, 'normal');
    const seconds = (frames.at(-1)!.ts - frames[0]!.ts) / 1000;
    console.log(`  ${(expected(folder) ? '' : 'not ') + folder} `.padEnd(24), `${film.slice(0, 24)} ${seconds.toFixed(0)} s:  ${hits.map((one) => `${one.id}@${one.at.toFixed(1)}`).join(' ') || '-'}`);
  }
}
