import { SPEECH } from '../../shared/features.ts';
import type { EngineStatus, FireAnswer } from '../../shared/protocol.ts';
import type { Settings } from '../../shared/settings.ts';
import { Slider, Switch, SwitchRow } from '../components/controls.tsx';
import { percent } from '../lib/describe.ts';
import { tell } from '../lib/messages.ts';
import type { ChangeSettings } from '../lib/settings.ts';
import { speechNote } from '../lib/status.ts';

const HORN = 'air-horn';

interface Props {
  settings: Settings;
  change: ChangeSettings;
  status: EngineStatus | null;
  say: (text: string) => void;
}

export function Switches({ settings, change, status, say }: Props) {
  return (
    <section class="switches" aria-label="What is on">
      <SwitchRow title="Gestures" checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
      {SPEECH && <Speech settings={settings} change={change} status={status} />}
      <Sounds settings={settings} change={change} status={status} say={say} />
    </section>
  );
}

/** Volume and horn stand in the row of their switch, so nothing moves when it is turned. */
function Sounds({ settings, change, status, say }: Props) {
  const honk = async () => {
    const answer = await tell<FireAnswer>({ m: 'sound', soundId: HORN });
    if (!answer?.shown) say('Switch to the call tab, then honk again');
  };
  return (
    <div class="switch-row sounds">
      <label for="sounds">Sounds</label>
      {settings.sounds && (
        <>
          <Slider hideLabel label="Volume" value={Math.round(settings.volume * 100)} min={0} max={100} step={1} shown={percent(settings.volume)} onChange={(v) => change({ volume: v / 100 })} />
          <button type="button" class="horn" disabled={!settings.enabled || status?.mic !== 'mixed'} onClick={() => void honk()}>
            Air horn
          </button>
        </>
      )}
      <Switch id="sounds" label="Sounds" checked={settings.sounds} onChange={(sounds) => change({ sounds })} />
    </div>
  );
}

function Speech({ settings, change, status }: Omit<Props, 'say'>) {
  const note = speechNote(settings, status?.voice ?? null);
  return (
    <SwitchRow title="Speech" hint='"What would Gordon Gekko say?"' checked={settings.voice} onChange={(voice) => change({ voice })}>
      {note && (
        <p class="note" data-tone={note.tone} aria-live="polite">
          {note.text}
        </p>
      )}
    </SwitchRow>
  );
}
