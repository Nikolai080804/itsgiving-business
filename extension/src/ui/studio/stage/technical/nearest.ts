/** Which gestures the small panel in the picture shows. Pure. */
import type { Reading } from '../../../../core/gestures/classify.ts';

/** This much closer a gesture has to be to take the place of another one. */
const CLEARLY = 0.12;

/**
 * The closest gestures, each in a row of its own. A row changes only when another gesture is clearly closer:
 * a list that sorts itself anew ten times a second cannot be read.
 */
export function nearest(before: readonly string[], fits: Reading['fits'], count: number): string[] {
  const share = new Map<string, number>(fits.map((fit) => [fit.id, fit.share]));
  const rows = before.filter((id) => share.has(id)).slice(0, count);
  for (const { id } of [...fits].sort((a, b) => b.share - a.share)) {
    if (rows.includes(id)) continue;
    if (rows.length < count) {
      rows.push(id);
      continue;
    }
    const last = rows.reduce((low, row, i) => (share.get(row)! < share.get(rows[low]!)! ? i : low), 0);
    if (share.get(id)! > share.get(rows[last]!)! + CLEARLY) rows[last] = id;
  }
  return rows;
}
