import { GESTURES, type GestureId } from './gestures/catalog.ts';
import type { Sensitivity } from './types.ts';

/** A pose may be lost this long, or for one picture, and goes on where it was. After that its time runs backwards. */
const DROPOUT_MS = 160;
/** After firing, the pose must be gone this long before it can fire again. */
const RELEASE_MS = 400;
/** Nothing fires this long after anything fired. */
const PAUSE_MS = 1200;
/** Most time a single step may add. A frozen picture is no proof of holding. */
const MAX_STEP_MS = 250;
const LOSS = 1.5;

const PATIENCE: Record<Sensitivity, number> = { calm: 1.5, normal: 1, lively: 0.7 };
const HOLD = new Map(GESTURES.map((g) => [g.id, g.holdMs]));

interface Run {
  heldMs: number;
  seenAt: number;
}

export interface ArmingResult {
  /** Set in the one frame in which a gesture has been held long enough. */
  fired: GestureId | null;
  /** The pose being held: the one that fired until it is released, otherwise the one building up. */
  held: GestureId | null;
  /** 0..1 of the hold time, 1 once it has fired. */
  progress: number;
}

/** Turns noisy per-frame gestures into single firings. Everything is measured in time, never in frames. */
export class Arming {
  private readonly runs = new Map<GestureId, Run>();
  private latched: { id: GestureId; seenAt: number } | null = null;
  private firedAt = -Infinity;
  private lastTs = 0;

  constructor(private sensitivity: Sensitivity) {}

  setSensitivity(sensitivity: Sensitivity): void {
    this.sensitivity = sensitivity;
  }

  update(gesture: GestureId | null, ts: number): ArmingResult {
    this.release(gesture, ts);
    this.track(gesture, ts);
    const ready = this.leader();
    if (ready && ready.progress >= 1 && ts - this.firedAt >= PAUSE_MS) {
      this.firedAt = ts;
      this.latched = { id: ready.id, seenAt: ts };
      this.runs.delete(ready.id);
      return { fired: ready.id, held: ready.id, progress: 1 };
    }
    if (this.latched) return { fired: null, held: this.latched.id, progress: 1 };
    return { fired: null, held: ready?.id ?? null, progress: ready?.progress ?? 0 };
  }

  private release(gesture: GestureId | null, ts: number): void {
    if (!this.latched) return;
    if (gesture === this.latched.id) this.latched.seenAt = ts;
    else if (ts - this.latched.seenAt >= RELEASE_MS) this.latched = null;
  }

  private track(gesture: GestureId | null, ts: number): void {
    const step = Math.min(Math.max(ts - this.lastTs, 0), MAX_STEP_MS);
    this.lastTs = ts;
    // Detectors lose a hand now and then. A pose seen in two of three pictures still gets there.
    for (const [id, run] of this.runs) {
      if (id === gesture || ts - run.seenAt <= Math.max(DROPOUT_MS, step)) continue;
      run.heldMs -= LOSS * step;
      if (run.heldMs <= 0) this.runs.delete(id);
    }
    if (!gesture || gesture === this.latched?.id) return;
    const run = this.runs.get(gesture);
    if (!run) {
      this.runs.set(gesture, { heldMs: 0, seenAt: ts });
      return;
    }
    // After a longer gap nobody knows what the hand did in between, so only the last step counts.
    const gap = Math.max(ts - run.seenAt, 0);
    run.heldMs += gap <= DROPOUT_MS ? gap : step;
    run.seenAt = ts;
  }

  private leader(): { id: GestureId; progress: number } | null {
    let best: { id: GestureId; progress: number } | null = null;
    for (const [id, run] of this.runs) {
      const progress = Math.min(1, run.heldMs / ((HOLD.get(id) ?? 500) * PATIENCE[this.sensitivity]));
      if (!best || progress > best.progress) best = { id, progress };
    }
    return best;
  }
}
