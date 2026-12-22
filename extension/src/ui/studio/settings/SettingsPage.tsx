import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Choice, Field, Slider, SwitchRow } from '../../components/controls.tsx';
import type { Settings } from '../../../shared/settings.ts';
import { seconds } from '../../lib/describe.ts';
import { PageHead, Section, type PageProps } from '../page.tsx';
import { Credits } from './Credits.tsx';
import { OwnData } from './OwnData.tsx';
import { Shortcuts } from './Shortcuts.tsx';

const SENSITIVITY = [
  { value: 'calm', label: 'Calm' },
  { value: 'normal', label: 'Normal' },
  { value: 'lively', label: 'Lively' },
] as const;
const SENSITIVITY_HINT: Record<Settings['sensitivity'], string> = {
  calm: 'Hold poses 50 % longer. Fewer memes by mistake.',
  normal: 'Most poses need about half a second.',
  lively: 'Poses fire a third sooner. More memes by mistake.',
};
const PLACEMENT = [
  { value: 'auto', label: 'As set per meme' },
  { value: 'face', label: 'On my face' },
  { value: 'side', label: 'Next to me' },
] as const;
const LANGUAGES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
] as const;
const ENGINES = [
  { value: 'device', label: 'On this computer' },
  { value: 'cloud', label: "Allow Google's online recogniser" },
] as const;
const ENGINE_HINT: Record<Settings['voiceEngine'], string> = {
  device: 'Your voice stays on this computer. Chrome downloads a speech pack once.',
  cloud: 'While speech is on, everything your microphone hears is sent to Google.',
};
const CURRENCIES = ['€', '$', '£', 'CHF'];

export function SettingsPage({ settings, change, library, reload }: PageProps) {
  const { meeting } = settings;
  return (
    <>
      <PageHead title="Settings." more="Saved as you change them." />

      <Section title="Gestures">
        <SwitchRow title="Gestures and faces" hint="Hold a pose and its meme appears." checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
        <Setting label="Sensitivity" hint={SENSITIVITY_HINT[settings.sensitivity]}>
          <Choice label="Sensitivity" value={settings.sensitivity} options={SENSITIVITY} onChange={(sensitivity) => change({ sensitivity })} />
        </Setting>
        <Setting
          label="Where memes appear"
          hint={settings.placement === 'auto' ? 'You choose the place in each meme.' : "Overrides each meme's own place. Bottom and full-picture memes stay put."}
        >
          <Choice label="Where memes appear" value={settings.placement} options={PLACEMENT} onChange={(placement) => change({ placement })} />
        </Setting>
        <p>
          <a href="#welcome">Run the first setup again</a>
        </p>
      </Section>

      <Section title="Speech">
        <SwitchRow title="Speech" hint="Fires quotes and memes when you say the words." checked={settings.voice} onChange={(voice) => change({ voice })} />
        <SwitchRow title="Buzzword bingo" hint="A card in the corner ticks off buzzwords as you say them. Needs speech." checked={settings.bingo} onChange={(bingo) => change({ bingo })} />
        <Setting label="Where speech is recognised" hint={ENGINE_HINT[settings.voiceEngine]}>
          <Choice label="Where speech is recognised" value={settings.voiceEngine} options={ENGINES} onChange={(voiceEngine) => change({ voiceEngine })} />
        </Setting>
        <Setting label="Language you speak">
          <Choice label="Language you speak" value={settings.voiceLang} options={LANGUAGES} onChange={(voiceLang) => change({ voiceLang })} />
        </Setting>
        <Slider
          label="Pause before speech fires"
          value={settings.voiceDelayMs / 1000}
          min={0.3}
          max={2}
          step={0.1}
          shown={seconds(settings.voiceDelayMs)}
          onChange={(s) => change({ voiceDelayMs: Math.round(s * 1000) })}
        />
      </Section>

      <Section title="Sounds">
        <SwitchRow title="Sounds" hint="Everyone in the call hears them. Switch them on before you join." checked={settings.sounds} onChange={(sounds) => change({ sounds })} />
        <SwitchRow title="Hear sounds yourself" hint="Plays them on this computer too." checked={settings.monitor} onChange={(monitor) => change({ monitor })} />
      </Section>

      <Section title="Meeting cost" hint="For the ticker that counts what the meeting costs.">
        <div class="three">
          <NumberField label="People" value={meeting.people} most={500} onChange={(people) => change({ meeting: { ...meeting, people } })} />
          <NumberField label="Cost per hour each" value={meeting.hourly} most={5000} onChange={(hourly) => change({ meeting: { ...meeting, hourly } })} />
          <Field label="Currency">
            {(id) => (
              <select id={id} class="os-feld" value={meeting.currency} onChange={(e) => change({ meeting: { ...meeting, currency: e.currentTarget.value } })}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </Section>

      <Shortcuts />
      <OwnData library={library} reload={reload} />

      <Section title="Privacy">
        <p>Your camera picture is read in this browser. It goes to nobody but the call you are in.</p>
        <p>Your memes, sounds and resting face are stored in this Chrome profile only. What you say is never stored.</p>
        <p>
          {settings.voiceEngine === 'cloud'
            ? 'You allowed the online recogniser, so Google receives your microphone while speech is on.'
            : 'Nothing is sent to Google or anyone else, unless you allow the online recogniser above.'}
        </p>
      </Section>
      <Credits pack={library.pack} />
    </>
  );
}

/** What was typed stays, also while it cannot be used. */
function NumberField(p: { label: string; value: number; most: number; onChange: (value: number) => void }) {
  const [wrong, setWrong] = useState(false);
  const read = (typed: number) => {
    const value = Math.round(typed);
    const fits = value >= 1 && value <= p.most;
    setWrong(!fits);
    if (fits) p.onChange(value);
  };
  return (
    <Field label={p.label} error={wrong ? `Between 1 and ${p.most}.` : null}>
      {(id, note) => (
        <input
          id={id}
          class="os-feld"
          type="number"
          min={1}
          max={p.most}
          defaultValue={String(p.value)}
          aria-describedby={note}
          aria-invalid={wrong}
          onInput={(e) => read(e.currentTarget.valueAsNumber)}
        />
      )}
    </Field>
  );
}

const Setting = ({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) => (
  <div class="setting">
    <span class="os-text-klein">{label}</span>
    {children}
    {hint && <p class="os-notiz">{hint}</p>}
  </div>
);
