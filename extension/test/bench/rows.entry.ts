/**
 * Turns everything in local/bench into rows for train.py: who, when, which sign, and the numbers of features.ts.
 * Every clip is shown several times, each time as if the camera, the arms and the pace were a little different.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FeatureWindow } from '../../src/core/gestures/features.ts';
import { Observer } from '../../src/core/gestures/measure.ts';
import { CLASSES, loadClips } from './clips.ts';
import { change, seeded } from './vary.ts';

const BENCH = process.argv[2]!;
const OUT = join(BENCH, 'model');
const clips = loadClips(BENCH, Number(process.argv[3] ?? 8));

mkdirSync(OUT, { recursive: true });
const rows: Float32Array[] = [];
const meta: [group: number, variant: number, label: number, clip: number, ts: number][] = [];
const groups = [...new Set(clips.map((one) => one.group))];
clips.forEach((clip, number) => {
  for (let variant = 0; variant < clip.variants; variant++) {
    const observer = new Observer();
    const window = new FeatureWindow();
    const random = seeded(number * 131 + variant * 7919 + 17);
    for (const frame of variant ? change(clip.frames, random) : clip.frames) {
      const row = window.add(observer.look(frame));
      const label = clip.label(frame.ts);
      if (!row) continue;
      rows.push(row);
      meta.push([groups.indexOf(clip.group), variant, label, number, Math.round(frame.ts)]);
    }
  }
});
const width = rows[0]!.length;
const all = new Float32Array(rows.length * width);
rows.forEach((row, i) => all.set(row, i * width));
writeFileSync(join(OUT, 'rows.bin'), Buffer.from(all.buffer));
writeFileSync(join(OUT, 'meta.bin'), Buffer.from(new Int32Array(meta.flat()).buffer));
writeFileSync(join(OUT, 'about.json'), JSON.stringify({ classes: CLASSES, width, count: rows.length, groups, clips: clips.map((one) => one.name) }));
const tally = new Map<string, number>();
for (const [g, v, l] of meta) if (!v && l >= 0) { const key = `${groups[g]!.split(':')[0]}  ${CLASSES[l]}`; tally.set(key, (tally.get(key) ?? 0) + 1); }
console.log(rows.length, 'rows of', width);
console.log([...tally].sort().map(([k, n]) => `${k} ${n}`).join('\n'));
