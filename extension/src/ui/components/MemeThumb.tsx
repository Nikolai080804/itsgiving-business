import type { EffectId, Reaction } from '../../core/types.ts';
import { useMediaUrl } from '../lib/library.ts';
import { Icon, type IconName } from './Icon.tsx';

const EFFECT_ICONS: Record<EffectId, IconName> = {
  'money-rain': 'money',
  'air-chart': 'chart',
  'breaking-news': 'news',
  'bcg-matrix': 'matrix',
  'meeting-cost': 'clock',
  'im-out': 'exit',
};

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

/** The picture of a meme, or an icon for effects, which are drawn live. Decoration: the name stands beside it. */
export function MemeThumb({ reaction }: { reaction: Reaction }) {
  const url = useMediaUrl(reaction.kind === 'meme' ? reaction.media : null, 'media');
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
