/** Speech: tells the bridge when to listen, turns what was heard into requests and bingo ticks. Nothing is stored. */
import type { Library } from '../core/merge.ts';
import type { Pack } from '../core/types.ts';
import type { BingoState, BridgeCommand, BridgeMessage, VoiceStatus } from '../shared/protocol.ts';
import type { Settings } from '../shared/settings.ts';
import { Bingo } from '../voice/bingo.ts';
import { IntentReader, type Intent } from '../voice/intents.ts';

const MAX_HINTS = 200;
const LAST_HEARD_CHARS = 160;
/** Requests made while no camera ran are stale. More than this many cannot be waiting. */
const MAX_WAITING = 8;

export interface BingoTick {
  state: BingoState;
  latest: number | null;
}

export class Ears {
  #settings: Settings;
  #random: () => number;
  #reader: IntentReader;
  #bingo: Bingo | null = null;
  #buzzwords = '';
  #hints: string[] = [];
  #send: ((command: BridgeCommand) => void) | null = null;
  #lastCommand = '';
  #live = false;

  status: VoiceStatus = { state: 'off' };
  /** Last words, for the popup. In memory only, never logged or stored. */
  lastHeard = '';

  constructor(settings: Settings, random: () => number) {
    this.#settings = settings;
    this.#random = random;
    this.#reader = new IntentReader({ people: [], reactions: [], requestPhrases: [], delayMs: settings.voiceDelayMs });
  }

  get on(): boolean {
    return this.#settings.enabled && this.#settings.voice;
  }

  configure(settings: Settings, library: Library, pack: Pack): void {
    this.#settings = settings;
    const { people, reactions } = library;
    const { requestPhrases, buzzwords } = pack;
    this.#reader.update({ people, reactions, requestPhrases, delayMs: settings.voiceDelayMs });
    // A new card only when the words change: settings come in while a card is running.
    if (!this.#bingo || this.#buzzwords !== buzzwords.join('\n')) {
      this.#buzzwords = buzzwords.join('\n');
      this.#bingo = new Bingo(buzzwords, this.#random);
    }
    this.#hints = [
      ...people.filter((person) => person.enabled).map((person) => person.name),
      ...reactions.filter((reaction) => reaction.enabled).flatMap((reaction) => reaction.phrases),
      ...(settings.bingo ? buzzwords : []),
    ].slice(0, MAX_HINTS);
    if (!this.on) this.lastHeard = '';
    this.#sync();
  }

  /** Connects the bridge. It gets the current command at once. */
  connect(send: (command: BridgeCommand) => void): void {
    this.#send = send;
    this.#lastCommand = '';
    this.#sync();
  }

  /** Whether a camera or a mic is in use. Nobody is listened to otherwise. */
  setLive(live: boolean): void {
    if (live === this.#live) return;
    this.#live = live;
    this.#sync();
  }

  installLanguage(): void {
    this.#send?.({ b: 'install-language', lang: this.#settings.voiceLang });
  }

  setStatus(status: VoiceStatus): void {
    const installed = this.status.state === 'installing' && status.state === 'off';
    this.status = status;
    if (!installed) return;
    this.#lastCommand = '';
    this.#sync();
  }

  /** Returns the card when a word on it was said. */
  hear(message: Extract<BridgeMessage, { b: 'heard' }>, now: number): BingoTick | null {
    if (!this.on) return null; // said before the recogniser had stopped
    this.lastHeard = message.text.slice(-LAST_HEARD_CHARS);
    this.#reader.hear(message.text, message.final, now);
    const bingo = this.#bingo;
    if (!message.final || !this.#settings.bingo || !bingo) return null;
    const before = bingo.state().hit;
    if (!bingo.hear(message.text).changed) return null;
    const state = bingo.state();
    const latest = state.hit.findLastIndex((hit, i) => hit && !before[i]);
    return { state, latest: latest < 0 ? null : latest };
  }

  newCard(): void {
    this.#bingo?.reset();
  }

  /** What the speaker asked for, once they have paused. */
  tick(now: number): Intent | null {
    return this.on ? this.#reader.tick(now) : null;
  }

  /** Forgets requests nobody could have seen the answer to. */
  drop(now: number): void {
    for (let i = 0; i < MAX_WAITING && this.#reader.tick(now); i++);
  }

  #sync(): void {
    const { voiceLang, voiceEngine } = this.#settings;
    const command: BridgeCommand =
      this.on && this.#live ? { b: 'listen', lang: voiceLang, engine: voiceEngine, hints: this.#hints } : { b: 'quiet' };
    const text = JSON.stringify(command);
    if (!this.#send || text === this.#lastCommand) return;
    this.#lastCommand = text;
    this.#send(command);
  }
}
