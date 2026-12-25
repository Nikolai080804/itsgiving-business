/**
 * Runs the recogniser for the engine, on the microphone the call uses and only while we can see that it
 * is open there. When nobody can tell whether the user is muted, nobody listens.
 *
 * Also gets Chrome's language pack when it is missing. Chrome only starts install() shortly after a
 * click on that very page. So a missing pack is not a dead end: the next click into the call fetches it.
 */
import { SPEECH } from '../shared/features.ts';
import type { BridgeCommand, BridgeMessage, MicProcessing, VoiceStatus } from '../shared/protocol.ts';
import { installLanguagePack, languagePack, Recognizer, type RecognizerOptions } from '../voice/recognizer.ts';
import type { MicButton } from './muted.ts';

type Listen = Extract<BridgeCommand, { b: 'listen' }>;

export interface Mic {
  /** Null while the call uses none. */
  deviceId: string | null;
  /** What the site's track says. */
  open: boolean;
  /** What the site's mute button says, null when there is none. */
  button: MicButton | null;
  processing: MicProcessing;
}

interface Recogniser {
  start(): void;
  stop(): void;
}

/** One recogniser on one microphone. */
interface Run {
  key: string;
  recogniser?: Recogniser;
  track?: MediaStreamTrack;
}

export interface ListeningParts {
  make(options: RecognizerOptions): Recogniser;
  /** Whether Chrome's speech pack still has to be loaded for this site. */
  packMissing(lang: string): Promise<boolean>;
  install(lang: string): Promise<boolean>;
  /**
   * Opens the microphone a second time. The site already has the permission, so nobody is asked. Set up
   * exactly as the call has it: other wishes could change the sound of the call.
   */
  capture(deviceId: string, processing: MicProcessing): Promise<MediaStreamTrack>;
}

const REAL: ListeningParts = {
  make: (options) => new Recognizer(options),
  packMissing: async (lang) => /^download/.test(await languagePack(lang)),
  install: installLanguagePack,
  async capture(deviceId, processing) {
    const [track] = (await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId }, ...processing } })).getAudioTracks();
    return track!;
  },
};
/** What Chrome counts as the user doing something. Moving the mouse does not. */
const CLICKS = ['pointerup', 'mousedown', 'keydown'] as const;
/** After so many clicks without success, only switching speech off and on tries again. */
const TRIES = 3;
const NO_PACK: VoiceStatus = {
  state: 'blocked',
  reason: 'Chrome could not load its speech pack. Check your internet and disk space, then switch speech off and on.',
};

/** Why nobody may listen right now, null when the mic is open for all we can see. */
function silence({ deviceId, open, button }: Mic): VoiceStatus | null {
  if (deviceId === null || !open || button === 'muted') return { state: 'muted' };
  return button === null ? { state: 'no-mute-button' } : null;
}

export class Listening {
  #send: (message: BridgeMessage) => void;
  #page: EventTarget;
  #parts: ListeningParts;
  #command: Listen | null = null;
  #mic: Mic = { deviceId: null, open: false, button: null, processing: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
  /** What runs now, or is about to. */
  #running: Run | null = null;
  #lastReport = '';
  /** Set while the next click will fetch the speech pack. */
  #waiting: AbortController | null = null;
  #installing = false;
  #tries = 0;
  /** Goes up with every command, so late answers about the pack can be told apart. */
  #round = 0;

  constructor(send: (message: BridgeMessage) => void, page: EventTarget, parts: ListeningParts = REAL) {
    this.#send = send;
    this.#page = page;
    this.#parts = parts;
  }

  /** Whether speech is switched on. Only then somebody needs to watch the mute button. */
  get wanted(): boolean {
    return this.#command !== null;
  }

  listen(command: Listen): void {
    // The last lock: this is the only place that opens a microphone for speech.
    if (!SPEECH) return this.quiet();
    this.#command = command;
    this.#tries = 0;
    this.#update();
    void this.#lookForPack(command);
  }

  quiet(): void {
    if (!this.#command && this.#lastReport) return;
    this.#command = null;
    this.#round += 1;
    this.#stopWaiting();
    this.#end();
    this.#report({ state: 'off' });
  }

  setMic(mic: Mic): void {
    this.#mic = mic;
    this.#update();
  }

  #update(): void {
    if (!this.#command) return;
    const why = silence(this.#mic);
    if (why) {
      this.#end();
      return this.#report(why);
    }
    const deviceId = this.#mic.deviceId!;
    const { processing } = this.#mic;
    const key = JSON.stringify([this.#command, deviceId, processing]);
    if (this.#running?.key === key) return;
    this.#end();
    void this.#begin(this.#command, deviceId, processing, key);
  }

  /** Most people sit in a call muted. They should not learn about the download when they start to speak. */
  async #lookForPack({ engine, lang }: Listen): Promise<void> {
    if (engine !== 'device') return;
    const round = ++this.#round;
    const missing = await this.#parts.packMissing(lang);
    if (missing && round === this.#round && !this.#running) this.#needPack(lang);
  }

  async #begin(command: Listen, deviceId: string, processing: MicProcessing, key: string): Promise<void> {
    const run: Run = (this.#running = { key });
    const mine = () => this.#running === run;
    let track: MediaStreamTrack;
    try {
      track = await this.#parts.capture(deviceId, processing);
    } catch {
      if (mine()) this.#report({ state: 'blocked', reason: 'Allow the microphone for this site, then switch speech on again.' });
      return;
    }
    if (!mine()) return track.stop();
    run.track = track;
    track.addEventListener('ended', () => {
      if (!mine()) return;
      this.#end();
      this.#update();
    });
    run.recogniser = this.#parts.make({
      lang: command.lang,
      engine: command.engine,
      hints: command.hints,
      track,
      onText: (text, final) => mine() && this.#send({ b: 'heard', text, final }),
      onStatus: (status) => {
        if (!mine()) return;
        if (status.state === 'needs-language-pack') this.#needPack(command.lang);
        else this.#report(status);
      },
    });
    run.recogniser.start();
  }

  /** A missing pack matters more than being muted: it is the one thing the user can do something about. */
  #report(status: VoiceStatus): void {
    const shown: VoiceStatus = this.#installing
      ? { state: 'installing' }
      : this.#waiting && status.state === 'muted'
        ? { state: 'needs-language-pack' }
        : status;
    const text = JSON.stringify(shown);
    if (text === this.#lastReport) return;
    this.#lastReport = text;
    this.#send({ b: 'voice-status', status: shown });
  }

  #end(): void {
    const old = this.#running;
    this.#running = null;
    old?.recogniser?.stop();
    old?.track?.stop();
  }

  #stopWaiting(): void {
    this.#waiting?.abort();
    this.#waiting = null;
  }

  #needPack(lang: string): void {
    if (this.#tries >= TRIES) return this.#report(NO_PACK);
    // Without a button we never listen here, so there is no reason to load anything.
    if (silence(this.#mic)?.state === 'no-mute-button') return;
    if (!this.#waiting && !this.#installing) {
      const waiting = (this.#waiting = new AbortController());
      for (const type of CLICKS) this.#page.addEventListener(type, () => void this.#install(lang), { signal: waiting.signal, capture: true, passive: true });
    }
    this.#report({ state: 'needs-language-pack' });
  }

  async #install(lang: string): Promise<void> {
    if (this.#installing) return;
    this.#stopWaiting();
    this.#installing = true;
    this.#tries += 1;
    this.#report({ state: 'installing' });
    const done = await this.#parts.install(lang).catch(() => false);
    this.#installing = false;
    if (!this.#command) return this.#report({ state: 'off' });
    if (!done) return this.#needPack(lang);
    if (this.#running) this.#running.recogniser?.start();
    else this.#update();
  }
}
