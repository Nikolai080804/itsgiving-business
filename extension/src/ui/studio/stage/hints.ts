/**
 * Says in plain words what the detector sees while somebody tries a gesture. Pure.
 *
 * Every hint stands on something that was measured in this look. Where nothing says why a pose does not
 * count, the hint sends people to the drawing instead of guessing.
 */
import type { Reading } from '../../../core/gestures/classify.ts';
import type { GestureId } from '../../../core/gestures/catalog.ts';
import type { HandShape, RawFrame } from '../../../core/types.ts';
import { gestureOf } from '../../lib/describe.ts';
import { cutOff, type Look } from './technical/trace.ts';

export type HintId = 'hold' | 'nobody' | 'other' | 'cut-off' | 'out' | 'dark' | 'no-hand' | 'one-hand' | 'face' | 'almost' | 'shape' | 'place' | 'far';

export interface Hint {
  id: HintId;
  /** While trying. */
  text: string;
  /** Afterwards, in the list of what was missed. Null when it explains nothing. */
  why: string | null;
}

/** How many hands the drawing shows. */
const HANDS: Record<GestureId, 0 | 1 | 2> = {
  time_out: 2, heart: 2, crossed_arms: 2, prayer: 2, clap: 2, hands_on_head: 2, two_thumbs_up: 2, finger_guns: 2, arms_up: 2, shrug: 2,
  facepalm: 1, fist_on_chest: 1, cheers: 1, thumb_up: 1, thumb_down: 1, point_up: 1, point: 1, stop_palm: 1, victory: 1,
  jaw_drop: 0, side_eye: 0,
};
/** These also count by the arms alone, so a hand that is not found is no reason. */
const BY_THE_ARMS: ReadonlySet<GestureId> = new Set(['clap', 'arms_up', 'hands_on_head', 'crossed_arms', 'time_out']);

const SHAPE: Partial<Record<HandShape, string>> = {
  Closed_Fist: 'a closed fist', Open_Palm: 'an open palm', Pointing_Up: 'one finger up', Thumb_Down: 'a thumb down', Thumb_Up: 'a thumb up', Victory: 'a V',
};
/** What the hand model calls the shape that is wanted. Seeing it means that only the place is wrong. */
const WANTED_SHAPE: Partial<Record<GestureId, HandShape>> = {
  fist_on_chest: 'Closed_Fist', thumb_up: 'Thumb_Up', two_thumbs_up: 'Thumb_Up', thumb_down: 'Thumb_Down', victory: 'Victory', stop_palm: 'Open_Palm', point_up: 'Pointing_Up',
};

/** Signs that get mixed up, and what makes the difference. */
const MIXED_UP: Partial<Record<GestureId, Partial<Record<GestureId, string>>>> = {
  hands_on_head: { arms_up: 'Your hands are in the air. Lay them on your hair.' },
  arms_up: { hands_on_head: 'Your hands touch your head. Throw them up in the air.' },
  cheers: { point: 'I need a real glass or bottle in that hand.' },
};

/** Average brightness of the picture, 0..255. Below this, hands are often missed. */
export const DARK = 45;
const ALMOST = 0.8;
const SURE = 0.6;
const LEFT_WRIST = 15;
const RIGHT_WRIST = 16;

/** Wrists that the body model places outside of the picture. */
function handsOut({ body, w, h }: RawFrame): 'below' | 'beside' | null {
  if (!body) return null;
  const wrists = [body.pts[LEFT_WRIST]!, body.pts[RIGHT_WRIST]!];
  if (wrists.every((p) => p.y > h)) return 'below';
  return wrists.every((p) => p.y > h || p.x < 0 || p.x > w) ? 'beside' : null;
}

export function hintFor(wanted: GestureId, { frame, reading }: Look, light: number | null): Hint {
  const share = reading.fits.find((fit) => fit.id === wanted)?.share ?? 0;
  const need = HANDS[wanted];
  const { hands } = frame;
  if (reading.gesture === wanted) return { id: 'hold', text: "That's it. Hold it.", why: 'Seen, but not held long enough' };
  if (!frame.face && !frame.body && !hands.length) return { id: 'nobody', text: 'I cannot see you.', why: 'You were not in the picture' };
  if (reading.gesture) {
    const other = gestureOf(reading.gesture)!.label;
    return { id: 'other', text: MIXED_UP[wanted]?.[reading.gesture] ?? `That reads as ${other}.`, why: `Read as ${other}` };
  }
  const cut = need ? hands.map((hand) => cutOff(hand.pts, frame.w, frame.h)).find(Boolean) : null;
  if (cut) return { id: 'cut-off', text: `Your hand is cut off at the ${cut}.`, why: `Hand cut off at the ${cut}` };
  if (hands.length < need) {
    const missing = missingHand(wanted, frame, need, light);
    if (missing) return missing;
  }
  if (share >= ALMOST) return { id: 'almost', text: 'Almost. Hold it still.', why: 'Very close, but not quite' };
  return faceHint(wanted, reading) ?? shapeHint(wanted, frame) ?? { id: 'far', text: 'Not yet. Look at the drawing.', why: null };
}

function missingHand(wanted: GestureId, frame: RawFrame, need: number, light: number | null): Hint | null {
  if (frame.hands.length && !BY_THE_ARMS.has(wanted)) return { id: 'one-hand', text: 'I see only one hand.', why: 'Only one hand was found' };
  if (frame.hands.length) return null;
  const out = handsOut(frame);
  const [your, is] = need > 1 ? ['Your hands', 'are'] : ['Your hand', 'is'];
  if (out) return { id: 'out', text: `${your} ${is} ${out} the picture.`, why: `${need > 1 ? 'Hands' : 'Hand'} outside the picture` };
  if (BY_THE_ARMS.has(wanted) && frame.body) return null;
  if (light !== null && light < DARK) return { id: 'dark', text: 'Too dark, no hand found.', why: 'Too dark, no hand found' };
  return { id: 'no-hand', text: 'No hand found yet.', why: 'No hand was found' };
}

/** The numbers of the face, where a gesture asks for one. */
function faceHint(wanted: GestureId, { debug }: Reading): Hint | null {
  const value = (name: string) => (typeof debug[name] === 'number' ? debug[name] : null);
  if (wanted === 'side_eye') {
    const turn = value('turn');
    if (turn === null) return { id: 'face', text: 'I cannot see your face.', why: 'Your face was not seen' };
    if (Math.abs(turn) > 0.12) return { id: 'face', text: 'Keep your head still, only the eyes move.', why: 'The head turned with the eyes' };
    return { id: 'face', text: 'Look further to the side.', why: 'The eyes did not go far enough' };
  }
  const jaw = value('jaw');
  if (wanted === 'jaw_drop') return { id: 'face', text: jaw === null ? 'I cannot see your face.' : 'Open your mouth wider.', why: jaw === null ? 'Your face was not seen' : 'The mouth was not open enough' };
  if (wanted === 'cheers' && jaw !== null && jaw < 0.18 && (value('smile') ?? 0) < 0.65) return { id: 'face', text: 'Now laugh, so that I see your teeth.', why: 'No laugh was seen' };
  return null;
}

function shapeHint(wanted: GestureId, { hands }: RawFrame): Hint | null {
  const sure = hands.filter((hand) => hand.shapeScore >= SURE && SHAPE[hand.shape]);
  if (!sure.length) return null;
  const right = sure.find((hand) => hand.shape === WANTED_SHAPE[wanted]);
  if (right && wanted === 'fist_on_chest') return { id: 'place', text: 'I see the fist. Now lay it on your chest.', why: 'The fist was seen, but not on the chest' };
  if (right) return { id: 'place', text: 'Right sign, wrong place. Look at the drawing.', why: 'Right sign, wrong place' };
  const seen = SHAPE[sure[0]!.shape]!;
  return { id: 'shape', text: `I see ${seen}.`, why: `Seen as ${seen}` };
}

const STEADY_MS = 350;
const STAYS_MS = 900;

/** Keeps a hint long enough to read it, and leaves out those that last only one look. */
export class HintKeeper {
  #shown: Hint | null = null;
  #shownAt = -Infinity;
  #next: Hint | null = null;
  #nextAt = 0;

  add(hint: Hint, now: number): void {
    if (this.#next?.text !== hint.text) this.#nextAt = now;
    this.#next = hint;
    if (now - this.#nextAt < STEADY_MS || (this.#shown && now - this.#shownAt < STAYS_MS)) return;
    if (this.#shown?.text !== hint.text) this.#shownAt = now;
    this.#shown = hint;
  }

  get shown(): string | null {
    return this.#shown?.text ?? null;
  }
}

/** How much a look says about why a pose was missed. Hands that are on their way are out of the picture for a while, too. */
const WEIGHT: Record<HintId, number> = {
  other: 2, 'cut-off': 1.6, hold: 1.5, almost: 1.4, 'one-hand': 1.2, face: 1, place: 1.2, shape: 1, dark: 1, 'no-hand': 0.8, out: 0.35, nobody: 1, far: 0,
};
const ENOUGH = 3;

/** Counts the hints of one try and names the most likely reason. */
export class Reasons {
  #counts = new Map<string, number>();
  #looks = 0;

  add({ id, why }: Hint): void {
    this.#looks++;
    if (why) this.#counts.set(why, (this.#counts.get(why) ?? 0) + WEIGHT[id]);
  }

  get best(): string | null {
    const [top] = [...this.#counts].sort((a, b) => b[1] - a[1]);
    // A tenth of the looks: something that happened by the way is no reason.
    return top && top[1] >= Math.max(ENOUGH, 0.1 * this.#looks) ? top[0] : null;
  }
}
