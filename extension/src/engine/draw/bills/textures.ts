/** Both sides of the bill, decoded once. Without them the party has light and sound but no money. */
import type { ResolveUrl } from '../fonts.ts';

export interface BillTextures {
  front: ImageBitmap;
  back: ImageBitmap;
}

export async function loadBills(resolveUrl: ResolveUrl): Promise<BillTextures | null> {
  const side = async (name: string): Promise<ImageBitmap> => {
    const response = await fetch(resolveUrl(`pack/bills/${name}.webp`));
    if (!response.ok) throw new Error(`status ${response.status}`);
    return createImageBitmap(await response.blob());
  };
  try {
    const [front, back] = await Promise.all([side('front'), side('back')]);
    return { front, back };
  } catch {
    return null;
  }
}
