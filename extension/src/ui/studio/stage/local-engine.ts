/**
 * The real engine on the studio page, without a call. All contact with the engine is in this file.
 *
 * The parts are put together like in engine/create.ts, with two differences: practising works
 * whatever is switched off for calls, and every look at the camera is passed on, because learning
 * the resting face and the tuning panel need what the detector saw.
 */
import '../../../engine/quiet.ts'; // must stay first
import { Baseline } from '../../../core/baseline.ts';
import { anchorsOf } from '../../../core/geometry.ts';
import { GestureReader } from '../../../core/gestures/classify.ts';
import type { RawFrame } from '../../../core/types.ts';
import { browserCodec } from '../../../engine/decode.ts';
import { MediaPipeDetector } from '../../../engine/detector.ts';
import { createRenderer } from '../../../engine/draw/renderer.ts';
import { Engine } from '../../../engine/engine.ts';
import { MediaStore } from '../../../engine/media.ts';
import { Sight } from '../../../engine/sight.ts';
import { installOwnership } from '../../../page/owners.ts';
import { VideoPipe } from '../../../page/video.ts';
import { getFile, listUserMemes, listUserSounds } from '../../../shared/library.ts';
import type { EngineMessage, EngineStatus } from '../../../shared/protocol.ts';
import { loadBaseline, loadMutedCharacters, loadOverrides, loadSettings, onStoreChange } from '../../../shared/store.ts';
import { loadPack } from '../../lib/library.ts';
import { LocalLink } from './local-link.ts';

const BEAT_MS = 1000;

export type StageSound = Extract<EngineMessage, { igb: 'sound' }>;
export type Numbers = Record<string, number | boolean | string>;

export interface LocalEngineEvents {
  onSound(sound: StageSound): void;
  onSilence(): void;
  /** Every look at the camera: what was seen, for learning the face and checking gestures, and the numbers for tuning. */
  onLook(frame: RawFrame, numbers: Numbers): void;
}

class WatchedReader extends GestureReader {
  constructor(private readonly onLook: LocalEngineEvents['onLook']) {
    super(Baseline.from(null), 'normal');
  }

  override read(frame: RawFrame) {
    const reading = super.read(frame);
    this.onLook(frame, reading.debug);
    return reading;
  }
}

function assemble(link: LocalLink, events: LocalEngineEvents): Engine {
  const url = (path: string) => chrome.runtime.getURL(path);
  const problem = (error: unknown) => engine.fail(error);
  const sight = new Sight({ detector: new MediaPipeDetector(url), reader: new WatchedReader(events.onLook), anchorsOf, onProblem: problem });
  const engine = new Engine({
    send: (message) => link.deliver(message),
    media: new MediaStore({ codec: browserCodec, url, userFile: getFile, onProblem: problem }),
    sight,
    renderer: createRenderer({ resolveUrl: url, onError: (error, scene) => engine.drop(scene, error) }),
    source: {
      settings: async () => ({ ...(await loadSettings()), enabled: true, gestures: true, voice: true }),
      overrides: loadOverrides,
      baseline: loadBaseline,
      mutedCharacters: loadMutedCharacters,
      userMemes: listUserMemes,
      userSounds: listUserSounds,
      pack: loadPack,
    },
    now: () => performance.now(),
  });
  return engine;
}

let ownershipInstalled = false;

export class LocalEngine {
  #link = new LocalLink();
  #pipe = new VideoPipe(this.#link);
  #engine: Engine;
  #track: MediaStreamTrack | null = null;
  #beat: number;
  #stopFollowing: () => void;

  constructor(events: LocalEngineEvents) {
    // Stopping the picture we made has to switch the camera off.
    if (!ownershipInstalled) installOwnership();
    ownershipInstalled = true;

    this.#engine = assemble(this.#link, events);
    this.#link.attach(this.#engine);
    this.#link.onReady = () => this.#pipe.engineReady();
    this.#link.onSound = events.onSound;
    this.#link.onSilence = events.onSilence;
    this.#beat = window.setInterval(() => this.#engine.beat(), BEAT_MS);
    this.#stopFollowing = onStoreChange((key) => {
      if (key === 'settings' || key === 'baseline') void this.#engine.refresh(key);
      else if (key === 'overrides' || key === 'mutedCharacters') void this.#engine.refresh('library');
    });
  }

  /** The camera with memes in it. */
  run(camera: MediaStreamTrack): MediaStreamTrack {
    this.#track = this.#pipe.wrap(camera);
    return this.#track;
  }

  status = (): EngineStatus => this.#engine.status();
  fire = (reactionId: string): void => this.#engine.fire(reactionId);
  random = (): void => this.#engine.random();
  clear = (): void => this.#engine.clear();
  /** As if the sentence had been spoken. */
  say = (text: string): void => this.#engine.receiveVoice({ b: 'heard', text, final: true });

  /** Camera off, models and pictures out of memory. */
  close(): void {
    clearInterval(this.#beat);
    this.#stopFollowing();
    this.#track?.stop();
    this.#engine.close();
    this.#link.close();
  }
}
