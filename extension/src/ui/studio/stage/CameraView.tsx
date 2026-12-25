/** The camera picture as others see it, or the way to switch it on. Nothing of ours is written on it. */
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button, Progress } from '../../components/controls.tsx';
import { gestureOf } from '../../lib/describe.ts';
import { TechnicalLayer } from './technical/TechnicalLayer.tsx';
import type { Technical } from './technical/useTechnical.ts';
import { CAMERA_PROBLEMS, type Stage } from './useStage.ts';
import './stage.css';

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
  /** On the right above the picture. */
  tools?: ComponentChildren;
  /** Draws what the detector sees over the picture. */
  technical?: Technical | null;
  recording?: boolean;
  video?: RefObject<HTMLVideoElement>;
  children?: ComponentChildren;
}

export function CameraView({ stage, mirror, title, text, tools, technical, recording = false, video: given, children }: Props) {
  const own = useRef<HTMLVideoElement>(null);
  const video = given ?? own;
  const { video: track } = stage;
  useEffect(() => {
    if (!video.current) return;
    video.current.srcObject = track && new MediaStream([track]);
  }, [track, video]);

  const problem = CAMERA_PROBLEMS[stage.camera];
  return (
    <div class="camera-block">
      <div class="camera-head">
        <PoseLine stage={stage} />
        {tools}
      </div>
      <div class="camera">
        {/* Turned round by a style, so the text on memes is drawn a second time the right way round. */}
        <div class="camera-picture">
          <video ref={video} autoplay muted playsInline style={mirror ? { transform: 'scaleX(-1)' } : undefined} aria-label="Your camera with memes" />
        </div>
        {technical && stage.video && <TechnicalLayer video={video} technical={technical} mirror={mirror} recording={recording} />}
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
        {children}
      </div>
    </div>
  );
}

/** What is being held, above the picture. Empty while the camera is off, so that nothing jumps. */
function PoseLine({ stage }: { stage: Stage }) {
  const held = stage.status?.gesture;
  const detector = stage.status?.detector;
  const words = () => {
    if (stage.camera !== 'on') return '';
    if (detector === 'failed') return 'Gestures did not start. Reload this page.';
    if (detector !== 'ready') return 'Gestures start in a moment';
    return held ? gestureOf(held.id)?.label : 'Hold a gesture';
  };
  return (
    <div class="pose-line" data-held={Boolean(held)}>
      {/* Only the words. The bar changes many times a second. */}
      <span aria-live="polite">{words()}</span>
      {held && <Progress value={held.progress} label="Pose held" />}
    </div>
  );
}
