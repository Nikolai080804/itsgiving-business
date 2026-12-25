/** Turns one raw camera frame, plus a short memory, into the scene the rules look at. */
import { Baseline } from '../baseline.ts';
import { dist, median, palmOf } from '../geometry.ts';
import { isGhost } from '../ghosts.ts';
import type { Pt, RawFace, RawFrame, RawHand } from '../types.ts';
import { viewBody, type BodyView } from './body.ts';
import { palmLength, viewHand, type HandView, type Side } from './hand.ts';
import { headFromBody, headFromFace, upright, type Head } from './head.ts';
import { Claps, Dwell, HandTracks, Recent, Share, turns, type Clapping, type HandSample } from './motion.ts';

/** How long the last face stands in for one that is hidden behind the hands. */
export const FACE_MEMORY_MS = 1000;
/** The body model gets sure of wrists only after a second or two. By then people have stopped clapping. */
const WRISTS_OF_CLAPS = 0.3;

/** The expression, raw and in sigmas above the user's own resting face. */
export interface Expression {
  jaw: number; zJaw: number;
  squint: number;
  blink: number;
  smile: number;
  /** The upper lip is pulled up so far that the teeth show. */
  teeth: number;
  lookDown: number;
  /** Eyes to the person's left minus to the right, -1..1. */
  gaze: number;
  /** The mouth has been opening and closing lately. */
  talking: boolean;
}

export interface Scene {
  ts: number;
  head: Head | null;
  /** Null unless the face is visible right now. */
  face: Expression | null;
  hands: HandView[];
  body: BodyView | null;
  /** The lower edge of the picture below the head, on the upright ruler. */
  floor: number;
  claps: Clapping;
  generic: boolean;
  /** Milliseconds a condition has been true, for signs that need extra patience. */
  dwell: (key: string, on: boolean) => number;
  /** Share of the last `windowMs` in which a condition was true, 0..1. */
  share: (key: string, on: boolean, windowMs: number) => number;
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
  return { ts, palm: palmOf(p), tip: p[8]!, size };
}

/**
 * Without the hands that are none. The detector sometimes reports one hand twice. Two real hands in one place have a wrist each.
 * And in a bottle or a glass it sees a second, much smaller hand right beside the real one.
 */
function realHands(frame: RawFrame, faceWidth: number): RawHand[] {
  const hands = frame.hands.filter((hand) => !isGhost(hand, frame.face));
  const [a, b] = hands;
  if (!a || !b) return hands;
  const apart = a.pts.reduce((sum, p, i) => sum + dist(p, b.pts[i]!), 0) / a.pts.length;
  const place = palmOf(a.pts);
  const wrists = frame.body && [15, 16].filter((i) => (frame.body!.visibility[i] ?? 0) > 0.3 && dist(frame.body!.pts[i]!, place) < 1.1 * faceWidth);
  const samePlace = dist(place, palmOf(b.pts)) < 0.18 * faceWidth && wrists !== null && wrists.length < 2;
  if (apart < 0.08 * faceWidth || samePlace) return [a];
  const [small, large] = [palmLength(a.pts), palmLength(b.pts)].sort((x, y) => x - y) as [number, number];
  if (small < 0.62 * large && dist(place, palmOf(b.pts)) < 0.75 * large) return [palmLength(a.pts) === large ? a : b];
  return hands;
}

const inPicture = (p: Pt, frame: RawFrame): boolean => p.x >= 0 && p.y >= 0 && p.x <= frame.w && p.y <= frame.h;

export class Observer {
  private lastHead: { head: Head; ts: number } | null = null;
  private readonly tracks = new HandTracks();
  private readonly claps = new Claps();
  private readonly waiting = new Dwell();
  private readonly shares = new Share();
  private readonly jaw = new Recent(1500);
  private shoulderHeights: number[] = [];
  private shoulderAt = -Infinity;

  look(frame: RawFrame, base: Baseline): Scene {
    const { ts } = frame;
    const head = this.headIn(frame, base);
    const samples = head ? realHands(frame, head.w).filter((h) => inPicture(palmOf(h.pts), frame)) : [];
    const tracks = head ? this.tracks.update(samples.map((h) => sampleOf(h, ts)), ts, head.w) : [];
    const bodySeen = Boolean(frame.body && Math.min(frame.body.visibility[11] ?? 0, frame.body.visibility[12] ?? 0) > 0.5);
    const hands = head ? samples.map((h, i) => viewHand(h, head, sideOf(h, frame, head), tracks[i]!)) : [];
    const body = head && bodySeen ? this.bodyIn(frame, head) : null;
    return {
      ts,
      head,
      face: frame.face ? this.expression(frame.face, base, ts) : null,
      hands,
      body,
      floor: head ? upright({ x: head.eyes.x, y: frame.h }, head).y : Infinity,
      claps: this.claps.update(frame.hands.some((hand) => !isGhost(hand, frame.face)), body && body.wristsSeen > WRISTS_OF_CLAPS ? body.wrists : null, body?.wristsSeen ?? 0, ts),
      generic: base.generic,
      dwell: (key, on) => this.waiting.ms(key, on, ts),
      share: (key, on, windowMs) => this.shares.of(key, on, ts, windowMs),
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
    this.jaw.add(ts, s('jawOpen'));
    return {
      jaw: s('jawOpen'), zJaw: base.z('jawOpen', s('jawOpen')),
      squint: pair('eyeSquint'),
      blink: Math.min(s('eyeBlinkLeft'), s('eyeBlinkRight')),
      smile: pair('mouthSmile'),
      teeth: pair('mouthUpperUp'),
      lookDown: pair('eyeLookDown'),
      gaze: (s('eyeLookOutLeft') + s('eyeLookInRight') - s('eyeLookInLeft') - s('eyeLookOutRight')) / 2,
      talking: turns(this.jaw.values(), 0.08) >= 2,
    };
  }
}
