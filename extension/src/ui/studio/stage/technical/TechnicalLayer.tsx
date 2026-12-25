/** Lies over the preview. Drawn once for every new picture of the camera and never in between. */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Technical } from './useTechnical.ts';

/** More pixels cost time and show nothing more. */
const MOST_PIXELS_ACROSS = 1920;

interface Props {
  video: RefObject<HTMLVideoElement>;
  technical: Technical;
  mirror: boolean;
  /** Then the panel of the recording is shown here, too. */
  recording: boolean;
}

export function TechnicalLayer({ video, technical, mirror, recording }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const [picture, layer] = [video.current, canvas.current];
    const c = layer?.getContext('2d');
    if (!picture || !layer || !c) return;
    let waiting = 0;
    // Kept, because asking for the size while drawing makes the browser lay out the whole page first.
    let room = { width: picture.clientWidth, height: picture.clientHeight };
    const sizes = new ResizeObserver(() => (room = { width: picture.clientWidth, height: picture.clientHeight }));
    sizes.observe(picture);
    const draw = () => {
      waiting = picture.requestVideoFrameCallback(draw);
      const { videoWidth, videoHeight } = picture;
      if (!videoWidth || !room.width) return;
      // The canvas has the shape of the picture and is fitted into the frame the same way.
      const fit = Math.min(room.width / videoWidth, room.height / videoHeight) * devicePixelRatio;
      const scale = Math.min(fit, MOST_PIXELS_ACROSS / videoWidth);
      const [width, height] = [Math.round(videoWidth * scale), Math.round(videoHeight * scale)];
      if (layer.width !== width || layer.height !== height) Object.assign(layer, { width, height });
      else c.clearRect(0, 0, width, height);
      technical.paint(c, width, height, { mirror, panel: recording });
    };
    waiting = picture.requestVideoFrameCallback(draw);
    return () => {
      sizes.disconnect();
      picture.cancelVideoFrameCallback(waiting);
    };
  }, [video, technical, mirror, recording]);
  return <canvas ref={canvas} class="technical-layer" aria-hidden="true" />;
}
