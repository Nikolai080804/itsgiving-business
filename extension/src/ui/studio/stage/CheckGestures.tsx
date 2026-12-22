/** Asks for every gesture once and says which ones this camera catches. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GESTURES, type GestureInfo } from '../../../core/gestures/catalog.ts';
import type { Settings } from '../../../shared/settings.ts';
import { Button, Progress } from '../../components/controls.tsx';
import { toast } from '../../components/toast.tsx';
import type { Library } from '../../lib/library.ts';
import { saveFile } from '../../lib/save-file.ts';
import { GestureCheck, REPORT_FORMAT, TRY_MS, type Now, type Report } from './check.ts';
import type { Stage } from './useStage.ts';

const STEP_MS = 80;

export function useGestureCheck(stage: Stage, library: Library, settings: Settings) {
  const [check, setCheck] = useState<GestureCheck | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const { watch, engine } = stage;
  const used = GESTURES.filter((g) => library.byGesture.has(g.id));

  useEffect(() => {
    if (!check || !engine) return;
    let before = 0;
    watch((frame) => check.look(frame));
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
      watch(null);
    };
  }, [check, engine, watch]);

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

  return { count: used.length, ready: stage.status?.detector === 'ready', check, now, start, stop, save };
}
export type Checking = ReturnType<typeof useGestureCheck>;

const SAID = { seen: 'Got it.', missed: 'Missed.', skipped: 'Skipped.' };

/** Lies over the lower part of the camera picture. */
export function CheckOverlay({ checking }: { checking: Checking }) {
  const { check, now, start, stop, save } = checking;
  const box = useRef<HTMLDivElement>(null);
  const done = now?.name === 'done';
  // The button just pressed is gone in the next step, and the keyboard would start at the top of the page.
  useEffect(() => {
    if (check) [...(box.current?.querySelectorAll('button') ?? [])].at(-1)?.focus();
  }, [check, done]);
  if (!check || !now) return null;
  if (now.name === 'done') {
    const seen = check.results.filter((r) => r.outcome === 'seen').length;
    const { missed } = check;
    return (
      <div class="learn" ref={box}>
        <p class="os-zwischentitel" role="status">
          {seen} of {check.gestures.length} seen.
          {missed.length > 0 && ` Missed: ${missed.map((g) => g.label.toLowerCase()).join(', ')}.`}
        </p>
        <p class="os-notiz">The report holds positions of hands, body and face as numbers. No picture, no sound.</p>
        <div class="actions">
          <Button look="quiet" onClick={save} icon="download">
            Save report
          </Button>
          {missed.length > 0 && <Button onClick={() => start(missed)}>Try missed ones again</Button>}
          <Button look="main" onClick={stop}>
            Close
          </Button>
        </div>
      </div>
    );
  }
  const trying = now.name === 'trying';
  return (
    <div class="learn check" ref={box} data-outcome={trying ? undefined : now.outcome}>
      <p class="os-notiz os-zahl">
        {now.number} of {check.gestures.length}
      </p>
      <p class="os-zwischentitel" role="status">
        {trying ? now.gesture.how : SAID[now.outcome]}
      </p>
      <Progress value={trying ? now.left / TRY_MS : 0} label="Time left" />
      <div class="actions">
        <Button look="quiet" onClick={stop}>
          Stop
        </Button>
        <Button onClick={() => check.skip(performance.now())}>Skip</Button>
      </div>
    </div>
  );
}
