import { useEffect, useRef, useState } from 'preact/hooks';
import { SPEECH } from '../../../shared/features.ts';
import { Button, Choice, Switch } from '../../components/controls.tsx';
import { PageHead, type PageProps } from '../page.tsx';
import { CameraView } from './CameraView.tsx';
import { CheckPanel, useGestureCheck } from './CheckGestures.tsx';
import type { Format } from './crop.ts';
import { GestureList } from './GestureList.tsx';
import { LearnOverlay, useLearnFace } from './LearnFace.tsx';
import { RecordBar } from './RecordBar.tsx';
import { ShowMeme } from './ShowMeme.tsx';
import { SpeechTest } from './SpeechTest.tsx';
import { Readout } from './technical/Readout.tsx';
import { useTechnical } from './technical/useTechnical.ts';
import { useView, type View } from './technical/view.ts';
import { useStage } from './useStage.ts';

/** Kept while the studio is open, also when another page is looked at. */
let triedBefore: ReadonlySet<string> = new Set();

const VIEWS: { value: View; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'technical', label: 'Technical' },
];

export function StagePage({ settings, library }: PageProps) {
  const [mirror, setMirror] = useState(true);
  const [format, setFormat] = useState<Format>('16:9');
  const [view, setView] = useView();
  const video = useRef<HTMLVideoElement>(null);
  const stage = useStage(format);
  const technical = useTechnical(stage, video);
  const [recording, setRecording] = useState(false);
  const [tried, setTried] = useState(triedBefore);
  const learning = useLearnFace(stage);
  const checking = useGestureCheck(stage, library, settings, technical);
  const { stop, engine, status } = stage;
  const held = status?.gesture ?? null;
  const done = held && held.progress >= 1 ? held.id : null;

  useEffect(() => {
    if (!done || tried.has(done)) return;
    triedBefore = new Set([...tried, done]);
    setTried(triedBefore);
  }, [done, tried]);

  // Nobody looks at the picture in a hidden tab, so the camera goes off, except for a recording.
  useEffect(() => {
    if (recording) return;
    const onChange = () => document.hidden && stop();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [recording, stop]);

  const side = () => {
    if (checking.now) return <CheckPanel checking={checking} mirror={mirror} />;
    if (view === 'technical') return <Readout stage={stage} technical={technical} library={library} />;
    return <GestureList library={library} held={held?.id ?? null} tried={tried} mirror={mirror} />;
  };

  return (
    <>
      <PageHead title="Stage." more="Practise without a call." />
      <div class="stage" data-checking={checking.now !== null}>
        <div class="stage-main">
          <CameraView
            stage={stage}
            mirror={mirror}
            title="See it before others do"
            text="The picture stays on this computer. The camera goes off when you leave this page."
            tools={<Choice label="View" value={view} options={VIEWS} onChange={setView} />}
            technical={view === 'technical' ? technical : null}
            recording={recording}
            video={video}
          >
            <LearnOverlay learning={learning} />
          </CameraView>
          {stage.camera === 'on' && (
            <div class="stage-bar">
              <RecordBar stage={stage} format={format} onFormat={setFormat} onRecording={setRecording} technical={technical} measuring={view === 'technical'} />
              <Button look="quiet" icon="exit" onClick={stop}>
                Camera off
              </Button>
            </div>
          )}
          <Jobs stage={stage} learning={learning} checking={checking} />
          <details class="stage-more">
            <summary>More</summary>
            <div>
              <ShowMeme library={library} engine={engine} />
              <label class="inline-switch">
                <Switch label="Mirror the preview" checked={mirror} onChange={setMirror} />
                <span class="os-text-klein">Mirror the preview. Others always see you the right way round.</span>
              </label>
              {SPEECH && <SpeechTest library={library} settings={settings} onSay={engine && engine.say} />}
            </div>
          </details>
        </div>
        {side()}
      </div>
    </>
  );
}

type Job = 'check' | 'learn';

/** The two things to do here. With the camera off, a click starts it first. */
function Jobs({ stage, learning, checking }: { stage: ReturnType<typeof useStage>; learning: ReturnType<typeof useLearnFace>; checking: ReturnType<typeof useGestureCheck> }) {
  const [next, setNext] = useState<Job | null>(null);
  const { camera, start } = stage;
  const ready = stage.status?.detector === 'ready';
  const busy = learning.step.name !== 'idle' || checking.check !== null;
  const begin = (job: Job) => {
    if (camera !== 'on') void start();
    setNext(job);
  };
  useEffect(() => {
    if (!next || (camera !== 'on' && camera !== 'starting')) return;
    if (!ready) return;
    setNext(null);
    if (next === 'check') checking.start();
    else learning.start();
  }, [next, camera, ready]);
  // The camera could not be started.
  useEffect(() => {
    if (camera !== 'on' && camera !== 'starting' && camera !== 'off') setNext(null);
  }, [camera]);
  const off = busy || next !== null || (!ready && (camera === 'on' || camera === 'starting'));
  return (
    <div class="jobs">
      <div>
        <Button icon="check" disabled={off} onClick={() => begin('check')}>
          Check my gestures
        </Button>
        <p class="os-notiz">Asks for {checking.count} gestures one by one and says why one is missed.</p>
      </div>
      <div>
        <Button icon="face" disabled={off} onClick={() => begin('learn')}>
          Learn my face
        </Button>
        <p class="os-notiz">
          {learning.made
            ? `Learned on ${new Date(learning.made).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Do it again when faces fire by mistake.`
            : 'Takes 7 seconds. Side eye is read against your resting face.'}
        </p>
      </div>
    </div>
  );
}
