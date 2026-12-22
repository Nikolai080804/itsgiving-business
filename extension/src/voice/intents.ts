import type { Person, Reaction } from '../core/types.ts';
import { toHeadline } from './headline.ts';
import { matchPerson } from './names.ts';
import { tokenize } from './normalize.ts';
import { compilePhrase, compileRequest, findPhrase, findRequests } from './phrases.ts';
import { type Heard, Transcript } from './transcript.ts';

export type Intent =
  | { kind: 'quote'; personId: string; context: string }
  | { kind: 'reaction'; reactionId: string; context: string }
  | { kind: 'headline'; text: string };

export interface IntentOptions {
  people: Person[];
  reactions: Reaction[];
  requestPhrases: string[];
  /** Pause after the last word before anything fires. */
  delayMs: number;
}

/** What the words mean, before it is clear that the speaker is done. */
type Reading = { kind: 'quote'; id: string } | { kind: 'reaction'; id: string } | { kind: 'headline'; text: string } | { kind: 'announcement' };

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

/** How long after "breaking news" the headline may start. */
const HEADLINE_WAIT = 6000;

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

const announces = (r: Reaction): boolean => r.kind === 'effect' && r.effect === 'breaking-news';

/**
 * Listens for requests and phrases. Nothing fires before the speaker has
 * paused, and everything said fires at most once.
 */
export class IntentReader {
  private options: IntentOptions;
  private requests: ReturnType<typeof compileRequest> = [];
  private phrases: SpokenPhrase[] = [];
  private people: Person[] = [];
  private readonly transcript = new Transcript();
  /** Until when a headline may start, null when nobody announced one. */
  private headlineUntil: number | null = null;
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
    this.people = this.options.people.filter((p) => p.enabled && p.quotes.length > 0);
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

  private fire(reading: Reading, withInterim: boolean, ts: number): Intent | null {
    const context = this.transcript.context(ts);
    this.headlineUntil = reading.kind === 'announcement' ? this.transcript.spokenAt + HEADLINE_WAIT : null;
    this.transcript.use(withInterim);
    switch (reading.kind) {
      case 'quote':
        return { kind: 'quote', personId: reading.id, context };
      case 'reaction':
        return { kind: 'reaction', reactionId: reading.id, context };
      case 'headline':
        return { kind: 'headline', text: reading.text };
      case 'announcement':
        return null;
    }
  }

  private read(tokens: Heard[]): Reading | null {
    if (tokens.length === 0) return null;
    return this.readRequest(tokens) ?? this.readHeadline(tokens) ?? this.readPhrase(tokens);
  }

  private readRequest(tokens: Heard[]): Reading | null {
    const hits = findRequests(words(tokens.filter((t) => !t.filler)), this.requests);
    for (const hit of hits.reverse()) {
      const match = matchPerson(hit.slot, this.people, true);
      if (match) return { kind: 'quote', id: match.person.id };
    }
    return null;
  }

  /** Everything after "breaking news", or the next sentence once it was announced. */
  private readHeadline(tokens: Heard[]): Reading | null {
    const ends = this.phrases.filter((p) => announces(p.reaction)).flatMap((p) => locate(tokens, p)?.end ?? []);
    const expected = this.headlineUntil !== null && tokens[0]!.ts <= this.headlineUntil;
    if (ends.length === 0 && !expected) return null;
    const text = toHeadline(rawText(tokens.slice(Math.max(0, ...ends))));
    if (text) return { kind: 'headline', text };
    return ends.length > 0 ? { kind: 'announcement' } : null;
  }

  private readPhrase(tokens: Heard[]): Reading | null {
    let best: { id: string; start: number; end: number } | null = null;
    for (const phrase of this.phrases) {
      const span = locate(tokens, phrase);
      if (span && standsAlone(tokens, span) && (!best || span.end > best.end || (span.end === best.end && span.start < best.start))) best = { id: phrase.reaction.id, ...span };
    }
    return best && { kind: 'reaction', id: best.id };
  }
}

const rawText = (tokens: Heard[]): string => tokens.map((t) => t.raw).filter(Boolean).join(' ');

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
function standsAlone(tokens: Heard[], { start, end }: { start: number; end: number }): boolean {
  const count = (part: Heard[]) => part.filter((t) => !t.filler).length;
  let first = start;
  while (first > 0 && tokens[first]!.ts - tokens[first - 1]!.ts < BREATH && !STOP.test(tokens[first - 1]!.raw)) first -= 1;
  return count(tokens.slice(first, start)) <= BEFORE && count(tokens.slice(end)) <= AFTER;
}

function sameReading(a: Reading, b: Reading | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
