/** Look by look: what the rules say, what the nets say, what comes out. node test/bench/trace.mjs take-2 s3 4 11 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GestureReader } from '../../src/core/gestures/classify.ts';
import { Learned, type Weights } from '../../src/core/gestures/learned.ts';
import { fromSmall, type SmallFrame } from '../../src/core/recording.ts';
import { usedGestures } from './pack-gestures.ts';

const [bench, film, session, from, to] = process.argv.slice(2) as [string, string, string, string, string];
const learned = new Learned((JSON.parse(readFileSync(join(bench, 'model', `${session}.json`), 'utf8')) as { weights: Weights }).weights);
const frames = (JSON.parse(readFileSync(join(bench, 'frames/live', `${film}.json`), 'utf8')) as SmallFrame[]).map(fromSmall);
const start = frames[0]!.ts;
const [reader, rules] = [new GestureReader('normal', learned), new GestureReader('normal', null)];
for (const one of [reader, rules]) one.setWanted(usedGestures());
for (const frame of frames) {
  const out = reader.read(frame);
  const byRules = rules.read(frame);
  const t = (frame.ts - start) / 1000;
  if (t < Number(from) || t > Number(to)) continue;
  const top = out.row ? [...learned.read(out.row).shares].map((v, i) => [v, learned.classes[i]!] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([v, id]) => `${id} ${v.toFixed(2)}`).join(', ') : '-';
  console.log(`${t.toFixed(2)}  hands ${frame.hands.length}  ${(out.gesture ?? '-').padEnd(14)} rules ${(byRules.gesture ?? '-').padEnd(14)} nets ${top}`);
}
