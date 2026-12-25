import { afterEach, describe, expect, it } from 'vitest';
import { character, effect, meme, pack } from './helpers.ts';
import { Rig } from './harness.ts';
import type { Settings } from '../../../src/shared/settings.ts';

const stonks = meme('stonks', { gesture: 'thumb_up', captions: ['STONKS'] });
const rain = effect('rain', { gesture: 'thumb_up' });
const fine = meme('fine', { phrases: ['this is fine'] });
const movie = effect('movie-quote', { effect: 'film', phrases: ['give me a movie quote'] });
const gekko = character('gordon-gekko', 'Gordon Gekko', {
  quotes: [
    { id: 'greed', text: 'Greed, for lack of a better word, is good.', sourceUrl: 'https://example.org', fits: ['budget'] },
    { id: 'lunch', text: 'Lunch is for wimps.', sourceUrl: 'https://example.org', fits: ['lunch'] },
  ],
});
const shipped = pack({ reactions: [stonks, fine, movie], characters: [gekko], requestPhrases: ['what would x say'] });

let rig: Rig;
afterEach(() => expect(rig.leaks()).toEqual([]));

describe('loading', () => {
  it('answers hello with ready and a frame before that with a pause', async () => {
    rig = new Rig({}, shipped);
    expect(rig.frame()).toMatchObject({ active: null, pauseMs: 500 });
    await rig.start();
    expect(rig.sent.at(-1)).toEqual({ igb: 'ready' });
    expect(rig.frame()).toMatchObject({ active: null });
    expect(rig.engine.status()).toMatchObject({ video: 'live', detector: 'ready', error: null });
  });

  it('works without models: speech still shows quotes', async () => {
    rig = new Rig({ voice: true }, shipped);
    rig.fails.load = true;
    await rig.start();
    expect(rig.engine.status()).toMatchObject({ detector: 'failed', error: 'no WebGL' });
    rig.frame();
    rig.say('what would Gordon Gekko say');
    expect((await rig.run(1500)).active).toBe('movie-quote');
    expect(rig.looks).toHaveLength(0);
  });

  it('tries again when the pack could not be read', async () => {
    rig = new Rig({}, shipped);
    rig.fails.pack = true;
    await rig.start();
    expect(rig.sentOf('ready')).toHaveLength(0);
    expect(rig.engine.status().error).toBe('no pack');
    rig.fails.pack = false;
    await rig.start();
    expect(rig.sentOf('ready')).toHaveLength(0);
    rig.t += 5000;
    await rig.start();
    expect(rig.sentOf('ready')).toHaveLength(1);
  });
});

describe('gesture memes', () => {
  it('show while the pose is held and leave after it is let go', async () => {
    rig = await new Rig({}, shipped).start();
    expect((await rig.hold('thumb_up', 300)).active).toBeNull();
    expect((await rig.hold('thumb_up', 2500)).active).toBe('stonks');
    expect(rig.scenes[0]?.scene).toMatchObject({ type: 'meme', caption: 'STONKS' });
    expect(rig.engine.status()).toMatchObject({ gesture: { id: 'thumb_up', progress: 1 }, lastShown: { id: 'stonks' } });
    expect((await rig.hold(null, 900)).active).toBeNull();
  });

  it('take turns when two share a gesture', async () => {
    rig = await new Rig({}, pack({ reactions: [stonks, rain] })).start();
    expect((await rig.hold('thumb_up', 1500)).active).toBe('stonks');
    await rig.hold(null, 3500);
    expect((await rig.hold('thumb_up', 1500)).active).toBe('rain');
    await rig.hold(null, 11_000);
    expect((await rig.hold('thumb_up', 1500)).active).toBe('stonks');
  });

  it('follow a second pose that was made during the first showing', async () => {
    rig = await new Rig({}, pack({ reactions: [stonks, meme('no', { gesture: 'thumb_down' })] })).start();
    await rig.hold('thumb_up', 800);
    expect((await rig.hold('thumb_down', 1000)).active).toBe('stonks');
    expect((await rig.hold('thumb_down', 3000)).active).toBe('no');
  });

  it('take over from a long scene, and the scene does not start again while its own pose is held', async () => {
    const party = effect('party', { gesture: 'arms_up', durationMs: 7000 });
    rig = await new Rig({}, pack({ reactions: [stonks, party] })).start();
    expect((await rig.hold('arms_up', 1000)).active).toBe('party');
    await rig.hold(null, 1000);
    await rig.hold('arms_up', 3500);
    expect(rig.engine.status().lastShown).toMatchObject({ id: 'party' });
    expect((await rig.hold('thumb_up', 1200)).active).toBe('stonks');
  });

  it('do not read gestures from pictures the site has already processed', async () => {
    rig = await new Rig({}, shipped).start();
    rig.pose = 'thumb_up';
    expect((await rig.run(3000, { gestures: false })).active).toBeNull();
  });
});

describe('speech', () => {
  it('replaces a gesture meme', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    expect((await rig.hold('thumb_up', 1200)).active).toBe('stonks');
    rig.say('so what would Gordon Gekko say');
    expect((await rig.hold('thumb_up', 1200)).active).toBe('movie-quote');
    expect(rig.scenes[0]?.scene).toMatchObject({ type: 'film', name: 'Gordon Gekko', film: 'Wall Street, 1987' });
  });

  it('fires a phrase, and nothing while speech is off', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    rig.frame();
    rig.say('honestly this is fine');
    expect((await rig.run(1500)).active).toBe('fine');

    rig = await new Rig({ voice: false }, shipped).start();
    rig.frame();
    rig.say('honestly this is fine');
    expect((await rig.run(1500)).active).toBeNull();
    expect(rig.engine.status().lastHeard).toBe('');
  });

  it('forgets what was asked while the camera was off', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    rig.frame();
    rig.t += 60_000;
    rig.say('what would Gordon Gekko say');
    rig.t += 3000;
    expect((await rig.run(1500)).active).toBeNull();
  });

  it('turns a request for a movie quote into a film scene', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    rig.frame();
    rig.say('give me a movie quote');
    expect((await rig.run(1500)).active).toBe('movie-quote');
    expect(rig.scenes[0]?.scene).toMatchObject({ type: 'film', name: 'Gordon Gekko' });
  });

  it('shows the rainbow for buy high, sell low', async () => {
    const rainbow = effect('rainbow', { phrases: ['buy high sell low'] });
    rig = await new Rig({ voice: true }, pack({ reactions: [rainbow] })).start();
    rig.frame();
    rig.say('buy high, sell low');
    expect((await rig.run(1500)).active).toBe('rainbow');
    expect(rig.scenes[0]?.scene).toMatchObject({ type: 'effect', effect: 'rainbow' });
  });

  it('asks the bridge to listen only while a camera is on', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    expect(rig.commands).toEqual([{ b: 'quiet' }]);
    rig.frame();
    expect(rig.commands.at(-1)).toMatchObject({ b: 'listen', lang: 'en-US', engine: 'device', hints: ['Gordon Gekko', 'this is fine', 'give me a movie quote'] });
    rig.t += 5000;
    rig.engine.beat();
    expect(rig.commands.at(-1)).toEqual({ b: 'quiet' });
    rig.engine.receive({ igb: 'mic', mode: 'raw' });
    expect(rig.commands).toHaveLength(3);
  });
});

describe('film quotes', () => {
  const fired = async (over = shipped, quoteId?: string) => {
    rig = await new Rig({}, over).start();
    rig.frame();
    rig.engine.fireQuote('gordon-gekko', quoteId);
    await rig.settle();
    return rig.frame({ compose: true });
  };

  it('show the line the popup asked for', async () => {
    expect((await fired(shipped, 'lunch')).active).toBe('movie-quote');
    expect(rig.scenes[0]?.scene).toMatchObject({ type: 'film', text: 'Lunch is for wimps.' });
    expect((await rig.run(6000)).active).toBeNull();
  });

  it('pick the line that fits what was just said', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    rig.frame();
    rig.say('where do we go for lunch, what would Gordon Gekko say');
    await rig.run(1500);
    expect(rig.scenes[0]?.scene).toMatchObject({ text: 'Lunch is for wimps.' });
  });

  it('stay away when the film effect is switched off, unless clicked', async () => {
    const off = pack({ reactions: [{ ...movie, enabled: false }], characters: [gekko] });
    rig = await new Rig({ voice: true }, off).start();
    rig.frame();
    rig.say('what would Gordon Gekko say');
    expect((await rig.run(1500)).active).toBeNull();
    expect((await fired(off)).active).toBe('movie-quote');
  });
});

describe('changes in the middle of a showing', () => {
  const change = async (settings: Partial<Rig['settings']>) => {
    rig.settings = { ...rig.settings, ...settings };
    await rig.engine.refresh('settings');
  };

  it('everything off: next answer is empty, sounds stop, the recogniser too', async () => {
    rig = await new Rig({ voice: true }, shipped).start();
    await rig.hold('thumb_up', 1200);
    const looks = rig.looks.length;
    await change({ enabled: false });
    expect(rig.frame({ compose: true })).toMatchObject({ active: null, pauseMs: 500 });
    expect(rig.sentOf('silence')).not.toHaveLength(0);
    expect(rig.commands.at(-1)).toEqual({ b: 'quiet' });
    rig.engine.fire('stonks');
    await rig.settle();
    expect(rig.frame().active).toBeNull();
    expect(rig.looks).toHaveLength(looks);
    await change({ enabled: true });
    await rig.hold(null, 2000);
    expect((await rig.hold('thumb_up', 1200)).active).toBe('stonks');
  });

  it('gestures off: the gesture meme goes and no model runs any more', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    await change({ gestures: false });
    const looks = rig.looks.length;
    expect((await rig.hold('thumb_up', 1500)).active).toBeNull();
    expect(rig.looks).toHaveLength(looks);
  });

  it('gestures off: a showing only looks for what it hangs on', async () => {
    rig = await new Rig({ gestures: false }, shipped).start();
    rig.frame();
    rig.engine.fire('stonks');
    await rig.settle();
    expect((await rig.run(500)).active).toBe('stonks');
    expect(rig.looks.length).toBeGreaterThan(5);
    expect(rig.looks.every((parts) => parts.face && !parts.hands && !parts.body)).toBe(true);
  });

  it('looks only for gestures of memes that are switched on', async () => {
    rig = await new Rig({}, pack({ reactions: [stonks, meme('no', { gesture: 'thumb_down' })] })).start();
    expect([...rig.wanted].sort()).toEqual(['thumb_down', 'thumb_up']);
    rig.overrides = { stonks: { enabled: false } };
    await rig.engine.refresh('library');
    expect([...rig.wanted]).toEqual(['thumb_down']);
  });

  it('the shown meme is switched off: it goes', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    rig.overrides = { stonks: { enabled: false } };
    await rig.engine.refresh('library');
    expect(rig.frame({ compose: true }).active).toBeNull();
  });

  it('another upload changes: the shown meme stays and its picture is not closed', async () => {
    rig = new Rig({}, pack());
    rig.userMemes = [meme('mine', { gesture: 'thumb_up', origin: 'user', media: { store: 'user', key: 'mine' } })];
    await rig.start();
    expect((await rig.hold('thumb_up', 1200)).active).toBe('mine');
    rig.userMemes = [...rig.userMemes, meme('new', { origin: 'user', media: { store: 'user', key: 'new' } })];
    await rig.engine.refresh('library');
    expect((await rig.hold('thumb_up', 500)).active).toBe('mine');
    expect(rig.engine.status().error).toBeNull();
  });

  it('placement moves memes between face and side, but not those for the lower edge', async () => {
    rig = await new Rig({ placement: 'face' }, pack({ reactions: [stonks, meme('low', { layout: 'lower' })] })).start();
    rig.frame();
    for (const [id, layout] of [['stonks', 'face'], ['low', 'lower']] as const) {
      rig.engine.fire(id);
      await rig.settle();
      rig.frame({ compose: true });
      expect(rig.scenes[0]?.scene).toMatchObject({ layout });
    }
  });
});

describe('sounds', () => {
  const loud = pack({ reactions: [meme('boo', { gesture: 'thumb_up', sound: { store: 'pack', key: 'boo.mp3' } })] });

  it('go out once when the meme starts, with the volume, as a copy', async () => {
    rig = await new Rig({ sounds: true, volume: 0.4, monitor: false }, loud).start();
    await rig.hold('thumb_up', 1500);
    const [sound, ...more] = rig.sentOf('sound');
    expect(sound).toMatchObject({ rate: 48_000, gain: 0.4, monitor: false });
    expect(sound?.pcm).toHaveLength(48_000);
    expect(more).toHaveLength(0);
    expect(sound?.pcm).not.toBe(await rig.media.sound({ store: 'pack', key: 'boo.mp3' }));
  });

  it('stay silent when switched off, and stop when the stop button is pressed', async () => {
    rig = await new Rig({ sounds: false }, loud).start();
    expect((await rig.hold('thumb_up', 1500)).active).toBe('boo');
    expect(rig.sentOf('sound')).toHaveLength(0);
    rig.engine.receive({ igb: 'stop' });
    expect(rig.sentOf('silence')).toHaveLength(1);
    expect(rig.frame({ compose: true }).active).toBeNull();
  });
});

describe('pictures', () => {
  it('sends the call its picture before the mirrored one', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    rig.sent = [];
    rig.frame({ compose: true, selfView: true });
    expect(rig.sent.map((message) => message.igb)).toEqual(['result', 'self-view']);
  });

  it('answers and closes everything when looking, drawing or sending fails', async () => {
    for (const fails of [{ look: true }, { compose: true }, { sendPicture: true }]) {
      rig = await new Rig({}, shipped).start();
      expect((await rig.hold('thumb_up', 1200)).active).toBe('stonks');
      rig.t += 200;
      rig.fails = fails;
      expect(rig.frame({ compose: true, selfView: true })).toMatchObject({ active: null });
      expect(rig.engine.status().error).not.toBeNull();
      rig.fails = {};
      expect(rig.leaks(), JSON.stringify(fails)).toEqual([]);
    }
  });

  it('takes a scene that cannot be drawn off the screen', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    rig.fails.compose = true;
    rig.frame({ compose: true });
    rig.fails.compose = false;
    rig.t += 33;
    expect(rig.frame({ compose: true }).active).toBeNull();
  });

  it('tells the page when only the mirrored picture fails', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    rig.fails.mirrored = true;
    expect(rig.frame({ compose: true, selfView: true }).active).toBe('stonks');
    expect(rig.sentOf('self-view').at(-1)).toEqual({ igb: 'self-view', bitmap: null });
  });

  it('gives up on models that keep failing and loads them again later', async () => {
    rig = await new Rig({}, shipped).start();
    rig.fails.look = true;
    for (let i = 0; i < 3; i++) rig.frame();
    expect(rig.engine.status().detector).toBe('failed');
    rig.fails.look = false;
    const looks = rig.looks.length;
    rig.frame();
    expect(rig.looks).toHaveLength(looks);
    rig.t += 20_000;
    rig.frame();
    await rig.settle();
    expect(rig.engine.status().detector).toBe('ready');
    expect((await rig.hold('thumb_up', 1200)).active).toBe('stonks');
  });

  it('makes a person mask only when a scene wants one', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    expect(rig.masks).toBe(0);
    rig.needsPerson = true;
    rig.t += 100;
    rig.frame({ compose: true });
    expect(rig.masks).toBe(1);
    expect(rig.masked).toBe(true);
    rig.engine.clear();
    rig.t += 100;
    rig.frame();
    expect(rig.masked).toBe(false);
  });

  it('never picks the movie quote at random when every character is switched off', async () => {
    rig = await new Rig({}, pack({ reactions: [movie], characters: [{ ...gekko, enabled: false }] })).start();
    rig.engine.random();
    expect((await rig.run(300)).active).toBeNull();
  });

  it('asks a slow computer for fewer pictures', async () => {
    rig = await new Rig({}, shipped).start();
    expect(rig.frame().pauseMs).toBeUndefined();
    rig.detector.averageMs = 80;
    expect(rig.frame().pauseMs).toBe(200);
    // A hand comes into the picture: something may be about to happen. Shortly after it is gone, all is quiet again.
    rig.hands = 1;
    expect(rig.frame().pauseMs).toBe(64);
    rig.hands = 0;
    rig.t += 500;
    expect(rig.frame().pauseMs).toBe(64);
    rig.t += 1000;
    expect(rig.frame().pauseMs).toBe(200);
  });

  it('closes the pictures of memes when the engine is closed', async () => {
    rig = await new Rig({}, shipped).start();
    await rig.hold('thumb_up', 1200);
    rig.engine.close();
    expect(rig.media.bytes).toBe(0);
    expect(rig.frame()).toMatchObject({ active: null, pauseMs: 500 });
  });
});

it('reports the status the popup expects', async () => {
  rig = await new Rig({}, shipped).start();
  rig.engine.receiveVoice({ b: 'page', host: 'meet.google.com', title: 'Weekly' });
  rig.engine.receive({ igb: 'mic', mode: 'raw' });
  rig.frame();
  expect(rig.engine.status()).toEqual({
    title: 'Weekly', host: 'meet.google.com', video: 'live', mic: 'raw', detector: 'ready', voice: { state: 'off' },
    gesture: null, lastShown: null, lastHeard: '', detectMs: 10, error: null,
  });
  rig.t += 3000;
  expect(rig.engine.status().video).toBe('waiting');
});

describe('a meme without a picture', () => {
  const bare = (captions: string[]) => new Rig({}, pack({ reactions: [{ ...meme('stonks'), media: null, captions }] }));

  it('is its caption, over the camera picture', async () => {
    rig = await bare(['REVENUE UP 4 EUROS']).start();
    await rig.run(200);
    rig.engine.fire('stonks');
    await rig.run(200);
    expect(rig.scenes.at(-1)?.scene).toMatchObject({ type: 'meme', frames: [], caption: 'REVENUE UP 4 EUROS' });
    expect(rig.engine.status().error).toBeNull();
  });

  it('shows its name when the user has deleted all captions', async () => {
    rig = await bare([]).start();
    await rig.run(200);
    rig.engine.fire('stonks');
    await rig.run(200);
    expect(rig.scenes.at(-1)?.scene).toMatchObject({ caption: 'Title of stonks' });
  });
});

describe('a sound without a picture', () => {
  const horn = { id: 'air-horn', title: 'Air horn', media: { store: 'pack' as const, key: 'horn.mp3' }, durationMs: 100, origin: 'pack' as const };
  const rigWith = (settings: Partial<Settings>) => new Rig(settings, pack({ sounds: [horn] })).start();
  const sounds = (rig: Rig) => rig.sent.filter((message) => message.igb === 'sound').length;

  it('goes into the call at once, without a camera and without anything on screen', async () => {
    rig = await rigWith({ sounds: true });
    rig.engine.receive({ igb: 'mic', mode: 'mixed' });
    expect(rig.engine.playSound('air-horn')).toBe(true);
    await rig.settle();
    expect(sounds(rig)).toBe(1);
    expect(rig.engine.status().lastShown).toBeNull();
  });

  it('says so when nobody would hear it', async () => {
    const quiet = await rigWith({ sounds: false });
    quiet.engine.receive({ igb: 'mic', mode: 'mixed' });
    const early = await rigWith({ sounds: true });
    early.engine.receive({ igb: 'mic', mode: 'raw' });
    const off = await rigWith({ sounds: true, enabled: false });
    off.engine.receive({ igb: 'mic', mode: 'mixed' });
    for (const one of [quiet, early, off]) {
      expect(one.engine.playSound('air-horn')).toBe(false);
      await one.settle();
      expect(sounds(one)).toBe(0);
    }
    early.engine.receive({ igb: 'mic', mode: 'mixed' });
    expect(early.engine.playSound('no-such-sound')).toBe(false);
  });
});
