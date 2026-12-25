/**
 * Signs the user has shown once, in their own way. What is kept are the numbers of features.ts, on this computer only.
 * A picture counts as a taught sign when the nets make nearly the same of it, and clearly less of the moments in
 * which the user just sat there.
 */
import type { GestureId } from './catalog.ts';
import type { Learned } from './learned.ts';

export interface TaughtSign {
  gesture: GestureId;
  made: string;
  /** Of features.ts, when it was taught. */
  features: number;
  /** While the sign was held. */
  held: number[][];
  /** Just before, while nothing was shown. */
  rest: number[][];
}

/** How much two pictures have to look alike, 1 is the same. Measured with `days.mjs teach`. */
const ALIKE = 0.9;
/** And how much more than like sitting there. */
const CLEARER = 0.12;

export interface Known {
  gesture: GestureId;
  held: Float32Array[];
  rest: Float32Array[];
}

export class Taught {
  private constructor(private readonly known: readonly Known[], private readonly alike: number) {}

  static from(signs: readonly TaughtSign[], learned: Learned): Taught {
    const looks = (rows: readonly number[][]) => rows.filter((row) => row.length === learned.inputs).map((row) => learned.read(Float32Array.from(row)).look);
    return Taught.of(signs.map(({ gesture, held, rest }) => ({ gesture, held: looks(held), rest: looks(rest) })));
  }

  static of(known: readonly Known[], alike = ALIKE): Taught {
    // Without the moments before it, sitting there would count as the sign.
    return new Taught(known.filter((one) => one.held.length && one.rest.length), alike);
  }

  /** Would the sign be known again? The share of its own pictures that are. Next to none when it was there from the start. */
  static again(sign: TaughtSign, learned: Learned): number {
    const taught = Taught.from([sign], learned);
    return sign.held.filter((row) => taught.match(learned.read(Float32Array.from(row)).look, null)).length / Math.max(sign.held.length, 1);
  }

  /** The taught sign this picture shows, if any. `look` is what the nets make of it, see learned.ts. */
  match(look: Float32Array, wanted: ReadonlySet<string> | null): { gesture: GestureId; alike: number } | null {
    let best: { gesture: GestureId; alike: number } | null = null;
    for (const { gesture, held, rest } of this.known) {
      if (wanted && !wanted.has(gesture)) continue;
      const alike = closest(look, held);
      if (alike >= this.alike && alike - closest(look, rest) >= CLEARER && alike > (best?.alike ?? 0)) best = { gesture, alike };
    }
    return best;
  }
}

/** Every net gives a direction of length 1, so the mean over the nets is 1 for the same picture. */
function closest(look: Float32Array, others: readonly Float32Array[]): number {
  let best = -1;
  const size = look.reduce((sum, v) => sum + v * v, 0) || 1;
  for (const other of others) {
    let same = 0;
    for (let i = 0; i < look.length; i++) same += look[i]! * other[i]!;
    best = Math.max(best, same / size);
  }
  return best;
}
