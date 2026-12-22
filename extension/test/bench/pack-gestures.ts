import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Gestures the pack uses. The others only matter to people who give them to a meme of their own. */
export function loadPackSync(): Set<string> {
  const reactions = JSON.parse(readFileSync(join(process.cwd(), 'pack/reactions.json'), 'utf8')) as { gesture: string | null }[];
  return new Set(reactions.flatMap((one) => one.gesture ?? []));
}
