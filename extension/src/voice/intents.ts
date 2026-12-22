import type { Character, Reaction } from '../core/types.ts';
import { matchCharacter } from './names.ts';
import { tokenize } from './normalize.ts';
import { compilePhrase, compileRequest, findPhrase, findRequests, type Span } from './phrases.ts';
import { type Heard, Transcript } from './transcript.ts';

export type Intent =
  | { kind: 'quote'; characterId: string; context: string }
  | { kind: 'reaction'; reactionId: string; context: string };

export interface IntentOptions {
  characters: Character[];
  reactions: Reaction[];
  requestPhrases: string[];
  /** Pause after the last word before anything fires. */
  delayMs: number;
}

/** What the words mean, before it is clear that the speaker is done. */
type Reading = { kind: 'quote' | 'reaction'; id: string };

interface SpokenPhrase {
  reaction: Reaction;
  words: string[];
  /** "you know nothing" contains a filler and must be compared with every word that was said. */
  literal: boolean;
  /** "win win situation" needs the word twice. Elsewhere Chrome sometimes writes a word twice by itself. */
  twice: boolean;
}

/** A break this long starts a new sentence. Chrome's recogniser writes no full stops, others do. */
const BREATH = 600;
const STOP = /[,.;:!?]$/;
/** Words that may stand around a phrase in its sentence: "well guys, this is fine", "this is fine, right". */
const BEFORE = 3;
const AFTER = 1;
/** Nobody says this many words of a phrase by chance, so the sentence before them may be any length. */
const LONG = 4;

const words = (tokens: Heard[]): string[] => tokens.map((t) => t.word);
const isRepeated = (word: string, i: number, all: string[]): boolean => word === all[i + 1];

function compile(reactions: Reaction[]): SpokenPhrase[] {
  return reactions
    .filter((r) => r.enabled)
    .flatMap((reaction) =>
      reaction.phrases.map((p) => {
        const all = compilePhrase(p);
        return { reaction, words: all, literal: tokenize(p).some((t) => t.filler), twice: all.some(isRepeated) };
      }),
    )
    .filter((p) => p.words.length > 0);
}

/**
 * Listens for requests and phrases. Nothing fires before the speaker has
 * paused, and everything said fires at most once.
 */
export class IntentReader {
  private options: IntentOptions;
  private requests: ReturnType<typeof compileRequest> = [];
  private phrases: SpokenPhrase[] = [];
  private characters: Character[] = [];
  private readonly transcript = new Transcript();
  /** Transcript state that turned out to mean nothing. */
  private dull = '';

  constructor(options: IntentOptions) {
    this.options = options;
    this.update({});
  }

  update(options: Partial<IntentOptions>): void {
    this.options = { ...this.options, ...options };
    this.requests = this.options.requestPhrases.flatMap(compileRequest);
    this.phrases = compile(this.options.reactions);
    this.characters = this.options.characters.filter((one) => one.enabled && one.quotes.length > 0);
    this.dull = '';
  }

  /** `text` is the whole current interim result, or one final result. */
  hear(text: string, final: boolean, ts: number): void {
    this.transcript.hear(text, final, ts);
  }

  tick(ts: number): Intent | null {
    const { delayMs } = this.options;
    if (ts - this.transcript.spokenAt < delayMs) return null;
    const pending = this.transcript.pending(ts, delayMs);
    const state = `${this.transcript.version} ${pending}`;
    if (state === this.dull) return null;

    const reading = this.read(this.transcript.words(ts, true));
    if (!reading) {
      this.dull = state;
      return null;
    }
    // The open interim changes the meaning: wait until it is final or settled.
    if (pending && !sameReading(reading, this.read(this.transcript.words(ts, false)))) return null;
    return this.fire(reading, !pending, ts);
  }

  private fire(reading: Reading, withInterim: boolean, ts: number): Intent {
    const context = this.transcript.context(ts);
    this.transcript.use(withInterim);
    return reading.kind === 'quote' ? { kind: 'quote', characterId: reading.id, context } : { kind: 'reaction', reactionId: reading.id, context };
  }

  private read(tokens: Heard[]): Reading | null {
    if (tokens.length === 0) return null;
    return this.readRequest(tokens) ?? this.readPhrase(tokens);
  }

  private readRequest(tokens: Heard[]): Reading | null {
    const said = words(tokens.filter((t) => !t.filler));
    for (const hit of findRequests(said, this.requests).reverse()) {
      const match = matchCharacter(hit.slot, this.characters, plainlyAsked(said, hit));
      if (match) return { kind: 'quote', id: match.character.id };
    }
    return null;
  }

  private readPhrase(tokens: Heard[]): Reading | null {
    let best: { id: string; start: number; end: number } | null = null;
    for (const phrase of this.phrases) {
      const span = locate(tokens, phrase);
      if (span && standsAlone(tokens, span, phrase.words.length >= LONG) && (!best || span.end > best.end || (span.end === best.end && span.start < best.start))) best = { id: phrase.reaction.id, ...span };
    }
    return best && { kind: 'reaction', id: best.id };
  }
}

/** "What would Harvey say?" or "What do they say in Wall Street?" and then nothing more, in exactly these words. */
function plainlyAsked(said: string[], { start, end }: Span): boolean {
  const request = said.slice(start, end);
  return end === said.length && request[0] === 'what' && request.includes('say') && (request.includes('would') || request.includes('they'));
}

/** Position of the phrase in `tokens`, fillers included. */
function locate(tokens: Heard[], phrase: SpokenPhrase): { start: number; end: number } | null {
  const plain = phrase.literal ? tokens : tokens.filter((t) => !t.filler);
  const said = phrase.twice ? plain : plain.filter((t, i) => t.word !== plain[i + 1]?.word);
  const span = findPhrase(words(said), phrase.words);
  return span && { start: tokens.indexOf(said[span.start]!), end: tokens.indexOf(said[span.end - 1]!) + 1 };
}

/**
 * Whether the phrase is what the speaker wanted to say, not words inside a longer sentence: "this is
 * fine" and a pause, but not "for the budget this is fine as long as we stay below ten percent".
 */
function standsAlone(tokens: Heard[], { start, end }: { start: number; end: number }, long: boolean): boolean {
  const count = (part: Heard[]) => part.filter((t) => !t.filler).length;
  if (count(tokens.slice(end)) > AFTER) return false;
  if (long) return true;
  let first = start;
  while (first > 0 && tokens[first]!.ts - tokens[first - 1]!.ts < BREATH && !STOP.test(tokens[first - 1]!.raw)) first -= 1;
  return count(tokens.slice(first, start)) <= BEFORE;
}

function sameReading(a: Reading, b: Reading | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
