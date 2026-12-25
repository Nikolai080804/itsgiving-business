/**
 * How the day nobody has seen goes. For each day the nets were trained without it (train.py folds), and here the whole
 * reader of the extension judges that day: rules, nets and hold time. What counts: was the sign caught, how long did
 * it take, did another one come first, what fired while nothing was shown, and what fires while people talk.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arming } from '../../src/core/arming.ts';
import type { GestureId } from '../../src/core/gestures/catalog.ts';
import { FUSION, GestureReader } from '../../src/core/gestures/classify.ts';
import { Learned, type Weights } from '../../src/core/gestures/learned.ts';
import { Taught } from '../../src/core/gestures/taught.ts';
import type { RawFrame, Sensitivity } from '../../src/core/types.ts';
import { CLASSES, IGNORE, loadClips, type Clip } from './clips.ts';
import { usedGestures } from './pack-gestures.ts';
import { change, seeded } from './vary.ts';

const BENCH = process.argv[2]!;
const args = process.argv.slice(3);
const TURNS = Number(args.find((one) => /^\d+$/.test(one)) ?? 6);
const level = (args.find((one) => ['calm', 'normal', 'lively'].includes(one)) ?? 'normal') as Sensitivity;
const loud = args.includes('all');
const wanted = usedGestures();
for (const one of args) if (/^(fit|alone|veto|other)=/.test(one)) FUSION[one.split('=')[0] as keyof typeof FUSION] = Number(one.split('=')[1]);
const clips = loadClips(BENCH, 1);

interface Fire { id: GestureId; ts: number }
function fires(frames: readonly RawFrame[], learned: Learned | null): Fire[] {
  const reader = new GestureReader(level, learned);
  reader.setWanted(wanted);
  const arming = new Arming(level);
  const out: Fire[] = [];
  for (const frame of frames) {
    const { fired } = arming.update(reader.read(frame).gesture, frame.ts);
    if (fired) out.push({ id: fired, ts: frame.ts });
  }
  return out;
}

interface Span { id: string; from: number; to: number }
function spansOf(clip: Clip): Span[] {
  const out: Span[] = [];
  let before = IGNORE;
  for (const { ts } of clip.frames) {
    const label = clip.label(ts);
    if (label === IGNORE) continue;
    if (label > 0 && label === before) out.at(-1)!.to = ts;
    else if (label > 0) out.push({ id: CLASSES[label]!, from: ts, to: ts });
    before = label;
  }
  // Shorter ones are the last sign, still in the air when the next one was asked for.
  return out.filter((one) => one.to - one.from >= 600);
}

const percent = (a: number, b: number) => `${b ? ((100 * a) / b).toFixed(0) : '-'} %`;
const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? NaN;
for (const how of args.includes('rules') ? ['rules', 'both'] as const : ['both'] as const) {
  const per = new Map<string, { shown: string[]; varied: number; tries: number; wrongFirst: string[] }>();
  const waits: number[] = [];
  const strays: string[] = [];
  const alarms: string[] = [];
  let minutes = 0;
  // The same showing may be there three times: as the check kept it, as a film, and as the extension saw the film.
  const kinds = new Map<string, { hit: number; all: number; wrong: string[] }>();
  const gaps: string[] = [];
  // Photos of strangers the nets of this day were trained without, held for a second or two.
  const photos = { signs: 0, hit: 0, others: 0, wrong: [] as string[], missed: [] as string[] };
  const strange = new Map<string, number>();
  let strangeMinutes = 0;
  for (const day of ['s1', 's3', 's4', 's5']) {
    const file = join(BENCH, 'model', `${day}.json`);
    if (!existsSync(file)) continue;
    const fold = JSON.parse(readFileSync(file, 'utf8')) as { talks: string[]; photos: string; weights: Weights };
    const learned = how === 'rules' ? null : new Learned(fold.weights);
    for (const [number, clip] of clips.entries()) {
      const talks = fold.talks.includes(clip.group);
      const unknown = clip.group.startsWith('strange:');
      if (talks || unknown) {
        const ms = clip.frames.at(-1)!.ts - clip.frames[0]!.ts;
        const found = fires(clip.frames, learned);
        if (talks) minutes += ms / 60_000;
        else strangeMinutes += ms / 60_000;
        if (talks) alarms.push(...found.map((one) => `${one.id}@${clip.group.slice(5)}:${(one.ts / 1000).toFixed(0)}`));
        else for (const one of found) { const key = `${one.id}@${clip.name.replace('.mp4', '')}:${(one.ts / 1000).toFixed(0)}`; strange.set(key, (strange.get(key) ?? 0) + 1); }
        continue;
      }
      if (clip.group.startsWith(fold.photos)) {
        const id = CLASSES[clip.label(clip.frames.at(-1)!.ts)]!;
        const found = new Set(fires(clip.frames, learned).map((one) => one.id as string));
        if (id === 'none') photos.others += 1;
        else {
          photos.signs += 1;
          if (found.has(id)) photos.hit += 1;
          else photos.missed.push(clip.name.replace('.jpg', ''));
        }
        photos.wrong.push(...[...found].filter((one) => one !== id).map((one) => `${one}@${clip.name.replace('.jpg', '')}`));
      }
      if (clip.group !== day) continue;
      const spans = spansOf(clip);
      for (let turn = 0; turn <= TURNS; turn++) {
        const found = fires(turn ? change(clip.frames, seeded(number * 977 + turn * 53)) : clip.frames, learned);
        for (const span of spans) {
          const inside = found.filter((one) => one.ts >= span.from - 500 && one.ts <= span.to + 500);
          const right = inside.find((one) => one.id === span.id);
          const entry = per.get(span.id) ?? { shown: [], varied: 0, tries: 0, wrongFirst: [] };
          per.set(span.id, entry);
          // The one before may still be in the air. It counts as wrong only when it was not shown just before.
          const first = inside[0] && inside[0].id !== span.id ? inside[0].id : null;
          if (right) waits.push(right.ts - span.from);
          if (turn) {
            entry.tries += 1;
            if (right) entry.varied += 1;
          } else {
            const kind = clip.name.startsWith('live ') ? 'extension' : clip.name.startsWith('take') ? 'film' : 'check';
            const tally = kinds.get(kind) ?? { hit: 0, all: 0, wrong: [] };
            kinds.set(kind, tally);
            tally.all += 1;
            if (right) tally.hit += 1;
            tally.wrong.push(...inside.filter((one) => one.id !== span.id).map((one) => `${one.id}@${clip.name}:${((one.ts - clip.frames[0]!.ts) / 1000).toFixed(0)}`));
            entry.shown.push(`${day}${right ? ` ${((right.ts - span.from) / 1000).toFixed(1)}s` : ' MISSED'}${first ? ` (first ${first})` : ''}`);
          }
        }
        if (!turn) gaps.push(...found.filter((one) => clip.label(one.ts) === IGNORE && !spans.some((span) => one.ts >= span.from - 500 && one.ts <= span.to + 500)).map((one) => `${one.id}@${clip.name}:${((one.ts - clip.frames[0]!.ts) / 1000).toFixed(0)}`));
        if (!turn) strays.push(...found.filter((one) => clip.label(one.ts) === 0).map((one) => `${one.id}@${clip.name}:${((one.ts - clip.frames[0]!.ts) / 1000).toFixed(0)}`));
      }
    }
  }
  const [good, all] = [...per.values()].reduce(([a, b], one) => [a + one.varied, b + one.tries], [0, 0]);
  console.log(`\n${how.toUpperCase()} ${level}: unseen session ${[...kinds].map(([kind, { hit, all }]) => `${kind} ${hit}/${all}`).join(', ')}; varied ${percent(good, all)} of ${all}, median wait ${(median(waits) / 1000).toFixed(1)} s`);
  console.log(`  another sign in between: ${[...kinds.values()].flatMap((one) => one.wrong).join(' ') || '-'}`);
  console.log(`  between two signs: ${gaps.join(' ') || '-'}`);
  console.log(`  known people talking, unseen films: ${(alarms.length / minutes).toFixed(2)}/min of ${minutes.toFixed(0)}  ${alarms.join(' ')}`);
  const sum = [...strange.values()].reduce((a, b) => a + b, 0);
  console.log(`  strangers at a webcam: ${(sum / strangeMinutes).toFixed(2)}/min of ${(strangeMinutes / 4).toFixed(0)}  ${[...strange].map(([k, n]) => `${k} x${n}`).join(' ')}`);
  console.log(`  photos of strangers: ${photos.hit}/${photos.signs} signs, ${photos.wrong.length} wrong in ${photos.signs + photos.others}  WRONG ${photos.wrong.join(' ')}  MISSED ${photos.missed.join(' ')}`);
  console.log(`  while nothing was shown: ${strays.join(' ') || '-'}`);
  if (loud) for (const [id, one] of [...per].sort()) console.log(`  ${id.padEnd(15)} ${percent(one.varied, one.tries).padStart(5)}  ${one.shown.join('  ')}`);
}

/** A sign shown once on one day: does it come again that day and on the others, and what does it set off by mistake? */
if (args.includes('teach')) {
  for (const alike of [0.8, 0.85, 0.9, 0.93, 0.95]) {
    let [same, sames, other, others, wrong, seconds, quiet, taughts] = [0, 0, 0, 0, 0, 0, 0, 0];
    const by = new Map<string, number[]>();
    for (const day of ['s1', 's3', 's4', 's5']) {
      const fold = JSON.parse(readFileSync(join(BENCH, 'model', `${day}.json`), 'utf8')) as { talks: string[]; weights: Weights };
      const learned = new Learned(fold.weights);
      const rowsOf = (frames: readonly RawFrame[]) => {
        const reader = new GestureReader('normal', learned);
        return frames.map((one) => ({ ts: one.ts, look: ((row) => row && learned.read(row).look)(reader.read(one).row) }));
      };
      const mine = clips.filter((one) => one.group === day);
      const check = mine[0]!;
      const seen = rowsOf(check.frames);
      const rest = seen.filter((one) => one.look && check.label(one.ts) === 0).filter((_, i) => i % 6 === 0).map((one) => one.look!);
      const talks = clips.filter((one) => fold.talks.includes(one.group) || one.group.startsWith('strange:')).map((one) => ({ clip: one, looks: rowsOf(one.frames) }));
      const elsewhere = clips.filter((one) => /^s\d$/.test(one.group)).map((one) => ({ clip: one, looks: one === check ? seen : rowsOf(one.frames) }));
      for (const span of spansOf(check)) {
        const held = seen.filter((one) => one.look && one.ts >= span.from + 300 && one.ts <= Math.min(span.to, span.from + 2800)).map((one) => one.look!);
        if (held.length < 5) continue;
        taughts += 1;
        const taught = Taught.of([{ gesture: span.id as GestureId, held, rest }], alike);
        const run = (looks: typeof seen) => {
          const arming = new Arming('normal');
          return looks.flatMap(({ ts, look }) => {
            const { fired } = arming.update(look ? taught.match(look, null)?.gesture ?? null : null, ts);
            return fired ? [ts] : [];
          });
        };
        for (const { clip, looks } of elsewhere) {
          if (clip === check) continue;
          const found = run(looks);
          for (const one of spansOf(clip)) {
            const hit = found.some((ts) => ts >= one.from - 250 && ts <= one.to + 500);
            if (one.id !== span.id) {
              others += 0;
              if (hit) wrong += 1;
              continue;
            }
            if (clip.group === day) [same, sames] = [same + (hit ? 1 : 0), sames + 1];
            else [other, others] = [other + (hit ? 1 : 0), others + 1];
          }
        }
        for (const { clip, looks } of talks) {
          const n = run(looks).length;
          quiet += n;
          if (n) by.set(span.id, [...(by.get(span.id) ?? []), n]);
          seconds += (clip.frames.at(-1)!.ts - clip.frames[0]!.ts) / 1000;
        }
      }
    }
    console.log(`TAUGHT alike ${alike}: same day ${percent(same, sames)} of ${sames}, other days ${percent(other, others)} of ${others}, set off by other signs ${(wrong / taughts).toFixed(2)} per sign, talking ${((quiet * 60) / seconds).toFixed(3)}/min per sign  ${[...by].map(([k, v]) => `${k} ${v.reduce((a, b) => a + b, 0)}`).join(' ')}`);
  }
}
