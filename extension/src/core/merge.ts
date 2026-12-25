/** The shipped pack, the user's changes to it and the user's own memes and sounds, as one library. Pure. */
import type { Overrides, ReactionOverride } from '../shared/settings.ts';
import type { Character, MediaRef, MemeReaction, Pack, Reaction, SoundItem } from './types.ts';

export interface Library {
  /** Everything, also what is switched off, so that a preview can still find it. */
  reactions: Reaction[];
  characters: Character[];
  sounds: SoundItem[];
  /** Only what is switched on. Several reactions on one gesture take turns, see core/picker.ts. */
  byGesture: Map<string, Reaction[]>;
}

function withOverride(reaction: Reaction, change: ReactionOverride | undefined): Reaction {
  if (!change) return reaction;
  const out: Reaction = {
    ...reaction,
    enabled: change.enabled ?? reaction.enabled,
    gesture: change.gesture === undefined ? reaction.gesture : change.gesture,
    phrases: change.phrases ?? reaction.phrases,
    sound: change.sound === undefined ? reaction.sound : change.sound,
    layout: change.layout ?? reaction.layout,
    durationMs: change.durationMs ?? reaction.durationMs,
  };
  if (out.kind === 'meme' && change.captions) out.captions = change.captions;
  if (out.kind === 'meme' && change.media) out.media = change.media;
  return out;
}

/**
 * A user meme shares its gesture with the pack's meme until the user switches that one off or gives it
 * another gesture, which is what the overrides say.
 */
export function mergeLibrary(
  pack: Pack,
  overrides: Overrides,
  userMemes: readonly MemeReaction[],
  userSounds: readonly SoundItem[],
  mutedCharacters: readonly string[],
): Library {
  const userSoundKeys = new Set(userSounds.map((sound) => sound.media.key));
  const heard = (sound: MediaRef | null): MediaRef | null =>
    sound?.store === 'user' && !userSoundKeys.has(sound.key) ? null : sound; // the user deleted the file

  const reactions = [
    ...pack.reactions.map((reaction) =>
      withOverride(reaction, Object.hasOwn(overrides, reaction.id) ? overrides[reaction.id] : undefined),
    ),
    ...userMemes,
  ].map((reaction) => ({ ...reaction, sound: heard(reaction.sound) }));

  const byGesture = new Map<string, Reaction[]>();
  for (const reaction of reactions) {
    if (!reaction.enabled || !reaction.gesture) continue;
    const sharing = byGesture.get(reaction.gesture);
    if (sharing) sharing.push(reaction);
    else byGesture.set(reaction.gesture, [reaction]);
  }

  const muted = new Set(mutedCharacters);
  return {
    reactions,
    characters: pack.characters.map((one) => (muted.has(one.id) ? { ...one, enabled: false } : one)),
    sounds: [...pack.sounds, ...userSounds],
    byGesture,
  };
}
