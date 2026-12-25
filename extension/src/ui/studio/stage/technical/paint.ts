/**
 * Draws the technical view: over the preview on the page, and into recordings. Sizes hang on the picture,
 * so both look the same. Everything here was measured; what is unsure is drawn fainter, never made up.
 */
import { ARMS, FACE_LINES, FINGERTIPS, HAND_BONES } from './bones.ts';
import { paintReadout, panelBox, type Reading } from './paint-readout.ts';
import { font, INK, penFor, percent, text, type Context, type Pen } from './pen.ts';
import type { Traced, TracedHand } from './trace.ts';

export const SHAPES: Record<TracedHand['shape'], string> = {
  None: 'no known sign',
  Closed_Fist: 'closed fist',
  Open_Palm: 'open palm',
  Pointing_Up: 'finger up',
  Thumb_Down: 'thumb down',
  Thumb_Up: 'thumb up',
  Victory: 'victory',
  ILoveYou: 'rock sign',
};

export interface Picture extends Reading {
  /** With the small panel, for recordings: there is no list beside them. */
  panel: boolean;
}

const px = ({ w, mirror }: Pen, at: Float32Array, i: number): number => (mirror ? 1 - at[2 * i]! : at[2 * i]!) * w;
const py = ({ h }: Pen, at: Float32Array, i: number): number => at[2 * i + 1]! * h;

function trail(pen: Pen, at: Float32Array, line: readonly number[]): void {
  line.forEach((i, n) => pen.c[n ? 'lineTo' : 'moveTo'](px(pen, at, i), py(pen, at, i)));
}

/** A dark edge below every line keeps it visible on a white wall. */
function stroke({ c }: Pen, color: string, width: number, alpha: number, edge = 0.4): void {
  c.lineWidth = width * 2.2;
  c.globalAlpha = alpha * edge;
  c.strokeStyle = `rgb(${INK.ground})`;
  c.stroke();
  c.lineWidth = width;
  c.globalAlpha = alpha;
  c.strokeStyle = color;
  c.stroke();
}

export function paint(c: Context, w: number, h: number, mirror: boolean, picture: Picture): void {
  const pen = penFor(c, w, h, mirror);
  const { traced } = picture;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  if (traced.body) paintArms(pen, traced.body);
  if (traced.face) paintFace(pen, traced.face);
  if (traced.ruler) paintRuler(pen, traced.ruler);
  for (const hand of traced.hands) paintHand(pen, hand);
  // A tall picture is narrow and often all face: a smaller panel with two rows leaves the eyes free.
  const tall = h > w;
  const [small, rows] = tall ? [{ ...pen, u: 0.88 * pen.u }, picture.rows.slice(0, 2)] : [pen, picture.rows];
  const panel = picture.panel ? panelBox(small, rows.length) : null;
  for (const hand of traced.hands) paintHandLabel(pen, hand, panel);
  c.globalAlpha = 1;
  if (picture.panel) paintReadout(small, { ...picture, rows });
  c.restore();
}

function paintArms(pen: Pen, { at, seen, alpha }: NonNullable<Traced['body']>): void {
  const { c, u } = pen;
  const bone = (a: number, b: number) => {
    // The body model also guesses joints it cannot see. The guess is as faint as the model is unsure.
    const sure = Math.min(seen[a] ?? 0, seen[b] ?? 0);
    if (sure < 0.1) return;
    c.beginPath();
    trail(pen, at, [a, b]);
    stroke(pen, INK.line, 1.5 * u, alpha * sure * 0.8);
  };
  bone(ARMS[0]![0], ARMS[1]![0]);
  for (const [shoulder, elbow, wrist] of ARMS) {
    bone(shoulder, elbow);
    bone(elbow, wrist);
  }
  for (const joint of ARMS.flat()) {
    const sure = seen[joint] ?? 0;
    if (sure < 0.1) continue;
    c.beginPath();
    c.arc(px(pen, at, joint), py(pen, at, joint), 4 * u, 0, 2 * Math.PI);
    c.globalAlpha = alpha * sure;
    c.fillStyle = `rgb(${INK.ground})`;
    c.fill();
    c.lineWidth = 1.5 * u;
    c.strokeStyle = INK.line;
    c.stroke();
  }
}

function paintFace(pen: Pen, { at, alpha }: NonNullable<Traced['face']>): void {
  const { c, u } = pen;
  c.fillStyle = INK.line;
  c.globalAlpha = alpha * 0.34;
  c.beginPath();
  const dot = 1.4 * u;
  for (let i = 0; i < at.length / 2; i++) c.rect(px(pen, at, i) - dot / 2, py(pen, at, i) - dot / 2, dot, dot);
  c.fill();
  c.beginPath();
  for (const line of FACE_LINES) trail(pen, at, line);
  c.lineWidth = 1.1 * u;
  c.globalAlpha = alpha * 0.6;
  c.strokeStyle = INK.line;
  c.stroke();
}

/** Eyes, chin and the width of the face: the ruler every rule measures with. Dashed while the face is hidden. */
function paintRuler(pen: Pen, { at, live, alpha }: NonNullable<Traced['ruler']>): void {
  const { c, u } = pen;
  const [rx, ry, lx, ly] = [px(pen, at, 0), py(pen, at, 0), px(pen, at, 1), py(pen, at, 1)];
  const [x0, x1] = [px(pen, at, 3), px(pen, at, 4)].sort((a, b) => a - b) as [number, number];
  const y = py(pen, at, 3) + 22 * u;
  const tick = 6 * u;
  c.setLineDash(live ? [] : [5 * u, 5 * u]);
  c.beginPath();
  c.moveTo(rx, ry);
  c.lineTo(lx, ly);
  c.moveTo(x0, y);
  c.lineTo(x1, y);
  stroke(pen, INK.line, 1.5 * u, alpha * 0.95);
  c.setLineDash([]);
  c.beginPath();
  for (const x of [x0, x1]) {
    c.moveTo(x, y - tick);
    c.lineTo(x, y + tick);
  }
  // Where every distance starts: between the eyes.
  const [ox, oy] = [(rx + lx) / 2, (ry + ly) / 2];
  c.moveTo(ox, oy - tick);
  c.lineTo(ox, oy + tick);
  stroke(pen, INK.line, 1.5 * u, alpha * 0.95);
  text(pen, live ? '1 face width' : '1 face width, remembered', (x0 + x1) / 2, y + 20 * u, { size: 14, align: 'center', color: INK.line, alpha });
}

const colorOf = (hand: TracedHand): string => (hand.side === 'Left' ? INK.left : INK.right);

function paintHand(pen: Pen, hand: TracedHand): void {
  const { c, u } = pen;
  const { at, alpha } = hand;
  const color = colorOf(hand);
  c.beginPath();
  for (const bone of HAND_BONES) trail(pen, at, bone);
  stroke(pen, color, 2.2 * u, alpha);
  c.beginPath();
  for (let i = 0; i < 21; i++) {
    if (FINGERTIPS.includes(i)) continue;
    c.moveTo(px(pen, at, i) + 3 * u, py(pen, at, i));
    c.arc(px(pen, at, i), py(pen, at, i), 3 * u, 0, 2 * Math.PI);
  }
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  for (const tip of FINGERTIPS) {
    c.moveTo(px(pen, at, tip) + 5.5 * u, py(pen, at, tip));
    c.arc(px(pen, at, tip), py(pen, at, tip), 5.5 * u, 0, 2 * Math.PI);
  }
  c.fillStyle = `rgb(${INK.ground})`;
  c.fill();
  c.lineWidth = 2 * u;
  c.strokeStyle = color;
  c.stroke();
}

/** Beside the wrist, on the side away from the fingers: that is the arm, where nothing else is drawn. */
function paintHandLabel(pen: Pen, hand: TracedHand, panel: ReturnType<typeof panelBox> | null): void {
  const { c, u, w, h } = pen;
  const { at, alpha, cut } = hand;
  const [wx, wy] = [px(pen, at, 0), py(pen, at, 0)];
  const down = wy >= py(pen, at, 9);
  const xs = Array.from({ length: 21 }, (_, i) => px(pen, at, i));
  const right = wx > w / 2;
  // Outside of the hand, level with the wrist.
  let x = right ? Math.max(...xs) + 16 * u : Math.min(...xs) - 16 * u;
  let align: CanvasTextAlign = right ? 'left' : 'right';
  const rows: [string, string][] = [[hand.side, colorOf(hand)], [`${SHAPES[hand.shape]} ${percent(hand.score)}`, INK.line]];
  if (cut) rows.push([`cut off at the ${cut}`, INK.problem]);
  c.font = font(15, u);
  const wide = Math.max(...rows.map(([words]) => c.measureText(words).width));
  if (right ? x + wide > w - 10 * u : x - wide < 10 * u) {
    x = right ? w - 10 * u : 10 * u;
    align = right ? 'right' : 'left';
  }
  let top = Math.min(Math.max(wy + (down ? 4 : -44) * u, 24 * u), h - rows.length * 20 * u);
  // Never behind the panel, where two texts would lie on each other.
  const start = align === 'left' ? x : x - wide;
  if (panel && start < panel.x + panel.width && top < panel.y + panel.height + 16 * u) top = panel.y + panel.height + 22 * u;
  rows.forEach(([words, color], i) => text(pen, words, x, top + i * 20 * u, { size: 15, align, color, alpha }));
}
