/** Whether a site's applyConstraints() call would take something away from the picture as it is now. Pure. */

type Wish = ConstrainULong | ConstrainDouble | undefined;

/** The largest value the wish allows for. */
function atMost(wish: Wish): number {
  if (typeof wish === 'number') return wish;
  return Math.min(wish?.exact ?? Infinity, wish?.ideal ?? Infinity, wish?.max ?? Infinity);
}

/** Cameras report 29.97 or 30.0003 pictures a second. */
const SAME = 0.99;

const aim = (wish: Wish): number | undefined => (typeof wish === 'number' ? wish : (wish?.exact ?? wish?.ideal));

/** Smaller, slower, or cut to another shape. */
export function asksForLess(wanted: MediaTrackConstraints | undefined, now: MediaTrackSettings): boolean {
  if (!wanted) return false;
  return [wanted, ...(wanted.advanced ?? [])].some((set) => {
    if ((['width', 'height', 'frameRate'] as const).some((name) => atMost(set[name]) < (now[name] ?? 0) * SAME)) return true;
    const shape = aim(set.aspectRatio);
    return shape !== undefined && now.aspectRatio !== undefined && Math.abs(shape - now.aspectRatio) > 0.01;
  });
}
