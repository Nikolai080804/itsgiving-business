import { recordingType } from './crop.ts';

/** Draws on top of a finished picture. Called for every frame. */
export type DrawOver = (c: OffscreenCanvasRenderingContext2D, width: number, height: number) => void;

const VIDEO_BITS = 8_000_000;

/** Records what is seen: the finished picture, with whatever the view draws over it, and a sound track. */
export class StageRecorder {
  #recorder: MediaRecorder;
  #picture: MediaStreamTrack;
  #parts: Blob[] = [];
  /** Also resolves when recording ends by itself because the camera went off. */
  #stopped: Promise<unknown>;
  readonly type: string;

  constructor(video: MediaStreamTrack, audio: MediaStreamTrack, drawOver: DrawOver) {
    const type = recordingType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error('This browser cannot record video.');
    this.type = type;
    this.#picture = oneKind(video.clone(), drawOver);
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
    if (this.#recorder.state !== 'inactive') this.#recorder.stop();
    await this.#stopped;
    this.#picture.stop();
    return new Blob(this.#parts, { type: this.type.split(';')[0] });
  }
}

/**
 * The engine passes camera frames through untouched and draws the ones with a meme itself. Those two differ
 * in colour space, and the camera may change its size. A file holds one kind only, so every frame is
 * redrawn in the size of the first.
 */
function oneKind(source: MediaStreamTrack, drawOver: DrawOver): MediaStreamTrack {
  const output = new MediaStreamTrackGenerator({ kind: 'video' });
  let canvas: OffscreenCanvas | null = null;
  const redraw = new TransformStream<VideoFrame, VideoFrame>({
    transform(frame, controller) {
      canvas ??= new OffscreenCanvas(frame.displayWidth, frame.displayHeight);
      const c = canvas.getContext('2d', { alpha: false })!;
      c.drawImage(frame, 0, 0, canvas.width, canvas.height);
      drawOver(c, canvas.width, canvas.height);
      controller.enqueue(new VideoFrame(canvas, { timestamp: frame.timestamp, duration: frame.duration ?? undefined }));
      frame.close();
    },
  });
  new MediaStreamTrackProcessor({ track: source })
    .readable.pipeThrough(redraw)
    .pipeTo(output.writable)
    .catch(() => {}) // recording has ended
    .finally(() => source.stop());
  return output;
}
