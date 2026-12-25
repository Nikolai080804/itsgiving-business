import type { EffectId, Reaction } from '../../core/types.ts';
import { useMediaUrl } from '../lib/library.ts';
import { Icon, type IconName } from './Icon.tsx';

const EFFECT_ICONS: Record<EffectId, IconName> = {
  'meeting-cost': 'clock',
  party: 'party',
  rainbow: 'rainbow',
  film: 'film',
};

/** The shortest caption is the one that can still be read on a small tile. */
const shortest = (captions: readonly string[], title: string): string =>
  captions.reduce<string | null>((best, one) => (best === null || one.length < best.length ? one : best), null)?.replaceAll('|', ' ') ?? title;

/** Puts the first picture of a moving GIF in its place, for people who asked for less motion. */
function holdStill(img: HTMLImageElement) {
  // Only own files can be GIFs, and those come from a blob.
  if (!img.src.startsWith('blob:') || !matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 480 / img.naturalWidth);
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.src = canvas.toDataURL('image/webp');
}

/**
 * The picture of a meme, its words when it has none, or an icon for effects, which are drawn live.
 * Decoration: the name stands beside it.
 */
export function MemeThumb({ reaction }: { reaction: Reaction }) {
  const url = useMediaUrl(reaction.kind === 'meme' ? reaction.media : null, 'media');
  if (reaction.kind === 'meme' && !reaction.media) {
    return (
      <span class="thumb" data-kind="letters" aria-hidden="true">
        <span>{shortest(reaction.captions, reaction.title)}</span>
      </span>
    );
  }
  return (
    <span class="thumb" data-kind={reaction.kind}>
      {reaction.kind === 'effect' ? (
        <Icon name={EFFECT_ICONS[reaction.effect]} size={28} />
      ) : (
        url && <img src={url} alt="" loading="lazy" decoding="async" onLoad={(e) => holdStill(e.currentTarget)} />
      )}
    </span>
  );
}
