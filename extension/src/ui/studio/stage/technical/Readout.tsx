/** Beside the picture in the technical view: how close every gesture is, and how fast the detector works. */
import { useEffect, useRef } from 'preact/hooks';
import { GESTURES } from '../../../../core/gestures/catalog.ts';
import type { Library } from '../../../lib/library.ts';
import type { Stage } from '../useStage.ts';
import type { Technical } from './useTechnical.ts';

const NONE = '0.00';
const HEAD: Record<string, string> = { live: 'seen', recent: 'hidden, remembered', body: 'guessed from the shoulders', none: 'not seen' };

export function Readout({ stage, technical, library }: { stage: Stage; technical: Technical; library: Library }) {
  const used = GESTURES.filter((g) => library.byGesture.has(g.id));
  const list = useRef<HTMLUListElement>(null);
  const facts = useRef<HTMLDListElement>(null);
  const { watch, status } = stage;

  // Written straight into the page: a dozen bars, ten times a second, are not worth a new build of the page each time.
  useEffect(() => {
    const rows = new Map([...(list.current?.children ?? [])].map((row) => [(row as HTMLElement).dataset.id!, row as HTMLElement]));
    const show = (id: string, share: number) => {
      const row = rows.get(id);
      if (!row) return;
      row.dataset.on = String(share >= 1);
      row.style.setProperty('--share', String(share));
      row.lastElementChild!.textContent = share.toFixed(2);
    };
    const fact = (name: string, value: string) => {
      const place = facts.current?.querySelector(`[data-fact="${name}"]`);
      if (place && place.textContent !== value) place.textContent = value;
    };
    const end = watch(({ frame, reading }) => {
      for (const { id, share } of reading.fits) show(id, share);
      const { looksPerSecond } = technical.trace.at(performance.now());
      fact('pace', looksPerSecond.toFixed(1));
      fact('face', HEAD[String(reading.debug.head)] ?? String(reading.debug.head));
      fact('hands', frame.hands.length ? frame.hands.map((hand) => hand.side.toLowerCase()).join(', ') : 'none');
      fact('light', technical.light === null ? '' : `${Math.round((technical.light / 255) * 100)} %`);
    });
    return () => {
      end();
      for (const id of rows.keys()) show(id, 0);
    };
  }, [watch, technical, used.length]);

  return (
    <section class="stage-side" aria-label="How close each gesture is">
      <header>
        <h2 class="os-zwischentitel">How close</h2>
        <span class="os-notiz">Fires at 1.00</span>
      </header>
      <div class="side-scroll">
        <ul class="shares" ref={list}>
          {used.map(({ id, label }) => (
            <li key={id} data-id={id} data-held={status?.gesture?.id === id}>
              <span>{label}</span>
              <i aria-hidden="true" />
              <b>{NONE}</b>
            </li>
          ))}
        </ul>
        <dl class="facts" ref={facts}>
          <div>
            <dt>Looks per second</dt>
            <dd data-fact="pace">0.0</dd>
          </div>
          <div>
            <dt>Time per look</dt>
            <dd>{status?.detectMs ?? 0} ms</dd>
          </div>
          <div>
            <dt>Face</dt>
            <dd data-fact="face">not seen</dd>
          </div>
          <div>
            <dt>Hands</dt>
            <dd data-fact="hands">none</dd>
          </div>
          <div>
            <dt>Brightness</dt>
            <dd data-fact="light" />
          </div>
        </dl>
        {status?.error && <p class="os-notiz readout-problem">Last problem: {status.error}</p>}
      </div>
    </section>
  );
}
