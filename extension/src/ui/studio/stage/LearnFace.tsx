/** Learns the user's resting face, so that faces are read against it. */
import { useEffect, useRef, useState } from 'preact/hooks';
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

type Step = { name: 'idle' } | { name: 'running'; /** 0 in the extra time. */ left: number } | { name: 'problem'; text: string; result: StoredBaseline | null };

export function useLearnFace(stage: Stage, onDone?: () => void) {
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [made, setMade] = useState<string | null>(null);
  /** The button that started it, to get the focus back. */
  const opener = useRef<Element | null>(null);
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
      if (!result && left > -EXTRA_MS) return setStep({ name: 'running', left: 0 });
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
    opener,
    start: () => {
      if (step.name === 'idle') opener.current = document.activeElement;
      setStep({ name: 'running', left: LEARN_MS });
    },
    cancel: () => setStep({ name: 'idle' }),
    keep: (result: StoredBaseline) => void keep(result).catch(toastError),
  };
}
export type Learning = ReturnType<typeof useLearnFace>;

/** Lies over the camera picture while learning. */
export function LearnOverlay({ learning }: { learning: Learning }) {
  const { step, opener } = learning;
  const box = useRef<HTMLDivElement>(null);
  // The button just pressed is off or gone in the next step, and the keyboard would start at the top of the page.
  useEffect(() => {
    if (step.name !== 'idle') [...(box.current?.querySelectorAll('button') ?? [])].at(-1)?.focus();
    else if (document.activeElement === document.body && opener.current instanceof HTMLElement) opener.current.focus();
  }, [step.name, opener]);
  if (step.name === 'idle') return null;
  if (step.name === 'running') {
    return (
      <div class="learn" ref={box}>
        <p class="os-titel os-zahl" aria-hidden="true">
          {Math.ceil(step.left / 1000)}
        </p>
        <p role="status">{step.left > 0 ? `Look bored. Do not talk or smile for ${LEARN_MS / 1000} seconds.` : 'Still looking for your face.'}</p>
        <Progress value={1 - step.left / LEARN_MS} label="Learning your face" />
        <Button onClick={learning.cancel}>Cancel</Button>
      </div>
    );
  }
  const { result } = step;
  return (
    <div class="learn" ref={box}>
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
