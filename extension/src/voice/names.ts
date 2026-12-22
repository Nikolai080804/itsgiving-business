import type { Character } from '../core/types.ts';
import { normalize, spellings } from './normalize.ts';
import { closeness, soundKey } from './similar.ts';

export interface CharacterMatch {
  character: Character;
  /** 1 = the exact name, below that how close the recogniser came. */
  score: number;
}

interface Hit extends CharacterMatch {
  start: number;
  length: number;
}

/** Two characters closer than this are a tie, and ties go to nobody. */
const TIE = 0.05;
const MAX_WINDOW = 3;

/** `safe` names can only mean the character. The others are also colleagues, companies or everyday words. */
const spelled = new WeakMap<Character, { safe: string[]; all: string[] }>();

function names(character: Character, risky: boolean): string[] {
  let known = spelled.get(character);
  if (!known) {
    const all = new Set([character.name, ...character.aliases, ...character.riskyAliases].flatMap(spellings));
    const doubtful = new Set(character.riskyAliases.flatMap(spellings));
    known = { safe: [...all].filter((name) => !doubtful.has(name)), all: [...all] };
    spelled.set(character, known);
  }
  return risky ? known.all : known.safe;
}

function windowAt(words: string[], start: number, length: number): string[] | null {
  return start + length <= words.length ? words.slice(start, start + length) : null;
}

function exactHits(words: string[], character: Character, risky: boolean): Hit[] {
  return names(character, risky).flatMap((name) => {
    const length = name.split(' ').length;
    return words.flatMap((_, start) => (windowAt(words, start, length)?.join(' ') === name ? [{ character, score: 1, start, length }] : []));
  });
}

/**
 * Surname without a first name to back it up. Short names have too many
 * neighbours, so they must sound exactly right.
 */
function surnameAlone(heard: string, name: string): number {
  const c = closeness(heard, name);
  const ok =
    name.length <= 6
      ? c.sound === 0 && c.letters <= 2
      : name.length <= 8
        ? (c.sound <= 0.5 && c.letters <= 2) || (c.sound <= 1 && c.letters <= 1)
        : c.score >= 0.75;
  return ok ? c.score : 0;
}

/** First name and surname support each other, so the surname may be further off: "Gordon Gecker". */
function fullName(heardFirst: string, heardLast: string, first: string, last: string): number {
  const f = closeness(heardFirst, first);
  const l = closeness(heardLast, last);
  const size = soundKey(last).length;
  if (f.score < 0.6 || l.score < 0.6 || l.sound > (size >= 5 ? size * 0.4 : 1)) return 0;
  const score = 0.35 * f.score + 0.65 * l.score;
  return score >= 0.72 ? score : 0;
}

/** The recogniser may split a name into more words than it has, so every split point is tried. */
function closest(heard: string[], name: string[]): number {
  if (name.length === 1) return heard.length <= MAX_WINDOW ? surnameAlone(heard.join(''), name[0]!) : 0;
  const first = name.slice(0, -1).join('');
  const splits = heard.slice(1).map((_, i) => fullName(heard.slice(0, i + 1).join(''), heard.slice(i + 1).join(''), first, name.at(-1)!));
  return Math.max(0, ...splits);
}

function similarHits(words: string[], character: Character): Hit[] {
  return names(character, false).flatMap((name) => {
    const parts = name.split(' ');
    const longest = Math.max(MAX_WINDOW, parts.length + 1);
    return words.flatMap((_, start) =>
      Array.from({ length: longest }, (_, i) => i + 1).flatMap((length) => {
        const heard = windowAt(words, start, length);
        const score = heard ? Math.min(0.99, closest(heard, parts)) : 0;
        return score > 0 ? [{ character, score, start, length }] : [];
      }),
    );
  });
}

const overlaps = (a: Hit, b: Hit) => a.start < b.start + b.length && b.start < a.start + a.length;

/** "Michael Corleone" also contains the "Corleone" of somebody else. The longer name counts. */
function winner(hits: Hit[]): Hit | null {
  const left = hits.filter((h) => !hits.some((o) => o.character !== h.character && o.length > h.length && o.score >= h.score && overlaps(o, h)));
  const best = left.reduce<Hit | null>((a, b) => (!a || b.score > a.score ? b : a), null);
  if (!best) return null;
  return left.some((h) => h.character !== best.character && best.score - h.score < TIE) ? null : best;
}

/**
 * Finds the film character somebody named in a request.
 *
 * @param asked true when somebody plainly asks "what would X say?". Only then risky aliases count: "what
 * did Hannah say about the contract" is about a colleague.
 */
export function matchCharacter(words: string, characters: Character[], asked: boolean): CharacterMatch | null {
  const said = normalize(words).split(' ').filter(Boolean);
  const active = characters.filter((p) => p.enabled);
  const exact = active.flatMap((p) => exactHits(said, p, asked));
  const hit = winner(exact.length > 0 ? exact : active.flatMap((p) => similarHits(said, p)));
  return hit && { character: hit.character, score: hit.score };
}
