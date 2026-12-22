import { useCallback, useState } from 'preact/hooks';
import type { SoundItem } from '../../../core/types.ts';
import { Button, Field } from '../../components/controls.tsx';
import { Drawer } from '../../components/dialogs.tsx';
import { reasonOf } from '../../components/toast.tsx';
import { LIMITS } from '../memes/draft.ts';

export function RenameSound({ sound, onSave, onClose }: { sound: SoundItem; onSave: (title: string) => Promise<void>; onClose: () => void }) {
  const [title, setTitle] = useState(sound.title);
  const [failed, setFailed] = useState<string | null>(null);
  const missing = !title.trim();
  const save = useCallback(async () => {
    if (missing) return;
    setFailed(null);
    try {
      await onSave(title.trim());
      onClose();
    } catch (error) {
      setFailed(`Could not save. ${reasonOf(error)}`);
    }
  }, [missing, title, onSave, onClose]);
  return (
    <Drawer
      title="Rename sound"
      focusInside
      onClose={onClose}
      problem={failed}
      footer={
        <span class="end">
          <Button look="second" onClick={onClose}>
            Cancel
          </Button>
          <Button look="main" disabled={missing || title === sound.title} onClick={() => void save()}>
            Save
          </Button>
        </span>
      }
    >
      <Field label="Name" error={missing ? 'Give it a name.' : null}>
        {(id, note) => (
          <input
            id={id}
            class="os-feld"
            autofocus
            maxLength={LIMITS.title}
            value={title}
            aria-describedby={note}
            aria-invalid={missing}
            onInput={(e) => setTitle(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save();
            }}
          />
        )}
      </Field>
    </Drawer>
  );
}
