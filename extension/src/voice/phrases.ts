import { stem, tokenize } from './normalize.ts';
import { editDistance, soundKey } from './similar.ts';

/** Word positions, `end` exclusive. */
export interface Span {
  start: number;
  end: number;
}

export interface RequestHit extends Span {
  /** The words where the name should be. */
  slot: string;
}

interface RequestPattern {
  before: string[];
  after: string[];
  /** Accept only the literal words, no look-alikes. */
  strict: boolean;
}

const words = (text: string): string[] => tokenize(text).map((t) => t.word);

/** What recognisers write, or speakers say, in place of the words of a request. */
const STAND_INS: Record<string, string[]> = {
  what: ['watt', 'wat', 'wot'],
  would: ['wood', 'will', 'does', 'do', 'could', 'might', 'should', 'world'],
  say: ['says', 'said', 'saying', 'stay'],
  said: ['say', 'says', 'set', 'sad'],
  words: ['word', 'worlds', 'world', 'wards'],
  once: ['ones', '1', 'wants'],
  put: ['puts', 'putting'],
  it: ['this', 'that'],
};
const DROPPABLE = new Set(['the', 'a', 'an', 'of', 'it', 'to']);
const MAX_SLOT = 6;
/** Without words after the name, the name has to come soon. */
const OPEN_SLOT = 5;
/** Extra words tolerated between two words of a request: "what the hell would". */
const GAP = 2;

/**
 * "what would x say" also stands for "what x would say", as in "I wonder what
 * Yoda would say". That order appears in ordinary sentences, so it is strict.
 */
function swapped(p: RequestPattern): RequestPattern[] {
  return p.before.length > 1 && p.before.at(-1) === 'would' ? [{ before: p.before.slice(0, -1), after: ['would', ...p.after], strict: true }] : [];
}

/** Phrases without the placeholder x, or with nothing but it, give no pattern. */
export function compileRequest(phrase: string): RequestPattern[] {
  const all = words(phrase);
  const x = all.indexOf('x');
  if (x < 1) return [];
  const pattern = { before: all.slice(0, x), after: all.slice(x + 1), strict: false };
  return [pattern, ...swapped(pattern)];
}

function fits(heard: string | undefined, wanted: string, strict: boolean): boolean {
  if (heard === undefined) return false;
  return heard === wanted || (!strict && (STAND_INS[wanted]?.includes(heard) ?? false));
}

interface Progress {
  end: number;
  /** Small words that may still be missing. */
  drops: number;
}

/** Follows `wanted` from exactly `start`. */
function follow(said: string[], start: number, wanted: string[], strict: boolean, drops: number): Progress | null {
  let at = start;
  for (const [i, w] of wanted.entries()) {
    const gap = strict || i === 0 ? 0 : GAP;
    const found = Array.from({ length: gap + 1 }, (_, k) => at + k).find((k) => fits(said[k], w, strict));
    if (found !== undefined) at = found + 1;
    else if (drops > 0 && DROPPABLE.has(w)) drops -= 1;
    else return null;
  }
  return { end: at, drops };
}

function requestAt(said: string[], start: number, p: RequestPattern): RequestHit | null {
  const head = follow(said, start, p.before, p.strict, 1);
  if (!head) return null;
  if (p.after.length === 0) {
    const end = Math.min(said.length, head.end + OPEN_SLOT);
    return end > head.end ? { start, end, slot: said.slice(head.end, end).join(' ') } : null;
  }
  for (let size = 1; size <= MAX_SLOT; size++) {
    const tail = follow(said, head.end + size, p.after, p.strict, head.drops);
    if (tail) return { start, end: tail.end, slot: said.slice(head.end, head.end + size).join(' ') };
  }
  return null;
}

/** All requests, in the order they were spoken. */
export function findRequests(said: string[], patterns: RequestPattern[]): RequestHit[] {
  return said.flatMap((_, start) => patterns.flatMap((p) => requestAt(said, start, p) ?? []));
}

export const compilePhrase = words;

const SMALL = new Set('a an the this that it is are was be to of in on at for and so my our your we i you have'.split(' '));

/** Too short for the comparison below, but they sound the same: "by high, sell low". */
const SAME_SOUND = new Map([['by', 'buy'], ['bye', 'buy'], ['hi', 'high'], ['lo', 'low'], ['cell', 'sell']]);

function misheard(heard: string, wanted: string): boolean {
  if (SAME_SOUND.get(heard) === wanted) return true;
  if (Math.min(heard.length, wanted.length) < 5 || heard[0] !== wanted[0]) return false;
  return soundKey(heard) === soundKey(wanted) || editDistance(heard, wanted) <= 1;
}

/**
 * Up to four words only one misheard word is forgiven: a lost "this" would turn
 * "this is fine" into something people say all day. Longer phrases may also
 * have a small word lost or swapped, or one word too many.
 */
function readPhrase(said: string[], at: number, wanted: string[], next: number, slips: number): number | null {
  if (next === wanted.length) return at;
  const [heard, want] = [said[at], wanted[next]!];
  // "surprise pikachu". A single word must be right: "pivoting" is not a call for the pivot meme.
  if (heard === want || (heard !== undefined && wanted.length > 1 && want.length >= 4 && stem(heard) === stem(want))) {
    const end = readPhrase(said, at + 1, wanted, next + 1, slips);
    if (end !== null) return end;
  }
  if (slips === 0) return null;
  const loose = wanted.length >= 5;
  if (heard !== undefined && (misheard(heard, want) || (loose && SMALL.has(heard) && SMALL.has(want)))) {
    const end = readPhrase(said, at + 1, wanted, next + 1, slips - 1);
    if (end !== null) return end;
  }
  if (!loose) return null;
  const skipped = heard !== undefined && next > 0 ? readPhrase(said, at + 1, wanted, next, slips - 1) : null;
  return skipped ?? (SMALL.has(want) ? readPhrase(said, at, wanted, next + 1, slips - 1) : null);
}

/** The last place where the phrase was said. */
export function findPhrase(said: string[], phrase: string[]): Span | null {
  if (phrase.length === 0) return null;
  const slips = phrase.length < 3 ? 0 : phrase.length < 7 ? 1 : 2;
  for (let start = said.length - 1; start >= 0; start--) {
    const end = readPhrase(said, start, phrase, 0, slips);
    if (end !== null) return { start, end };
  }
  return null;
}
