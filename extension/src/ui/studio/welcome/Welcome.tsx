/** First run: camera check, resting face, what is on. Every step can be skipped. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { saveOnboarded } from '../../../shared/store.ts';
import { Button, SwitchRow } from '../../components/controls.tsx';
import { Toasts } from '../../components/toast.tsx';
import type { PageProps } from '../page.tsx';
import { CameraView } from '../stage/CameraView.tsx';
import { LearnOverlay, useLearnFace } from '../stage/LearnFace.tsx';
import { useStage } from '../stage/useStage.ts';

const STEPS = [
  { title: 'Check your camera', text: 'Give a thumbs up once you see yourself. A meme should appear.' },
  { title: 'Learn your resting face', text: 'Seven seconds of looking bored. Faces like side eye are read against it.' },
  { title: 'Choose what is on', text: "Click our icon in Chrome's toolbar to change this later. Sounds need to be on before you join." },
] as const;

export function Welcome({ settings, change }: PageProps) {
  const [step, setStep] = useState(0);
  const stage = useStage();
  const learning = useLearnFace(stage, () => {
    stage.stop();
    setStep(2);
  });
  const { title, text } = STEPS[step]!;
  const heading = useRef<HTMLHeadingElement>(null);
  // Screen readers and keyboards start at the top of each step.
  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  const next = () => {
    if (step === 1) stage.stop();
    setStep(step + 1);
  };
  const finish = async () => {
    await saveOnboarded();
    location.hash = '#stage';
  };

  return (
    <div class="welcome">
      <header class="studio-head">
        <span class="os-wortmarke">This could've been a meme</span>
        <button type="button" class="link" onClick={() => void finish()}>
          Skip the setup
        </button>
      </header>
      <main>
        <p class="os-notiz os-zahl">
          Step {step + 1} of {STEPS.length}
        </p>
        <h1 class="os-titel-klein" tabIndex={-1} ref={heading}>
          {title}
        </h1>
        <p class="page-lead">{text}</p>

        {step < 2 ? (
          <CameraView stage={stage} mirror title="Your camera, with memes" text="The picture stays on this computer.">
            <LearnOverlay learning={learning} />
          </CameraView>
        ) : (
          <div class="welcome-switches">
            <SwitchRow title="Gestures and faces" hint="Hold a pose for half a second and its meme appears." checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
            <SwitchRow
              title="Speech"
              hint='Say "buy high, sell low" or "What would Gordon Gekko say?". Uses your microphone. Chrome loads a speech pack once.'
              checked={settings.voice}
              onChange={(voice) => change({ voice })}
            />
            <SwitchRow title="Sounds" hint="Memes make noise, and everyone in the call hears it." checked={settings.sounds} onChange={(sounds) => change({ sounds })} />
            <p class="os-notiz">Pin our icon first: puzzle icon in Chrome's toolbar, then the pin next to "This could've been a meme".</p>
          </div>
        )}

        <div class="actions">
          {step > 0 && (
            <Button look="quiet" icon="back" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step === 1 && (
            <Button look="second" disabled={learning.step.name === 'running'} onClick={next}>
              Do this later
            </Button>
          )}
          {step === 0 && (
            <Button look={stage.camera === 'on' ? 'main' : 'second'} onClick={next}>
              Next
            </Button>
          )}
          {step === 1 && stage.camera === 'on' && (
            <Button look="main" disabled={!learning.ready || learning.step.name !== 'idle'} onClick={learning.start}>
              Learn my face
            </Button>
          )}
          {step === 2 && (
            <Button look="main" onClick={() => void finish()}>
              Open the stage
            </Button>
          )}
        </div>
      </main>
      <Toasts />
    </div>
  );
}
