import { recordingType } from './crop.ts';

type Draw = (c: OffscreenCanvasRenderingContext2D, width: number, height: number) => void;
export interface Over {
  /** How much later every frame goes into the file, in ms. What is drawn over it may need that time. */
  delayMs: number;
  /** Called for every frame with the time it was taken. Draws on it when it goes into the file. */
  draw(taken: number): Draw | null;
}

const VIDEO_BITS = 8_000_000;

/** Records what is seen: the finished picture, with whatever the view draws over it, and a sound track. */
export class StageRecorder {
  #recorder: MediaRecorder;
  #picture: MediaStreamTrack;
  #parts: Blob[] = [];
  readonly #delayMs: number;
  /** Also resolves when recording ends by itself because the camera went off. */
  #stopped: Promise<unknown>;
  readonly type: string;

  constructor(video: MediaStreamTrack, audio: MediaStreamTrack, over: Over) {
    const type = recordingType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error('This browser cannot record video.');
    this.type = type;
    this.#delayMs = over.delayMs;
    this.#picture = oneKind(video.clone(), over);
    this.#recorder = new MediaRecorder(new MediaStream([this.#picture, audio]), { mimeType: type, videoBitsPerSecond: VIDEO_BITS });
    this.#recorder.ondataavailable = (event) => {
      if (event.data.size) this.#parts.push(event.data);
    };
    this.#stopped = new Promise((resolve) => {
      this.#recorder.onstop = resolve;
    });
    this.#recorder.start(1000);
  }

  async stop(): Promise<Blob> {
    // The last moment is still on its way into the file.
    if (this.#delayMs && this.#picture.readyState === 'live') await new Promise((resolve) => setTimeout(resolve, this.#delayMs));
    if (this.#recorder.state !== 'inactive') this.#recorder.stop();
    await this.#stopped;
    this.#picture.stop();
    return new Blob(this.#parts, { type: this.type.split(';')[0] });
  }
}

interface Held {
  c: OffscreenCanvasRenderingContext2D;
  at: number;
  draw: Draw | null;
}

/**
 * The engine passes camera frames through untouched and draws the ones with a meme itself. Those two differ
 * in colour space, and the camera may change its size. A file holds one kind only, so every frame is
 * redrawn in the size of the first. With a delay, frames wait here as pictures of our own: a camera has
 * only a handful of frames and stops when they are not given back.
 */
function oneKind(source: MediaStreamTrack, { delayMs, draw }: Over): MediaStreamTrack {
  const output = new MediaStreamTrackGenerator({ kind: 'video' });
  const size = { width: 0, height: 0 };
  const waiting: Held[] = [];
  const free: Held['c'][] = [];
  /** From the clock of the camera to performance.now(), by the frame that got here fastest. */
  let clock = Infinity;
  const redraw = new TransformStream<VideoFrame, VideoFrame>({
    transform(frame, controller) {
      const now = performance.now();
      const { timestamp } = frame;
      const duration = frame.duration ?? undefined;
      clock = Math.min(clock, now - timestamp / 1000);
      const at = timestamp / 1000 + clock;
      if (!size.width) Object.assign(size, { width: frame.displayWidth, height: frame.displayHeight });
      const c = free.pop() ?? new OffscreenCanvas(size.width, size.height).getContext('2d', { alpha: false })!;
      c.drawImage(frame, 0, 0, size.width, size.height);
      frame.close();
      waiting.push({ c, at, draw: draw(at) });
      let due: Held | null = null;
      while (waiting.length && waiting[0]!.at <= at - delayMs) {
        if (due) free.push(due.c);
        due = waiting.shift()!;
      }
      if (!due) return;
      due.draw?.(due.c, size.width, size.height);
      // With the time of the frame that is here now, so picture and sound stay equally late.
      controller.enqueue(new VideoFrame(due.c.canvas, { timestamp, duration }));
      free.push(due.c);
    },
  });
  new MediaStreamTrackProcessor({ track: source })
    .readable.pipeThrough(redraw)
    .pipeTo(output.writable)
    .catch(() => {}) // recording has ended
    .finally(() => source.stop());
  return output;
}
