import type { MediaRef, SoundItem } from '../../../core/types.ts';
import { SPEECH } from '../../../shared/features.ts';
import { GESTURES } from '../../../core/gestures/catalog.ts';
import { Button, Field } from '../../components/controls.tsx';
import { gestureOf } from '../../lib/describe.ts';
import { isSame, type Library } from '../../lib/library.ts';
import { usePlayer } from '../../lib/player.ts';

const GROUPS = [
  { id: 'hands', label: 'Hands' },
  { id: 'face', label: 'Face' },
  { id: 'body', label: 'Body' },
] as const;

export function GestureSelect(p: { value: string | null; own: string; library: Library; onChange: (gesture: string | null) => void }) {
  const users = (gesture: string) => (p.library.byGesture.get(gesture) ?? []).filter((r) => r.id !== p.own).map((r) => r.title);
  const chosen = gestureOf(p.value);
  const others = chosen ? users(chosen.id) : [];
  const hint = !chosen
    ? `Without a gesture it only comes by ${SPEECH ? 'phrase, ' : ''}click or at random.`
    : `${chosen.how}${others.length ? ` ${others.join(' and ')} ${others.length > 1 ? 'use' : 'uses'} it too, so they take turns.` : ''}`;
  return (
    <Field label="Gesture" hint={hint}>
      {(id, note) => (
        <select id={id} class="os-feld" aria-describedby={note} value={p.value ?? ''} onChange={(e) => p.onChange(e.currentTarget.value || null)}>
          <option value="">None</option>
          {GROUPS.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {GESTURES.filter((g) => g.group === group.id).map((g) => {
                const now = users(g.id);
                return (
                  <option key={g.id} value={g.id}>
                    {g.label}
                    {now.length ? ` (now: ${now.join(', ')})` : ''}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
      )}
    </Field>
  );
}

export function SoundSelect(p: { value: MediaRef | null; sounds: SoundItem[]; volume: number; onChange: (sound: MediaRef | null) => void }) {
  const player = usePlayer(p.volume);
  const chosen = p.sounds.find((s) => isSame(s.media, p.value));
  const list = (origin: SoundItem['origin']) =>
    p.sounds
      .filter((s) => s.origin === origin)
      .map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ));
  const own = list('user');
  const included = list('pack');
  const playing = chosen ? player.isPlaying(chosen.media) : false;
  return (
    <Field label="Sound" hint={'Plays only while Sounds are on. Add your own under Sounds.'}>
      {(id, note) => (
        <div class="with-button">
          <select id={id} class="os-feld" aria-describedby={note} value={chosen?.id ?? ''} onChange={(e) => p.onChange(p.sounds.find((s) => s.id === e.currentTarget.value)?.media ?? null)}>
            <option value="">None</option>
            {own.length > 0 && <optgroup label="Mine">{own}</optgroup>}
            {included.length > 0 && <optgroup label="Included">{included}</optgroup>}
          </select>
          <Button icon={playing ? 'stop' : 'play'} disabled={!chosen} onClick={() => chosen && player.toggle(chosen.media)}>
            {playing ? 'Stop' : 'Play'}
          </Button>
        </div>
      )}
    </Field>
  );
}
