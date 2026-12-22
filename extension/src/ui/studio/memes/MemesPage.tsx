import { useCallback, useState } from 'preact/hooks';
import type { MemeReaction, Reaction } from '../../../core/types.ts';
import type { Overrides } from '../../../shared/settings.ts';
import { newId, saveUserMeme } from '../../../shared/library.ts';
import { Horizon, pasteKey, UploadZone, type Refused } from '../../components/UploadZone.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { libraryChanged, saveShipped } from '../../lib/library.ts';
import { isEdited } from '../../lib/overrides.ts';
import { PageHead, type PageProps } from '../page.tsx';
import { IMAGE_LIMIT_MB, prepareImage, titleFromName } from '../upload.ts';
import { newMeme } from './draft.ts';
import { MemeCard } from './MemeCard.tsx';
import { MemeEditor } from './MemeEditor.tsx';

const FILTERS = {
  all: { label: 'All', test: () => true },
  mine: { label: 'Mine', test: (r: Reaction) => r.origin === 'user' },
  gestures: { label: 'Gestures', test: (r: Reaction) => r.gesture !== null },
  speech: { label: 'Speech', test: (r: Reaction) => r.phrases.length > 0 },
  changed: { label: 'Changed', test: (r: Reaction, overrides: Overrides) => isEdited(overrides, r.id) },
};
type Filter = keyof typeof FILTERS;

export interface Upload {
  meme: MemeReaction;
  file: Blob;
}

export function MemesPage({ settings, library, reload }: PageProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Reaction | null>(null);
  /** New pictures wait here until each one is saved or dropped by the user. */
  const [waiting, setWaiting] = useState<Upload[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Refused[]>([]);

  const onFiles = useCallback(async (files: File[]) => {
    setBusy(true);
    setRefused([]);
    const good: Upload[] = [];
    const bad: Refused[] = [];
    // One after the other: several large pictures at once need a lot of memory.
    for (const file of files) {
      try {
        const { file: picture } = await prepareImage(file);
        good.push({ meme: newMeme(newId('meme'), titleFromName(file.name, 'New meme')), file: picture });
      } catch (error) {
        bad.push({ name: file.name, message: error instanceof Error ? error.message : String(error) });
      }
    }
    setRefused(bad);
    setWaiting(good);
    setTotal(good.length);
    setBusy(false);
  }, []);

  const save = async (reaction: Reaction, file?: Blob) => {
    if (reaction.origin === 'user') await saveUserMeme(reaction as MemeReaction, file);
    else await saveShipped(reaction);
    await reload();
    void libraryChanged();
  };
  const setEnabled = (reaction: Reaction, enabled: boolean) => void save({ ...reaction, enabled }).catch(toastError);

  const { reactions, overrides } = library;
  const passing = (key: Filter) => reactions.filter((r) => FILTERS[key].test(r, overrides));
  const shown = passing(filter);
  const own = [...shown].sort((a, b) => Number(b.origin === 'user') - Number(a.origin === 'user'));
  const empty = filter === 'mine' && !shown.length;
  const upload = waiting[0];
  const editor = upload?.meme ?? editing;

  return (
    <>
      <PageHead title="Memes." more="Yours and ours." />
      <UploadZone
        title={empty ? 'No memes of your own yet' : 'Add your own'}
        hint={`Drop pictures here or paste with ${pasteKey()}. PNG, JPG, WebP, AVIF or GIF up to ${IMAGE_LIMIT_MB} MB.`}
        button="Choose pictures"
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif,.heic"
        pasteType="image/"
        busy={busy}
        refused={refused}
        onFiles={onFiles}
      >
        {empty && <Horizon />}
      </UploadZone>

      <div class="chips" role="group" aria-label="Filter">
        {(Object.keys(FILTERS) as Filter[]).filter((key) => key !== 'changed' || key === filter || passing(key).length > 0).map((key) => (
          <button key={key} type="button" class="os-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {FILTERS[key].label} <span class="os-anzahl os-zahl">{passing(key).length}</span>
          </button>
        ))}
      </div>

      <ul class="meme-grid">
        {own.map((reaction) => (
          <MemeCard key={reaction.id} reaction={reaction} edited={isEdited(overrides, reaction.id)} onOpen={() => setEditing(reaction)} onEnabled={(on) => setEnabled(reaction, on)} />
        ))}
      </ul>

      {editor && (
        <MemeEditor
          key={editor.id}
          reaction={editor}
          upload={upload && { file: upload.file, place: total - waiting.length + 1, total }}
          library={library}
          volume={settings.volume}
          onSave={async (next) => {
            await save(next, upload?.file);
            toast(`Saved "${next.title}"`);
          }}
          onDeleted={reload}
          onClose={() => {
            if (upload) setWaiting((now) => now.slice(1));
            else setEditing(null);
          }}
        />
      )}
    </>
  );
}
