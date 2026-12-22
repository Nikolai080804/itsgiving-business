/** Breaking and fitting text. Pure apart from `measurer`. */

/** Width of a text at font size 100. */
export type Measure = (text: string) => number;

export interface FitOptions {
  w: number;
  h: number;
  maxLines: number;
  maxSize: number;
  measure: Measure;
  /** Height of one line, share of the font size. */
  first: number;
  /** Distance between two baselines, share of the font size. */
  pitch: number;
  /** Extra width around each line for an outline, share of the font size. */
  outline?: number;
}

export interface Fitted {
  size: number;
  lines: string[];
  /** Of the whole block, in pixels. */
  height: number;
}

const wordsOf = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/** Lines no wider than `limit`, except single words that are wider on their own. */
export function wrap(text: string, limit: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of wordsOf(text)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > limit) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

/** At most `count` lines of about equal length. */
export function balance(text: string, count: number, measure: Measure): string[] {
  const words = wordsOf(text);
  if (words.length <= 1 || count <= 1) return words.length ? [words.join(' ')] : [];
  let lo = Math.max(...words.map(measure));
  let hi = measure(words.join(' '));
  let best = wrap(text, hi, measure);
  for (let i = 0; i < 16 && hi - lo > 0.5; i++) {
    const mid = (lo + hi) / 2;
    const lines = wrap(text, mid, measure);
    if (lines.length <= count) {
      best = lines;
      hi = mid;
    } else lo = mid;
  }
  const tightest = wrap(text, lo, measure);
  return tightest.length <= count ? tightest : best;
}

/** Largest size at which the text fits the box. Always fits: long texts get small, never clipped. */
export function fitText(text: string, o: FitOptions): Fitted {
  const outline = o.outline ?? 0;
  let best: Fitted = { size: 0, lines: [], height: 0 };
  for (let n = 1; n <= o.maxLines; n++) {
    const lines = balance(text, n, o.measure);
    if (!lines.length) return best;
    if (lines.length < n) break;
    const widest = Math.max(...lines.map(o.measure)) / 100 + outline;
    const tall = o.first + (n - 1) * o.pitch + outline;
    const size = Math.min(o.maxSize, o.w / widest, o.h / tall);
    // One line more has to earn its place.
    if (size > best.size * 1.06) best = { size, lines, height: size * tall };
  }
  return best;
}

/** "a|b" for two boxes. Leftover parts join the last box. */
export function captionParts(caption: string, boxes: number): string[] {
  const parts = caption.split('|').map((p) => p.trim()).filter(Boolean);
  if (parts.length <= boxes) return parts;
  return [...parts.slice(0, boxes - 1), parts.slice(boxes - 1).join(' ')];
}

export function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/** The quote without the quotation marks it may already carry. */
export const bare = (text: string): string => text.trim().replace(/^["'“”„«»]+|["“”„«»]+$/g, '').trim();

const MEME = 'Anton, Impact, "Arial Narrow", sans-serif';
const CARD = 'Inter, "Helvetica Neue", Arial, sans-serif';

export const memeFont = (size: number): string => `400 ${size}px ${MEME}`;
export const cardFont = (weight: number, size: number): string => `${weight} ${size}px ${CARD}`;

/** Letter spacing of card text, share of the font size. */
export const TRACKING = -0.01;

let ruler: OffscreenCanvasRenderingContext2D | null = null;

/** Measures with a real font. `tracking` as a share of the font size. */
export function measurer(font: (size: number) => string, tracking = 0): Measure {
  return (text) => {
    ruler ??= new OffscreenCanvas(1, 1).getContext('2d');
    if (!ruler) return text.length * 50;
    ruler.font = font(100);
    ruler.letterSpacing = `${tracking * 100}px`;
    return ruler.measureText(text).width;
  };
}
