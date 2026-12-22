import { useCallback, useState } from 'preact/hooks';
import type { Layout, Reaction } from '../../../core/types.ts';
import { deleteUserMeme } from '../../../shared/library.ts';
import { Button, Choice, Field, Slider } from '../../components/controls.tsx';
import { Confirm, Drawer, type Question } from '../../components/dialogs.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { seconds } from '../../lib/describe.ts';
import { useLeaveGuard } from '../../lib/leave.ts';
import { libraryChanged, type Library } from '../../lib/library.ts';
import { applyDraft, draftOf, isChanged, LIMITS, problemWith, riskyPhrases, type Draft } from './draft.ts';
import { GestureSelect, SoundSelect } from './pickers.tsx';
import { Preview } from './Preview.tsx';

const LAYOUTS: { value: Layout; label: string }[] = [
  { value: 'face', label: 'On my face' },
  { value: 'side', label: 'Next to me' },
  { value: 'lower', label: 'Bottom' },
  { value: 'full', label: 'Full picture' },
];

interface Props {
  reaction: Reaction;
  /** Set for a picture that is not in the library yet. */
  upload: { file: Blob; place: number; total: number } | undefined;
  library: Library;
  volume: number;
  onSave: (reaction: Reaction) => Promise<void>;
  onDeleted: () => Promise<void>;
  onClose: () => void;
}

export function MemeEditor({ reaction, upload, library, volume, onSave, onDeleted, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(reaction));
  const [question, setQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (change: Partial<Draft>) => setDraft((now) => ({ ...now, ...change }));

  const shipped = library.original.get(reaction.id);
  const dirty = Boolean(upload) || isChanged(reaction, draft);
  const problem = problemWith(draft);
  const risky = riskyPhrases(draft);
  const canReset = shipped && isChanged(shipped, draft);

  const leave = useCallback(() => {
    if (!dirty) return onClose();
    setQuestion({
      title: upload ? 'Leave this picture out?' : 'Discard your changes?',
      text: upload ? 'It has not been saved yet.' : `Your changes to "${reaction.title}" have not been saved.`,
      confirm: upload ? 'Leave out' : 'Discard',
      cancel: 'Keep editing',
      onConfirm: onClose,
    });
  }, [dirty, upload, reaction.title, onClose]);
  useLeaveGuard(dirty, leave);

  const save = async () => {
    setTried(true);
    if (problem) return;
    setSaving(true);
    try {
      await onSave(applyDraft(reaction, draft));
      onClose();
    } catch (error) {
      toastError(error);
      setSaving(false);
    }
  };

  const remove = () =>
    setQuestion({
      title: 'Delete this meme?',
      text: `"${reaction.title}" is removed from this computer. This cannot be undone.`,
      confirm: 'Delete',
      onConfirm: async () => {
        await deleteUserMeme(reaction.id);
        void libraryChanged();
        await onDeleted();
        toast(`Deleted "${reaction.title}"`);
        onClose();
      },
    });

  return (
    <Drawer
      title={upload ? 'New meme' : reaction.title}
      note={upload && upload.total > 1 ? `${upload.place} of ${upload.total}` : undefined}
      onClose={leave}
      footer={
        <>
          {reaction.origin === 'user' && !upload && (
            <Button look="quiet" icon="trash" onClick={remove}>
              Delete
            </Button>
          )}
          {shipped && (
            <Button look="quiet" disabled={!canReset} onClick={() => setDraft(draftOf(shipped))}>
              Reset to original
            </Button>
          )}
          <span class="end">
            <Button look="second" onClick={leave}>
              Cancel
            </Button>
            <Button look="main" disabled={saving || !dirty} onClick={() => void save()}>
              Save
            </Button>
          </span>
        </>
      }
    >
      <Preview reaction={reaction} draft={draft} file={upload?.file} />
      <Choice label="Where it appears" value={draft.layout} options={LAYOUTS} onChange={(layout) => set({ layout })} />

      {shipped ? null : (
        <Field label="Name" error={tried ? problem : null}>
          {(id, note) => (
            <input
              id={id}
              class="os-feld"
              maxLength={LIMITS.title}
              value={draft.title}
              aria-describedby={note}
              aria-invalid={tried && Boolean(problem)}
              onInput={(e) => set({ title: e.currentTarget.value })}
            />
          )}
        </Field>
      )}
      {reaction.kind === 'meme' && (
        <Field label="Captions" hint="One per line. Each time another one is picked. Leave empty for none.">
          {(id, note) => (
            <textarea id={id} class="os-feld" rows={Math.min(6, Math.max(3, draft.captions.split('\n').length))} value={draft.captions} aria-describedby={note} onInput={(e) => set({ captions: e.currentTarget.value })} />
          )}
        </Field>
      )}
      <GestureSelect value={draft.gesture} own={reaction.id} library={library} onChange={(gesture) => set({ gesture })} />
      <Field
        label="Phrases"
        hint={
          risky.length ? `"${risky[0]}" is a single word and may go off in normal talk. Two or more words are safer.` : 'One per line. Say one of them and the meme appears.'
        }
      >
        {(id, note) => (
          <textarea id={id} class="os-feld" rows={2} value={draft.phrases} aria-describedby={note} onInput={(e) => set({ phrases: e.currentTarget.value })} />
        )}
      </Field>
      <SoundSelect value={draft.sound} sounds={library.sounds} volume={volume} onChange={(sound) => set({ sound })} />
      <Slider label="Stays for" value={draft.durationMs / 1000} min={1} max={15} step={0.5} shown={seconds(draft.durationMs)} onChange={(s) => set({ durationMs: s * 1000 })} />
      <p class="os-notiz">While you hold the pose it stays longer, up to 6 seconds.</p>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Drawer>
  );
}
