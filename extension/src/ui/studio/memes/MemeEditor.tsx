import { useCallback, useRef, useState } from 'preact/hooks';
import { SPEECH } from '../../../shared/features.ts';
import type { Layout, Reaction } from '../../../core/types.ts';
import { deleteUserMeme } from '../../../shared/library.ts';
import { Button, Choice, Field, Slider } from '../../components/controls.tsx';
import { Confirm, Drawer, type Question } from '../../components/dialogs.tsx';
import { reasonOf, toast } from '../../components/toast.tsx';
import { seconds } from '../../lib/describe.ts';
import { useLeaveGuard } from '../../lib/leave.ts';
import { libraryChanged, type Library } from '../../lib/library.ts';
import { applyDraft, draftOf, isChanged, LIMITS, problemWith, riskyPhrases, tooMuch, type Draft } from './draft.ts';
import { OwnPicture } from './OwnPicture.tsx';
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
  /** `picture` is a new one for a shipped meme. */
  onSave: (reaction: Reaction, picture: Blob | null) => Promise<void>;
  onDeleted: () => Promise<void>;
  onClose: () => void;
}

export function MemeEditor({ reaction, upload, library, volume, onSave, onDeleted, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(reaction));
  const [picture, setPicture] = useState<Blob | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const name = useRef<HTMLInputElement>(null);
  const set = (change: Partial<Draft>) => setDraft((now) => ({ ...now, ...change }));

  const isFilm = reaction.kind === 'effect' && reaction.effect === 'film';
  const shipped = library.original.get(reaction.id);
  const dirty = Boolean(upload) || picture !== null || isChanged(reaction, draft);
  const problem = problemWith(draft);
  const risky = riskyPhrases(draft);
  const canReset = shipped && (picture !== null || isChanged(shipped, draft));
  const hasPicture = Boolean(upload || picture || draft.media);
  const reset = (change: Partial<Draft>) => {
    setPicture(null);
    set(change);
  };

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
    if (problem) return name.current?.focus();
    setSaving(true);
    setFailed(null);
    try {
      await onSave(applyDraft(reaction, draft), picture);
      onClose();
    } catch (error) {
      setFailed(`Could not save. ${reasonOf(error)}`);
      setSaving(false);
    }
  };

  const remove = () =>
    setQuestion({
      title: 'Delete this meme?',
      text: `"${reaction.title}" is removed from this computer. This cannot be undone.`,
      confirm: 'Delete',
      onConfirm: async () => {
        try {
          await deleteUserMeme(reaction.id);
        } catch (error) {
          return setFailed(`Could not delete. ${reasonOf(error)}`);
        }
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
      problem={failed}
      footer={
        <>
          {reaction.origin === 'user' && !upload && (
            <Button look="quiet" icon="trash" onClick={remove}>
              Delete
            </Button>
          )}
          {shipped && (
            <Button look="quiet" disabled={!canReset} onClick={() => reset(draftOf(shipped))}>
              Reset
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
      <Preview reaction={reaction} draft={draft} file={upload?.file ?? picture ?? undefined} />
      {shipped?.kind === 'meme' && <OwnPicture meme={shipped} media={draft.media} picked={picture} onPick={setPicture} onRemove={() => reset({ media: shipped.media })} />}
      {/* Effects have their fixed place in the picture, and so have words without a picture. */}
      {reaction.kind === 'meme' && hasPicture && <Choice label="Where it appears" value={draft.layout} options={LAYOUTS} onChange={(layout) => set({ layout })} />}

      {shipped ? null : (
        <Field label="Name" error={tried ? problem : null}>
          {(id, note) => (
            <input
              id={id}
              ref={name}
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
        <Field
          label="Captions"
          error={tooMuch(draft.captions, LIMITS.caption)}
          hint="One per line. A different one each time."
        >
          {(id, note) => (
            <textarea id={id} class="os-feld" rows={Math.min(6, Math.max(3, draft.captions.split('\n').length))} value={draft.captions} aria-describedby={note} onInput={(e) => set({ captions: e.currentTarget.value })} />
          )}
        </Field>
      )}
      <GestureSelect value={draft.gesture} own={reaction.id} library={library} onChange={(gesture) => set({ gesture })} />
      {SPEECH && (
        <Field
          label="Phrases"
          error={tooMuch(draft.phrases, LIMITS.phrase)}
          hint={
            risky.length ? `"${risky[0]}" is one word. It fires whenever you say it almost on its own.` : 'One per line. Say one on its own, pause, and the meme appears.'
          }
        >
          {(id, note) => (
            <textarea id={id} class="os-feld" rows={2} value={draft.phrases} aria-describedby={note} onInput={(e) => set({ phrases: e.currentTarget.value })} />
          )}
        </Field>
      )}
      <SoundSelect value={draft.sound} sounds={library.sounds} volume={volume} onChange={(sound) => set({ sound })} />
      {/* A quote stays as long as it takes to read it. */}
      {!isFilm && <Slider label="Stays for" value={draft.durationMs / 1000} min={1} max={15} step={0.5} shown={seconds(draft.durationMs)} onChange={(s) => set({ durationMs: s * 1000 })} />}
      {reaction.kind === 'meme' && <p class="os-notiz">After a click. While you hold a pose it stays longer, up to 6 seconds.</p>}
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Drawer>
  );
}
