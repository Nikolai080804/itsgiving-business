/** Speech: tells the bridge when to listen, turns what was heard into requests. Nothing is stored. */
import type { Library } from '../core/merge.ts';
import type { Pack } from '../core/types.ts';
import { SPEECH } from '../shared/features.ts';
import type { BridgeCommand, BridgeMessage, VoiceStatus } from '../shared/protocol.ts';
import type { Settings } from '../shared/settings.ts';
import { IntentReader, type Intent } from '../voice/intents.ts';

const MAX_HINTS = 200;
const LAST_HEARD_CHARS = 160;
/** Requests made while no camera ran are stale. More than this many cannot be waiting. */
const MAX_WAITING = 8;

export class Ears {
  #settings: Settings;
  #reader: IntentReader;
  #hints: string[] = [];
  #send: ((command: BridgeCommand) => void) | null = null;
  #lastCommand = '';
  #live = false;

  status: VoiceStatus = { state: 'off' };
  /** Last words, for the popup. In memory only, never logged or stored. */
  lastHeard = '';

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#reader = new IntentReader({ characters: [], reactions: [], requestPhrases: [], delayMs: settings.voiceDelayMs });
  }

  get on(): boolean {
    return SPEECH && this.#settings.enabled && this.#settings.voice;
  }

  configure(settings: Settings, library: Library, pack: Pack): void {
    this.#settings = settings;
    const { characters, reactions } = library;
    this.#reader.update({ characters, reactions, requestPhrases: pack.requestPhrases, delayMs: settings.voiceDelayMs });
    this.#hints = [
      ...characters.filter((one) => one.enabled).map((one) => one.name),
      ...reactions.filter((reaction) => reaction.enabled).flatMap((reaction) => reaction.phrases),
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

  /** Whether a camera is on. Without one nothing could be shown, so nobody is listened to. */
  setLive(live: boolean): void {
    if (live === this.#live) return;
    this.#live = live;
    this.#sync();
  }

  setStatus(status: VoiceStatus): void {
    this.status = status;
  }

  hear(message: Extract<BridgeMessage, { b: 'heard' }>, now: number): void {
    if (!this.on) return; // said before the recogniser had stopped
    this.lastHeard = message.text.slice(-LAST_HEARD_CHARS);
    this.#reader.hear(message.text, message.final, now);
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
