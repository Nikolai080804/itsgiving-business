import type { ComponentChildren } from 'preact';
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
  calm: 'Poses must be held half as long again. Fewer memes by mistake.',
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
  { value: 'de-DE', label: 'German' },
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
  const number = (key: 'people' | 'hourly', most: number) => (e: { currentTarget: HTMLInputElement }) => {
    const value = Math.round(e.currentTarget.valueAsNumber);
    if (value >= 1 && value <= most) change({ meeting: { ...meeting, [key]: value } });
  };
  return (
    <>
      <PageHead title="Settings." more="Saved as you change them." />

      <Section title="Gestures">
        <SwitchRow title="Gestures and faces" hint="Hold a pose and its meme appears." checked={settings.gestures} onChange={(gestures) => change({ gestures })} />
        <Setting label="Sensitivity" hint={SENSITIVITY_HINT[settings.sensitivity]}>
          <Choice label="Sensitivity" value={settings.sensitivity} options={SENSITIVITY} onChange={(sensitivity) => change({ sensitivity })} />
        </Setting>
        <Setting label="Where memes appear" hint="Applies to all memes unless you leave it to each one.">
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
          label="Pause before a quote appears"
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
          <Field label="People">
            {(id) => <input id={id} class="os-feld" type="number" min={1} max={500} defaultValue={String(meeting.people)} onInput={number('people', 500)} />}
          </Field>
          <Field label="Cost per hour each">
            {(id) => <input id={id} class="os-feld" type="number" min={1} max={5000} defaultValue={String(meeting.hourly)} onInput={number('hourly', 5000)} />}
          </Field>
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

const Setting = ({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) => (
  <div class="setting">
    <span class="os-text-klein">{label}</span>
    {children}
    {hint && <p class="os-notiz">{hint}</p>}
  </div>
);
