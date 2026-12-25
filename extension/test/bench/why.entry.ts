/** What the numbers were when a sign fired, right and wrong ones side by side. node test/bench/why.mjs clap */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arming } from '../../src/core/arming.ts';
import type { GestureId } from '../../src/core/gestures/catalog.ts';
import { GestureReader } from '../../src/core/gestures/classify.ts';
import { Learned, type Weights } from '../../src/core/gestures/learned.ts';
import { Observer } from '../../src/core/gestures/measure.ts';
import { dist } from '../../src/core/geometry.ts';
import { CLASSES, loadClips } from './clips.ts';
import { usedGestures } from './pack-gestures.ts';

const BENCH = process.argv[2]!;
const id = (process.argv[3] ?? 'clap') as GestureId;
const clips = loadClips(BENCH, 1);
const n = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '  - ');
for (const day of ['s1', 's3', 's4', 's5']) {
  const fold = JSON.parse(readFileSync(join(BENCH, 'model', `${day}.json`), 'utf8')) as { talks: string[]; weights: Weights };
  const learned = new Learned(fold.weights);
  for (const clip of clips) {
    const strange = clip.group.startsWith('strange:');
    if (clip.group !== day && !fold.talks.includes(clip.group) && !(strange && day === 's5')) continue;
    const reader = new GestureReader('normal', learned);
    reader.setWanted(usedGestures());
    const observer = new Observer();
    const arming = new Arming('normal');
    let last: { ts: number; gap: number; talking: boolean; share: number; hands: number; low: number; second: string; claps: string; jaw: number }[] = [];
    for (const frame of clip.frames) {
      const reading = reader.read(frame);
      const scene = observer.look(frame);
      const shares = reading.row ? learned.read(reading.row).shares : null;
      const [a, b] = scene.hands;
      const order = shares ? [...shares].map((v, i) => [v, learned.classes[i]!] as const).sort((x, y) => y[0] - x[0]) : [];
      const next = order.find(([, name]) => name !== id);
      last.push({ ts: frame.ts, gap: a && b ? dist(a.palm, b.palm) : NaN, talking: !!scene.face?.talking, share: shares ? shares[learned.classes.indexOf(id)]! : 0, hands: scene.hands.length, low: Math.max(a?.palm.y ?? NaN, b?.palm.y ?? NaN), second: next ? `${next[1]} ${n(next[0])}` : '', jaw: scene.face?.jaw ?? NaN, claps: `beats ${scene.claps.beats}/${scene.claps.wideBeats} blurs ${scene.claps.blurs} together ${n(scene.claps.together)} sure ${scene.claps.sure ? 1 : 0} at ${n(scene.claps.at.y)}` });
      last = last.filter((one) => frame.ts - one.ts <= 1200);
      const { fired } = arming.update(reading.gesture, frame.ts);
      if (fired !== id) continue;
      const label = clip.label(frame.ts);
      const gaps = last.map((one) => one.gap).filter(Number.isFinite);
      const kind = label > 0 && CLASSES[label] === id ? 'RIGHT' : label === 0 ? 'WRONG' : `? ${CLASSES[label] ?? ''}`;
      console.log(`${kind.padEnd(8)} ${clip.name.replace('.mp4', '').replace('.json', '').padEnd(20)} ${((frame.ts - clip.frames[0]!.ts) / 1000).toFixed(1).padStart(6)}s  gap min ${n(Math.min(...gaps))} max ${n(Math.max(...gaps))}  two hands ${n(last.filter((one) => one.hands === 2).length / last.length)}  talking ${n(last.filter((one) => one.talking).length / last.length)}  share ${last.slice(-6).map((one) => n(one.share)).join(' ')}  palm y ${n(last.at(-1)!.low)}  next ${last.at(-1)!.second}  ${last.at(-1)!.claps}  jaw ${n(Math.min(...last.map((o) => o.jaw)))}-${n(Math.max(...last.map((o) => o.jaw)))}`);
    }
  }
}
