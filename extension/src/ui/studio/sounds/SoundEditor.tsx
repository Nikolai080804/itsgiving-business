import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field } from '../../components/controls.tsx';
import { Confirm, Drawer, type Question } from '../../components/dialogs.tsx';
import { reasonOf } from '../../components/toast.tsx';
import { useLeaveGuard } from '../../lib/leave.ts';
import { LIMITS } from '../memes/draft.ts';
import type { OpenedSound } from './open.ts';
import { cut, encodeWav, firstSelection, MAX_SECONDS, type Selection } from './wav.ts';
import { Waveform } from './Waveform.tsx';

interface Props {
  sound: OpenedSound;
  title: string;
  note: string | undefined;
  volume: number;
  onSave: (title: string, file: Blob, durationMs: number) => Promise<void>;
  onClose: () => void;
}

/** Plays the chosen part exactly as it will be stored. `position` runs from 0 to 1. */
function usePartPlayer(sound: OpenedSound, part: Selection, volume: number) {
  const [position, setPosition] = useState<number | null>(null);
  const running = useRef<{ context: AudioContext; frame: number } | null>(null);
  const stop = useCallback(() => {
    if (!running.current) return;
    cancelAnimationFrame(running.current.frame);
    void running.current.context.close();
    running.current = null;
    setPosition(null);
  }, []);
  useEffect(() => stop, [stop]);
  const play = () => {
    stop();
    const samples = cut(sound.samples, sound.rate, part.start, part.end);
    const context = new AudioContext();
    const buffer = context.createBuffer(1, samples.length, sound.rate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(new GainNode(context, { gain: volume })).connect(context.destination);
    source.onended = stop;
    source.start();
    const begun = context.currentTime;
    const step = () => {
      if (!running.current) return;
      setPosition(Math.min(1, (context.currentTime - begun) / buffer.duration));
      running.current.frame = requestAnimationFrame(step);
    };
    running.current = { context, frame: requestAnimationFrame(step) };
  };
  return { position, play, stop };
}

export function SoundEditor({ sound, title: first, note, volume, onSave, onClose }: Props) {
  const [title, setTitle] = useState(first);
  const [part, setPart] = useState(() => firstSelection(sound.duration));
  const [question, setQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const player = usePartPlayer(sound, part, volume);
  const { stop } = player;
  const length = part.end - part.start;
  const missing = !title.trim();

  const leave = useCallback(
    () =>
      setQuestion({
        title: 'Leave this sound out?',
        text: 'It has not been saved yet.',
        confirm: 'Leave out',
        cancel: 'Keep editing',
        onConfirm: onClose,
      }),
    [onClose],
  );
  useLeaveGuard(true, leave);

  const save = async () => {
    if (missing) return;
    stop();
    setSaving(true);
    setFailed(null);
    try {
      const samples = cut(sound.samples, sound.rate, part.start, part.end);
      const file = new Blob([encodeWav(samples, sound.rate)], { type: 'audio/wav' });
      await onSave(title.trim(), file, Math.round((samples.length / sound.rate) * 1000));
      onClose();
    } catch (error) {
      setFailed(`Could not save. ${reasonOf(error)}`);
      setSaving(false);
    }
  };

  return (
    <Drawer
      title="New sound"
      note={note}
      onClose={leave}
      problem={failed}
      footer={
        <>
          <Button icon={player.position === null ? 'play' : 'stop'} onClick={player.position === null ? player.play : stop}>
            {player.position === null ? 'Play part' : 'Stop'}
          </Button>
          <span class="end">
            <Button look="second" onClick={leave}>
              Cancel
            </Button>
            <Button look="main" disabled={saving || missing} onClick={() => void save()}>
              Save
            </Button>
          </span>
        </>
      }
    >
      <Waveform
        sound={sound}
        part={part}
        position={player.position}
        onChange={(next) => {
          stop();
          setPart(next);
        }}
      />
      <p class="os-notiz os-zahl">
        {length.toFixed(1)} of {sound.duration.toFixed(1)} seconds chosen. Only this part is kept, {MAX_SECONDS} seconds at most.
      </p>
      <Field label="Name" error={missing ? 'Give it a name.' : null}>
        {(id, described) => (
          <input
            id={id}
            class="os-feld"
            maxLength={LIMITS.title}
            value={title}
            aria-describedby={described}
            aria-invalid={missing}
            onInput={(e) => setTitle(e.currentTarget.value)}
          />
        )}
      </Field>
      {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
    </Drawer>
  );
}
