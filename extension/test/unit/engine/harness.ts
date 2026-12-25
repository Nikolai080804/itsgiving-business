import type { GestureId } from '../../../src/core/gestures/catalog.ts';
import { seededRandom } from '../../../src/core/picker.ts';
import type { MemeReaction, Pack, RawFrame, RawHand, SoundItem } from '../../../src/core/types.ts';
import { Engine } from '../../../src/engine/engine.ts';
import { MediaStore } from '../../../src/engine/media.ts';
import type { Detector, Parts } from '../../../src/engine/pace.ts';
import { Sight } from '../../../src/engine/sight.ts';
import type { ActiveScene, Renderer } from '../../../src/engine/draw/types.ts';
import type { BridgeCommand, EngineMessage } from '../../../src/shared/protocol.ts';
import { DEFAULT_SETTINGS, type Overrides, type Settings } from '../../../src/shared/settings.ts';
import { asBitmap, FakeBitmap, pack as emptyPack } from './helpers.ts';

export type Result = Extract<EngineMessage, { igb: 'result' }>;

const hand = (): RawHand => ({ pts: Array.from({ length: 21 }, () => ({ x: 0, y: 0 })), side: 'Left', shape: 'None', shapeScore: 0 });

/** A page, a camera and a bridge around a real engine whose models, canvas and files are fakes. */
export class Rig {
  t = 1000;
  pose: GestureId | null = null;
  /** Hands in the picture. */
  hands = 0;
  sent: EngineMessage[] = [];
  commands: BridgeCommand[] = [];
  settings: Settings;
  overrides: Overrides = {};
  userMemes: MemeReaction[] = [];
  userSounds: SoundItem[] = [];
  muted: string[] = [];
  /** Every bitmap that came in as a camera frame. */
  frames: FakeBitmap[] = [];
  /** Every bitmap the renderer made. */
  drawn: FakeBitmap[] = [];
  scenes: ActiveScene[] = [];
  looks: Parts[] = [];
  masks = 0;
  /** Whether the renderer still has a mask. */
  masked = false;
  /** The gestures the engine last asked the reader to look for. */
  wanted: ReadonlySet<string> = new Set();
  fails: { look?: boolean; compose?: boolean; mirrored?: boolean; sendPicture?: boolean; load?: boolean; pack?: boolean } = {};
  needsPerson = false;
  detector: Detector & { averageMs: number };
  engine: Engine;
  media: MediaStore;
  #id = 0;

  constructor(settings: Partial<Settings> = {}, pack: Pack = emptyPack()) {
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    const rig = this;
    const state = { now: 'idle' as Detector['state'] };
    this.detector = {
      get state() {
        return state.now;
      },
      averageMs: 10,
      async load() {
        if (rig.fails.load) {
          state.now = 'failed';
          throw new Error('no WebGL');
        }
        state.now = 'ready';
      },
      look(source, now, parts): RawFrame {
        rig.looks.push(parts);
        if (rig.fails.look) throw new Error('look failed');
        return { ts: Math.round(now), w: source.width, h: source.height, face: null, hands: Array.from({ length: rig.hands }, hand), body: null };
      },
      person(_source, _now, use) {
        rig.masks++;
        use(new Float32Array(4).fill(1), 2, 2);
        return true;
      },
      close: () => {
        state.now = 'idle';
      },
    };
    const paint = (name: string) => {
      const picture = new FakeBitmap(name);
      this.drawn.push(picture);
      return asBitmap(picture);
    };
    const renderer: Renderer = {
      init: async () => {},
      needsPerson: () => this.needsPerson,
      setMask: (data) => {
        this.masked = data !== null;
      },
      compose: (_frame, scenes) => {
        if (this.fails.compose) throw new Error('compose failed');
        this.scenes = scenes;
        for (const { scene } of scenes) {
          if (scene.type === 'meme' && scene.frames.some((f) => (f as unknown as FakeBitmap).closed)) throw new Error('drew a closed picture');
        }
        return paint('composed');
      },
      composeMirrored: () => {
        if (this.fails.mirrored) throw new Error('mirrored failed');
        return paint('mirrored');
      },
    };
    this.media = new MediaStore({
      codec: {
        picture: async () => ({ frames: [asBitmap(new FakeBitmap('file', 100, 100))], delays: [0] }),
        sound: async () => new Float32Array(48_000),
        card: () => asBitmap(new FakeBitmap('card')),
      },
      url: (path) => path,
      userFile: async (key) => new Blob([key]),
      fetch: async (url) => new Response(url),
      onProblem: (message) => this.engine.fail(message),
    });
    this.engine = new Engine({
      send: (message, transfer) => {
        const picture = 'bitmap' in message ? message.bitmap : undefined;
        if (picture && this.fails.sendPicture) throw new Error('cannot be cloned');
        if (picture && !transfer.includes(picture)) throw new Error('picture was copied, not handed over');
        for (const item of transfer) if (item instanceof FakeBitmap) item.transferred++;
        this.sent.push(message);
      },
      source: {
        settings: async () => this.settings,
        overrides: async () => this.overrides,
        baseline: async () => null,
        mutedCharacters: async () => this.muted,
        pack: async () => {
          if (this.fails.pack) throw new Error('no pack');
          return pack;
        },
        userMemes: async () => this.userMemes,
        userSounds: async () => this.userSounds,
      },
      renderer,
      media: this.media,
      sight: new Sight({
        detector: this.detector,
        reader: { setBaseline: () => {}, setSensitivity: () => {}, setWanted: (gestures) => void (this.wanted = gestures), read: () => ({ gesture: this.pose }) },
        anchorsOf: (frame) => ({ ts: frame.ts, face: null }),
        onProblem: (error) => this.engine.fail(error),
      }),
      now: () => this.t,
      random: seededRandom(1),
    });
    this.engine.connectVoice((command) => this.commands.push(command));
  }

  /** Says hello and waits until models, library and pictures are there. */
  async start(): Promise<this> {
    this.engine.receive({ igb: 'hello' });
    await this.settle();
    return this;
  }

  settle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 5));
  }

  /** One camera picture. Returns the answer. */
  frame(o: { compose?: boolean; gestures?: boolean; selfView?: boolean } = {}): Result {
    const bitmap = new FakeBitmap('frame', 640, 360);
    this.frames.push(bitmap);
    const id = ++this.#id;
    this.engine.receive({
      igb: 'frame', id, bitmap: asBitmap(bitmap), compose: o.compose ?? false, gestures: o.gestures ?? true, selfView: o.selfView ?? false, pageError: null,
    });
    const answers = this.sent.filter((message): message is Result => message.igb === 'result' && message.id === id);
    if (answers.length !== 1) throw new Error(`frame ${id} got ${answers.length} answers`);
    return answers[0]!;
  }

  /** The page for `ms`: a look every 70 ms while nothing shows, every picture (33 ms) while something does. */
  async run(ms: number, o: { gestures?: boolean; selfView?: boolean } = {}): Promise<Result> {
    const end = this.t + ms;
    let last = this.frame({ ...o, compose: false });
    while (this.t < end) {
      this.t += last.active ? 33 : 70;
      last = this.frame({ ...o, compose: last.active !== null });
      await Promise.resolve();
      await this.settleQuick();
    }
    return last;
  }

  /** Lets loads that are already decoded finish, without waiting for a timer. */
  async settleQuick(): Promise<void> {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  }

  async hold(pose: GestureId | null, ms: number): Promise<Result> {
    this.pose = pose;
    return this.run(ms);
  }

  say(text: string, final = true): void {
    this.engine.receiveVoice({ b: 'heard', text, final });
  }

  sentOf<K extends EngineMessage['igb']>(kind: K): Extract<EngineMessage, { igb: K }>[] {
    return this.sent.filter((message): message is Extract<EngineMessage, { igb: K }> => message.igb === kind);
  }

  /** Every frame closed once, every drawn picture either handed over or closed, never both, never neither. */
  leaks(): string[] {
    return [
      ...this.frames.filter((f) => f.closed !== 1).map((f) => `frame closed ${f.closed} times`),
      ...this.drawn.filter((f) => f.closed + f.transferred !== 1).map((f) => `${f.name} closed ${f.closed}, sent ${f.transferred}`),
    ];
  }
}
