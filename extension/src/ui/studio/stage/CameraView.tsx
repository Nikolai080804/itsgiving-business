/** The camera picture as others see it, or the way to switch it on. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button, Progress } from '../../components/controls.tsx';
import { gestureOf } from '../../lib/describe.ts';
import { CAMERA_PROBLEMS, type Stage } from './useStage.ts';

const Sky = () => (
  <div class="os-wolken" aria-hidden="true">
    <i style="width:60%;height:26%;left:-14%;top:12%" />
    <i style="width:70%;height:30%;right:-24%;top:4%" />
    <i style="width:44%;height:18%;left:34%;top:52%" />
  </div>
);

interface Props {
  stage: Stage;
  mirror: boolean;
  /** Explains what the camera is for, while it is off. */
  title: string;
  text: string;
  children?: ComponentChildren;
}

export function CameraView({ stage, mirror, title, text, children }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const { video: track } = stage;
  useEffect(() => {
    if (!video.current) return;
    video.current.srcObject = track && new MediaStream([track]);
  }, [track]);

  const problem = CAMERA_PROBLEMS[stage.camera];
  const held = stage.status?.gesture;
  const detector = stage.status?.detector;
  const waiting = stage.camera === 'on' && detector !== 'ready';
  return (
    <div class="camera">
      {/* Turned round by a style, so the text on memes is drawn a second time the right way round. */}
      <div class="camera-picture">
        <video ref={video} autoplay muted playsInline style={mirror ? { transform: 'scaleX(-1)' } : undefined} aria-label="Your camera with memes" />
      </div>
      {stage.camera !== 'on' && (
        <div class="camera-off os-buehne os-buehne--flach">
          <Sky />
          <h2 class="os-zwischentitel">{title}</h2>
          <p role={problem ? 'alert' : undefined}>{problem ?? text}</p>
          <Button look="main" icon="stage" disabled={stage.camera === 'starting'} onClick={() => void stage.start()}>
            {stage.camera === 'starting' ? 'Starting' : problem ? 'Try again' : 'Start camera'}
          </Button>
        </div>
      )}
      <div class="camera-chip" data-on={Boolean(held) || waiting}>
        {/* Only the words. The bar changes many times a second. */}
        <span aria-live="polite">{held ? gestureOf(held.id)?.label : detector === 'failed' ? 'Gestures did not start. Reload this page.' : 'Gestures start in a moment'}</span>
        {detector !== 'failed' && <Progress value={held?.progress ?? 0} label="Pose held" />}
      </div>
      {children}
    </div>
  );
}
