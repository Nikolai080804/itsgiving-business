/** Puts a chosen meme into the picture, also one that is switched off. */
import { useState } from 'preact/hooks';
import type { Reaction } from '../../../core/types.ts';
import { Button, Field } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';

export function ShowMeme({ library, onShow }: { library: Library; onShow: ((id: string) => void) | null }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const list = (origin: Reaction['origin']) => library.reactions.filter((r) => r.origin === origin);
  const own = list('user');
  const included = list('pack');
  const id = library.reactions.find((r) => r.id === chosen)?.id ?? (own[0] ?? included[0])?.id;
  const options = (reactions: Reaction[]) =>
    reactions.map((r) => (
      <option key={r.id} value={r.id}>
        {r.title}
      </option>
    ));
  return (
    <div class="show-meme">
      <Field label="Show a meme" hint={onShow ? 'It appears in the picture above.' : 'Start the camera to see it in the picture.'}>
        {(field, note) => (
          <div class="with-button">
            <select id={field} class="os-feld" aria-describedby={note} value={id} onChange={(e) => setChosen(e.currentTarget.value)}>
              {own.length > 0 && <optgroup label="Mine">{options(own)}</optgroup>}
              <optgroup label="Included">{options(included)}</optgroup>
            </select>
            <Button disabled={!onShow || !id} onClick={() => id && onShow?.(id)}>
              Show
            </Button>
          </div>
        )}
      </Field>
    </div>
  );
}
