import { type Token, tokenize } from './normalize.ts';

export interface Heard extends Token {
  /** When this word was first heard. */
  ts: number;
}

/** Older words no longer start or complete anything. */
const REMEMBER = 12_000;
const CONTEXT = 20_000;
/** An interim that stays the same this much longer than the usual pause counts as final. */
const SETTLE = 1200;

const words = (tokens: Token[]): string[] => tokens.map((t) => t.word);
const same = (a: Token[], b: Token[]): boolean => words(a).join(' ') === words(b).join(' ');

/** Words the recogniser already had keep their time, so a long interim still ages. */
function stamp(tokens: Token[], before: Heard[], ts: number): Heard[] {
  let known = true;
  return tokens.map((t, i) => {
    known &&= before[i]?.word === t.word;
    return { ...t, ts: known ? before[i]!.ts : ts };
  });
}

function resembles(a: string[], b: string[]): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.filter((w) => long.includes(w)).length * 2 >= short.length;
}

/** The recogniser may have changed the number of words, so look for the last used word nearby. */
function cutAfter(used: string[], now: string[]): number {
  const cut = [0, -1, 1, -2, 2].map((d) => used.length + d).find((n) => n > 0 && now[n - 1] === used.at(-1));
  return cut ?? Math.min(used.length, now.length);
}

/**
 * What was said lately: finished words plus the interim result that the
 * recogniser may still change. Words that led to something are used up.
 */
export class Transcript {
  private finals: Heard[] = [];
  private log: Heard[] = [];
  private interim: { all: Heard[]; fresh: Heard[]; changedAt: number } | null = null;
  /** Start of the running utterance that was used before its final came. */
  private used: string[] = [];
  private lastSpeech = -Infinity;
  /** Goes up whenever the words change. */
  version = 0;

  hear(text: string, final: boolean, ts: number): void {
    const tokens = stamp(tokenize(text), this.interim?.all ?? [], ts);
    if (final) this.close(tokens, ts);
    else if (tokens.length === 0) this.interim = null;
    else if (!this.interim || !same(tokens, this.interim.all)) this.revise(tokens, ts);
    else return;
    this.version += 1;
  }

  private revise(all: Heard[], ts: number): void {
    const now = words(all);
    const continues = now.length >= this.used.length * 0.6 && resembles(now, this.used);
    if (!continues) this.used = [];
    this.interim = { all, fresh: this.used.length > 0 ? all.slice(cutAfter(this.used, now)) : all, changedAt: ts };
    this.lastSpeech = ts;
  }

  private close(tokens: Heard[], ts: number): void {
    const now = words(tokens);
    let fresh = tokens;
    if (this.used.length > 0 && resembles(now, this.used.slice(0, now.length + 1))) {
      const partial = now.length < this.used.length * 0.6;
      fresh = partial ? [] : tokens.slice(cutAfter(this.used, now));
      this.used = partial ? this.used.slice(now.length) : [];
    } else {
      this.used = [];
    }
    if (tokens.length > 0) this.lastSpeech = this.interim && same(tokens, this.interim.all) ? this.interim.changedAt : ts;
    this.interim = null;
    this.finals.push(...fresh);
    this.log = [...this.log, ...tokens].filter((t) => ts - t.ts <= CONTEXT);
  }

  /** When the last new word was heard. */
  get spokenAt(): number {
    return this.lastSpeech;
  }

  /** True while an interim result may still change. */
  pending(ts: number, delayMs: number): boolean {
    return this.interim !== null && this.interim.fresh.length > 0 && ts - this.interim.changedAt < delayMs + SETTLE;
  }

  /** Unused words of the last 12 seconds. */
  words(ts: number, withInterim: boolean): Heard[] {
    this.finals = this.finals.filter((t) => ts - t.ts <= REMEMBER);
    const open = withInterim ? (this.interim?.fresh ?? []) : [];
    return [...this.finals, ...open.filter((t) => ts - t.ts <= REMEMBER)];
  }

  use(withInterim: boolean): void {
    this.finals = [];
    if (withInterim && this.interim) {
      this.used = words(this.interim.all);
      this.interim.fresh = [];
    }
  }

  /** Original wording of the last 20 seconds. */
  context(ts: number): string {
    return [...this.log, ...(this.interim?.all ?? [])]
      .filter((t) => ts - t.ts <= CONTEXT)
      .map((t) => t.raw)
      .filter(Boolean)
      .join(' ');
  }
}
