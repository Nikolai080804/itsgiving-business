import type { Person } from '../core/types.ts';
import { normalize, spellings } from './normalize.ts';
import { closeness, soundKey } from './similar.ts';

export interface PersonMatch {
  person: Person;
  /** 1 = the exact name, below that how close the recogniser came. */
  score: number;
}

interface Hit extends PersonMatch {
  start: number;
  length: number;
}

/** Two people closer than this are a tie, and ties go to nobody. */
const TIE = 0.05;
const MAX_WINDOW = 3;

const spelled = new WeakMap<Person, { safe: string[]; all: string[] }>();

function names(person: Person, risky: boolean): string[] {
  let known = spelled.get(person);
  if (!known) {
    const safe = [person.name, ...person.aliases].flatMap(spellings);
    known = { safe: [...new Set(safe)], all: [...new Set([...safe, ...person.riskyAliases.flatMap(spellings)])] };
    spelled.set(person, known);
  }
  return risky ? known.all : known.safe;
}

function windowAt(words: string[], start: number, length: number): string[] | null {
  return start + length <= words.length ? words.slice(start, start + length) : null;
}

function exactHits(words: string[], person: Person, risky: boolean): Hit[] {
  return names(person, risky).flatMap((name) => {
    const length = name.split(' ').length;
    return words.flatMap((_, start) => (windowAt(words, start, length)?.join(' ') === name ? [{ person, score: 1, start, length }] : []));
  });
}

/**
 * Surname without a first name to back it up. Short names have too many
 * neighbours (Merz, merch, March), so they must sound exactly right.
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

/** First name and surname support each other, so the surname may be further off: "Christian Linda". */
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

function similarHits(words: string[], person: Person): Hit[] {
  return names(person, false).flatMap((name) => {
    const parts = name.split(' ');
    const longest = Math.max(MAX_WINDOW, parts.length + 1);
    return words.flatMap((_, start) =>
      Array.from({ length: longest }, (_, i) => i + 1).flatMap((length) => {
        const heard = windowAt(words, start, length);
        const score = heard ? Math.min(0.99, closest(heard, parts)) : 0;
        return score > 0 ? [{ person, score, start, length }] : [];
      }),
    );
  });
}

const overlaps = (a: Hit, b: Hit) => a.start < b.start + b.length && b.start < a.start + a.length;

/** "Bernd Schmitz" also contains the "Schmitz" of somebody else. The longer name counts. */
function winner(hits: Hit[]): Hit | null {
  const left = hits.filter((h) => !hits.some((o) => o.person !== h.person && o.length > h.length && o.score >= h.score && overlaps(o, h)));
  const best = left.reduce<Hit | null>((a, b) => (!a || b.score > a.score ? b : a), null);
  if (!best) return null;
  return left.some((h) => h.person !== best.person && best.score - h.score < TIE) ? null : best;
}

/**
 * Finds the person somebody named.
 *
 * @param inRequest true when `words` come from a request such as "what would X
 * say". Only then risky aliases and names that merely sound right count.
 */
export function matchPerson(words: string, people: Person[], inRequest: boolean): PersonMatch | null {
  const said = normalize(words).split(' ').filter(Boolean);
  const active = people.filter((p) => p.enabled);
  const exact = active.flatMap((p) => exactHits(said, p, inRequest));
  const hits = exact.length > 0 || !inRequest ? exact : active.flatMap((p) => similarHits(said, p));
  const hit = winner(hits);
  return hit && { person: hit.person, score: hit.score };
}
