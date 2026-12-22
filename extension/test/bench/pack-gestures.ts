import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Gestures the pack uses. In a call only these are looked for. */
export function usedGestures(): Set<string> {
  const reactions = JSON.parse(readFileSync(join(process.cwd(), 'pack/reactions.json'), 'utf8')) as { gesture: string | null }[];
  return new Set(reactions.flatMap((one) => one.gesture ?? []));
}
