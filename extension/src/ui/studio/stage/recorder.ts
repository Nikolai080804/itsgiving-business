import { cropFor, recordingType, type Format } from './crop.ts';

const VIDEO_BITS = 8_000_000;

/** Records the finished picture, cut to a format, with a sound track. */
export class StageRecorder {
  #recorder: MediaRecorder;
  #cut: MediaStreamTrack;
  #parts: Blob[] = [];
  /** Also resolves when recording ends by itself because the camera went off. */
  #stopped: Promise<unknown>;
  readonly type: string;

  constructor(video: MediaStreamTrack, audio: MediaStreamTrack, format: Format) {
    const type = recordingType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error('This browser cannot record video.');
    this.type = type;
    this.#cut = cutTo(video, format);
    this.#recorder = new MediaRecorder(new MediaStream([this.#cut, audio]), { mimeType: type, videoBitsPerSecond: VIDEO_BITS });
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
    this.#cut.stop();
    return new Blob(this.#parts, { type: this.type.split(';')[0] });
  }
}

/** A second track with only the middle of every frame. */
function cutTo(video: MediaStreamTrack, format: Format): MediaStreamTrack {
  const source = video.clone();
  const output = new MediaStreamTrackGenerator({ kind: 'video' });
  const transform = new TransformStream<VideoFrame, VideoFrame>({
    transform(frame, controller) {
      const { x, y, width, height } = cropFor(frame.displayWidth, frame.displayHeight, format);
      const part = new VideoFrame(frame, { visibleRect: { x, y, width, height }, displayWidth: width, displayHeight: height });
      frame.close();
      controller.enqueue(part);
    },
  });
  new MediaStreamTrackProcessor({ track: source })
    .readable.pipeThrough(transform)
    .pipeTo(output.writable)
    .catch(() => {})
    .finally(() => source.stop());
  return output;
}
