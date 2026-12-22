/** Measures how close two words are, in letters and in sound. */

type Cost = (a: string, b: string) => number;

/** Edit distance where swapping two neighbours counts once (optimal string alignment). */
function distance(a: string, b: string, replace: Cost, add: (c: string) => number): number {
  let before: number[] = [];
  let last = [0];
  for (let j = 1; j <= b.length; j++) last[j] = last[j - 1]! + add(b[j - 1]!);
  for (let i = 1; i <= a.length; i++) {
    const row = [last[0]! + add(a[i - 1]!)];
    for (let j = 1; j <= b.length; j++) {
      const [x, y] = [a[i - 1]!, b[j - 1]!];
      let d = Math.min(last[j]! + add(x), row[j - 1]! + add(y), last[j - 1]! + (x === y ? 0 : replace(x, y)));
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) d = Math.min(d, before[j - 2]! + 1);
      row[j] = d;
    }
    before = last;
    last = row;
  }
  return last[b.length]!;
}

export function editDistance(a: string, b: string): number {
  return distance(a, b, () => 1, () => 1);
}

const RULES: [RegExp, string][] = [
  [/tsch|tch/g, 'C'],
  [/sch|sh/g, 'S'],
  [/ch/g, 'C'],
  [/ph/g, 'f'],
  [/gh/g, 'g'],
  [/th|dt/g, 't'],
  [/tz|ts|z+/g, 'Z'],
  [/gu(?=[aeiy])/g, 'g'],
  [/c(?=[eiy])/g, 's'],
  [/ck|[cq]/g, 'k'],
  [/x/g, 'ks'],
  [/v/g, 'f'],
  [/(?<=[aeiou])h(?![aeiou])/g, ''],
  [/(?<=[^aeiou]{1,9})e$/, ''],
  [/au|ou|ow/g, 'W'],
  [/oa|oo|oe|o/g, 'O'],
  [/a[iy]|e[eaiy]|i[ey]|[eiy]/g, 'E'],
  [/u/g, 'U'],
  [/a+/g, 'A'],
  [/(.)\1+/g, '$1'],
];

/** Names and word windows repeat all the time while somebody speaks. */
const keys = new Map<string, string>();
const MAX_KEYS = 2000;

/**
 * How a German, Italian or French name sounds to an English recogniser.
 * Consonants keep their place, vowels fall into five groups.
 */
export function soundKey(word: string): string {
  const known = keys.get(word);
  if (known !== undefined) return known;
  if (keys.size >= MAX_KEYS) keys.clear();
  const key = RULES.reduce((w, [find, put]) => w.replace(find, put), word.replaceAll(' ', ''));
  keys.set(word, key);
  return key;
}

const ALIKE = ['WAOEU', 'td', 'pb', 'kgC', 'fw', 'sZCSj', 'mn', 'gj'];
const VOWEL = /[WAOEU]/;

function soundDistance(a: string, b: string): number {
  return distance(
    a,
    b,
    (x, y) => (ALIKE.some((group) => group.includes(x) && group.includes(y)) ? 0.5 : 1),
    (c) => (VOWEL.test(c) ? 0.5 : 1),
  );
}

export interface Closeness {
  /** Edits in letters. */
  letters: number;
  /** Weighted edits in sound. 0 = sounds the same. */
  sound: number;
  /** 0..1, mostly sound. */
  score: number;
}

export function closeness(heard: string, name: string): Closeness {
  const [a, b] = [heard.replaceAll(' ', ''), name.replaceAll(' ', '')];
  const [ka, kb] = [soundKey(a), soundKey(b)];
  const letters = editDistance(a, b);
  const sound = soundDistance(ka, kb);
  const share = (d: number, x: string, y: string) => 1 - d / Math.max(x.length, y.length, 1);
  return { letters, sound, score: 0.3 * share(letters, a, b) + 0.7 * share(sound, ka, kb) };
}
