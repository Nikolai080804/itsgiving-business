import { cropFor, type Format } from './crop.ts';

/**
 * A track with only the middle of every camera frame. It sits before the engine, so memes are placed
 * inside the part that is recorded. The format can change while it runs.
 */
export function cutCamera(camera: MediaStreamTrack, format: () => Format): MediaStreamTrack {
  const output = new MediaStreamTrackGenerator({ kind: 'video' });
  const transform = new TransformStream<VideoFrame, VideoFrame>({
    transform(frame, controller) {
      const { displayWidth, displayHeight } = frame;
      const { x, y, width, height } = cropFor(displayWidth, displayHeight, format());
      if (width === displayWidth && height === displayHeight) return controller.enqueue(frame);
      const part = new VideoFrame(frame, { visibleRect: { x, y, width, height }, displayWidth: width, displayHeight: height });
      frame.close();
      controller.enqueue(part);
    },
  });
  new MediaStreamTrackProcessor({ track: camera })
    .readable.pipeThrough(transform)
    .pipeTo(output.writable)
    .catch(() => {}) // the picture was stopped
    .finally(() => camera.stop());
  return output;
}
