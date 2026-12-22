/**
 * Keeps the browser's speech recognition running for the length of a call.
 *
 * API as of December 2026, checked on MDN and in the spec draft:
 * https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
 * https://webaudio.github.io/web-speech-api/
 * available(), install() and processLocally came with Chrome 139, phrases with Chrome 142.
 *
 * Browsers hide installed language packs from a site until that site has called
 * install() itself. Until then available() answers 'downloadable'. The first
 * install() on a site also needs a click on that page.
 */
import type { VoiceStatus } from '../shared/protocol.ts';

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: { readonly transcript: string };
}

interface RecognitionResultEvent {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [index: number]: RecognitionResult };
}

interface SpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  phrases?: SpeechPhrase[];
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { readonly error: string; readonly message: string }) => void) | null;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  start(track: MediaStreamTrack): void;
  /** Finishes the open words, then ends. */
  stop(): void;
  abort(): void;
}

interface LanguageOptions {
  langs: string[];
  processLocally: boolean;
}

export interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
  available?(o: LanguageOptions): Promise<string>;
  install?(o: LanguageOptions): Promise<boolean>;
}

interface SpeechPhrase {
  readonly phrase: string;
  readonly boost: number;
}
type SpeechPhraseConstructor = new (phrase: string, boost?: number) => SpeechPhrase;

export interface RecognizerOptions {
  lang: string;
  engine: 'device' | 'cloud';
  /** What to listen to. Without it Chrome would open the computer's default mic, muted in the call or not. */
  track: MediaStreamTrack;
  /** Names and phrases the engine should expect. */
  hints: string[];
  /** Interim: the whole open text, '' when it was taken back. Final: one finished result. */
  onText(text: string, final: boolean): void;
  onStatus(status: VoiceStatus): void;
  /** For tests. null = the browser has none. */
  recognition?: SpeechRecognitionConstructor | null;
  phrase?: SpeechPhraseConstructor | null;
}

const RETRY_MIN = 300;
const RETRY_MAX = 10_000;
/** Listening this long proves that the engine works. */
const HEALTHY = 30_000;
/** 'no-speech' only comes after some seconds of silence. Sooner it is a fault. */
const QUIET = 3000;
/** Some errors are not followed by an end event. */
const END_GRACE = 1000;
/**
 * Chrome finishes a sentence about 0.7 s after the last word, but only when it hears some room noise.
 * On a microphone that goes completely silent it waits forever, and after some minutes it stops hearing at all.
 */
const UNFINISHED = 1500;
/** Right after Chrome has started, the engine may not know its languages yet. */
const LANGUAGE_TRIES = 5;
const CHECK_TIMEOUT = 15_000;
const INSTALL_TIMEOUT = 180_000;
/** 0 to 10 on a logarithmic scale. MDN warns that high values make the engine hear the phrase everywhere. */
const HINT_BOOST = 3;

const REASONS: Record<string, { device: string; cloud: string }> = {
  'not-allowed': {
    device: 'Allow the microphone for this site, then switch speech on again.',
    cloud: 'Allow the microphone for this site, then switch speech on again.',
  },
  'service-not-allowed': {
    device: 'Switch speech off and on, then click once in the call.',
    cloud: 'In Settings, let speech run on this computer.',
  },
  'audio-capture': {
    device: 'Check that a microphone is connected, then switch speech on again.',
    cloud: 'Check that a microphone is connected, then switch speech on again.',
  },
};

function fromBrowser<T>(...names: string[]): T | null {
  const scope = globalThis as unknown as Record<string, T | undefined>;
  return names.map((n) => scope[n]).find((c) => c !== undefined) ?? null;
}
const browserRecognition = () => fromBrowser<SpeechRecognitionConstructor>('SpeechRecognition', 'webkitSpeechRecognition');

/** Answers with `fallback` when the browser refuses, throws or never answers. */
function ask<T>(work: () => Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    const done = (value: T) => {
      clearTimeout(timer);
      resolve(value);
    };
    try {
      work().then(done, () => done(fallback));
    } catch {
      done(fallback);
    }
  });
}

/** One recogniser from start() to its end event. Remembers which results were already passed on. */
class Session {
  private readonly passedOn = new Set<number>();
  private interim = '';
  startedAt: number | null = null;
  heardSomething = false;
  /** We asked it to finish, so it may start again at once. */
  finishing = false;
  /** Last error the engine reported. */
  error: string | null = null;

  constructor(readonly recognition: SpeechRecognition, private readonly say: (text: string, final: boolean) => void) {}

  take({ results }: RecognitionResultEvent): void {
    this.heardSomething = true;
    const open: string[] = [];
    for (let i = 0; i < results.length; i++) {
      if (this.passedOn.has(i)) continue;
      const result = results[i]!;
      const text = (result[0]?.transcript ?? '').trim();
      if (!result.isFinal) {
        open.push(text);
        continue;
      }
      this.passedOn.add(i);
      this.interim = '';
      if (text) this.say(text, true);
    }
    const interim = open.filter(Boolean).join(' ');
    if (interim !== this.interim) this.say((this.interim = interim), false);
  }

  get unfinished(): boolean {
    return this.interim !== '';
  }

  /** The engine is gone and will not finish the open words any more. */
  flush(): void {
    if (this.interim) this.say(this.interim, true);
    this.interim = '';
  }

  detach(): void {
    const r = this.recognition;
    r.onstart = r.onend = r.onerror = r.onresult = null;
  }
}

export class Recognizer {
  private readonly recognition: SpeechRecognitionConstructor | null;
  private readonly phrase: SpeechPhraseConstructor | null;
  private running = false;
  /** Goes up with every start and stop, so answers to older questions can be told apart. */
  private round = 0;
  private session: Session | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retryIn = RETRY_MIN;
  private hintsRefused = false;
  private unknownLanguage = 0;
  private lastStatus = '';

  constructor(private readonly options: RecognizerOptions) {
    this.recognition = options.recognition === undefined ? browserRecognition() : options.recognition;
    this.phrase = options.phrase === undefined ? fromBrowser<SpeechPhraseConstructor>('SpeechRecognitionPhrase') : options.phrase;
  }

  /** Safe to call again after 'needs-language-pack', 'blocked' or stop(). */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.round += 1;
    this.retryIn = RETRY_MIN;
    this.unknownLanguage = 0;
    this.lastStatus = '';
    void this.open();
  }

  stop(): void {
    this.halt({ state: 'off' });
  }

  private async open(): Promise<void> {
    const Recognition = this.recognition;
    if (!Recognition) return this.halt({ state: 'unsupported' });
    if (this.options.engine === 'device') {
      const round = this.round;
      const pack = await languagePack(this.options.lang, Recognition);
      if (round !== this.round) return;
      if (pack === 'downloadable' || pack === 'downloading') return this.halt({ state: 'needs-language-pack' });
      if (pack !== 'available') return this.halt({ state: 'unsupported' });
    }
    this.listen(Recognition);
  }

  private listen(Recognition: SpeechRecognitionConstructor): void {
    let recognition: SpeechRecognition;
    try {
      recognition = new Recognition();
    } catch {
      return this.halt({ state: 'unsupported' });
    }
    if (this.options.engine === 'device') {
      // Without this property the browser would send the audio to its online service.
      if (!('processLocally' in recognition)) return this.halt({ state: 'unsupported' });
      recognition.processLocally = true;
    }
    recognition.lang = this.options.lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    this.giveHints(recognition);

    const session = new Session(recognition, (text, final) => this.pass(text, final));
    this.session = session;
    const live = () => this.session === session;
    recognition.onstart = () => {
      if (!live()) return;
      session.startedAt = Date.now();
      this.unknownLanguage = 0;
      this.report({ state: 'listening', where: this.options.engine });
    };
    recognition.onresult = (e) => {
      if (!live()) return;
      session.take(e);
      if (!live() || session.finishing || session.error) return;
      clearTimeout(this.timer);
      if (session.unfinished) this.timer = setTimeout(() => this.finish(session), UNFINISHED);
    };
    recognition.onerror = (e) => live() && this.onError(session, e.error);
    recognition.onend = () => live() && this.onEnd(session);
    try {
      recognition.start(this.options.track);
    } catch {
      this.onEnd(session);
    }
  }

  private giveHints(recognition: SpeechRecognition): void {
    const Phrase = this.phrase;
    if (!Phrase || this.hintsRefused || this.options.hints.length === 0 || !('phrases' in recognition)) return;
    try {
      recognition.phrases = this.options.hints.map((h) => new Phrase(h, HINT_BOOST));
    } catch {
      this.hintsRefused = true;
    }
  }

  private finish(session: Session): void {
    session.finishing = true;
    this.timer = setTimeout(() => this.onEnd(session), END_GRACE);
    try {
      session.recognition.stop();
    } catch {
      this.onEnd(session);
    }
  }

  private onError(session: Session, error: string): void {
    const reason = REASONS[error];
    if (reason) return this.halt({ state: 'blocked', reason: reason[this.options.engine] });
    if (error === 'language-not-supported' && ++this.unknownLanguage >= LANGUAGE_TRIES) return this.halt({ state: 'unsupported' });
    if (error === 'phrases-not-supported') this.hintsRefused = true;
    session.error = error;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.onEnd(session), END_GRACE);
  }

  private onEnd(session: Session): void {
    this.close(session);
    session.flush();
    const lasted = session.startedAt === null ? 0 : Date.now() - session.startedAt;
    const worked = lasted >= HEALTHY || session.heardSomething || (session.error === 'no-speech' && lasted >= QUIET);
    if (worked) this.retryIn = RETRY_MIN;
    clearTimeout(this.timer);
    if (session.finishing) return void this.open();
    this.timer = setTimeout(() => void this.open(), this.retryIn);
    this.retryIn = Math.min(RETRY_MAX, this.retryIn * 2);
  }

  /** Ends everything for good. Later events find neither a session nor their round. */
  private halt(status: VoiceStatus): void {
    this.running = false;
    this.round += 1;
    clearTimeout(this.timer);
    if (this.session) this.close(this.session);
    this.report(status);
  }

  private close(session: Session): void {
    session.detach();
    if (this.session === session) this.session = null;
    try {
      session.recognition.abort();
    } catch {
      // Already closed, which is what we want.
    }
  }

  private pass(text: string, final: boolean): void {
    try {
      this.options.onText(text, final);
    } catch (e) {
      console.warn('voice: listener failed', e);
    }
  }

  private report(status: VoiceStatus): void {
    const key = JSON.stringify(status);
    if (key === this.lastStatus) return;
    this.lastStatus = key;
    this.options.onStatus(status);
  }
}

/** 'available', 'downloadable', 'downloading' or 'unavailable'. Never throws. */
export async function languagePack(lang: string, recognition: SpeechRecognitionConstructor | null = browserRecognition()): Promise<string> {
  if (typeof recognition?.available !== 'function') return 'unavailable';
  return ask(() => recognition.available!({ langs: [lang], processLocally: true }), CHECK_TIMEOUT, 'unavailable');
}

/**
 * Downloads the on-device language pack. Call it from a click on the page that
 * will listen, then start the recogniser again. Resolves with false after three
 * minutes, because install() can hang forever.
 */
export async function installLanguagePack(lang: string, recognition: SpeechRecognitionConstructor | null = browserRecognition()): Promise<boolean> {
  if (typeof recognition?.install !== 'function') return false;
  return ask(() => recognition.install!({ langs: [lang], processLocally: true }), INSTALL_TIMEOUT, false);
}
