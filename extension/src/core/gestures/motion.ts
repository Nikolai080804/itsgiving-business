// Parts adapted from Overreact (MIT, Taradepan R and contributors)
/** What still frames cannot show: speed, rubbing, beating, talking, who was there a moment ago. */
import { dist, dot } from '../geometry.ts';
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
  /** Thumb tip seen from the tips of index and middle finger, in palm lengths. */
  rub: Pt;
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

const AXES: Pt[] = [0, 45, 90, 135].map((deg) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) }));

/** Turns of a moving point along whichever axis it moves most. */
export const turnsOf = (path: Pt[], swing: number): number => Math.max(...AXES.map((axis) => turns(path.map((p) => dot(p, axis)), swing)));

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

  range(): number {
    const v = this.values();
    return v.length ? Math.max(...v) - Math.min(...v) : 0;
  }
}

/** Notices when somebody who was there for a while is gone. */
export class Presence {
  private presentMs = 0;
  private absentMs = 0;
  private last: number | null = null;

  update(visible: boolean, ts: number): boolean {
    const step = this.last === null ? 0 : Math.min(ts - this.last, 500);
    this.last = ts;
    if (visible) {
      // Coming back after a real absence starts a new visit, a flicker does not.
      if (this.absentMs > 1000) this.presentMs = 0;
      this.absentMs = 0;
      this.presentMs += step;
      return false;
    }
    this.absentMs += step;
    return this.presentMs >= 3000;
  }
}

/** How long a condition has been true without a break. */
export class Dwell {
  private readonly since = new Map<string, number>();

  ms(key: string, on: boolean, ts: number): number {
    if (!on) {
      this.since.delete(key);
      return 0;
    }
    if (!this.since.has(key)) this.since.set(key, ts);
    return ts - this.since.get(key)!;
  }
}
