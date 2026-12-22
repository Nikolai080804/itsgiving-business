import type { EngineStatus } from '../../shared/protocol.ts';
import type { Settings } from '../../shared/settings.ts';
import { Slider, SwitchRow } from '../components/controls.tsx';
import { percent } from '../lib/describe.ts';
import type { ChangeSettings } from '../lib/settings.ts';
import { soundsNeedRejoin, speechNote } from '../lib/status.ts';

export function Switches({ settings, change, status }: { settings: Settings; change: ChangeSettings; status: EngineStatus | null }) {
  const speech = speechNote(settings, status?.voice ?? null);
  return (
    <section class="switches" aria-label="What is on">
      <SwitchRow title="Gestures and faces" hint="Hold a pose, the meme appears" checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
      <SwitchRow title="Speech" hint='"What would Christian Lindner say?"' checked={settings.voice} onChange={(voice) => change({ voice })}>
        {speech && (
          <div class="note" data-tone={speech.tone} aria-live="polite">
            <p>{speech.text}</p>
          </div>
        )}
      </SwitchRow>
      <SwitchRow title="Sounds" hint="Others hear them. Turn on before you join." checked={settings.sounds} onChange={(sounds) => change({ sounds })}>
        {settings.sounds && (
          <Slider label="Volume" value={Math.round(settings.volume * 100)} min={0} max={100} step={1} shown={percent(settings.volume)} onChange={(v) => change({ volume: v / 100 })} />
        )}
        {soundsNeedRejoin(settings, status) && (
          <p class="note" data-tone="problem" role="status">
            Reload the tab and join again. Then others hear the sounds.
          </p>
        )}
      </SwitchRow>
      <SwitchRow title="Buzzword bingo" hint="Ticks off what you say. Needs speech." checked={settings.bingo} onChange={(bingo) => change({ bingo })}>
        {settings.bingo && !settings.voice && (
          <p class="note" data-tone="problem">
            Speech is off.{' '}
            <button type="button" class="link" onClick={() => change({ voice: true })}>
              Turn on speech
            </button>
          </p>
        )}
      </SwitchRow>
    </section>
  );
}
