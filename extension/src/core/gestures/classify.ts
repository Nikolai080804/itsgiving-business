import { clamp } from '../geometry.ts';
import type { RawFrame, Sensitivity } from '../types.ts';
import { GESTURES, type GestureId } from './catalog.ts';
import type { Head } from './head.ts';
import { Observer, type Scene } from './measure.ts';
import { FeatureWindow } from './features.ts';
import { Learned, type Weights } from './learned.ts';
import { Taught, type TaughtSign } from './taught.ts';
import weights from './learned.json' with { type: 'json' };
import * as face from './rules-face.ts';
import * as one from './rules-one-hand.ts';
import * as two from './rules-two-hands.ts';

/** Returns how well a scene fits a gesture (see fit.ts). */
type Rule = (scene: Scene, head: Head) => number;

const RULES: Record<GestureId, Rule> = {
  time_out: two.timeOut, heart: two.heart, crossed_arms: two.crossedArms, prayer: two.prayer, clap: two.clap,
  hands_on_head: two.handsOnHead, arms_up: two.armsUp, two_thumbs_up: two.twoThumbsUp, finger_guns: two.fingerGuns, shrug: two.shrug,
  facepalm: one.facepalm, fist_on_chest: one.fistOnChest, cheers: one.cheers, thumb_up: one.thumbUp, thumb_down: one.thumbDown,
  point: one.point, point_up: one.pointUp, stop_palm: one.stopPalm, victory: one.victory,
  jaw_drop: face.jawDrop, side_eye: face.sideEye,
};

/** The line every check has to reach: above its limit when calm, a little short of it when lively. */
const LINE: Record<Sensitivity, number> = { calm: 0.1, normal: 0, lively: -0.12 };

/** Shapes a talking hand passes through. While the mouth moves they have to be clearer. */
const COMMON_IN_SPEECH: ReadonlySet<GestureId> = new Set(['stop_palm', 'thumb_up', 'thumb_down', 'point', 'point_up', 'victory', 'shrug', 'facepalm', 'fist_on_chest', 'cheers']);
const SPEECH_SLACK = 0.15;

/** How sure the nets have to be before they name a sign that the rules do not see. */
const SURE: Record<Sensitivity, number> = { calm: 0.85, normal: 0.7, lively: 0.55 };
/**
 * How well a sign has to fit its rule before the nets may name it, and how sure they have to be when it does not.
 * A net is sure of its nearest sign also in poses it has never seen.
 */
export const FUSION = {
  fit: -0.95,
  alone: 0.97,
  /** What only the rules see, and the nets give less than this, is none. */
  veto: 0.02,
  /** This sure of another sign, the nets take the name from the rules, if they give theirs less than VAGUE. */
  other: 0.65,
};
const VAGUE = 0.12;
/** Which of these two it is, the rules tell better: they measure whether the hands touch the hair. */
const MEASURED: ReadonlySet<GestureId> = new Set(['hands_on_head', 'arms_up']);
/** Nobody makes these by accident, so what the rules see counts without the nets. */
const PLAIN: ReadonlySet<GestureId> = new Set(['thumb_up', 'thumb_down', 'hands_on_head', 'arms_up']);

/**
 * What a sign cannot be without, however sure the nets are. They know the usual pictures, not what a sign means.
 * Asked on every frame, because some of it keeps time.
 */
const NEEDS: Partial<Record<GestureId, (scene: Scene, head: Head) => boolean>> = {
  clap: (s) => {
    const { beats, together, at } = s.claps;
    const talked = s.share('talked', s.face?.talking ?? false, 1300);
    // Nothing is known of the wrists: then the nets are all there is.
    const known = Number.isFinite(at.y);
    // Folded hands, or palms that meet only once. People who talk blur their hands all the time.
    const resting = known && beats < 2 && together > 0.5;
    return !resting && !(known && at.y > LAP) && talked < 0.1;
  },
  // Not at the chin, and not in the air above.
  hands_on_head: (s, head) => s.hands.every((h) => h.palm.y < head.at.mouth.y && h.palmF.y > head.at.top.y - 1.2),
  // Higher than the belly.
  fist_on_chest: (s) => s.hands.some((h) => h.palm.y < 2.4),
  // A glass hides the hand that holds it, but not all the time.
  cheers: (s) => s.share('hand', s.hands.length > 0, 1300) >= 0.3,
  // On a second screen the head goes along with the eyes, or the eyes go only half the way.
  side_eye: (s, head) => !!s.face && Math.abs(s.face.gaze) > 0.55 && Math.abs(head.turn) < 0.2 && !s.face.talking && !face.eyesComeBack(s.face.gaze, head),
};
/** In face widths below the eyes. Applause in front of the chest is above it. */
const LAP = 2.5;
/** Hands that blur or cover each other hardly ever fit their rule. These two have no look-alikes. */
const FREE: ReadonlySet<GestureId> = new Set(['clap', 'heart']);

export type Debug = Record<string, number | boolean | string>;

export interface Reading {
  gesture: GestureId | null;
  debug: Debug;
  /** How close each wanted gesture is, 0..1, where 1 fires. In the order of the catalogue. For the technical view. */
  fits: { id: GestureId; share: number }[];
  /** The picture as a row of numbers, see features.ts. For teaching a sign. Null while no head is known. */
  row: Float32Array | null;
  /** Signs that have what they cannot be without. The others do not count, not even when taught. */
  possible: ReadonlySet<GestureId>;
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Names the gesture in each camera frame. Keeps the short memory that movements need. */
export class GestureReader {
  private readonly observer = new Observer();
  private readonly window = new FeatureWindow();
  private wanted: ReadonlySet<string> | null = null;
  private taught: Taught | null = null;

  /** `learned`: null reads by the rules alone. */
  constructor(private sensitivity: Sensitivity, private readonly learned: Learned | null = shipped()) {}

  /** Signs the user has shown in their own way. */
  setTaught(signs: readonly TaughtSign[]): void {
    this.taught = signs.length && this.learned ? Taught.from(signs, this.learned) : null;
  }

  setSensitivity(sensitivity: Sensitivity): void {
    this.sensitivity = sensitivity;
  }

  /** Only these are looked for, so that a sign without a meme is not in the way of one with a meme. Null: all of them. */
  setWanted(gestures: ReadonlySet<string> | null): void {
    this.wanted = gestures;
  }

  read(frame: RawFrame): Reading {
    const scene = this.observer.look(frame);
    const base = LINE[this.sensitivity];
    const lineFor = (id: GestureId) => base + (scene.face?.talking && COMMON_IN_SPEECH.has(id) ? SPEECH_SLACK : 0);
    let gesture: GestureId | null = null;
    let nearest: GestureId | null = null;
    let nearestFit = -1;
    const fits: Reading['fits'] = [];
    const fitOf = new Map<GestureId, number>();
    // Every wanted rule runs on every frame: some keep time, and the debug view wants the runner-up.
    for (const { id } of GESTURES) {
      if (this.wanted && !this.wanted.has(id)) continue;
      const fit = scene.head ? RULES[id](scene, scene.head) : -1;
      fitOf.set(id, fit);
      fits.push({ id, share: round(clamp((fit + 1) / (lineFor(id) + 1), 0, 1)) });
      if (fit >= lineFor(id)) gesture ??= id;
      else if (fit > nearestFit) [nearest, nearestFit] = [id, fit];
    }
    const possible = new Set<GestureId>();
    for (const { id } of GESTURES) if (scene.head && (NEEDS[id]?.(scene, scene.head) ?? true)) possible.add(id);
    const row = this.window.add(scene);
    gesture = this.withNets(row, gesture, fitOf, possible);
    return { gesture, debug: debugOf(scene, nearest, nearest ? lineFor(nearest) - nearestFit : 1), fits, row, possible };
  }

  /** The nets have seen the sign as a whole, so when they are sure they decide. Otherwise the rules do, unless the nets rule it out. */
  private withNets(row: Float32Array | null, byRules: GestureId | null, fitOf: ReadonlyMap<GestureId, number>, possible: ReadonlySet<GestureId>): GestureId | null {
    if (!row || !this.learned) return byRules;
    const { classes } = this.learned;
    const { shares, look } = this.learned.read(row);
    const own = this.taught?.match(look, this.wanted);
    if (own && possible.has(own.gesture)) return own.gesture;
    const known = byRules ? classes.indexOf(byRules) : -1;
    // Signs without a meme of ours were never shown to the nets. There the rules know more.
    if (byRules && known < 0) return byRules;
    let best = 0;
    classes.forEach((id, i) => {
      if ((!this.wanted || this.wanted.has(id) || i === 0) && shares[i]! > shares[best]!) best = i;
    });
    const surest = classes[best] as GestureId;
    if (byRules && byRules !== surest && MEASURED.has(byRules) && MEASURED.has(surest)) return byRules;
    const near = FREE.has(surest) || (fitOf.get(surest) ?? -1) >= FUSION.fit;
    const line = near ? SURE[this.sensitivity] : FUSION.alone;
    if (best > 0 && possible.has(surest) && shares[best]! >= line) return surest;
    // Not sure enough to name theirs, but enough to doubt the other one. A wrong meme also keeps the right one away.
    if (byRules && best > 0 && surest !== byRules && possible.has(surest) && shares[best]! >= FUSION.other && shares[known]! < VAGUE) return null;
    return byRules && !PLAIN.has(byRules) && shares[known]! < FUSION.veto ? null : byRules;
  }
}

let ours: Learned | null = null;
/** The nets that come with the extension. */
export function shipped(): Learned | null {
  try {
    return (ours ??= new Learned(weights as Weights));
  } catch (error) {
    // The rules alone are better than no gestures at all.
    console.warn('The learned gestures could not be read.', error);
    return null;
  }
}

/** The few numbers a person needs to see why something did or did not fire. */
function debugOf(scene: Scene, nearest: GestureId | null, off: number): Debug {
  const { head, face: f, hands } = scene;
  return {
    head: head?.source ?? 'none',
    hands: hands.length,
    ...(head ? { turn: round(head.turn), nod: round(head.nod) } : {}),
    ...(f ? { jaw: round(f.jaw), squint: round(f.squint), smile: round(f.smile), blink: round(f.blink), gaze: round(f.gaze), talking: f.talking } : {}),
    ...(hands.length ? { speed: round(Math.max(...hands.map((h) => h.speed))) } : {}),
    ...(scene.body?.raised != null ? { shoulders: round(scene.body.raised) } : {}),
    // 0 = would fire, 1 = nowhere near.
    ...(nearest ? { nearest, off: round(off) } : {}),
  };
}
