import { useCallback, useState } from 'preact/hooks';
import type { SoundItem } from '../../../core/types.ts';
import { newId, saveUserSound } from '../../../shared/library.ts';
import { IconButton, Slider } from '../../components/controls.tsx';
import { Confirm, type Question } from '../../components/dialogs.tsx';
import { pasteKey, UploadZone, type Refused } from '../../components/UploadZone.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { percent, seconds } from '../../lib/describe.ts';
import { isSame, libraryChanged, removeSound } from '../../lib/library.ts';
import { usePlayer } from '../../lib/player.ts';
import { PageHead, type PageProps } from '../page.tsx';
import { SOUND_LIMIT_MB, titleFromName } from '../upload.ts';
import { openSound, type OpenedSound } from './open.ts';
import { RenameSound } from './RenameSound.tsx';
import { SoundEditor } from './SoundEditor.tsx';
import { MAX_SECONDS } from './wav.ts';

export function SoundsPage({ settings, change, library, reload }: PageProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [total, setTotal] = useState(0);
  const [opened, setOpened] = useState<{ sound: OpenedSound; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Refused[]>([]);
  const [renaming, setRenaming] = useState<SoundItem | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const player = usePlayer(settings.volume);

  /** Opens the first file that works. Only one is decoded at a time, a long song takes a lot of memory. */
  const openNext = useCallback(async (queue: File[]) => {
    setBusy(true);
    setOpened(null);
    let rest = queue;
    for (const file of queue) {
      rest = rest.slice(1);
      try {
        setOpened({ sound: await openSound(file), title: titleFromName(file.name, 'New sound') });
        break;
      } catch (error) {
        setRefused((now) => [...now, { name: file.name, message: error instanceof Error ? error.message : String(error) }]);
      }
    }
    setFiles(rest);
    setBusy(false);
  }, []);

  const onFiles = useCallback(
    (added: File[]) => {
      setRefused([]);
      setTotal(added.length);
      void openNext(added);
    },
    [openNext],
  );

  const save = async (title: string, file: Blob, durationMs: number) => {
    const id = newId('sound');
    await saveUserSound({ id, title, durationMs, media: { store: 'user', key: id }, origin: 'user' }, file);
    await reload();
    void libraryChanged();
    toast(`Saved "${title}"`);
  };

  const usedBy = (sound: SoundItem) => library.reactions.filter((r) => isSame(r.sound, sound.media)).map((r) => r.title);

  const askDelete = (sound: SoundItem) => {
    const users = usedBy(sound);
    setQuestion({
      title: 'Delete this sound?',
      text: `"${sound.title}" is removed from this computer. ${users.length ? `${users.join(', ')} will be silent.` : 'No meme uses it.'}`,
      confirm: 'Delete',
      onConfirm: async () => {
        await removeSound(sound).catch(toastError);
        await reload();
        void libraryChanged();
      },
    });
  };

  return (
    <>
      <PageHead title="Sounds." more="Up to ten seconds." />
      <UploadZone
        title="Add your own"
        hint={`Drop sounds here or paste with ${pasteKey()}. MP3, WAV, OGG or M4A up to ${SOUND_LIMIT_MB} MB. You pick the best ${MAX_SECONDS} seconds.`}
        button="Choose sounds"
        accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
        pasteType="audio/"
        busy={busy}
        refused={refused}
        onFiles={onFiles}
      />
      <div class="volume-row">
        <Slider label="Volume in calls" value={Math.round(settings.volume * 100)} min={0} max={100} step={1} shown={percent(settings.volume)} onChange={(v) => change({ volume: v / 100 })} />
        <p class="os-notiz">Playing a sound here uses the same volume.</p>
      </div>
      <ul class="sound-list">
        {[...library.sounds].sort((a, b) => Number(b.origin === 'user') - Number(a.origin === 'user')).map((sound) => {
          const users = usedBy(sound);
          const playing = player.isPlaying(sound.media);
          return (
            <li key={sound.id} class="os-zeile">
              <IconButton icon={playing ? 'stop' : 'play'} label={`${playing ? 'Stop' : 'Play'} ${sound.title}`} onClick={() => player.toggle(sound.media)} />
              <span class="os-zeile-name">{sound.title}</span>
              {sound.origin === 'user' && (
                <span class="os-kat" data-kat="gruen">
                  Mine
                </span>
              )}
              <span class="os-zeile-sub sound-users" title={users.join(', ')}>
                {users.length ? users.join(', ') : 'Not used'}
              </span>
              <span class="os-zeile-meta os-zahl">{seconds(sound.durationMs)}</span>
              <span class="sound-actions">
                {sound.origin === 'user' && (
                  <>
                    <IconButton icon="edit" label={`Rename ${sound.title}`} onClick={() => setRenaming(sound)} />
                    <IconButton icon="trash" label={`Delete ${sound.title}`} onClick={() => askDelete(sound)} />
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {opened && (
        <SoundEditor
          key={opened.title + files.length}
          sound={opened.sound}
          title={opened.title}
          note={total > 1 ? `${total - files.length} of ${total}` : undefined}
          volume={settings.volume}
          onSave={save}
          onClose={() => void openNext(files)}
        />
      )}
      {renaming && (
        <RenameSound
          sound={renaming}
          onClose={() => setRenaming(null)}
          onSave={async (title) => {
            await saveUserSound({ ...renaming, title });
            await reload();
            void libraryChanged();
          }}
        />
      )}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </>
  );
}
