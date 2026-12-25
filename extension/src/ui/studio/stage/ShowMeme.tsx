/** Puts a chosen meme into the picture, also one that is switched off. */
import { useState } from 'preact/hooks';
import type { Reaction } from '../../../core/types.ts';
import { Button, Field, IconButton } from '../../components/controls.tsx';
import type { Library } from '../../lib/library.ts';
import type { LocalEngine } from './local-engine.ts';

export function ShowMeme({ library, engine }: { library: Library; engine: LocalEngine | null }) {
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
    <Field label="Show a meme" hint={engine ? 'It appears in the picture above.' : 'Start the camera to see it in the picture.'}>
      {(field, note) => (
        <div class="show-meme">
          <select id={field} class="os-feld" aria-describedby={note} value={id} onChange={(e) => setChosen(e.currentTarget.value)}>
            {own.length > 0 && <optgroup label="Mine">{options(own)}</optgroup>}
            <optgroup label="Included">{options(included)}</optgroup>
          </select>
          <Button disabled={!engine || !id} onClick={() => id && engine?.fire(id)}>
            Show
          </Button>
          <IconButton icon="shuffle" label="Random meme" disabled={!engine} onClick={() => engine?.random()} />
          <IconButton icon="clear" label="Clear screen" disabled={!engine} onClick={() => engine?.clear()} />
        </div>
      )}
    </Field>
  );
}
