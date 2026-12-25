/**
 * The small panel in a recording: what is being held, and the gestures that are closest. On the page the
 * list beside the picture says the same. It sits at the top, because hands are mostly at the bottom.
 */
import { gestureOf } from '../../../lib/describe.ts';
import { INK, percent, text, type Pen } from './pen.ts';
import type { Traced } from './trace.ts';

export interface Reading {
  traced: Traced;
  /** The gestures to show, one per row. */
  rows: { id: string; share: number }[];
  held: { id: string; progress: number } | null;
  msPerLook: number;
}

const nameOf = (id: string): string => gestureOf(id)?.label ?? id;

const WIDTH = 292;
const ROW = 26;

/** Where the panel lies. At the very top of a tall picture the apps put their own buttons. */
export function panelBox({ u, w, h }: Pen, rows: number): { x: number; y: number; width: number; height: number } {
  return { x: 20 * u, y: w >= h ? 20 * u : 0.12 * h, width: WIDTH * u, height: (52 + rows * ROW + 34) * u };
}

export function paintReadout(pen: Pen, { traced, rows, held, msPerLook }: Reading): void {
  const { c, u } = pen;
  const pad = 16 * u;
  const { x, y, width, height } = panelBox(pen, rows.length);
  c.globalAlpha = 0.82;
  c.fillStyle = `rgb(${INK.ground})`;
  c.beginPath();
  c.roundRect(x, y, width, height, 10 * u);
  c.fill();

  const line = y + 28 * u;
  paintRing(pen, x + pad + 9 * u, line, held?.progress ?? 0);
  const fired = held !== null && held.progress >= 1;
  text(pen, held ? nameOf(held.id) : 'Nothing held', x + pad + 28 * u, line, { size: 17, color: held ? INK.line : INK.quiet, plain: true });
  if (held) text(pen, fired ? 'fires' : percent(held.progress), x + width - pad, line, { size: 14, mono: true, align: 'right', color: fired ? INK.fires : INK.line, plain: true });

  rows.forEach(({ id, share }, i) => {
    const middle = y + (52 + (i + 0.5) * ROW) * u;
    const on = share >= 1;
    text(pen, nameOf(id), x + pad, middle, { size: 14, color: on ? INK.line : INK.quiet, plain: true });
    const [from, to] = [x + pad + 126 * u, x + width - pad - 44 * u];
    c.globalAlpha = 0.22;
    c.fillStyle = INK.line;
    c.fillRect(from, middle - u, to - from, 2 * u);
    c.globalAlpha = 1;
    c.fillStyle = on ? INK.fires : INK.line;
    c.fillRect(from, middle - 1.5 * u, (to - from) * share, 3 * u);
    // Reaching this mark is what makes a gesture count.
    c.fillRect(to, middle - 5 * u, 1.5 * u, 10 * u);
    text(pen, share.toFixed(2), x + width - pad, middle, { size: 13, mono: true, align: 'right', color: on ? INK.fires : INK.line, plain: true });
  });

  const foot = y + height - 19 * u;
  const pace = traced.looksPerSecond ? `${traced.looksPerSecond.toFixed(1)} looks/s` : '';
  text(pen, pace, x + pad, foot, { size: 13, mono: true, color: INK.quiet, plain: true });
  if (msPerLook) text(pen, `${msPerLook} ms each`, x + width - pad, foot, { size: 13, mono: true, align: 'right', color: INK.quiet, plain: true });
}

function paintRing({ c, u }: Pen, x: number, y: number, progress: number): void {
  c.lineWidth = 3 * u;
  c.beginPath();
  c.arc(x, y, 8 * u, 0, 2 * Math.PI);
  c.globalAlpha = 0.25;
  c.strokeStyle = INK.line;
  c.stroke();
  c.globalAlpha = 1;
  if (progress <= 0) return;
  c.beginPath();
  c.arc(x, y, 8 * u, -Math.PI / 2, -Math.PI / 2 + progress * 2 * Math.PI);
  c.strokeStyle = progress >= 1 ? INK.fires : INK.line;
  c.stroke();
}
