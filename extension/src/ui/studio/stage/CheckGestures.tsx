/** Asks for every gesture once, says what the camera sees meanwhile, and which ones it caught. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GESTURES, type GestureInfo } from '../../../core/gestures/catalog.ts';
import type { Settings } from '../../../shared/settings.ts';
import { Button, Progress } from '../../components/controls.tsx';
import { toast } from '../../components/toast.tsx';
import type { Library } from '../../lib/library.ts';
import { saveFile } from '../../lib/save-file.ts';
import { GestureCheck, REPORT_FORMAT, TRY_MS, type Now, type Report } from './check.ts';
import { PoseDrawing } from './PoseDrawing.tsx';
import type { Technical } from './technical/useTechnical.ts';
import type { Stage } from './useStage.ts';

const STEP_MS = 80;

export function useGestureCheck(stage: Stage, library: Library, settings: Settings, technical: Technical) {
  const [check, setCheck] = useState<GestureCheck | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const { watch, engine } = stage;
  const used = GESTURES.filter((g) => library.byGesture.has(g.id));

  useEffect(() => {
    if (!check || !engine) return;
    let before = 0;
    const unwatch = watch((look) => check.look(look, performance.now(), technical.light));
    const timer = setInterval(() => {
      const held = engine.status().gesture;
      const next = check.step(held && held.progress >= 1 ? held.id : null, performance.now());
      const number = next.name === 'done' ? -1 : next.number;
      // The meme of the last gesture makes room for the next one.
      if (number !== before && before) engine.clear();
      before = number;
      setNow(next);
      if (next.name === 'done') clearInterval(timer);
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      unwatch();
    };
  }, [check, engine, watch, technical]);

  // The camera went off in the middle.
  useEffect(() => {
    if (!engine) stop();
  }, [engine]);

  function start(gestures: readonly GestureInfo[] = used) {
    setNow(null);
    setCheck(new GestureCheck(gestures, performance.now()));
  }

  function stop() {
    setCheck(null);
    setNow(null);
  }

  function save() {
    if (!check) return;
    const made = new Date();
    const report: Report = {
      format: REPORT_FORMAT,
      version: chrome.runtime.getManifest().version,
      made: made.toISOString(),
      settings: { sensitivity: settings.sensitivity },
      results: check.results,
    };
    saveFile(new Blob([JSON.stringify(report)], { type: 'application/json' }), `gesture-check-${made.toISOString().slice(0, 10)}.json`);
    toast('Saved to your downloads');
  }

  return { count: used.length, check, now, start, stop, save };
}
export type Checking = ReturnType<typeof useGestureCheck>;

const SAID = { seen: 'Got it.', missed: 'Missed.', skipped: 'Skipped.' };
/** Time to read the instruction. A hint that comes earlier tells people what they have not even tried yet. */
const QUIET_MS = 1500;

type OnTeach = (gestures: readonly GestureInfo[]) => void;

/** Beside the picture, so that hands at its lower edge stay visible. */
export function CheckPanel({ checking, mirror, onTeach }: { checking: Checking; mirror: boolean; onTeach: OnTeach }) {
  const { check, now } = checking;
  const box = useRef<HTMLElement>(null);
  const done = now?.name === 'done';
  // The button just pressed is gone in the next step, and the keyboard would start at the top of the page.
  useEffect(() => {
    if (check) [...(box.current?.querySelectorAll('button') ?? [])].at(-1)?.focus({ preventScroll: true });
  }, [check, done]);
  if (!check || !now) return null;
  return (
    <section class={`stage-side ${done ? 'check-done' : 'check'}`} ref={box} aria-label="Gesture check">
      {now.name === 'done' ? <Outcome checking={checking} check={check} mirror={mirror} onTeach={onTeach} /> : <Asking checking={checking} check={check} now={now} mirror={mirror} />}
    </section>
  );
}

function Asking({ checking, check, now, mirror }: { checking: Checking; check: GestureCheck; now: Exclude<Now, { name: 'done' }>; mirror: boolean }) {
  const { gesture } = now;
  const trying = now.name === 'trying';
  const hint = trying ? (now.left < TRY_MS - QUIET_MS ? now.hint : null) : now.why && `${now.why}.`;
  return (
    <>
      <header>
        <h2 class="os-zwischentitel">{gesture.label}</h2>
        <span class="os-notiz os-zahl">
          {now.number} of {check.gestures.length}
        </span>
      </header>
      <div class="check-pose">
        <PoseDrawing gesture={gesture.id} mirror={mirror} />
      </div>
      <Progress value={trying ? now.left / TRY_MS : 0} label="Time left" />
      <div class="check-words" data-outcome={trying ? undefined : now.outcome}>
        <p role="status">{trying ? gesture.how : SAID[now.outcome]}</p>
        <p class="check-hint" aria-live="polite">
          {hint}
        </p>
      </div>
      <div class="actions">
        <Button look="quiet" onClick={checking.stop}>
          Stop
        </Button>
        <Button onClick={() => check.skip(performance.now())}>Skip</Button>
      </div>
    </>
  );
}

function Outcome({ checking, check, mirror, onTeach }: { checking: Checking; check: GestureCheck; mirror: boolean; onTeach: OnTeach }) {
  const { missed, results } = check;
  const seen = results.filter((r) => r.outcome === 'seen').length;
  return (
    <>
      <header>
        <h2 class="os-zwischentitel" role="status">
          {seen} of {check.gestures.length} seen.
        </h2>
      </header>
      {missed.length > 0 && (
        <ul class="gestures side-scroll" aria-label="Missed">
          {missed.map((gesture) => (
            <li key={gesture.id}>
              <span class="gesture-picture">
                <PoseDrawing gesture={gesture.id} mirror={mirror} small />
              </span>
              <div>
                <p class="gesture-name">{gesture.label}</p>
                <p class="os-notiz">{results.find((r) => r.gesture === gesture.id)?.why ?? 'The camera saw nothing like it'}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div class="check-end">
        {missed.length > 0 && (
          <>
            <Button
              look="main"
              onClick={() => {
                checking.stop();
                onTeach(missed);
              }}
            >
              Teach my way
            </Button>
            <Button onClick={() => checking.start(missed)}>Try again</Button>
          </>
        )}
        <Button icon="download" onClick={checking.save}>
          Save report
        </Button>
        <Button look={missed.length ? 'quiet' : 'main'} onClick={checking.stop}>
          Close
        </Button>
        <p class="os-notiz">The report holds positions as numbers. No picture, no sound.</p>
      </div>
    </>
  );
}
