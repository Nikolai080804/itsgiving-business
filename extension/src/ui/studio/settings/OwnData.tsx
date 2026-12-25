import { useRef, useState } from 'preact/hooks';
import { SPEECH } from '../../../shared/features.ts';
import { deleteUserMeme, deleteUserPicture, deleteUserSound } from '../../../shared/library.ts';
import { saveMutedCharacters, saveOverrides, saveTaught } from '../../../shared/store.ts';
import { Button } from '../../components/controls.tsx';
import { Confirm, type Question } from '../../components/dialogs.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { libraryChanged, type Library } from '../../lib/library.ts';
import { saveFile } from '../../lib/save-file.ts';
import { Section } from '../page.tsx';
import { BACKUP_NAME, count, exportBackup, importBackup, importedText } from './backup.ts';

/** "This deletes 3 memes, 1 sound, ..." without the things there are none of. */
function whatGoes(memes: number, sounds: number, canExport: boolean): string {
  const own = [memes && count(memes, 'meme'), sounds && count(sounds, 'sound')].filter(Boolean);
  const all = [...own, 'your changes to the included memes', ...(SPEECH ? ['your choice of movie characters'] : [])];
  const copy = canExport ? ' Export first if you want a copy of everything except the gestures you taught.' : '';
  return `This deletes ${all.join(', ')} and the gestures you taught. It cannot be undone.${copy}`;
}

export function OwnData({ library, reload }: { library: Library; reload: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const memes = library.reactions.filter((r) => r.origin === 'user');
  const sounds = library.sounds.filter((s) => s.origin === 'user');
  const nothing = !memes.length && !sounds.length && !Object.keys(library.overrides).length && library.characters.every((c) => c.enabled);

  const save = async () => {
    setBusy('export');
    try {
      saveFile(await exportBackup(), BACKUP_NAME);
    } catch (error) {
      toastError(error);
    }
    setBusy(null);
  };

  const load = async (file: File) => {
    setBusy('import');
    try {
      const added = await importBackup(file);
      const text = importedText(added);
      if (added.memes || added.sounds || added.changes) toast(text);
      else toastError(text);
    } catch (error) {
      toastError(error);
    }
    // Also after an error: part of the file may have been saved before the disk was full.
    await reload();
    void libraryChanged();
    setBusy(null);
  };

  const deleteAll = async () => {
    for (const meme of memes) await deleteUserMeme(meme.id);
    for (const sound of sounds) await deleteUserSound(sound.id);
    for (const { media } of Object.values(library.overrides)) if (media) await deleteUserPicture(media);
    await Promise.all([saveOverrides({}), saveMutedCharacters([]), saveTaught([])]);
    await reload();
    void libraryChanged();
    toast('Everything of yours is deleted');
  };

  return (
    <Section title="Your memes and sounds" hint={`${count(memes.length, 'meme')} and ${count(sounds.length, 'sound')} of your own.`}>
      <div class="buttons">
        <Button icon="download" disabled={nothing || busy !== null} onClick={() => void save()}>
          {busy === 'export' ? 'Exporting' : 'Export'}
        </Button>
        <Button icon="upload" disabled={busy !== null} onClick={() => input.current?.click()}>
          {busy === 'import' ? 'Importing' : 'Import'}
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          accept="application/json,.json"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void load(file);
          }}
        />
        <Button
          look="quiet"
          icon="trash"
          disabled={busy !== null}
          onClick={() =>
            setQuestion({
              title: 'Delete everything of yours?',
              text: whatGoes(memes.length, sounds.length, !nothing),
              confirm: 'Delete all',
              onConfirm: () => deleteAll().catch(toastError),
            })
          }
        >
          Delete everything of mine
        </Button>
      </div>
      <p class="os-notiz">One file with your memes, sounds and changes. The gestures you taught are not in it.</p>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Section>
  );
}
