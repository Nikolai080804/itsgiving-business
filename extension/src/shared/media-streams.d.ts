/** Chrome-only stream types that TypeScript does not ship. */
interface MediaStreamTrackProcessorInit {
  track: MediaStreamTrack;
  maxBufferSize?: number;
}
declare class MediaStreamTrackProcessor<T = VideoFrame> {
  constructor(init: MediaStreamTrackProcessorInit);
  readonly readable: ReadableStream<T>;
}
declare class MediaStreamTrackGenerator<T = VideoFrame> extends MediaStreamTrack {
  constructor(init: { kind: 'video' | 'audio' });
  readonly writable: WritableStream<T>;
}
interface Window {
  MediaStreamTrackProcessor?: typeof MediaStreamTrackProcessor;
  MediaStreamTrackGenerator?: typeof MediaStreamTrackGenerator;
}
