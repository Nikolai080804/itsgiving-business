/**
 * Everything in local/bench as clips: who is seen, and which sign is shown when. For learning (rows.entry.ts) and for
 * judging (days.entry.ts).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { headFromBody, headFromFace } from '../../src/core/gestures/head.ts';
import { fromSmall, toSmall } from '../../src/core/recording.ts';
import type { RawFrame } from '../../src/core/types.ts';
import { FAR, film, type PoseSpec } from '../fixtures/people.ts';
import { MOVING, POSES, STILLS, VARIANTS, type Motion } from '../fixtures/poses.ts';
import { usedGestures } from './pack-gestures.ts';

export const CLASSES = ['none', ...usedGestures()].sort((a, b) => (a === 'none' ? -1 : b === 'none' ? 1 : a.localeCompare(b)));
export const IGNORE = -1;
type Label = { from: number; to: number; gesture: string | null };
export type Clip = { group: string; name: string; frames: RawFrame[]; label: (ts: number) => number; variants: number };
const classOf = (gesture: string | null): number => (gesture === null ? 0 : CLASSES.indexOf(gesture));
/** A sign counts from a moment after it is there, because the window still holds what was before. */
const SETTLE = 0.25;
const byLabels = (labels: Label[], offset: number) => (ts: number): number => {
  const t = (ts - offset) / 1000;
  const label = labels.find((one) => t >= one.from + SETTLE && t <= one.to);
  return label ? classOf(label.gesture) : IGNORE;
};

interface Session { name: string; check: string; film?: string; labels?: string; offset?: number; live?: string }
const SAME: Record<string, string | undefined> = { hands_up: 'arms_up', two_finger_guns: 'finger_guns', point_at_camera: 'point', point_side: 'point' };
/** Between two signs, or only half of one. Nobody has to say which. */
const UNCLEAR = new Set(['hands_behind_head', 'fist_pump', 'finger_guns', 'rhombus', 'zz_given', 'drinking', 'facepalm']);
/** Free to use for anything. The other webcam films may only be measured with, and so they are the strangers of the test. */
const TO_LEARN_FROM = ['webinar10', 'weekly-address'];

/** Only the points of the face that are read. A whole film in memory is ten times as large. */
const light = (frames: RawFrame[]): RawFrame[] => frames.map((one) => fromSmall(toSmall(one)));

export function loadClips(bench: string, variants: number): Clip[] {
  const read = <T>(...path: string[]): T => JSON.parse(readFileSync(join(bench, ...path), 'utf8')) as T;
  const clips: Clip[] = [];
  for (const { name, check, film, labels, offset } of read<Session[]>('sessions.json')) {
    const { results } = read<{ results: { gesture: string; outcome: string; frames: never[] }[] }>('checks', `${check}.json`);
    const parts = results.map((one) => ({ ...one, frames: one.frames.map(fromSmall) as RawFrame[] }));
    const frames = parts.flatMap((one) => one.frames);
    const known = labels ? read<Label[]>('user', `${labels}.labels.json`) : null;
    // Without a film only the last moments before a sign fired are sure.
    const sure = parts.filter((one) => one.outcome === 'seen').map((one) => ({ from: one.frames.at(-1)!.ts - 700, to: one.frames.at(-1)!.ts, gesture: one.gesture }));
    const label = known ? byLabels(known, offset!) : (ts: number) => classOf(sure.find((one) => ts >= one.from && ts <= one.to)?.gesture ?? '');
    clips.push({ group: name, name: check, frames, label, variants });
    if (film) clips.push({ group: name, name: film, frames: light(read<RawFrame[]>('frames/user', `${film}.json`)), label: byLabels(known!, 0), variants });
  }
  for (const file of readdirSync(join(bench, 'frames/talking')).filter((one) => one.endsWith('.json'))) {
    clips.push({ group: `talk:${file.replace('.json', '')}`, name: file, frames: light(read('frames/talking', file)), label: () => 0, variants: Math.ceil(variants / 3) });
  }
  // The same films once more, as the finished extension saw them in live.mjs: slow at first, hands lost for seconds.
  // The first look comes about 350 ms after the film has begun. take-4 is not among them. It shows the lines of the technical view, and they hide the hands.
  for (const { name, live } of read<Session[]>('sessions.json')) {
    if (!live) continue;
    const frames = read<never[]>('frames/live', `${live}.json`).map(fromSmall) as RawFrame[];
    clips.push({ group: name, name: `live ${live}`, frames, label: byLabels(read<Label[]>('user', `${live}.labels.json`), frames[0]!.ts - 350), variants });
  }
  const resting = read<RawFrame[]>('frames/talking', 'hinton.json').find((one) => one.face)?.face ?? null;
  for (const kind of ['poses', 'films'] as const) {
    for (const file of readdirSync(join(bench, 'frames', kind)).filter((one) => one.endsWith('.json'))) {
      const folder = file.replace('.json', '');
      const gesture = SAME[folder] ?? folder;
      if (kind === 'poses' && UNCLEAR.has(folder) && folder !== 'finger_guns') continue;
      for (const [number, [photo, frames]] of Object.entries(read<Record<string, RawFrame[]>>('frames', kind, file)).entries()) {
        const index = CLASSES.includes(gesture) ? CLASSES.indexOf(gesture) : 0;
        const head = frames[0]?.body ? headFromBody(frames[0].body) : null;
        let shown = frames;
        // A hand hides the face from the face model. In a call it was visible just before, in a photo never.
        if (kind === 'poses' && !frames[0]?.face && head && resting) {
          const from = headFromFace(resting);
          const face = { ...resting, pts: resting.pts.map((p) => ({ x: head.eyes.x + ((p.x - from.eyes.x) * head.w) / from.w, y: head.eyes.y + ((p.y - from.eyes.y) * head.w) / from.w })) };
          shown = [...Array.from({ length: 6 }, (_, i) => ({ ...frames[0]!, hands: [], face, ts: frames[0]!.ts - 600 + i * 100 })), ...frames];
        }
        const start = frames[0]!.ts;
        // In a film of a movement nobody has written down when it begins, so its first second is left out.
        const after = kind === 'films' && index ? 1000 : kind === 'poses' ? 250 : 0;
        if (folder === 'webcam') {
          const known = TO_LEARN_FROM.some((one) => photo.startsWith(one));
          clips.push({ group: `${known ? 'talk' : 'strange'}:${photo.replace('.mp4', '')}`, name: photo, frames: light(frames), label: () => 0, variants: Math.ceil(variants / 3) });
          continue;
        }
        // Every fourth photo stays out of one training, so that it can be judged as a person nobody has seen.
        clips.push({ group: `${kind === 'poses' ? `photo${number % 4}` : 'other'}:${folder}`, name: `${folder}/${photo}`, frames: light(shown), label: (ts) => (ts - start >= after ? index : IGNORE), variants: kind === 'poses' ? variants : Math.ceil(variants / 2) });
      }
    }
  }
  // Drawn people. The net has to know what it is not asked about: a mug, a chin on a fist, a finger at the temple.
  // Without them it calls the nearest sign it knows, and is sure of it. The tests draw them differently.
  const drawn: [string, string | null, Motion][] = [
    ...Object.entries(POSES).map(([id, pose]): [string, string, Motion] => [id, id, pose]),
    ...VARIANTS.map(([id, how, pose]): [string, string, Motion] => [`${id} ${how}`, id, pose]),
    ...Object.entries(STILLS).map(([how, pose]): [string, null, PoseSpec] => [how, null, pose]),
    ...Object.entries(MOVING).map(([how, pose]): [string, null, Motion] => [how, null, pose]),
  ];
  drawn.forEach(([name, id, pose], i) => {
    const index = id && CLASSES.includes(id) ? CLASSES.indexOf(id) : 0;
    clips.push({ group: id ? 'drawn:signs' : 'drawn:rest', name, frames: film(pose, 2600, { seed: 500 + i, ...(i % 2 ? { view: FAR } : {}) }), label: (ts) => (ts >= 300 ? index : IGNORE), variants: Math.ceil(variants * 1.5) });
  });
  return clips;
}
