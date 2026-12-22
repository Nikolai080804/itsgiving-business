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

/** The picture of a meme, or an icon for effects, which are drawn live. Decoration: the name stands beside it. */
export function MemeThumb({ reaction }: { reaction: Reaction }) {
  const url = useMediaUrl(reaction.kind === 'meme' ? reaction.media : null, 'media');
  return (
    <span class="thumb" data-kind={reaction.kind}>
      {reaction.kind === 'effect' ? (
        <Icon name={EFFECT_ICONS[reaction.effect]} size={28} />
      ) : (
        url && <img src={url} alt="" loading="lazy" decoding="async" />
      )}
    </span>
  );
}
