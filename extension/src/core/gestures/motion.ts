// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** What still frames cannot show: speed, clapping, talking. */
import { dist, mean, mid } from '../geometry.ts';
import type { Pt } from '../types.ts';

const KEEP_MS = 1600;
const LOST_MS = 300;
/** Landmark noise per frame that does not count as movement, in face widths. */
const NOISE = 0.012;

export interface HandSample {
  ts: number;
  /** Palm centre and index tip in pixels. */
  palm: Pt;
  tip: Pt;
  /** Palm length in pixels. */
  size: number;
}

/** One hand followed over time. */
export class Track {
  readonly samples: HandSample[] = [];

  add(sample: HandSample): void {
    this.samples.push(sample);
    while (sample.ts - this.samples[0]!.ts > KEEP_MS) this.samples.shift();
  }

  since(ms: number): HandSample[] {
    const now = this.samples.at(-1)!.ts;
    return this.samples.filter((s) => now - s.ts <= ms);
  }

  /** Path covered per second, in face widths. 0 for a hand that has only just appeared. */
  speed(of: 'palm' | 'tip', windowMs: number, faceWidth: number): number {
    const recent = this.since(windowMs);
    if (recent.length < 2) return 0;
    let path = 0;
    for (let i = 1; i < recent.length; i++) path += Math.max(0, dist(recent[i]![of], recent[i - 1]![of]) / faceWidth - NOISE);
    return (path * 1000) / Math.max(1, recent.at(-1)!.ts - recent[0]!.ts);
  }
}

/** Follows hands by place, because the detector lists them in no fixed order. */
export class HandTracks {
  private tracks: Track[] = [];

  update(samples: HandSample[], ts: number, faceWidth: number): Track[] {
    this.tracks = this.tracks.filter((t) => ts - t.samples.at(-1)!.ts <= LOST_MS);
    const free = new Set(this.tracks);
    return samples.map((sample) => {
      let best: Track | null = null;
      let nearest = 1.2 * faceWidth;
      for (const track of free) {
        const d = dist(track.samples.at(-1)!.palm, sample.palm);
        if (d < nearest) [best, nearest] = [track, d];
      }
      if (best) free.delete(best);
      else this.tracks.push((best = new Track()));
      best.add(sample);
      return best;
    });
  }
}

/** How often a value turns back by at least `swing`. */
export function turns(values: number[], swing: number): number {
  let count = 0;
  let heading = 0;
  let extreme = values[0] ?? 0;
  for (const v of values) {
    const moved = v - extreme;
    if (heading === 0 ? Math.abs(moved) >= swing : moved * heading <= -swing) {
      if (heading !== 0) count++;
      heading = Math.sign(moved);
      extreme = v;
    } else if (moved * heading > 0) extreme = v;
  }
  return count;
}

/** Recent values of one number. */
export class Recent {
  private readonly items: { ts: number; v: number }[] = [];

  constructor(private readonly keepMs: number) {}

  add(ts: number, v: number): void {
    this.items.push({ ts, v });
    while (ts - this.items[0]!.ts > this.keepMs) this.items.shift();
  }

  values(): number[] {
    return this.items.map((i) => i.v);
  }
}

export interface Clapping {
  /** How often the hands changed between coming together and going apart in the last moments. */
  beats: number;
  /** The same, counting only wide movements. */
  wideBeats: number;
  /** The body model saw the wrists well all the time. */
  sure: boolean;
  /** How often the detector lost all hands or found one again. Clapping hands blur, resting ones do not. */
  blurs: number;
  /** Share of the time in which the hands were close to each other. */
  together: number;
  /** Between the hands, seen from the eyes. */
  at: Pt;
}

const NO_CLAPPING: Clapping = { beats: 0, wideBeats: 0, sure: false, blurs: 0, together: 0, at: { x: 0, y: Infinity } };
const CLAPS_MS = 1300;
const CLOSE = 1.5;
/** In face widths. Wrists that the body model only guesses tremble by more than the small swing. */
const SMALL_SWING = 0.15;
const WIDE_SWING = 0.3;
const SURE = 0.5;

/** Follows the distance between the hands: the wrists of the body model, which sees them also when they blur. */
export class Claps {
  private samples: { ts: number; gap: number; seen: boolean; sure: boolean; at: Pt }[] = [];

  /** `seen`: the hand model finds a hand. `sureness`: how well the body model sees the wrists. */
  update(seen: boolean, wrists: [Pt, Pt] | null, sureness: number, ts: number): Clapping {
    this.samples = this.samples.filter((s) => ts - s.ts <= CLAPS_MS);
    if (wrists) this.samples.push({ ts, gap: dist(...wrists), seen, sure: sureness > SURE, at: mid(...wrists) });
    const { samples } = this;
    if (samples.length < 5 || ts - samples[0]!.ts < 0.7 * CLAPS_MS) return NO_CLAPPING;
    const gaps = samples.map((s) => s.gap);
    return {
      beats: turns(gaps, SMALL_SWING),
      wideBeats: turns(gaps, WIDE_SWING),
      sure: samples.every((s) => s.sure),
      blurs: samples.filter((s, i) => i > 0 && s.seen !== samples[i - 1]!.seen).length,
      together: samples.filter((s) => s.gap < CLOSE).length / samples.length,
      at: mean(samples.map((s) => s.at)),
    };
  }
}

/** A single look says no more than this about the time around it. */
const LOOK_MS = 250;

/**
 * Share of the last moments in which a condition was true. For signs whose parts are seen now and then:
 * a glass hides the hand that holds it, and a laughing mouth opens and closes.
 */
export class Share {
  private readonly runs = new Map<string, { ts: number; ms: number; on: boolean }[]>();

  of(key: string, on: boolean, ts: number, windowMs: number): number {
    const looks = this.runs.get(key) ?? [];
    const last = looks.at(-1);
    looks.push({ ts, ms: last ? Math.min(ts - last.ts, LOOK_MS) : 0, on });
    while (ts - looks[0]!.ts > windowMs) looks.shift();
    this.runs.set(key, looks);
    return looks.reduce((sum, look) => sum + (look.on ? look.ms : 0), 0) / windowMs;
  }
}

/** Longer than the slowest pace of the detector. */
const FORGET_MS = 800;

/** How long a condition has been true without a break. */
export class Dwell {
  private readonly runs = new Map<string, { since: number; asked: number }>();

  ms(key: string, on: boolean, ts: number): number {
    if (!on) {
      this.runs.delete(key);
      return 0;
    }
    const run = this.runs.get(key);
    // Nobody asks while the head is out of the picture.
    const since = run && ts - run.asked <= FORGET_MS ? run.since : ts;
    this.runs.set(key, { since, asked: ts });
    return ts - since;
  }
}
