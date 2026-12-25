/** First run: the first meme, then what to know before the first call. Both can be skipped. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { saveOnboarded } from '../../../shared/store.ts';
import { Button } from '../../components/controls.tsx';
import { Toasts } from '../../components/toast.tsx';
import type { PageProps } from '../page.tsx';
import { CameraView } from '../stage/CameraView.tsx';
import { LearnOverlay, useLearnFace } from '../stage/LearnFace.tsx';
import { useStage } from '../stage/useStage.ts';
import { BeforeCall } from './BeforeCall.tsx';

export function Welcome({ settings, change }: PageProps) {
  const [step, setStep] = useState<'meme' | 'call'>('meme');
  const stage = useStage();
  const learning = useLearnFace(stage);
  const seen = useSeen(stage.status?.lastShown != null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // Screen readers and keyboards start at the top of the next step.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const finish = async () => {
    await saveOnboarded();
    location.hash = '#stage';
  };
  const title = step === 'call' ? 'Before your first call' : seen ? 'That was your first meme' : 'Give yourself a thumbs up';

  return (
    <div class="welcome">
      <header class="studio-head">
        <span class="os-wortmarke">Meme Business</span>
        <button type="button" class="link link--quiet" onClick={() => void finish()}>
          Skip
        </button>
      </header>
      <main>
        <h1 class="os-titel-klein" tabIndex={-1} ref={heading}>
          {title}
        </h1>
        {step === 'meme' ? (
          <>
            <p class="page-lead" aria-live="polite">
              {seen ? 'Every pose has its own. Hold up both thumbs, or throw your arms in the air.' : 'Start the camera and hold your thumb up until a meme appears.'}
            </p>
            <CameraView stage={stage} mirror title="Your camera" text="The picture stays on this computer.">
              <LearnOverlay learning={learning} />
            </CameraView>
            {seen && (
              <div class="welcome-optional">
                <p>
                  Side eye has to know your resting face. <span>Optional, takes 7 seconds.</span>
                </p>
                <Button disabled={!learning.ready || learning.step.name !== 'idle'} onClick={learning.start}>
                  {learning.made ? 'Learn it again' : 'Learn my face'}
                </Button>
              </div>
            )}
          </>
        ) : (
          <BeforeCall settings={settings} change={change} />
        )}
        <div class="actions">
          {step === 'meme' ? (
            <Button
              look={seen ? 'main' : 'second'}
              disabled={learning.step.name === 'running'}
              onClick={() => {
                stage.stop();
                setStep('call');
              }}
            >
              Next
            </Button>
          ) : (
            <>
              <Button look="quiet" onClick={() => setStep('meme')}>
                Back
              </Button>
              <Button look="main" onClick={() => void finish()}>
                Open the studio
              </Button>
            </>
          )}
        </div>
      </main>
      <Toasts />
    </div>
  );
}

/** Stays true: the camera goes off later, and with it what the engine remembers. */
function useSeen(now: boolean): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (now) setSeen(true);
  }, [now]);
  return seen || now;
}
