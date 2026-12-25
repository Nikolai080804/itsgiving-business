/** What everything drawn into the picture shares: colours, sizes, text. */

/** From tokens.css, zone "Nacht": the picture is dark or bright, whatever the theme of the page is. */
export const INK = { line: '#eef2fa', quiet: '#b4bdd3', ground: '7 13 31', left: '#8db9ff', right: '#f0c36a', fires: '#5fcf9c', problem: '#ff8a80' } as const;
export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Pen {
  c: Context;
  w: number;
  h: number;
  /** One line on a picture 720 high. */
  u: number;
  mirror: boolean;
}

export function penFor(c: Context, w: number, h: number, mirror: boolean): Pen {
  // A tall picture is watched on a phone, where the width decides what can be read.
  return { c, w, h, u: w >= h ? h / 720 : w / 480, mirror };
}

export const percent = (share: number): string => `${Math.round(share * 100)} %`;
export const font = (size: number, u: number, family = 'Inter'): string => `500 ${size * u}px ${family === 'Inter' ? 'Inter, sans-serif' : '"JetBrains Mono", monospace'}`;

export function text({ c, u }: Pen, words: string, x: number, y: number, o: { size: number; align?: CanvasTextAlign; color: string; alpha?: number; mono?: boolean; plain?: boolean }): void {
  c.font = font(o.size, u, o.mono ? 'mono' : 'Inter');
  c.textAlign = o.align ?? 'left';
  c.textBaseline = 'middle';
  if (!o.plain) {
    c.globalAlpha = (o.alpha ?? 1) * 0.6;
    c.lineWidth = 4 * u;
    c.strokeStyle = `rgb(${INK.ground})`;
    c.strokeText(words, x, y);
  }
  c.globalAlpha = o.alpha ?? 1;
  c.fillStyle = o.color;
  c.fillText(words, x, y);
}
