/** The engine with its real parts. Used by the hidden frame (main.ts) and by the studio page. */
import './quiet.ts'; // must stay first
import { Baseline } from '../core/baseline.ts';
import { anchorsOf } from '../core/geometry.ts';
import { GestureReader } from '../core/gestures/classify.ts';
import type { Pack } from '../core/types.ts';
import { getFile, listUserMemes, listUserSounds } from '../shared/library.ts';
import { offered } from '../shared/features.ts';
import type { EngineMessage } from '../shared/protocol.ts';
import { loadBaseline, loadMutedCharacters, loadOverrides, loadSettings, onStoreChange } from '../shared/store.ts';
import { browserCodec } from './decode.ts';
import { MediaPipeDetector } from './detector.ts';
import { createRenderer } from './draw/renderer.ts';
import { Engine } from './engine.ts';
import { MediaStore } from './media.ts';
import { Sight } from './sight.ts';

export interface RunningEngine {
  engine: Engine;
  /** Stops listening to changes and frees models and pictures. */
  stop(): void;
}

const BEAT_MS = 1000;

/**
 * `send` gets what the hook would get and must pass on the transfer list. Settings, overrides, the
 * resting face and muted characters are followed from here on. For changed uploads call
 * engine.refresh('library'): a page does not receive the runtime messages it sends itself.
 */
export function createEngine(send: (message: EngineMessage, transfer: Transferable[]) => void): RunningEngine {
  const url = (path: string) => chrome.runtime.getURL(path);
  const problem = (error: unknown) => engine.fail(error);
  const media = new MediaStore({ codec: browserCodec, url, userFile: getFile, onProblem: problem });
  const sight = new Sight({
    detector: new MediaPipeDetector(url),
    reader: new GestureReader(Baseline.from(null), 'normal'),
    anchorsOf,
    onProblem: problem,
  });
  const engine = new Engine({
    send,
    media,
    sight,
    renderer: createRenderer({ resolveUrl: url, onError: (error, scene) => engine.drop(scene, error) }),
    source: {
      settings: loadSettings,
      overrides: loadOverrides,
      baseline: loadBaseline,
      mutedCharacters: loadMutedCharacters,
      userMemes: listUserMemes,
      userSounds: listUserSounds,
      pack: async () => offered((await (await fetch(url('pack/pack.json'))).json()) as Pack),
    },
    now: () => performance.now(),
  });
  const stopFollowing = onStoreChange((key) => {
    if (key === 'settings' || key === 'baseline') void engine.refresh(key);
    else if (key === 'overrides' || key === 'mutedCharacters') void engine.refresh('library');
  });
  const beat = setInterval(() => engine.beat(), BEAT_MS);
  return {
    engine,
    stop() {
      clearInterval(beat);
      stopFollowing();
      engine.close();
    },
  };
}
