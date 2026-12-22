import { useRef, useState } from 'preact/hooks';
import { deleteUserMeme, deleteUserSound, exportLibrary, importLibrary } from '../../../shared/library.ts';
import { saveBaseline, saveMutedPeople, saveOverrides } from '../../../shared/store.ts';
import { Button } from '../../components/controls.tsx';
import { Confirm, type Question } from '../../components/dialogs.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { libraryChanged, type Library } from '../../lib/library.ts';
import { saveFile } from '../../lib/save-file.ts';
import { Section } from '../page.tsx';

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "This deletes 3 memes, 1 sound, ..." without the things there are none of. */
function whatGoes(memes: number, sounds: number): string {
  const own = [memes && count(memes, 'meme'), sounds && count(sounds, 'sound')].filter(Boolean);
  const all = [...own, 'your changes to the included memes', 'your choice of people'];
  const copy = own.length ? 'It cannot be undone, so export first if you want a copy.' : 'It cannot be undone.';
  return `This deletes ${all.join(', ')} and your resting face. ${copy}`;
}

export function OwnData({ library, reload }: { library: Library; reload: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const memes = library.reactions.filter((r) => r.origin === 'user');
  const sounds = library.sounds.filter((s) => s.origin === 'user');
  const nothing = !memes.length && !sounds.length;

  const load = async (file: File) => {
    try {
      const added = await importLibrary(file);
      await reload();
      void libraryChanged();
      toast(`Added ${count(added.memes, 'meme')} and ${count(added.sounds, 'sound')}`);
    } catch (error) {
      toastError(error);
    }
  };

  const deleteAll = async () => {
    for (const meme of memes) await deleteUserMeme(meme.id);
    for (const sound of sounds) await deleteUserSound(sound.id);
    await Promise.all([saveOverrides({}), saveMutedPeople([]), saveBaseline(null)]);
    await reload();
    void libraryChanged();
    toast('Everything of yours is deleted');
  };

  return (
    <Section title="Your memes and sounds" hint={`${count(memes.length, 'meme')} and ${count(sounds.length, 'sound')} of your own.`}>
      <div class="buttons">
        <Button icon="download" disabled={nothing} onClick={() => void exportLibrary().then((f) => saveFile(f, 'my-business-memes.json'), toastError)}>
          Export
        </Button>
        <Button icon="upload" onClick={() => input.current?.click()}>
          Import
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
          onClick={() =>
            setQuestion({
              title: 'Delete everything of yours?',
              text: whatGoes(memes.length, sounds.length),
              confirm: 'Delete all',
              onConfirm: () => deleteAll().catch(toastError),
            })
          }
        >
          Delete everything of mine
        </Button>
      </div>
      <p class="os-notiz">One file with all your memes and sounds, to keep or to give to a friend.</p>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Section>
  );
}
