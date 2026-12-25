import { useEffect, useState } from 'preact/hooks';
import { SPEECH } from '../../../shared/features.ts';
import { Button, IconButton, Switch } from '../../components/controls.tsx';
import { PageHead, type PageProps } from '../page.tsx';
import { CameraView } from './CameraView.tsx';
import { CheckOverlay, useGestureCheck } from './CheckGestures.tsx';
import type { Format } from './crop.ts';
import { GestureList } from './GestureList.tsx';
import { LearnOverlay, useLearnFace } from './LearnFace.tsx';
import { NumbersPanel } from './NumbersPanel.tsx';
import { RecordBar } from './RecordBar.tsx';
import { ShowMeme } from './ShowMeme.tsx';
import { SpeechTest } from './SpeechTest.tsx';
import { useStage } from './useStage.ts';

/** Kept while the studio is open, also when another page is looked at. */
let triedBefore: ReadonlySet<string> = new Set();

export function StagePage({ settings, library }: PageProps) {
  const [mirror, setMirror] = useState(true);
  const [format, setFormat] = useState<Format>('16:9');
  const stage = useStage(format);
  const [recording, setRecording] = useState(false);
  const [tried, setTried] = useState(triedBefore);
  const learning = useLearnFace(stage);
  const checking = useGestureCheck(stage, library, settings);
  const busy = learning.step.name !== 'idle' || checking.check !== null;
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

  return (
    <>
      <PageHead title="Stage." more="Practise without a call." />
      <div class="stage">
        <div class="stage-main">
          <CameraView
            stage={stage}
            mirror={mirror}
            title="See it before others do"
            text="The picture stays on this computer. The camera goes off when you leave this page."
          >
            <LearnOverlay learning={learning} />
            <CheckOverlay checking={checking} />
          </CameraView>
          <div class="stage-bar">
            <RecordBar stage={stage} format={format} onFormat={setFormat} onRecording={setRecording} />
            <label class="inline-switch">
              <Switch label="Mirror the preview" checked={mirror} onChange={setMirror} />
              <span class="os-text-klein">Mirror</span>
            </label>
            <span class="end">
              <IconButton icon="shuffle" label="Random meme" disabled={!engine} onClick={() => engine?.random()} />
              <IconButton icon="clear" label="Clear screen" disabled={!engine} onClick={() => engine?.clear()} />
              <Button look="quiet" icon="exit" disabled={!engine} onClick={stop}>
                Camera off
              </Button>
            </span>
          </div>
          <div class="learn-row">
            <Button icon="check" disabled={!checking.ready || busy} onClick={() => checking.start()}>
              Check my gestures
            </Button>
            <p class="os-notiz">Asks for {checking.count} gestures, one by one, and shows which ones your camera catches.</p>
          </div>
          <div class="learn-row">
            <Button icon="face" disabled={!learning.ready || busy} onClick={learning.start}>
              Learn my face
            </Button>
            <p class="os-notiz">
              {learning.made
                ? `Learned on ${new Date(learning.made).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Do it again when faces fire by mistake.`
                : 'Takes 7 seconds. Side eye is read against your resting face.'}
            </p>
          </div>
          <ShowMeme library={library} onShow={engine && engine.fire} />
          {SPEECH && <SpeechTest library={library} settings={settings} onSay={engine && engine.say} />}
          <NumbersPanel status={status} numbers={stage.numbers} />
        </div>
        <GestureList library={library} held={held} tried={tried} />
      </div>
    </>
  );
}
