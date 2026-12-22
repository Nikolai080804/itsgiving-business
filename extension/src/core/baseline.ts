/** The user's resting face. Maths and limits as in its_giving_v2.py (Baseline, Collector). */
import type { StoredBaseline } from '../shared/settings.ts';
import { sub } from './geometry.ts';
import type { RawFace } from './types.ts';

const SIGMA_FLOOR = 0.015;
const SIGMA_CEIL = 0.08;
const MIN_SAMPLES = 30;
const GENERIC_SIGMA = 0.035;
const UNKNOWN_MEAN = 0.02;

const pair = (name: string, value: number) => ({ [`${name}Left`]: value, [`${name}Right`]: value });
const GENERIC_MEAN: Record<string, number> = {
  jawOpen: 0.08,
  ...pair('eyeSquint', 0.1),
  ...pair('eyeBlink', 0.1),
  ...pair('noseSneer', 0.03),
  ...pair('browDown', 0.06),
  ...pair('mouthFrown', 0.05),
  ...pair('mouthUpperUp', 0.05),
};

/** Nose between eyes (0) and chin (1) for a face held upright. Grows when the head bends down. */
export const GENERIC_NOD = 0.33;

/** How far the nose sits off the middle between the cheeks. Measured along the cheeks, so a tilted head is not a turned one. */
export function turnOf(face: RawFace): number {
  const [nose, left, right] = [face.pts[1]!, face.pts[234]!, face.pts[454]!];
  const cheeks = sub(right, left);
  const along = sub(nose, left);
  return (along.x * cheeks.x + along.y * cheeks.y) / (cheeks.x * cheeks.x + cheeks.y * cheeks.y || 1e-9) - 0.5;
}

/** Where the nose sits between eyes and chin, along the face. */
export function nodOf(face: RawFace): number {
  const [a, b, nose, chin] = [face.pts[33]!, face.pts[263]!, face.pts[1]!, face.pts[152]!];
  const eyes = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const down = sub(chin, eyes);
  const along = sub(nose, eyes);
  return (along.x * down.x + along.y * down.y) / (down.x * down.x + down.y * down.y || 1e-9);
}

export class Baseline {
  private constructor(
    private readonly mean: Record<string, number>,
    private readonly sigma: Record<string, number>,
    readonly generic: boolean,
  ) {}

  static from(stored: StoredBaseline | null): Baseline {
    const usable = stored?.version === 1 && stored.mean && Object.keys(stored.mean).length > 0;
    return usable ? new Baseline(stored.mean, stored.sigma ?? {}, false) : new Baseline({}, {}, true);
  }

  /** How far above the resting face a channel is, in standard deviations. */
  z(name: string, value: number): number {
    const own = this.mean[name];
    if (own === undefined) return (value - (GENERIC_MEAN[name] ?? UNKNOWN_MEAN)) / GENERIC_SIGMA;
    return (value - own) / (this.sigma[name] ?? SIGMA_CEIL);
  }

  get neutralTurn(): number {
    return this.mean.turn_signed ?? 0;
  }

  get neutralNod(): number {
    return this.mean.nod ?? GENERIC_NOD;
  }
}

const round = (v: number) => Math.round(v * 1e5) / 1e5;
const limit = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

export class BaselineCollector {
  private n = 0;
  private readonly sum: Record<string, number> = {};
  private readonly squares: Record<string, number> = {};

  add(face: RawFace): void {
    this.n++;
    const channels: [string, number][] = [...Object.entries(face.shapes), ['turn_signed', turnOf(face)], ['nod', nodOf(face)]];
    for (const [name, v] of channels) {
      this.sum[name] = (this.sum[name] ?? 0) + v;
      this.squares[name] = (this.squares[name] ?? 0) + v * v;
    }
  }

  /** Null when the face was seen too rarely to learn from. */
  finish(now: Date): StoredBaseline | null {
    if (this.n < MIN_SAMPLES) return null;
    const { mean, sigma } = this.stats();
    return { version: 1, made: now.toISOString(), samples: this.n, mean, sigma };
  }

  /** The two ways this goes wrong: a face in mid expression, or fidgeting. */
  warnings(): string[] {
    const { mean, sigma } = this.stats();
    const of = (name: string) => mean[name] ?? 0;
    const out: string[] = [];
    if (of('jawOpen') > 0.3) out.push('Your mouth looks open. Try again without talking.');
    if (Math.max(of('noseSneerLeft'), of('noseSneerRight')) > 0.15) out.push('Your nose was scrunched up. Try again with a bored face.');
    if (Math.max(of('browInnerUp'), of('browOuterUpLeft')) > 0.35) out.push('Your eyebrows were up. Relax them and try again.');
    if (Object.values(sigma).filter((v) => v >= SIGMA_CEIL).length > 12) out.push('You moved a lot. Sit still and try again.');
    return out;
  }

  private stats(): { mean: Record<string, number>; sigma: Record<string, number> } {
    const mean: Record<string, number> = {};
    const sigma: Record<string, number> = {};
    for (const [name, total] of Object.entries(this.sum)) {
      const m = total / this.n;
      const spread = Math.sqrt(Math.max(this.squares[name]! / this.n - m * m, 0));
      mean[name] = round(m);
      sigma[name] = name === 'turn_signed' ? round(limit(spread, 0.01, 0.1)) : round(limit(spread, SIGMA_FLOOR, SIGMA_CEIL));
    }
    return { mean, sigma };
  }
}
