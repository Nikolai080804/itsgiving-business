/**
 * Runs the recogniser for the engine and gets Chrome's language pack when it is missing.
 *
 * Chrome grants the pack per site and only starts install() shortly after a click on that very page.
 * So a missing pack is not a dead end: the next click into the call fetches it, then listening starts.
 */
import type { BridgeCommand, BridgeMessage, VoiceStatus } from '../shared/protocol.ts';
import { installLanguagePack, Recognizer, type RecognizerOptions } from '../voice/recognizer.ts';

type Listen = Extract<BridgeCommand, { b: 'listen' }>;

interface Recogniser {
  start(): void;
  stop(): void;
}

export interface ListeningParts {
  make(options: RecognizerOptions): Recogniser;
  install(lang: string): Promise<boolean>;
}

const REAL: ListeningParts = { make: (options) => new Recognizer(options), install: installLanguagePack };
/** What Chrome counts as the user doing something. Moving the mouse does not. */
const CLICKS = ['pointerup', 'mousedown', 'keydown'] as const;
/** After so many clicks without success, only switching speech off and on tries again. */
const TRIES = 3;

export class Listening {
  #send: (message: BridgeMessage) => void;
  #page: EventTarget;
  #parts: ListeningParts;
  #current: { command: Listen; recogniser: Recogniser } | null = null;
  #waiting: AbortController | null = null;
  #installing = false;
  #tries = 0;

  constructor(send: (message: BridgeMessage) => void, page: EventTarget, parts: ListeningParts = REAL) {
    this.#send = send;
    this.#page = page;
    this.#parts = parts;
  }

  listen(command: Listen): void {
    this.#end();
    this.#tries = 0;
    const recogniser = this.#parts.make({
      lang: command.lang,
      engine: command.engine,
      hints: command.hints,
      onText: (text, final) => this.#send({ b: 'heard', text, final }),
      onStatus: (status) => {
        if (this.#current?.recogniser !== recogniser) return;
        if (status.state === 'needs-language-pack') this.#awaitClick(command.lang);
        this.#report(this.#installing ? { state: 'installing' } : status);
      },
    });
    this.#current = { command, recogniser };
    recogniser.start();
  }

  quiet(): void {
    this.#end();
    this.#report({ state: 'off' });
  }

  #report(status: VoiceStatus): void {
    this.#send({ b: 'voice-status', status });
  }

  #end(): void {
    this.#waiting?.abort();
    this.#waiting = null;
    const old = this.#current;
    this.#current = null;
    old?.recogniser.stop();
  }

  #awaitClick(lang: string): void {
    if (this.#waiting || this.#installing || this.#tries >= TRIES) return;
    const waiting = (this.#waiting = new AbortController());
    for (const type of CLICKS) this.#page.addEventListener(type, () => void this.#install(lang), { signal: waiting.signal, capture: true, passive: true });
  }

  async #install(lang: string): Promise<void> {
    if (this.#installing) return;
    this.#installing = true;
    this.#tries += 1;
    this.#waiting?.abort();
    this.#waiting = null;
    this.#report({ state: 'installing' });
    const done = await this.#parts.install(lang).catch(() => false);
    this.#installing = false;
    const current = this.#current;
    if (!current) return this.#report({ state: 'off' });
    if (done) return current.recogniser.start();
    this.#report({ state: 'needs-language-pack' });
    this.#awaitClick(lang);
  }
}
