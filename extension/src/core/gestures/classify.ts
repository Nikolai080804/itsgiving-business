import type { Baseline } from '../baseline.ts';
import type { RawFrame, Sensitivity } from '../types.ts';
import { GESTURES, type GestureId } from './catalog.ts';
import type { Head } from './head.ts';
import { Observer, type Scene } from './measure.ts';
import * as face from './rules-face.ts';
import * as free from './rules-free-hand.ts';
import * as atHead from './rules-at-head.ts';
import * as two from './rules-two-hands.ts';

/** Returns how well a scene fits a gesture (see fit.ts). */
type Rule = (scene: Scene, head: Head) => number;

const RULES: Record<Exclude<GestureId, 'left_frame'>, Rule> = {
  time_out: two.timeOut, rhombus: two.rhombus, heart: two.heart, crossed_arms: two.crossedArms, prayer: two.prayer,
  hands_up: two.handsUp, hands_on_head: two.handsOnHead, hands_behind_head: two.handsBehindHead, shrug: two.shrug,
  cover_mouth: atHead.coverMouth, facepalm: atHead.facepalm, phone: atHead.phone, temple_tap: atHead.templeTap,
  chin_stroke: atHead.chinStroke, shush: atHead.shush, nose_pinch: atHead.nosePinch,
  finger_guns: free.fingerGuns, money_rub: free.moneyRub, thumb_up: free.thumbUp, thumb_down: free.thumbDown,
  point_up: free.pointUp, stop_palm: free.stopPalm, fist_pump: free.fistPump, chest_thump: free.chestThump, victory: free.victory,
  jaw_drop: face.jawDrop, squint: face.squint, side_eye: face.sideEye, disgust: face.disgust, fake_smile: face.fakeSmile, asleep: face.asleep,
};

/** The line every check has to reach: above its limit when calm, a little short of it when lively. */
const LINE: Record<Sensitivity, number> = { calm: 0.1, normal: 0, lively: -0.12 };

/** Shapes a talking hand passes through. While the mouth moves they have to be clearer. */
const COMMON_IN_SPEECH: ReadonlySet<GestureId> = new Set(['stop_palm', 'thumb_up', 'thumb_down', 'finger_guns', 'point_up', 'victory', 'shrug', 'facepalm']);
const SPEECH_SLACK = 0.15;

export type Debug = Record<string, number | boolean | string>;

export interface Reading {
  gesture: GestureId | null;
  debug: Debug;
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Names the gesture in each camera frame. Keeps the short memory that movements need. */
export class GestureReader {
  private readonly observer = new Observer();

  constructor(private baseline: Baseline, private sensitivity: Sensitivity) {}

  setBaseline(baseline: Baseline): void {
    this.baseline = baseline;
  }

  setSensitivity(sensitivity: Sensitivity): void {
    this.sensitivity = sensitivity;
  }

  read(frame: RawFrame): Reading {
    const scene = this.observer.look(frame, this.baseline);
    const base = LINE[this.sensitivity];
    const lineFor = (id: GestureId) => base + (scene.face?.talking && COMMON_IN_SPEECH.has(id) ? SPEECH_SLACK : 0);
    let gesture: GestureId | null = null;
    let nearest: GestureId | null = null;
    let nearestFit = -1;
    // Every rule runs on every frame: some keep time, and the debug view wants the runner-up.
    for (const { id } of GESTURES) {
      const fit = this.fit(id, scene);
      if (fit >= lineFor(id)) gesture ??= id;
      else if (fit > nearestFit) [nearest, nearestFit] = [id, fit];
    }
    return { gesture, debug: debugOf(scene, nearest, nearest ? lineFor(nearest) - nearestFit : 1) };
  }

  private fit(id: GestureId, scene: Scene): number {
    if (id === 'left_frame') return scene.gone ? 1 : -1;
    return scene.head ? RULES[id](scene, scene.head) : -1;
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
    ...(f ? { jaw: round(f.jaw), zJaw: round(f.zJaw), squint: round(f.squint), zSquint: round(f.zSquint), zDisgust: round(f.zDisgust), smile: round(f.smile), blink: round(f.blink), gaze: round(f.gaze), talking: f.talking } : {}),
    ...(hands.length ? { speed: round(Math.max(...hands.map((h) => h.speed))) } : {}),
    ...(scene.body?.raised != null ? { shoulders: round(scene.body.raised) } : {}),
    // 0 = would fire, 1 = nowhere near.
    ...(nearest ? { nearest, off: round(off) } : {}),
  };
}
