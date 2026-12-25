import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choice, Switch } from '../../components/controls.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { saveFile } from '../../lib/save-file.ts';
import { recordingName, type Format } from './crop.ts';
import { StageRecorder } from './recorder.ts';
import type { Technical } from './technical/useTechnical.ts';
import type { Stage } from './useStage.ts';

const FORMATS: { value: Format; label: string }[] = [
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
];

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

interface Props {
  stage: Stage;
  format: Format;
  onFormat: (format: Format) => void;
  onRecording: (on: boolean) => void;
  technical: Technical;
  /** Whether the technical view is on. Then it goes into the recording as well. */
  measuring: boolean;
}

/** Records the picture as others see it, never mirrored. The file is saved as soon as recording stops. */
export function RecordBar({ stage, format, onFormat, onRecording, technical, measuring }: Props) {
  // The view may change in the middle of a recording.
  const drawn = useRef(measuring);
  drawn.current = measuring;
  const recorder = useRef<StageRecorder | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [voice, setVoice] = useState(true);
  const [saving, setSaving] = useState(false);
  const recording = seconds !== null;

  const stop = async () => {
    const current = recorder.current;
    if (!current) return;
    recorder.current = null;
    setSeconds(null);
    onRecording(false);
    setSaving(true);
    const file = await current.stop().finally(() => {
      stage.audio.endRecording();
      technical.endRecording();
      setSaving(false);
    });
    if (!file.size) return toastError('Nothing was recorded.');
    saveFile(file, recordingName(current.type, format, new Date()));
    toast('Saved to your downloads');
  };
  const stopNow = useRef(stop);
  stopNow.current = stop;

  const start = async () => {
    if (!stage.video) return;
    try {
      technical.startRecording();
      const delayMs = measuring ? technical.delayMs : 0;
      const audio = await stage.audio.record(voice, delayMs);
      recorder.current = new StageRecorder(stage.video, audio, { delayMs, draw: (taken) => (drawn.current ? technical.later(taken) : null) });
      setSeconds(0);
      onRecording(true);
    } catch (error) {
      stage.audio.endRecording();
      technical.endRecording();
      const refused = error instanceof DOMException && error.name === 'NotAllowedError';
      toastError(refused ? 'Chrome may not use your microphone here. Allow it or record without your voice.' : error);
    }
  };

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((s) => (s ?? 0) + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  // Camera off or page left: what has been recorded so far is saved.
  useEffect(() => () => void stopNow.current().catch(toastError), [stage.video]);

  return (
    <div class="record">
      <Button look={recording ? 'main' : 'second'} icon={recording ? 'stop' : 'record'} disabled={!stage.video || saving} onClick={() => void (recording ? stop() : start()).catch(toastError)}>
        <span class="os-zahl">{recording ? `Stop ${clock(seconds)}` : 'Record'}</span>
      </Button>
      <fieldset disabled={recording || saving}>
        <Choice label="Format" value={format} options={FORMATS} onChange={onFormat} />
        <label class="inline-switch">
          <Switch label="Record my voice" checked={voice} onChange={setVoice} />
          <span class="os-text-klein">With my voice</span>
        </label>
      </fieldset>
    </div>
  );
}
