/** Collects what the detector saw and paints it, for the preview and for recordings alike. */
import type { RefObject } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { LightMeter } from '../light.ts';
import type { Stage } from '../useStage.ts';
import { nearest } from './nearest.ts';
import { paint, type Picture } from './paint.ts';
import type { Context } from './pen.ts';
import { delayFor, Replay } from './replay.ts';
import { Trace, type Look, type Traced } from './trace.ts';

const ROWS = 3;
type Status = Pick<Picture, 'held' | 'msPerLook'>;
/** Draws what belongs to one frame, later, when the look after it is known. */
export type PaintLater = (c: Context, width: number, height: number) => void;

export class Technical {
  readonly trace = new Trace();
  /** Average brightness of the picture, 0..255. Null until it was measured. */
  light: number | null = null;
  #replay: Replay | null = null;
  #last: Look | null = null;
  #rows = { live: [] as string[], recorded: [] as string[] };

  constructor(private readonly status: () => Status) {}

  look(look: Look, now: number): void {
    this.trace.look(look, now);
    this.#last = look;
    this.#replay?.look(look);
  }

  paint = (c: Context, width: number, height: number, o: { mirror: boolean; panel: boolean }): void => {
    this.#draw(c, width, height, 'live', this.trace.at(performance.now()), o, this.status());
  };

  /** How much later a recording should show each frame, so that everything drawn fits it. */
  get delayMs(): number {
    return delayFor(this.trace.at(performance.now()).looksPerSecond, this.status().msPerLook);
  }

  startRecording(): void {
    this.#replay = new Replay();
    // So that the first frames are not without anything.
    if (this.#last) this.#replay.look(this.#last);
  }

  endRecording(): void {
    this.#replay = null;
  }

  /** For a frame that has just come in. `taken` is its time, on the clock of performance.now(). */
  later(taken: number): PaintLater {
    const status = this.status();
    return (c, width, height) => {
      if (this.#replay) this.#draw(c, width, height, 'recorded', this.#replay.at(taken), { mirror: false, panel: true }, status);
    };
  }

  #draw(c: Context, width: number, height: number, where: 'live' | 'recorded', traced: Traced, o: { mirror: boolean; panel: boolean }, status: Status): void {
    const rows = (this.#rows[where] = nearest(this.#rows[where], traced.fits, ROWS));
    const share = new Map<string, number>(traced.fits.map((fit) => [fit.id, fit.share]));
    paint(c, width, height, o.mirror, { traced, panel: o.panel, rows: rows.map((id) => ({ id, share: share.get(id)! })), ...status });
  }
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
      technical.look(look, now);
      technical.light = meter.read(video.current, now);
    });
  }, [technical, watch, video]);
  return technical;
}
