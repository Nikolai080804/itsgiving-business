/** Reads what extract.mjs wrote and says which gestures fire. Runs in Node, in seconds. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arming } from '../../src/core/arming.ts';
import { Baseline, BaselineCollector } from '../../src/core/baseline.ts';
import { GestureReader } from '../../src/core/gestures/classify.ts';
import { usedGestures } from './pack-gestures.ts';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import { fromSmall } from '../../src/core/recording.ts';
import type { Report } from '../../src/ui/studio/stage/check.ts';
import type { Pt, RawFace, RawFrame, Sensitivity } from '../../src/core/types.ts';

const FRAMES = join(process.argv[2]!, 'frames');
/** Parts that do not depend on each other, so that judge.mjs can run them side by side. */
const PART = process.argv[3];
const part = (name: string): boolean => !PART || PART === name;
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

/** A computer never looks in step. Every fourth look is left out, each time others, and this says how often a sign still comes. */
const TIMES = 40;
function outOfStep(frames: RawFrame[], seed: number): RawFrame[] {
  let state = seed * 7919 + 1;
  return frames.filter(() => (state = (state * 48271) % 2147483647) / 2147483647 < 0.75);
}

if (part('talking')) console.log('TALKING: everything here is a false alarm');
for (const learned of part('talking') ? [false, true] : []) {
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

if (part('steps')) {
  const all = new Map<string, number>();
  let minutes = 0;
  for (const frames of [...list('talking').map((film) => read<RawFrame[]>('talking', film)), ...Object.values(read<Record<string, RawFrame[]>>('films', 'talking_hands.json'))]) {
    minutes += (TIMES * (frames.at(-1)!.ts - frames[0]!.ts)) / 60_000;
    for (let seed = 1; seed <= TIMES; seed++) for (const { id } of run(outOfStep(frames, seed), 'normal').hits) all.set(id, (all.get(id) ?? 0) + 1);
  }
  const sum = [...all.values()].reduce((a, b) => a + b, 0);
  console.log(`  out of step  normal ${(sum / minutes).toFixed(2)}/min in ${minutes.toFixed(0)} minutes  ${[...all].map(([id, times]) => `${id} ${times}`).join(', ')}`);
}

const resting = list('talking').flatMap((film) => read<RawFrame[]>('talking', film)).flatMap((one) => one.face ?? []).sort((a, b) => (a.shapes.jawOpen ?? 0) - (b.shapes.jawOpen ?? 0))[0];
const why = (near: string, frames: RawFrame[]) => {
  const last = frames.at(-1)!;
  return `(${near}, ${last.hands.length} hands${last.face ? '' : ', no face'}${last.body ? '' : ', no body'})`;
};
const line = (folder: string, right: number, count: number, others: string[]) => console.log(`  ${(expected(folder) ? '' : 'not ') + folder} `.padEnd(24), `${right}/${count}  ${others.join('  ')}`);

if (part('poses')) console.log('\nPOSES: photo held for two seconds, normal');
for (const file of part('poses') ? list('poses') : []) {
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

/**
 * Nobody puts up photos of people who laugh next to a raised glass. So the real hands of people who drink are
 * moved beside a real laughing face. Real open hands in the same place show what else would fire.
 */
const laughing = list('poses').flatMap((file) => Object.values(read<Record<string, RawFrame[]>>('poses', file))).flatMap((frames) => frames.at(-1)!)
  .find((one) => one.face && Math.min(one.face.shapes.mouthSmileLeft ?? 0, one.face.shapes.mouthSmileRight ?? 0) > 0.7 && (one.face.shapes.jawOpen ?? 0) > 0.1);
if (laughing && part('poses')) {
  console.log('\nGLASS: real hands moved beside a laughing face, normal');
  const head = headFromFace(laughing.face!, Baseline.from(null));
  for (const [title, folders, wanted] of [['around a glass', ['drinking', 'cheers'], 'cheers'], ['doing something else', ['stop_palm', 'arms_up', 'jaw_drop', 'shrug', 'none', 'thumb_up', 'two_thumbs_up', 'thumb_down', 'prayer'], null]] as const) {
    const others: string[] = [];
    let [right, count] = [0, 0];
    for (const folder of folders) {
      if (!list('poses').includes(`${folder}.json`)) continue;
      for (const [photo, frames] of Object.entries(read<Record<string, RawFrame[]>>('poses', `${folder}.json`))) {
        const source = frames.at(-1)!;
        const from = source.face && headFromFace(source.face, Baseline.from(null));
        if (!from) continue;
        for (const hand of source.hands) {
          const palm = { x: (hand.pts[0]!.x + hand.pts[9]!.x) / 2, y: (hand.pts[0]!.y + hand.pts[9]!.y) / 2 };
          // The fingertips just beside the cheek, so that the glass does not cover the face.
          const side = palm.x < from.eyes.x ? -1 : 1;
          const inward = Math.max(0, ...[4, 8, 12, 16, 20].map((tip) => ((palm.x - hand.pts[tip]!.x) * side) / from.w));
          const to = { x: head.eyes.x + side * (0.65 + inward) * head.w, y: head.eyes.y + 0.65 * head.w };
          const pts = hand.pts.map((p) => ({ x: to.x + ((p.x - palm.x) * head.w) / from.w, y: to.y + ((p.y - palm.y) * head.w) / from.w }));
          const { hits } = run(Array.from({ length: 28 }, (_, i) => ({ ...laughing, ts: i * 71, body: null, hands: [{ ...hand, pts }] })), 'normal');
          const got = hits[0]?.id ?? null;
          count += 1;
          if (wanted ? got === wanted : got !== 'cheers') right += 1;
          else others.push(`${folder}/${photo.replace('.jpg', '')}:${got ?? '-'}`);
        }
      }
    }
    console.log(`  ${title.padEnd(22)} ${right}/${count}  ${others.join('  ')}`);
  }
}

if (part('films')) console.log('\nFILMS: seconds at which something fires, normal');
for (const file of part('films') ? list('films') : []) {
  const folder = file.replace('.json', '');
  for (const [film, frames] of Object.entries(read<Record<string, RawFrame[]>>('films', file))) {
    const { hits } = run(frames, 'normal');
    const seconds = (frames.at(-1)!.ts - frames[0]!.ts) / 1000;
    console.log(`  ${(expected(folder) ? '' : 'not ') + folder} `.padEnd(24), `${film.slice(0, 24)} ${seconds.toFixed(0)} s:  ${hits.map((one) => `${one.id}@${one.at.toFixed(1)}`).join(' ') || '-'}`);
  }
}

/** A run through all gestures with the times written beside it. `gesture: null`: nothing may fire. */
interface Label {
  from: number;
  to: number;
  gesture: string | null;
}
const USER = join(process.argv[2]!, 'user');
for (const file of list('user').filter((one) => part('user') || part(one.replace('.json', '')))) {
  const labels = JSON.parse(readFileSync(join(USER, file.replace('.json', '.labels.json')), 'utf8')) as Label[];
  const frames = read<RawFrame[]>('user', file);
  console.log(`\nUSER ${file}: every sign once, looked at as often as a fast and as a slow computer does`);
  for (const every of [1, 2, 3]) {
    const { hits } = run(frames.filter((_, i) => i % every === 0), 'normal');
    // The hold time runs on a little after the last clear picture.
    const wanted = labels.filter((label) => label.gesture);
    const during = (label: Label) => hits.filter((one) => one.at >= label.from - 0.3 && one.at <= label.to + 0.3);
    const at = (label: Label) => during(label).filter((one) => one.id === label.gesture || !wanted.some((other) => other !== label && other.gesture === one.id && during(other).includes(one)));
    const right = wanted.filter((label) => at(label)[0]?.id === label.gesture);
    const wrong = hits.filter((one) => !labels.some((label) => label.gesture === one.id && at(label).includes(one)));
    const missed = wanted.filter((label) => !right.includes(label)).map((label) => `${label.gesture}@${label.from}:${at(label)[0]?.id ?? '-'}`);
    console.log(`  ${(1000 / (frames[every]!.ts - frames[0]!.ts)).toFixed(0).padStart(2)} looks/s  ${right.length}/${wanted.length}  missed ${missed.join(' ') || '-'}  wrong ${wrong.map((one) => `${one.id}@${one.at.toFixed(1)}`).join(' ') || '-'}`);
    console.log(`     wait ${right.map((label) => `${label.gesture} ${(at(label)[0]!.at - label.from).toFixed(1)}`).join(', ')}`);
  }
  const first = new Map(labels.filter((label) => label.gesture).map((label) => [label, 0]));
  for (let seed = 1; seed <= TIMES; seed++) {
    // From the first frame that is kept on, so times are counted from the start of the film.
    const some = [frames[0]!, ...outOfStep(frames.slice(1), seed)];
    const { hits } = run(some, 'normal');
    for (const label of first.keys()) {
      if (hits.some((one) => one.id === label.gesture && one.at >= label.from - 0.3 && one.at <= label.to + 0.3)) first.set(label, first.get(label)! + 1);
    }
  }
  const turns = existsSync(join(FRAMES, 'unsteady', file)) ? read<RawFrame[][]>('unsteady', file) : [];
  for (const [i, turn] of turns.entries()) {
    const { hits } = run([{ ...turn[0]!, ts: 0 }, ...turn], 'normal');
    const stray = hits.filter((one) => !labels.some((label) => label.gesture === one.id && one.at >= label.from - 0.3 && one.at <= label.to + 0.3));
    const missing = labels.filter((label) => label.gesture && !hits.some((one) => one.id === label.gesture && one.at >= label.from - 0.3 && one.at <= label.to + 0.3));
    console.log(`  unsteady camera ${i + 1}: missed ${missing.map((label) => `${label.gesture}@${label.from}`).join(' ') || '-'}  not asked for ${stray.map((one) => `${one.id}@${one.at.toFixed(1)}`).join(' ') || '-'}`);
  }
  console.log(`  out of step, ${TIMES} times: ${[...first].map(([label, times]) => `${label.gesture}@${label.from} ${Math.round((100 * times) / TIMES)} %`).join(', ')}`);
}

// Reports of the gesture check in the studio, put into local/bench/checks by hand.
const CHECKS = join(process.argv[2]!, 'checks');
const checks = part('checks') && existsSync(CHECKS) ? readdirSync(CHECKS).filter((one) => one.endsWith('.json')) : [];
if (checks.length) console.log('\nCHECKS: what the studio said then, and what these rules say to the same looks');
for (const file of checks) {
  const report = JSON.parse(readFileSync(join(CHECKS, file), 'utf8')) as Report;
  console.log(`  ${file}, version ${report.version}`);
  for (const { gesture, outcome, instead, frames } of report.results) {
    if (!frames.length) continue;
    // A report ends when the rules of that day fired. If today's ones need a moment longer, the last look is held.
    const looks = frames.map(fromSmall);
    const last = looks.at(-1)!;
    const longer = outcome === 'seen' ? Array.from({ length: 6 }, (_, i) => ({ ...last, ts: last.ts + (i + 1) * 100 })) : [];
    const { hits, near } = run([...looks, ...longer], 'normal');
    const today = hits.map((one) => `${one.id}@${one.at.toFixed(1)}`).join(' ') || `- (${near})`;
    console.log(`    ${gesture.padEnd(16)} then ${outcome}${instead.length ? `, read ${instead.join(' ')}` : ''}  now ${today}`);
  }
}
