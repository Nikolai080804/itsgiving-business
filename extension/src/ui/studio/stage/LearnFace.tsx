/** Learns the user's resting face, so that faces are read against it. */
import { useEffect, useState } from 'preact/hooks';
import { BaselineCollector } from '../../../core/baseline.ts';
import type { StoredBaseline } from '../../../shared/settings.ts';
import { loadBaseline, saveBaseline } from '../../../shared/store.ts';
import { Button, Progress } from '../../components/controls.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import type { Stage } from './useStage.ts';

const LEARN_MS = 7000;
/** A slow computer sees fewer pictures per second and gets this much longer to see enough. */
const EXTRA_MS = 8000;
const NOT_SEEN = 'Your face was not in the picture long enough. Sit in front of the camera and try again.';

type Step = { name: 'idle' } | { name: 'running'; left: number } | { name: 'problem'; text: string; result: StoredBaseline | null };

export function useLearnFace(stage: Stage, onDone?: () => void) {
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [made, setMade] = useState<string | null>(null);
  const running = step.name === 'running';
  const { watchFace } = stage;

  useEffect(() => {
    void loadBaseline().then((b) => setMade(b?.made ?? null));
  }, []);

  const keep = async (result: StoredBaseline) => {
    await saveBaseline(result);
    setMade(result.made);
    setStep({ name: 'idle' });
    toast('Learned your resting face');
    onDone?.();
  };

  useEffect(() => {
    if (!running) return;
    const collector = new BaselineCollector();
    const end = performance.now() + LEARN_MS;
    watchFace((face) => face && collector.add(face));
    const timer = setInterval(() => {
      const left = end - performance.now();
      if (left > 0) return setStep({ name: 'running', left });
      const result = collector.finish(new Date());
      if (!result && left > -EXTRA_MS) return;
      clearInterval(timer);
      const warnings = result ? collector.warnings() : [NOT_SEEN];
      if (result && !warnings.length) void keep(result).catch(toastError);
      else setStep({ name: 'problem', text: warnings.join(' '), result });
    }, 100);
    return () => {
      clearInterval(timer);
      watchFace(null);
    };
  }, [running, watchFace]);

  // The camera went off in the middle.
  useEffect(() => {
    if (!stage.video) setStep({ name: 'idle' });
  }, [stage.video]);

  return {
    step,
    made,
    ready: stage.status?.detector === 'ready',
    start: () => setStep({ name: 'running', left: LEARN_MS }),
    cancel: () => setStep({ name: 'idle' }),
    keep: (result: StoredBaseline) => void keep(result).catch(toastError),
  };
}
export type Learning = ReturnType<typeof useLearnFace>;

/** Lies over the camera picture while learning. */
export function LearnOverlay({ learning }: { learning: Learning }) {
  const { step } = learning;
  if (step.name === 'idle') return null;
  if (step.name === 'running') {
    return (
      <div class="learn">
        <p class="os-titel os-zahl" aria-hidden="true">
          {Math.ceil(step.left / 1000)}
        </p>
        <p role="status">Look bored. Do not talk or smile for {LEARN_MS / 1000} seconds.</p>
        <Progress value={1 - step.left / LEARN_MS} label="Learning your face" />
        <Button onClick={learning.cancel}>Cancel</Button>
      </div>
    );
  }
  const { result } = step;
  return (
    <div class="learn">
      <p role="alert">{step.text}</p>
      <div class="actions">
        <Button look="quiet" onClick={learning.cancel}>
          Cancel
        </Button>
        {result && <Button onClick={() => learning.keep(result)}>Use it anyway</Button>}
        <Button look="main" onClick={learning.start}>
          Try again
        </Button>
      </div>
    </div>
  );
}
