/** Turns speech recogniser output and written phrases into the same plain words. */

export interface Token {
  word: string;
  /** Original wording. Empty for the second half of a split word, so joining raws restores the text. */
  raw: string;
  filler: boolean;
}

const LETTERS: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd' };

/** Lower case without accents, ä becomes a. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ßæœøłđ]/g, (c) => LETTERS[c]!)
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** All plain spellings of a name: özdemir, ozdemir and oezdemir are the same person. */
export function spellings(name: string): string[] {
  const long = name.toLowerCase().normalize('NFC').replace(/[äöü]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[c]!);
  const plain = [name, long, long.replace(/(?<![aeq])([aou])e/g, '$1')].map((s) => normalize(s));
  return [...new Set(plain)].filter(Boolean);
}

const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const NUMBERS = new Map<string, number>([
  ...UNITS.map((w, i) => [w, i] as const),
  ...TENS.map((w, i) => [w, (i + 2) * 10] as const),
]);
const SCALES = new Map([['hundred', 100], ['thousand', 1000]]);

/**
 * Forms whose apostrophe the recogniser may drop. "were" and "well" stay: they are words of their own.
 * The last ones sound the same as what Chrome writes for them: "I'm a head out", "raised around".
 */
const CONTRACTIONS: Record<string, string> = {
  its: 'it is', thats: 'that is', whats: 'what is', theres: 'there is', heres: 'here is', hows: 'how is', whos: 'who is',
  hes: 'he is', shes: 'she is', wheres: 'where is', lets: 'lets', im: 'i am', ive: 'i have', youre: 'you are', youve: 'you have',
  theyre: 'they are', weve: 'we have', couldve: 'could have', wouldve: 'would have', shouldve: 'should have',
  whatd: 'what would', howd: 'how would', dont: 'do not', doesnt: 'does not', didnt: 'did not', isnt: 'is not', cant: 'can not',
  cannot: 'can not', wont: 'will not', wouldnt: 'would not', couldnt: 'could not', shouldnt: 'should not', havent: 'have not',
  imma: 'i am a', around: 'a round',
};
const ENDINGS: [RegExp, string][] = [
  [/n't$/, ' not'],
  [/'re$/, ' are'],
  [/'ve$/, ' have'],
  [/'ll$/, ' will'],
  [/'d$/, ' would'],
  [/'s$/, ''],
];

const FILLERS = new Set('uh uhm uhh um umm er erm eh ah ahm oh ohm hm hmm mm mmm mhm'.split(' '));
const FILLER_PAIRS = new Set(['you know', 'i mean']);

function expand(word: string): string {
  const bare = word.replaceAll("'", '');
  if (Object.hasOwn(CONTRACTIONS, bare)) return CONTRACTIONS[bare]!;
  for (const [ending, full] of ENDINGS) if (ending.test(word)) return word.replace(ending, full).replaceAll("'", '');
  return bare;
}

function splitRaw(raw: string): string[] {
  return fold(raw)
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/(?<=\d),(?=\d{3})/g, '')
    .replace(/\be-(?=mails?\b)/g, 'e')
    .replaceAll('&', ' and ')
    .replaceAll('%', ' percent ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/[^\p{L}\p{N}'.]+/gu, ' ')
    .split(' ')
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean)
    .flatMap((w) => expand(w).split(' '));
}

function numberAt(tokens: Token[], i: number): { value: number; length: number } | null {
  const value = (k: number) => {
    const w = tokens[k]?.word;
    return w === undefined ? undefined : (NUMBERS.get(w) ?? (/^\d{1,3}$/.test(w) ? Number(w) : undefined));
  };
  /** Reads "twenty", "twenty five" or "7". */
  const small = (k: number): { value: number; length: number } | null => {
    const first = value(k);
    if (first === undefined) return null;
    const next = TENS.includes(tokens[k]!.word) ? NUMBERS.get(tokens[k + 1]?.word ?? '') : undefined;
    return next !== undefined && next > 0 && next < 10 ? { value: first + next, length: 2 } : { value: first, length: 1 };
  };
  const head = small(i);
  if (!head) return null;
  let { value: total, length } = head;
  const scale = SCALES.get(tokens[i + length]?.word ?? '');
  if (scale) {
    total *= scale;
    length += 1;
    const and = tokens[i + length]?.word === 'and' ? 1 : 0;
    const rest = small(i + length + and);
    if (rest && rest.value < scale) {
      total += rest.value;
      length += and + rest.length;
    }
  }
  return { value: total, length };
}

function mergeNumbers(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const n = numberAt(tokens, i);
    const part = tokens.slice(i, i + (n?.length ?? 1));
    out.push(n ? { word: String(n.value), raw: part.map((t) => t.raw).filter(Boolean).join(' '), filler: false } : part[0]!);
    i += part.length;
  }
  return out;
}

function markFillers(tokens: Token[]): Token[] {
  tokens.forEach((t, i) => {
    if (FILLERS.has(t.word)) t.filler = true;
    const next = tokens[i + 1];
    if (next && FILLER_PAIRS.has(`${t.word} ${next.word}`)) t.filler = next.filler = true;
  });
  return tokens;
}

export function tokenize(text: string): Token[] {
  const tokens = text
    .split(/\s+/)
    .flatMap((raw) => splitRaw(raw).map((word, i) => ({ word, raw: i === 0 ? raw : '', filler: false })));
  return markFillers(mergeNumbers(tokens));
}

/** Plain words without fillers, separated by single spaces. */
export function normalize(text: string): string {
  return tokenize(text)
    .filter((t) => !t.filler)
    .map((t) => t.word)
    .join(' ');
}

const KEEPS_S = new Set(['news', 'lens', 'series', 'always', 'sales', 'perhaps', 'this']);

/** Crude English stem, only good for comparing two words with each other. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 3 && w.endsWith('s') && !/(?:s|u|si)s$/.test(w) && !KEEPS_S.has(w)) w = w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.slice(0, -1);
  const cut = w.replace(/(?:ing|(?<!e)ed)$/, '');
  if (cut !== w && cut.length >= 3 && /[aeiouy]/.test(cut)) w = cut.replace(/([^aeiouls])\1$/, '$1');
  if (w.length > 3) w = w.replace(/e$/, '');
  return w.replace(/y$/, 'i');
}
