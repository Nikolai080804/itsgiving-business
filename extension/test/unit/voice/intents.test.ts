import { describe, expect, test } from 'vitest';
import type { Reaction } from '../../../src/core/types.ts';
import { IntentReader, type Intent } from '../../../src/voice/intents.ts';
import { PEOPLE, breakingNews, meme, person } from './fixture.ts';

const REQUESTS = ['what would x say', 'in the words of x', 'as x once said', 'how would x put it'];
const REACTIONS: Reaction[] = [
  meme('email', ['this could have been an email']),
  meme('pivot', ['pivot', 'time to pivot']),
  meme('off', ['synergy'], false),
  breakingNews(),
];
const DELAY = 700;

type Event = [ts: number, text: string, kind: 'final' | 'interim'];
type Fired = { ts: number; intent: Intent };

function reader(over: Partial<ConstructorParameters<typeof IntentReader>[0]> = {}): IntentReader {
  return new IntentReader({ people: PEOPLE, reactions: REACTIONS, requestPhrases: REQUESTS, delayMs: DELAY, ...over });
}

/** Plays speech events with a tick every 100 ms, as the engine does. */
function play(events: Event[], r = reader(), until = (events.at(-1)?.[0] ?? 0) + 5000): Fired[] {
  const fired: Fired[] = [];
  const queue = [...events];
  for (let ts = queue[0]?.[0] ?? 0; ts <= until; ts += 100) {
    while (queue[0] && queue[0][0] <= ts) {
      const [at, text, kind] = queue.shift()!;
      r.hear(text, kind === 'final', at);
    }
    const intent = r.tick(ts);
    if (intent) fired.push({ ts, intent });
  }
  return fired;
}

/** Short form: "quote:lindner", "reaction:pivot", "headline:We are ..." */
function names(fired: Fired[]): string[] {
  return fired.map(({ intent: i }) => `${i.kind}:${i.kind === 'quote' ? i.personId : i.kind === 'reaction' ? i.reactionId : i.text}`);
}
const said = (...texts: string[]) => names(play(texts.map((t, i) => [i * 300, t, 'final'] as Event)));

describe('quote requests', () => {
  test.each([
    'So, what would Christian Lindner say right now?',
    'what does christian lindner say',
    'what would christian linda say right now',
    'um, what would uh Christian Lintner say about the budget',
    'in the words of the great Christian Lindner',
    'as Christian Lindner once said',
    'how would Lindner put it',
  ])('%s', (text) => {
    expect(said(text)).toEqual(['quote:lindner']);
  });

  test.each([
    ['a name without a request', 'Christian Lindner was on the news yesterday'],
    ['an unknown name', 'what would my boss say'],
    ['a name that only sounds similar', 'what would linda say'],
    ['a request without a name', 'what would you say'],
    ['a name far away from the request', 'what would you say if we asked Christian Lindner'],
    ['nothing at all', ''],
  ])('%s fires nothing', (_, text) => {
    expect(said(text)).toEqual([]);
  });

  test('a person switched off or without quotes fires nothing', () => {
    const people = [{ ...PEOPLE[0]!, enabled: false }, person('merkel', 'Angela Merkel', ['merkel'], [], [])];
    const r = reader({ people });
    expect(names(play([[0, 'what would lindner say', 'final'], [3000, 'what would merkel say', 'final']], r))).toEqual([]);
  });

  test('two requests in one breath: the last wins, and only that one fires', () => {
    expect(said('what would merkel say or what would scholz say')).toEqual(['quote:scholz']);
    expect(said('what would merkel say', 'no what would scholz say')).toEqual(['quote:scholz']);
  });

  test('a request with an unknown name does not cancel the one before', () => {
    expect(said('what would merkel say and what would my boss say')).toEqual(['quote:merkel']);
  });

  test('two requests one after the other both fire', () => {
    const fired = play([[0, 'what would merkel say', 'final'], [4000, 'and what would merkel say now', 'final']]);
    expect(names(fired)).toEqual(['quote:merkel', 'quote:merkel']);
  });

  test('one sentence in several finals', () => {
    expect(said('what would', 'christian lindner say')).toEqual(['quote:lindner']);
    expect(names(play([[0, 'what would', 'final'], [2500, 'christian', 'final'], [3500, 'lindner say', 'final']]))).toEqual(['quote:lindner']);
  });

  test('a request beats a phrase, which then does not come later either', () => {
    expect(said('time to pivot, what would merkel say')).toEqual(['quote:merkel']);
    expect(said('what would merkel say about this pivot')).toEqual(['quote:merkel']);
  });

  test('context is what was said in the last 20 seconds', () => {
    const fired = play([
      [0, 'very old words', 'final'],
      [15000, 'the budget is a mess', 'final'],
      [24000, 'What would Merkel say?', 'final'],
    ]);
    expect(fired.map((f) => f.intent)).toEqual([{ kind: 'quote', personId: 'merkel', context: 'the budget is a mess What would Merkel say?' }]);
  });
});

describe('timing', () => {
  test('waits for the pause after the final result', () => {
    expect(play([[0, 'what would merkel say', 'final']])[0]?.ts).toBe(DELAY);
  });

  test('more speech pushes it back', () => {
    const fired = play([[0, 'what would merkel say', 'final'], [500, 'about', 'interim'], [900, 'about the budget', 'interim'], [1200, 'about the budget', 'final']]);
    expect(names(fired)).toEqual(['quote:merkel']);
    expect(fired[0]!.ts).toBe(1600);
  });

  test('a final that only confirms the interim does not restart the pause', () => {
    const fired = play([[0, 'what would merkel say', 'interim'], [600, 'What would Merkel say?', 'final']]);
    expect(fired[0]?.ts).toBe(700);
  });

  test('an interim alone does not fire before it had time to become final', () => {
    const fired = play([[0, 'what would', 'interim'], [400, 'what would merkel say', 'interim']]);
    expect(names(fired)).toEqual(['quote:merkel']);
    expect(fired[0]!.ts).toBe(400 + DELAY + 1200);
  });

  test('a repeated identical interim is not new speech', () => {
    const fired = play([[0, 'what would merkel say', 'interim'], [500, 'what would merkel say', 'interim'], [1500, 'what would merkel say', 'interim']]);
    expect(fired[0]?.ts).toBe(DELAY + 1200);
  });

  test('an interim that changes its mind counts only with its last wording', () => {
    expect(names(play([[0, 'what would merkel say', 'interim'], [300, 'what would my call say', 'interim'], [600, 'what would my call say', 'final']]))).toEqual([]);
  });

  test('a retracted interim is gone', () => {
    expect(names(play([[0, 'what would merkel say', 'interim'], [300, '', 'interim']]))).toEqual([]);
  });

  test('after 12 seconds the first half is forgotten', () => {
    expect(names(play([[0, 'what would', 'final'], [11000, 'merkel say', 'final']]))).toEqual(['quote:merkel']);
    expect(names(play([[0, 'what would', 'final'], [13000, 'merkel say', 'final']]))).toEqual([]);
  });

  test('in one endless interim old words are forgotten too', () => {
    const talk = Array.from({ length: 30 }, (_, i): Event => [i * 500, ['pivot', ...Array(i).fill('blah')].join(' '), 'interim']);
    expect(names(play([...talk, [15000, talk.at(-1)![1], 'final']]))).toEqual([]);
  });

  test('a new delay applies at once', () => {
    const r = reader();
    r.update({ delayMs: 1500 });
    expect(play([[0, 'what would merkel say', 'final']], r)[0]?.ts).toBe(1500);
  });
});

describe('once per request', () => {
  test('ticking on does not fire again', () => {
    expect(play([[0, 'what would merkel say', 'final']], reader(), 30000)).toHaveLength(1);
  });

  test('the late final of an utterance that already fired is ignored', () => {
    for (const late of ['what would angela merkel say', 'What would Angela Merkel say right now?', 'what would angela mer kel say', 'so what would angela merkel say']) {
      expect(names(play([[0, 'what would angela merkel say', 'interim'], [2500, late, 'final']]))).toEqual(['quote:merkel']);
    }
  });

  test('also when that final comes in two parts', () => {
    const fired = play([[0, 'what would angela merkel say', 'interim'], [2500, 'what would', 'final'], [2500, 'angela merkel say', 'interim'], [2700, 'angela merkel say', 'final']]);
    expect(names(fired)).toEqual(['quote:merkel']);
    const split = play([[0, 'well okay then what would merkel say', 'interim'], [2500, 'well okay then', 'final'], [2700, 'what would merkel say', 'final']]);
    expect(names(split)).toEqual(['quote:merkel']);
  });

  test('a second request in the same endless utterance still fires', () => {
    const first = 'what would angela merkel say';
    const fired = play([[0, first, 'interim'], [4000, `${first} okay and what`, 'interim'], [4500, `${first} okay and what would scholz say`, 'interim']]);
    expect(names(fired)).toEqual(['quote:merkel', 'quote:scholz']);
  });

  test('a new utterance fires although the final of the first never came', () => {
    const fired = play([[0, 'what would merkel say', 'interim'], [9000, 'what', 'interim'], [9300, 'what would merkel say', 'interim'], [9800, 'what would merkel say', 'final']]);
    expect(names(fired)).toEqual(['quote:merkel', 'quote:merkel']);
  });
});

describe('phrases', () => {
  test('fire their meme after the same pause', () => {
    const fired = play([[0, "Honestly, this could've been an email.", 'final']]);
    expect(fired).toEqual([{ ts: DELAY, intent: { kind: 'reaction', reactionId: 'email', context: "Honestly, this could've been an email." } }]);
  });

  test('need whole words and an enabled reaction', () => {
    expect(said('a pivotal moment')).toEqual([]);
    expect(said('so much synergy')).toEqual([]);
  });

  test('the last phrase wins', () => {
    expect(said('time to pivot, this could have been an email')).toEqual(['reaction:email']);
  });

  test('of two phrases at the same place the longer one wins', () => {
    const reactions = [meme('short', ['pivot']), meme('long', ['time to pivot'])];
    expect(names(play([[0, 'time to pivot', 'final']], reader({ reactions })))).toEqual(['reaction:long']);
  });

  test('a phrase that contains filler words is matched literally', () => {
    const reactions = [meme('snow', ['you know nothing'])];
    expect(names(play([[0, 'you know nothing', 'final']], reader({ reactions })))).toEqual(['reaction:snow']);
    expect(names(play([[0, 'nothing', 'final']], reader({ reactions })))).toEqual([]);
  });

  test('new reactions apply without losing what was said', () => {
    const r = reader({ reactions: [] });
    r.hear('time to pivot', true, 0);
    r.update({ reactions: REACTIONS });
    expect(r.tick(DELAY)).toMatchObject({ kind: 'reaction', reactionId: 'pivot' });
  });
});

describe('what the recogniser makes of a phrase', () => {
  const known = [meme('pika', ['surprised pikachu']), meme('dump', ['he bought dump it']), meme('out', ["i'mma head out"]), meme('round', ['we just raised a round']), meme('fine', ['this is fine'])];
  test.each([
    ['Surprise Pikachu', 'pika'],
    ['He bought dumped it', 'dump'],
    ["I'm a head out", 'out'],
    ["I'm my head out", 'out'],
    ['We just raised around', 'round'],
  ])('%s', (text, id) => {
    expect(names(play([[0, text, 'final']], reader({ reactions: known })))).toEqual([`reaction:${id}`]);
  });
  test.each(["I'm a head of marketing", 'This is fining', 'We just looked around'])('%s means nothing', (text) => {
    expect(names(play([[0, text, 'final']], reader({ reactions: known.filter((one) => one.id !== 'fine') })))).toEqual([]);
  });
});

describe('a word that the recogniser writes twice', () => {
  const twins = [meme('up', ['stonks']), meme('down', ['not stonks']), meme('win', ['win win situation'])];
  const hear = (text: string) => names(play([[0, text, 'final']], reader({ reactions: twins })));

  test('does not turn "not stonks" into "stonks"', () => {
    expect(hear('Not stonks stonks')).toEqual(['reaction:down']);
    expect(hear('Stonks stonks')).toEqual(['reaction:up']);
  });

  test('still counts where the phrase has it twice', () => {
    expect(hear('a win-win situation')).toEqual(['reaction:win']);
    expect(hear('win situation')).toEqual([]);
  });
});

describe('breaking news', () => {
  test('the rest of the sentence becomes the headline', () => {
    expect(said('Breaking news, we are pivoting to AI.')).toEqual(['headline:We are pivoting to AI']);
  });

  test('so does the next sentence', () => {
    const fired = play([[0, 'breaking news', 'final'], [3000, 'we are out of', 'interim'], [3600, 'we are out of coffee', 'final']]);
    expect(names(fired)).toEqual(['headline:We are out of coffee']);
    expect(fired[0]!.ts).toBe(3600 + DELAY);
  });

  test('the sentence may finish after the six seconds if it started in time', () => {
    const fired = play([[0, 'breaking news', 'final'], [5000, 'the', 'interim'], [6500, 'the merger is', 'interim'], [7500, 'the merger is off', 'final']]);
    expect(names(fired)).toEqual(['headline:The merger is off']);
  });

  test('waits while the headline is still being spoken', () => {
    const fired = play([[0, 'breaking news we are', 'final'], [600, 'hiring', 'interim'], [1500, 'hiring again', 'final']]);
    expect(names(fired)).toEqual(['headline:We are hiring again']);
  });

  test('silence for six seconds ends it without anything', () => {
    expect(names(play([[0, 'breaking news', 'final'], [7000, 'next slide please', 'final']]))).toEqual([]);
  });

  test('works only once per announcement', () => {
    expect(names(play([[0, 'breaking news', 'final'], [2000, 'we are hiring', 'final'], [4000, 'next slide please', 'final']]))).toEqual(['headline:We are hiring']);
  });

  test('phrases inside a headline do not fire, quote requests do', () => {
    expect(said('breaking news', 'we have to pivot')).toEqual(['headline:We have to pivot']);
    expect(said('breaking news', 'what would merkel say')).toEqual(['quote:merkel']);
  });

  test('fillers are no headline', () => {
    expect(names(play([[0, 'breaking news um', 'final'], [2000, 'uh', 'final'], [3000, 'we are hiring', 'final']]))).toEqual(['headline:We are hiring']);
  });

  test('does nothing when the effect is switched off', () => {
    expect(names(play([[0, 'breaking news we are hiring', 'final']], reader({ reactions: [breakingNews(['breaking news'], false)] })))).toEqual([]);
  });
});

describe('a real stream', () => {
  /** Word by word, 250 ms each, with a final 600 ms after the last word. */
  function speak(text: string, from = 0): Event[] {
    const w = text.split(' ');
    const grow = w.map((_, i): Event => [from + i * 250, w.slice(0, i + 1).join(' '), 'interim']);
    return [...grow, [from + (w.length - 1) * 250 + 600, text, 'final']];
  }

  test('a request spoken word by word fires once, right after the pause', () => {
    const events = speak('So, what would Christian Lindner say right now?');
    const fired = play(events);
    expect(names(fired)).toEqual(['quote:lindner']);
    expect(fired[0]!.ts - 7 * 250).toBeLessThanOrEqual(800);
  });

  test('ordinary meeting talk fires nothing', () => {
    const talk = [
      'So what would you say is the main risk here',
      'What do the numbers say about March',
      'I would say we ship it as the team once agreed',
      'Our lender in London wants the merch by March',
      'As Linda said we are dragging this out',
      'What does the contract say about the shorts',
      'What did Christian Lindner say in the Bundestag yesterday',
      'I read an article about Angela Merkel and her book',
      'In other words Merkel would have waited',
      'What would the client say if we moved the date',
      'What would marketing say about new jobs',
      'Friedrich Merz is on television again',
      'How would you put it in one sentence',
      'How does the buffer work and what does it cost',
      'We need to talk about what the board will say',
      'The news is breaking slowly this could have been worse',
      'That email could have been shorter',
    ];
    let from = 0;
    const events = talk.flatMap((line) => {
      const e = speak(line, from);
      from = e.at(-1)![0] + 1500;
      return e;
    });
    expect(play(events)).toEqual([]);
  });
});
