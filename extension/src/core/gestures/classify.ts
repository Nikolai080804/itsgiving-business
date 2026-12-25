import type { Baseline } from '../baseline.ts';
import { clamp } from '../geometry.ts';
import type { RawFrame, Sensitivity } from '../types.ts';
import { GESTURES, type GestureId } from './catalog.ts';
import type { Head } from './head.ts';
import { Observer, type Scene } from './measure.ts';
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

export type Debug = Record<string, number | boolean | string>;

export interface Reading {
  gesture: GestureId | null;
  debug: Debug;
  /** How close each wanted gesture is, 0..1, where 1 fires. In the order of the catalogue. For the technical view. */
  fits: { id: GestureId; share: number }[];
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Names the gesture in each camera frame. Keeps the short memory that movements need. */
export class GestureReader {
  private readonly observer = new Observer();
  private wanted: ReadonlySet<string> | null = null;

  constructor(private baseline: Baseline, private sensitivity: Sensitivity) {}

  setBaseline(baseline: Baseline): void {
    this.baseline = baseline;
  }

  setSensitivity(sensitivity: Sensitivity): void {
    this.sensitivity = sensitivity;
  }

  /** Only these are looked for, so that a sign without a meme is not in the way of one with a meme. Null: all of them. */
  setWanted(gestures: ReadonlySet<string> | null): void {
    this.wanted = gestures;
  }

  read(frame: RawFrame): Reading {
    const scene = this.observer.look(frame, this.baseline);
    const base = LINE[this.sensitivity];
    const lineFor = (id: GestureId) => base + (scene.face?.talking && COMMON_IN_SPEECH.has(id) ? SPEECH_SLACK : 0);
    let gesture: GestureId | null = null;
    let nearest: GestureId | null = null;
    let nearestFit = -1;
    const fits: Reading['fits'] = [];
    // Every wanted rule runs on every frame: some keep time, and the debug view wants the runner-up.
    for (const { id } of GESTURES) {
      if (this.wanted && !this.wanted.has(id)) continue;
      const fit = scene.head ? RULES[id](scene, scene.head) : -1;
      fits.push({ id, share: round(clamp((fit + 1) / (lineFor(id) + 1), 0, 1)) });
      if (fit >= lineFor(id)) gesture ??= id;
      else if (fit > nearestFit) [nearest, nearestFit] = [id, fit];
    }
    return { gesture, debug: debugOf(scene, nearest, nearest ? lineFor(nearest) - nearestFit : 1), fits };
  }
}

/** The few numbers a person needs to see why something did or did not fire. */
function debugOf(scene: Scene, nearest: GestureId | null, off: number): Debug {
  const { head, face: f, hands } = scene;
  return {
    head: head?.source ?? 'none',
    hands: hands.length,
    generic: scene.generic,
    ...(head ? { turn: round(head.turn), nod: round(head.nod) } : {}),
    ...(f ? { jaw: round(f.jaw), zJaw: round(f.zJaw), squint: round(f.squint), smile: round(f.smile), blink: round(f.blink), gaze: round(f.gaze), talking: f.talking } : {}),
    ...(hands.length ? { speed: round(Math.max(...hands.map((h) => h.speed))) } : {}),
    ...(scene.body?.raised != null ? { shoulders: round(scene.body.raised) } : {}),
    // 0 = would fire, 1 = nowhere near.
    ...(nearest ? { nearest, off: round(off) } : {}),
  };
}
