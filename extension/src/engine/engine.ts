/**
 * Sees, decides, draws. Camera pictures come in, finished pictures and sounds go out through `send`.
 * Knows neither window nor chrome, so the studio page runs the same engine without an iframe:
 * create.ts puts in the real parts, unit tests put in fakes.
 *
 * This file holds the user's choices and passes messages on. The work is done in frames.ts (camera
 * pictures), ears.ts (speech), show.ts (starting things) and director.ts (for how long).
 */
import { mergeLibrary, type Library } from '../core/merge.ts';
import { Picker, type Random } from '../core/picker.ts';
import type { Pack } from '../core/types.ts';
import type { BridgeCommand, BridgeMessage, EngineMessage, EngineStatus, HookMessage, MicMode } from '../shared/protocol.ts';
import { DEFAULT_SETTINGS, type Settings, type StoredBaseline } from '../shared/settings.ts';
import type { Intent } from '../voice/intents.ts';
import { Director } from './director.ts';
import type { Renderer, Scene } from './draw/types.ts';
import { Ears } from './ears.ts';
import { Frames } from './frames.ts';
import type { MediaStore } from './media.ts';
import { Show } from './show.ts';
import type { Sight } from './sight.ts';
import { EMPTY_PACK, filesAhead, readLibrary, type Source } from './source.ts';

export interface EngineParts {
  /** Throws when the message cannot be handed over. */
  send(message: EngineMessage, transfer: Transferable[]): void;
  source: Source;
  renderer: Renderer;
  media: MediaStore;
  sight: Sight;
  /** Milliseconds, never going back. */
  now(): number;
  random?: Random;
}

const BOOT_RETRY_MS = 5000;

export class Engine {
  #o: EngineParts;
  #settings: Settings = DEFAULT_SETTINGS;
  #baseline: StoredBaseline | null = null;
  #pack = EMPTY_PACK;
  #library: Library = mergeLibrary(EMPTY_PACK, {}, [], [], []);
  #picker: Picker;
  #director: Director;
  #show: Show;
  #ears: Ears;
  #frames: Frames;

  #booting: Promise<void> | null = null;
  #ready = false;
  #bootAgainAt = -Infinity;
  #reload = 0;

  #mic: MicMode = 'none';
  #page = { title: '', host: '' };
  #error: string | null = null;

  constructor(parts: EngineParts) {
    this.#o = parts;
    const random = parts.random ?? Math.random;
    this.#picker = new Picker(random);
    this.#ears = new Ears(this.#settings);
    this.#director = new Director(random);
    this.#show = new Show({
      director: this.#director,
      media: parts.media,
      picker: this.#picker,
      settings: () => this.#settings,
      library: () => this.#library,
      send: (message, transfer) => this.#send(message, transfer),
      now: () => parts.now(),
      onProblem: (error) => this.fail(error),
    });
    this.#frames = new Frames({
      sight: parts.sight,
      renderer: parts.renderer,
      director: this.#director,
      show: this.#show,
      picker: this.#picker,
      settings: () => this.#settings,
      library: () => this.#library,
      on: () => this.#on,
      now: () => parts.now(),
      listen: (now) => {
        const intent = this.#ears.tick(now);
        if (intent) this.#answer(intent);
      },
      onCamera: (now) => this.#cameraIsBack(now),
      send: (message, transfer) => this.#send(message, transfer),
      fail: (error) => this.fail(error),
    });
  }

  /** Whether a camera is sending pictures. */
  get live(): boolean {
    return this.#frames.live;
  }

  // ---- messages in ----

  /** A message from the hook. Takes over the bitmap of a frame. */
  receive(message: HookMessage): void {
    switch (message.igb) {
      case 'hello':
        void this.#hello();
        break;
      case 'frame':
        this.#frames.take(message);
        break;
      case 'stop':
        this.clear();
        break;
      case 'mic':
        this.#mic = message.mode;
        this.#checkLive();
        break;
    }
  }

  /** A message from the bridge, or from the studio's own recogniser. */
  receiveVoice(message: BridgeMessage): void {
    try {
      switch (message.b) {
        case 'page':
          this.#page = { host: message.host, title: message.title };
          break;
        case 'voice-status':
          this.#ears.setStatus(message.status);
          break;
        case 'heard':
          this.#ears.hear(message, this.#o.now());
          break;
      }
    } catch (error) {
      this.fail(error);
    }
  }

  /** Where commands to the recogniser go. */
  connectVoice(send: (command: BridgeCommand) => void): void {
    this.#ears.connect(send);
  }

  // ---- what popup, studio and shortcuts can do ----

  /** Shows a reaction now, also one that is switched off. */
  fire(reactionId: string): void {
    const reaction = this.#library.reactions.find((one) => one.id === reactionId);
    if (reaction && this.#on) void this.#show.reaction(reaction, 'user');
  }

  fireQuote(characterId: string, quoteId?: string): void {
    const character = this.#library.characters.find((one) => one.id === characterId);
    if (character && this.#on) void this.#show.quote(character, 'user', '', quoteId);
  }

  random(): void {
    const { reactions, characters } = this.#library;
    const silent = !characters.some((one) => one.enabled);
    const reaction = this.#picker.any(reactions.filter((one) => one.enabled && !(silent && one.kind === 'effect' && one.effect === 'film')));
    if (reaction && this.#on) void this.#show.reaction(reaction, 'user');
  }

  /** Plays a sound into the call without a picture. False when nobody in the call would hear it. */
  playSound(soundId: string): boolean {
    const sound = this.#library.sounds.find((one) => one.id === soundId);
    if (!sound || !this.#on || !this.#settings.sounds || this.#mic !== 'mixed') return false;
    void this.#show.sound(sound.media);
    return true;
  }

  /** The stop button: takes everything off the screen and stops sounds. */
  clear(): void {
    this.#frames.forgetPose();
    this.#show.stop();
  }

  /** Reads settings, overrides, baseline, uploads or the list of characters again. Applies at once. */
  async refresh(what: 'settings' | 'library' | 'baseline'): Promise<void> {
    if (!this.#ready && !this.#booting) return; // read at the first hello anyway
    try {
      await this.#booting;
      if (what === 'settings') this.#useSettings(await this.#o.source.settings());
      else if (what === 'baseline') this.#useBaseline(await this.#o.source.baseline());
      else await this.#loadLibrary();
    } catch (error) {
      this.fail(error);
    }
  }

  /** Once a second: notices that the camera is gone. */
  beat(): void {
    this.#director.tick(this.#o.now());
    this.#checkLive();
    if (this.#on && this.live) this.#o.sight.wake(this.#o.now()); // tries again after the detector has failed
  }

  /** A scene the renderer could not draw. */
  drop(scene: Scene, error: unknown): void {
    this.fail(error);
    if (this.#director.current?.scene === scene) this.clear();
  }

  fail(error: unknown): void {
    this.#error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
  }

  status(): EngineStatus {
    const { sight } = this.#o;
    return {
      ...this.#page,
      video: this.live ? 'live' : 'waiting',
      mic: this.#mic,
      detector: sight.state,
      voice: this.#ears.status,
      gesture: this.live && this.#settings.gestures ? sight.gesture : null,
      lastShown: this.#show.lastShown,
      lastHeard: this.#ears.lastHeard,
      detectMs: Math.round(sight.averageMs),
      error: this.#error,
    };
  }

  /** Lets go of models, pictures and the recogniser. */
  close(): void {
    this.#useSettings({ ...this.#settings, enabled: false });
    this.#o.sight.close();
    this.#o.media.close();
  }

  // ---- loading ----

  async #hello(): Promise<void> {
    const now = this.#o.now();
    if (!this.#ready) {
      if (!this.#booting && now < this.#bootAgainAt) return; // the hook asks twice a second
      this.#bootAgainAt = now + BOOT_RETRY_MS;
      this.#booting ??= this.#boot();
      try {
        await this.#booting;
      } catch (error) {
        this.fail(error);
        return;
      } finally {
        this.#booting = null;
      }
    }
    if (this.#settings.enabled) this.#o.sight.wake(this.#o.now());
    this.#send({ igb: 'ready' });
  }

  async #boot(): Promise<void> {
    const { source, renderer } = this.#o;
    const [settings, baseline, pack] = await Promise.all([source.settings(), source.baseline(), source.pack(), renderer.init()]);
    this.#pack = pack;
    this.#baseline = baseline;
    this.#settings = settings;
    await this.#loadLibrary();
    this.#useSettings(settings);
    this.#ready = true;
  }

  async #loadLibrary(): Promise<void> {
    const mine = ++this.#reload;
    const library = await readLibrary(this.#o.source, this.#pack);
    if (mine !== this.#reload) return; // changed again meanwhile
    this.#library = library;
    this.#o.sight.want(new Set(library.byGesture.keys()));
    this.#o.media.forgetUserFiles();
    this.#ears.configure(this.#settings, library, this.#pack);

    const shown = this.#director.current;
    if (shown) {
      const still = library.reactions.find((one) => one.id === shown.id);
      if (!still || (!still.enabled && shown.cause !== 'user')) this.clear();
    }
    this.#preload();
  }

  #preload(): void {
    this.#o.media.preload(filesAhead(this.#library, this.#settings)).catch((error: unknown) => this.fail(error));
  }

  #useSettings(next: Settings): void {
    const before = this.#settings;
    this.#settings = next;
    const { sight } = this.#o;
    sight.configure(next.sensitivity, this.#baseline);
    this.#ears.configure(next, this.#library, this.#pack);
    if (!next.enabled) {
      this.clear();
      return;
    }
    if (!before.enabled) this.#error = null; // off and on again is a fresh start
    const cause = this.#director.current?.cause;
    if ((!next.gestures && cause === 'gesture') || (!next.voice && cause === 'speech')) this.clear();
    if (before.sounds && !next.sounds) this.#show.silence();
    if (this.live) sight.wake(this.#o.now());
    if (this.#ready && ((next.sounds && !before.sounds) || (next.voice && !before.voice))) this.#preload();
  }

  #useBaseline(baseline: StoredBaseline | null): void {
    this.#baseline = baseline;
    this.#o.sight.configure(this.#settings.sensitivity, baseline);
  }

  get #on(): boolean {
    return this.#ready && this.#settings.enabled;
  }

  #checkLive(): void {
    this.#ears.setLive(this.live);
  }

  #cameraIsBack(now: number): void {
    this.#ears.drop(now); // said while nobody could see the answer
    this.#checkLive();
    if (this.#on) this.#o.sight.wake(now);
  }

  // ---- speech ----

  #answer(intent: Intent): void {
    const { characters, reactions } = this.#library;
    if (intent.kind === 'quote') {
      const character = characters.find((one) => one.id === intent.characterId);
      if (character) void this.#show.quote(character, 'speech', intent.context);
      return;
    }
    const reaction = reactions.find((one) => one.id === intent.reactionId);
    if (reaction) void this.#show.reaction(reaction, 'speech');
  }

  /** Sending can fail, for example when the page is already gone. */
  #send(message: EngineMessage, transfer: Transferable[] = []): boolean {
    try {
      this.#o.send(message, transfer);
      return true;
    } catch (error) {
      this.fail(error);
      return false;
    }
  }
}
