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
  /** Goes into the recording as well while it is shown. */
  technical: Technical | null;
}

/** Records the picture as others see it, never mirrored. The file is saved as soon as recording stops. */
export function RecordBar({ stage, format, onFormat, onRecording, technical }: Props) {
  // The view may change in the middle of a recording.
  const shown = useRef(technical);
  shown.current = technical;
  const recorder = useRef<StageRecorder | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [voice, setVoice] = useState(true);
  const recording = seconds !== null;

  const stop = async () => {
    const current = recorder.current;
    if (!current) return;
    recorder.current = null;
    setSeconds(null);
    onRecording(false);
    const file = await current.stop();
    stage.audio.endRecording();
    if (!file.size) return toastError('Nothing was recorded.');
    saveFile(file, recordingName(current.type, format, new Date()));
    toast('Saved to your downloads');
  };
  const stopNow = useRef(stop);
  stopNow.current = stop;

  const start = async () => {
    if (!stage.video) return;
    try {
      const audio = await stage.audio.record(voice);
      recorder.current = new StageRecorder(stage.video, audio, (c, width, height) => shown.current?.paint(c, width, height, { mirror: false, panel: true }));
      setSeconds(0);
      onRecording(true);
    } catch (error) {
      stage.audio.endRecording();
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
      <Button look={recording ? 'main' : 'second'} icon={recording ? 'stop' : 'record'} disabled={!stage.video} onClick={() => void (recording ? stop() : start()).catch(toastError)}>
        <span class="os-zahl">{recording ? `Stop ${clock(seconds)}` : 'Record'}</span>
      </Button>
      <fieldset disabled={recording}>
        <Choice label="Format" value={format} options={FORMATS} onChange={onFormat} />
        <label class="inline-switch">
          <Switch label="Record my voice" checked={voice} onChange={setVoice} />
          <span class="os-text-klein">With my voice</span>
        </label>
      </fieldset>
    </div>
  );
}
