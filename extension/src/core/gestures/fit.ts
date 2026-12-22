/**
 * Soft yes or no. Every check returns how well a measurement meets its limit:
 * 0 exactly at the limit, up to 1 comfortably inside, down to -1 far outside.
 * A gesture is as good as its worst check. That keeps one scale for "passes",
 * "how far off" in the debug view and the sensitivity setting, which moves the
 * line all checks have to reach (see SLACK in classify.ts).
 */
import { clamp } from '../geometry.ts';

export const atLeast = (value: number, limit: number, span: number): number => clamp((value - limit) / span, -1, 1);
export const atMost = (value: number, limit: number, span: number): number => clamp((limit - value) / span, -1, 1);
/** For facts without a middle ground. */
export const holds = (fact: boolean): number => (fact ? 1 : -1);
export const all = (...fits: number[]): number => Math.min(1, ...fits);
export const any = (...fits: number[]): number => Math.max(-1, ...fits);
