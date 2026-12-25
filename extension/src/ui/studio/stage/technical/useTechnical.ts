/** Collects what the detector saw and paints it, for the preview and for recordings alike. */
import type { RefObject } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { LightMeter } from '../light.ts';
import type { Stage } from '../useStage.ts';
import { nearest } from './nearest.ts';
import { paint, type Picture } from './paint.ts';
import type { Context } from './pen.ts';
import { Trace } from './trace.ts';

const ROWS = 3;

export class Technical {
  readonly trace = new Trace();
  /** Average brightness of the picture, 0..255. Null until it was measured. */
  light: number | null = null;
  #rows: string[] = [];

  constructor(private readonly status: () => { held: Picture['held']; msPerLook: number }) {}

  paint = (c: Context, width: number, height: number, o: { mirror: boolean; panel: boolean }): void => {
    const traced = this.trace.at(performance.now());
    this.#rows = nearest(this.#rows, traced.fits, ROWS);
    const share = new Map<string, number>(traced.fits.map((fit) => [fit.id, fit.share]));
    paint(c, width, height, o.mirror, { traced, panel: o.panel, rows: this.#rows.map((id) => ({ id, share: share.get(id)! })), ...this.status() });
  };
}

export function useTechnical({ engine, watch }: Stage, video: RefObject<HTMLVideoElement>): Technical {
  const technical = useMemo(
    () =>
      new Technical(() => {
        const status = engine?.status();
        return { held: status?.gesture ?? null, msPerLook: status?.detectMs ?? 0 };
      }),
    [engine],
  );
  // Also while the normal view is on, so that switching shows it at once.
  useEffect(() => {
    const meter = new LightMeter();
    return watch((look) => {
      const now = performance.now();
      technical.trace.look(look, now);
      technical.light = meter.read(video.current, now);
    });
  }, [technical, watch, video]);
  return technical;
}
