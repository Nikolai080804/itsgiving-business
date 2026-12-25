/**
 * The pack for the previews: the same one the build makes, plus the files it names. `free` is the version
 * that is given away, without the pictures in local/. With `speech` the movie quotes are in.
 */
import { loadPack } from '../../scripts/pack.mjs';

export async function previewPack({ free = false } = {}) {
  const { pack, files } = await loadPack({ free });
  return { json: JSON.stringify(pack), files: new Map(files.map(({ from, to }) => [`pack/${to}`, from])) };
}
