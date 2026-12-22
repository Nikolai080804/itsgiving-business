/**
 * Small stand-ins for what Chrome gives a page: tracks, frame readers and writers, audio contexts.
 * They follow Chrome where our code depends on it: stop() tells nobody, a source ends when its last
 * track does, a switched-off track delivers black pictures.
 *
 * Import this file before anything from src/page: that code picks up the browser's classes when it loads.
 */

/** Where frames come from. All copies of a track share one. */
class Source {
  readonly tracks = new Set<FakeTrack>();
  settings: MediaTrackSettings = {};
  applied: (MediaTrackConstraints | undefined)[] = [];

  end(tell: boolean): void {
    for (const track of [...this.tracks]) {
      track.halt();
      if (tell) track.dispatchEvent(new Event('ended'));
    }
  }
}

const inner = new WeakMap<FakeTrack, { on: boolean; state: 'live' | 'ended'; source: Source; sinks: Set<(frame: FakeFrame | null) => void> }>();

export class FakeTrack extends EventTarget {
  constructor(readonly kind: 'video' | 'audio' = 'video', source = new Source()) {
    super();
    inner.set(this, { on: true, state: 'live', source, sinks: new Set() });
    source.tracks.add(this);
  }

  get enabled(): boolean {
    return inner.get(this)!.on;
  }
  set enabled(on: boolean) {
    inner.get(this)!.on = on;
  }
  get readyState(): 'live' | 'ended' {
    return inner.get(this)!.state;
  }
  get label(): string {
    return 'fake';
  }
  get muted(): boolean {
    return false;
  }
  get stats(): unknown {
    return null;
  }
  getSettings(): MediaTrackSettings {
    return inner.get(this)!.source.settings;
  }
  getCapabilities(): object {
    return {};
  }
  getConstraints(): object {
    return {};
  }
  async applyConstraints(wanted?: MediaTrackConstraints): Promise<void> {
    inner.get(this)!.source.applied.push(wanted);
  }
  stop(): void {
    this.halt();
  }
  clone(): FakeTrack {
    const { on, source, state } = inner.get(this)!;
    const copy = new FakeTrack(this.kind, source);
    inner.get(copy)!.on = on;
    if (state === 'ended') copy.halt();
    return copy;
  }

  halt(): void {
    const { sinks, source } = inner.get(this)!;
    inner.get(this)!.state = 'ended';
    source.tracks.delete(this);
    for (const sink of [...sinks]) sink(null);
    sinks.clear();
  }
}

/** A camera or a microphone, as getUserMedia hands it out. */
export class Device extends FakeTrack {
  constructor(kind: 'video' | 'audio', settings: MediaTrackSettings = {}) {
    super(kind);
    inner.get(this)!.source.settings = settings;
  }
  override get label(): string {
    return `real ${this.kind}`;
  }
  override get stats(): unknown {
    return { deliveredFrames: 7 };
  }
  get applied(): (MediaTrackConstraints | undefined)[] {
    return inner.get(this)!.source.applied;
  }
  /** Unplugged. */
  unplug(): void {
    inner.get(this)!.source.end(true);
  }
  send(frame: FakeFrame): void {
    deliver(this, frame);
  }
}

function deliver(from: FakeTrack, frame: FakeFrame): void {
  for (const track of [...inner.get(from)!.source.tracks]) {
    const { on, sinks } = inner.get(track)!;
    for (const sink of [...sinks]) sink(on ? frame.clone() : new FakeFrame(frame.timestamp, 'black'));
  }
  frame.close();
}

export class FakeFrame {
  static open = new Set<FakeFrame>();
  readonly displayWidth = 1280;
  readonly displayHeight = 720;
  readonly duration = null;
  readonly timestamp: number;
  readonly picture: string;

  constructor(from: number | { picture: string }, init: string | { timestamp: number }) {
    this.timestamp = typeof init === 'string' ? (from as number) : init.timestamp;
    this.picture = typeof init === 'string' ? init : (from as { picture: string }).picture;
    FakeFrame.open.add(this);
  }
  clone(): FakeFrame {
    if (!FakeFrame.open.has(this)) throw new Error('clone of a closed frame');
    return new FakeFrame(this.timestamp, this.picture);
  }
  close(): void {
    FakeFrame.open.delete(this);
  }
}

export class FakeProcessor {
  readonly readable: ReadableStream<FakeFrame>;
  constructor({ track }: { track: FakeTrack }) {
    let sink: (frame: FakeFrame | null) => void;
    this.readable = new ReadableStream<FakeFrame>({
      start(controller) {
        sink = (frame) => (frame ? controller.enqueue(frame) : controller.close());
        if (track.readyState === 'ended') controller.close();
        else inner.get(track)!.sinks.add(sink);
      },
      cancel: () => void inner.get(track)?.sinks.delete(sink),
    });
  }
}

export class FakeGenerator extends FakeTrack {
  readonly writable: WritableStream<FakeFrame>;
  constructor({ kind }: { kind: 'video' | 'audio' }) {
    super(kind);
    const { source } = inner.get(this)!;
    this.writable = new WritableStream<FakeFrame>({
      write: (frame) => {
        if (!source.tracks.size) {
          frame.close();
          throw new Error('Stream closed');
        }
        deliver([...source.tracks][0]!, frame);
      },
      close: () => source.end(true),
    });
  }
}

export class FakeStream {
  constructor(private readonly tracks: FakeTrack[] = []) {}
  getTracks = (): FakeTrack[] => [...this.tracks];
  getAudioTracks = (): FakeTrack[] => this.tracks.filter((track) => track.kind === 'audio');
  clone(): FakeStream {
    return new FakeStream(this.tracks.map((track) => track.clone()));
  }
}

// ---- sound ----

export class FakeNode {
  readonly into = new Set<unknown>();
  connect<T>(node: T): T {
    this.into.add(node);
    return node;
  }
  disconnect(node?: unknown): void {
    if (node === undefined) this.into.clear();
    else if (!this.into.delete(node)) throw new Error('was not connected');
  }
}

export class FakeSound extends FakeNode {
  static all: FakeSound[] = [];
  onended: (() => void) | null = null;
  playing = false;
  constructor(readonly context: FakeAudioContext) {
    super();
    FakeSound.all.push(this);
  }
  start(): void {
    this.playing = true;
  }
  stop(): void {
    this.playing = false;
    this.onended?.();
  }
}

export class FakeAudioContext extends EventTarget {
  static all: FakeAudioContext[] = [];
  /** What the next contexts do when asked to run. */
  static starts = true;
  state: string = 'suspended';
  currentTime = 0;
  /** False: resume() is refused from now on. */
  wakes = FakeAudioContext.starts;
  resumes = 0;
  readonly destination = new FakeNode();

  constructor(readonly options: { sinkId?: string | { type: 'none' }; sampleRate?: number } = {}) {
    super();
    FakeAudioContext.all.push(this);
  }
  async resume(): Promise<void> {
    this.resumes++;
    if (!this.wakes) throw new Error('no');
    this.become('running');
  }
  async close(): Promise<void> {
    this.become('closed');
  }
  become(state: string): void {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  createMediaStreamSource = (): FakeNode => new FakeNode();
  createMediaStreamDestination = () => Object.assign(new FakeNode(), { stream: new FakeStream([new FakeTrack('audio')]) });
  createBuffer = () => ({ copyToChannel() {} });
}

// ---- the page ----

/** Loudspeaker the site's own elements play on, '' for the system's default. */
export const site = { sinkId: '' };

Object.assign(globalThis, {
  MediaStreamTrack: FakeTrack,
  MediaStreamTrackProcessor: FakeProcessor,
  MediaStreamTrackGenerator: FakeGenerator,
  MediaStream: FakeStream,
  VideoFrame: FakeFrame,
  AudioContext: FakeAudioContext,
  AudioBufferSourceNode: FakeSound,
  GainNode: FakeNode,
  DynamicsCompressorNode: FakeNode,
  HTMLIFrameElement: class {},
  createImageBitmap: async ({ picture }: { picture: string }) => ({ picture, width: 1280, height: 720, close() {} }),
  addEventListener: () => {},
  window: globalThis,
  document: { getElementById: () => null, querySelectorAll: (what: string) => (what === 'audio, video' ? [{ sinkId: site.sinkId }] : []) },
});

/** The fakes have only what our code uses. */
export const asTrack = (fake: FakeTrack): MediaStreamTrack => fake as unknown as MediaStreamTrack;
/** Lets streams and promises run dry. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};
