/**
 * What Chrome really heard (see test/speech/record.mjs), played back at the original speed. Computer
 * voices say every request, every phrase and some meeting talk.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Pack } from '../../../src/core/types.ts';
import { DEFAULT_SETTINGS } from '../../../src/shared/settings.ts';
import { IntentReader, type Intent } from '../../../src/voice/intents.ts';
import { normalize } from '../../../src/voice/normalize.ts';
// @ts-expect-error a build script without types
import { loadPack } from '../../../scripts/pack.mjs';

interface Heard {
  want: string | null;
  say: string;
  /** Milliseconds since the voice started, whether the recogniser was sure, text. */
  events: [number, boolean, string][];
}

const { pack } = (await loadPack()) as { pack: Pack };
/** Without the pictures in local/ the pack is smaller, and phrases change after a recording. */
const phrases = new Set(pack.reactions.flatMap((one) => one.phrases));
/** Schmidt alone could be anybody, so for Helmut Schmidt the first name is needed. */
const asks = (person: Pack['people'][number], say: string) => [person.name, ...person.aliases, ...person.riskyAliases].some((name) => normalize(say).includes(normalize(name)));
const possible = ({ want, say }: Heard) => want === 'headline' || phrases.has(say) || pack.people.some((one) => `quote:${one.id}` === want && asks(one, say));
const folder = join(import.meta.dirname, '../../fixtures');
const TICK = 100;
/** After a microphone that is completely silent between the sentences, Chrome often loses the last word. */
const maxMissed = (file: string) => (file.includes('-quiet') ? 0.15 : 0.1);

const name = (one: Intent) => (one.kind === 'quote' ? `quote:${one.personId}` : one.kind === 'reaction' ? `reaction:${one.reactionId}` : 'headline');

/** One call from beginning to end, so that leftovers of one sentence can spoil the next. */
function play(items: Heard[]): { item: Heard; got: string[]; early: boolean }[] {
  const reader = new IntentReader({ people: pack.people, reactions: pack.reactions, requestPhrases: pack.requestPhrases, delayMs: DEFAULT_SETTINGS.voiceDelayMs });
  let start = 1000;
  return items.map((item) => {
    const got: string[] = [];
    let early = false;
    const last = Math.max(0, ...item.events.map(([at]) => at));
    let next = 0;
    for (let at = 0; at <= last + 2500; at += TICK) {
      while (next < item.events.length && item.events[next]![0] <= at) {
        const [when, final, text] = item.events[next++]!;
        reader.hear(text, final, start + when);
      }
      const intent = reader.tick(start + at);
      if (!intent) continue;
      got.push(name(intent));
      early ||= item.events.slice(next).some(([, , text]) => text.length > item.events[next - 1]![2].length);
    }
    start += last + 2500 + TICK;
    return { item, got, early };
  });
}

describe.each(readdirSync(folder).filter((one) => one.startsWith('heard-')))('%s', (file) => {
  const calls = play(JSON.parse(readFileSync(join(folder, file), 'utf8')) as Heard[]);
  const text = (item: Heard) => item.events.at(-1)?.[2] ?? '(nothing)';

  it('never shows the wrong thing', () => {
    const wrong = calls.filter(({ item, got }) => got.some((one) => one !== item.want)).map(({ item, got }) => `${item.say} -> ${text(item)} -> ${got.join()}`);
    expect(wrong).toEqual([]);
  });

  it('shows everything only once and not before the end of the sentence', () => {
    expect(calls.filter(({ got }) => got.length > 1).map(({ item }) => item.say)).toEqual([]);
    expect(calls.filter(({ early }) => early).map(({ item }) => item.say)).toEqual([]);
  });

  it('understands nearly everything', () => {
    const asked = calls.filter(({ item }) => possible(item));
    const missed = asked.filter(({ item, got }) => !got.includes(item.want!)).map(({ item }) => `${item.say} -> ${text(item)}`);
    if (process.env.SHOW) console.log(file, `${missed.length} of ${asked.length} missed\n  ${missed.join('\n  ')}`);
    expect(missed.length / asked.length).toBeLessThan(maxMissed(file));
  });
});
