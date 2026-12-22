import { useState } from 'preact/hooks';
import type { EngineStatus } from '../../shared/protocol.ts';
import type { Settings } from '../../shared/settings.ts';
import { Slider, SwitchRow } from '../components/controls.tsx';
import { percent } from '../lib/describe.ts';
import type { ChangeSettings } from '../lib/settings.ts';
import { tell } from '../lib/messages.ts';
import { soundsNeedRejoin, speechNote } from '../lib/status.ts';

/** The answer to a click on download takes a moment. Only after that can we say that nothing has started. */
const DOWNLOAD_ANSWER_MS = 2500;

export function Switches({ settings, change, status }: { settings: Settings; change: ChangeSettings; status: EngineStatus | null }) {
  const [asked, setAsked] = useState(false);
  const speech = speechNote(settings, status?.voice ?? null, asked);
  return (
    <section class="switches" aria-label="What is on">
      <SwitchRow title="Gestures and faces" hint="Hold a pose, the meme appears" checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
      <SwitchRow title="Speech" hint='"What would Christian Lindner say?"' checked={settings.voice} onChange={(voice) => change({ voice })}>
        {speech && (
          <div class="note" data-tone={speech.tone} aria-live="polite">
            <p>{speech.text}</p>
            {speech.action === 'download' && (
              <button
                type="button"
                class="link"
                onClick={() => {
                  setTimeout(() => setAsked(true), DOWNLOAD_ANSWER_MS);
                  void tell({ m: 'install-language' });
                }}
              >
                Download speech pack
              </button>
            )}
          </div>
        )}
      </SwitchRow>
      <SwitchRow title="Sounds" hint="Everyone in the call hears them" checked={settings.sounds} onChange={(sounds) => change({ sounds })}>
        {settings.sounds && (
          <Slider label="Volume" value={Math.round(settings.volume * 100)} min={0} max={100} step={1} shown={percent(settings.volume)} onChange={(v) => change({ volume: v / 100 })} />
        )}
        {soundsNeedRejoin(settings, status) && (
          <p class="note" data-tone="problem" role="status">
            Rejoin the call to send sounds.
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
