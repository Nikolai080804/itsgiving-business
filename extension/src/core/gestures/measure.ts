/** Turns one raw camera frame, plus a short memory, into the scene the rules look at. */
import { Baseline } from '../baseline.ts';
import { dist, median, palmOf, sub } from '../geometry.ts';
import type { Pt, RawFace, RawFrame, RawHand } from '../types.ts';
import { viewBody, type BodyView } from './body.ts';
import { palmLength, viewHand, type HandView, type Side } from './hand.ts';
import { headFromBody, headFromFace, type Head } from './head.ts';
import { Dwell, HandTracks, Presence, Recent, turns, type HandSample } from './motion.ts';

/** How long the last face stands in for one that is hidden behind the hands. */
export const FACE_MEMORY_MS = 1000;
const Z_CAP = 8;

/** The expression, raw and in sigmas above the user's own resting face. */
export interface Expression {
  jaw: number; zJaw: number;
  squint: number; zSquint: number;
  blink: number; lidsShut: boolean;
  smile: number; zSmile: number;
  sneer: number; zSneer: number;
  brow: number; zDisgust: number;
  lookDown: number;
  /** Eyes to the person's left minus to the right, -1..1. */
  gaze: number;
  /** The mouth has been opening and closing lately. */
  talking: boolean;
  /** Largest change of mouth and smile over the last moments. */
  restless: number;
}

export interface Scene {
  ts: number;
  head: Head | null;
  /** Null unless the face is visible right now. */
  face: Expression | null;
  hands: HandView[];
  body: BodyView | null;
  /** Somebody was here for a while and is gone. */
  gone: boolean;
  generic: boolean;
  /** Milliseconds a condition has been true, for signs that need extra patience. */
  dwell: (key: string, on: boolean) => number;
}

/** Eyelids closed by shape, not by score: the score also rises when somebody looks down. */
function lidsShut(face: RawFace): boolean {
  const open = (top: number, bottom: number, a: number, b: number) =>
    dist(face.pts[top]!, face.pts[bottom]!) / (dist(face.pts[a]!, face.pts[b]!) || 1e-6);
  return Math.max(open(159, 145, 33, 133), open(386, 374, 362, 263)) < 0.16;
}

function sideOf(hand: RawHand, frame: RawFrame, head: Head): Side | null {
  if (frame.body) {
    const { pts, visibility } = frame.body;
    // A wrist the body model does not see cannot be the one of this hand.
    const [left, right] = [15, 16].map((i) => ((visibility[i] ?? 0) > 0.5 ? dist(hand.pts[0]!, pts[i]!) : Infinity)) as [number, number];
    if (Math.min(left, right) < 0.6 * head.w && Math.max(left, right) > 1.5 * Math.min(left, right)) return left < right ? 'Left' : 'Right';
  }
  // The detector's own left and right depend on whether it expects a mirrored picture, so place decides.
  const x = (palmOf(hand.pts).x - head.eyes.x) / head.w;
  return Math.abs(x) < 0.6 ? null : x > 0 ? 'Left' : 'Right';
}

function sampleOf(hand: RawHand, ts: number): HandSample {
  const p = hand.pts;
  const size = palmLength(p);
  const tips = { x: (p[8]!.x + p[12]!.x) / 2, y: (p[8]!.y + p[12]!.y) / 2 };
  const rub = sub(p[4]!, tips);
  return { ts, palm: palmOf(p), tip: p[8]!, size, rub: { x: rub.x / size, y: rub.y / size } };
}

/** The detector sometimes reports one hand twice. */
function withoutTwins(hands: RawHand[], faceWidth: number): RawHand[] {
  const apart = (a: RawHand, b: RawHand) => a.pts.reduce((s, p, i) => s + dist(p, b.pts[i]!), 0) / a.pts.length;
  return hands.filter((h, i) => !hands.slice(0, i).some((other) => apart(h, other) < 0.08 * faceWidth));
}

const inPicture = (p: Pt, frame: RawFrame): boolean => p.x >= 0 && p.y >= 0 && p.x <= frame.w && p.y <= frame.h;

export class Observer {
  private lastHead: { head: Head; ts: number } | null = null;
  private readonly tracks = new HandTracks();
  private readonly presence = new Presence();
  private readonly waiting = new Dwell();
  private readonly jaw = new Recent(1500);
  private readonly mouth = new Recent(900);
  private readonly smile = new Recent(900);
  private shoulderHeights: number[] = [];
  private shoulderAt = -Infinity;

  look(frame: RawFrame, base: Baseline): Scene {
    const { ts } = frame;
    const head = this.headIn(frame, base);
    const samples = head ? withoutTwins(frame.hands, head.w).filter((h) => inPicture(palmOf(h.pts), frame)) : [];
    const tracks = head ? this.tracks.update(samples.map((h) => sampleOf(h, ts)), ts, head.w) : [];
    const bodySeen = Boolean(frame.body && Math.min(frame.body.visibility[11] ?? 0, frame.body.visibility[12] ?? 0) > 0.5);
    return {
      ts,
      head,
      face: frame.face ? this.expression(frame.face, base, ts) : null,
      hands: head ? samples.map((h, i) => viewHand(h, head, sideOf(h, frame, head), tracks[i]!)) : [],
      body: head && bodySeen ? this.bodyIn(frame, head) : null,
      gone: this.presence.update(Boolean(frame.face) || frame.hands.length > 0 || bodySeen, ts),
      generic: base.generic,
      dwell: (key, on) => this.waiting.ms(key, on, ts),
    };
  }

  private headIn(frame: RawFrame, base: Baseline): Head | null {
    if (frame.face) {
      const head = headFromFace(frame.face, base);
      this.lastHead = { head, ts: frame.ts };
      return head;
    }
    const age = this.lastHead ? frame.ts - this.lastHead.ts : Infinity;
    if (age <= FACE_MEMORY_MS) return { ...this.lastHead!.head, source: 'recent', ageMs: age };
    return frame.body ? headFromBody(frame.body) : null;
  }

  private bodyIn(frame: RawFrame, head: Head): BodyView {
    const body = viewBody(frame.body!, head);
    if (this.shoulderHeights.length >= 6) body.raised = median(this.shoulderHeights) - body.shoulderY;
    if (head.source === 'live' && frame.ts - this.shoulderAt >= 500) {
      this.shoulderAt = frame.ts;
      this.shoulderHeights = [...this.shoulderHeights.slice(-39), body.shoulderY];
    }
    return body;
  }

  private expression(face: RawFace, base: Baseline, ts: number): Expression {
    const s = (name: string) => face.shapes[name] ?? 0;
    const pair = (name: string) => (s(`${name}Left`) + s(`${name}Right`)) / 2;
    const zPair = (name: string) => (base.z(`${name}Left`, s(`${name}Left`)) + base.z(`${name}Right`, s(`${name}Right`))) / 2;
    const cap = (name: string) => Math.min(zPair(name), Z_CAP);
    this.jaw.add(ts, s('jawOpen'));
    this.mouth.add(ts, s('jawOpen'));
    this.smile.add(ts, pair('mouthSmile'));
    return {
      jaw: s('jawOpen'), zJaw: base.z('jawOpen', s('jawOpen')),
      squint: pair('eyeSquint'), zSquint: zPair('eyeSquint'),
      blink: Math.min(s('eyeBlinkLeft'), s('eyeBlinkRight')), lidsShut: lidsShut(face),
      smile: pair('mouthSmile'), zSmile: zPair('mouthSmile'),
      sneer: pair('noseSneer'), zSneer: zPair('noseSneer'),
      brow: pair('browDown'),
      zDisgust: 2 * cap('noseSneer') + cap('browDown') + cap('mouthFrown') + cap('mouthUpperUp'),
      lookDown: pair('eyeLookDown'),
      gaze: (s('eyeLookOutLeft') + s('eyeLookInRight') - s('eyeLookInLeft') - s('eyeLookOutRight')) / 2,
      talking: turns(this.jaw.values(), 0.08) >= 2,
      restless: Math.max(this.mouth.range(), this.smile.range()),
    };
  }
}
