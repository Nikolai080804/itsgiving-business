/**
 * Lets our recogniser, on top of Chrome's own on-device one, write down what computer voices say, and
 * keeps the result as test data: test/fixtures/heard-<voice>.json. macOS only, needs Google Chrome.
 *
 *   node test/speech/record.mjs Daniel Rishi Samantha:quiet
 *   node test/speech/record.mjs --new Daniel Rishi     only sentences that are not in the file yet
 *
 * ":quiet" is a microphone that is completely silent between the sentences, as after strong noise removal.
 *
 * The page feeds the recogniser a generated track. It never opens a microphone.
 */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { loadPack } from '../../scripts/pack.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const CACHE = process.env.IGB_SPEECH_PROFILE ?? join(homedir(), '.cache/igb-speech-profile');
const HERE = import.meta.dirname;
const onlyNew = process.argv.includes('--new');
const voices = process.argv.slice(2).filter((one) => one !== '--new');
const { pack } = await loadPack();
const recogniser = await build({ entryPoints: [join(HERE, '../../src/voice/recognizer.ts')], bundle: true, format: 'iife', globalName: 'igb', write: false });

/** Normal meeting talk, some of it close to what we listen for. Nothing here may set anything off. */
const TALK = [
  'Can everybody see my screen? I will walk you through the numbers for the third quarter.',
  'I think the budget is fine as long as we stay below ten percent.',
  'What would the customer say if we raised the price again next year?',
  'Linda from the lender said the jobs are in Munich and the contract is almost done.',
  'We should talk to marketing about the campaign before we make a decision.',
  'That would be great, thank you. Could you send me the file after the call?',
  'I am not sure if we have enough people for that project right now.',
  'What did the client say about the deadline? I would say we wait until Friday.',
  'What did Mark say about the invoice yesterday?',
  'What does Linda think? And what would Karl say?',
];
const lastName = (name) => name.split(' ').at(-1);
const everything = [
  ...pack.characters.map((one) => ({ want: `quote:${one.id}`, say: `So, what would ${one.name} say right now?` })),
  ...pack.characters.map((one) => ({ want: `quote:${one.id}`, say: `What would ${lastName(one.name)} say?` })),
  ...pack.reactions.flatMap((one) => one.phrases.map((say) => ({ want: `reaction:${one.id}`, say }))),
  ...TALK.map((say) => ({ want: null, say })),
];

const folder = mkdtempSync(join(tmpdir(), 'igb-speech-'));
const server = createServer((req, res) => {
  const name = /^\/(\d+\.wav)$/.exec(req.url)?.[1];
  res.writeHead(200, { 'content-type': name ? 'audio/wav' : 'text/html' });
  res.end(name ? readFileSync(join(folder, name)) : '<!doctype html><title>speech</title><button id="get" style="width:200px;height:80px">get</button>');
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

// Playwright's usual switches keep the recogniser from answering, so Chrome starts almost plain.
const context = await chromium.launchPersistentContext(CACHE, {
  executablePath: CHROME,
  ignoreDefaultArgs: true,
  viewport: null,
  args: ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${CACHE}`, '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank'],
});
try {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const o = { langs: ['en-US'], processLocally: true };
  if ((await page.evaluate((o) => SpeechRecognition.available(o), o)) !== 'available') {
    await page.evaluate((o) => void (document.getElementById('get').onclick = () => SpeechRecognition.install(o).then((ok) => (window.installed = ok))), o);
    await page.click('#get');
    await page.waitForFunction(() => window.installed, null, { timeout: 180_000 });
  }
  const hints = [...pack.characters.map((one) => one.name), ...pack.reactions.flatMap((one) => one.phrases)];
  await page.addScriptTag({ content: recogniser.outputFiles[0].text });
  for (const one of voices) {
    const [voice, quiet] = one.split(':');
    const file = join(HERE, `../fixtures/heard-${voice.toLowerCase()}${quiet ? '-quiet' : ''}.json`);
    const known = new Map(onlyNew ? JSON.parse(readFileSync(file, 'utf8')).map((one) => [one.say, one.events]) : []);
    const items = everything.filter(({ say }) => !known.has(say));
    for (const [i, { say }] of items.entries()) {
      execFileSync('say', ['-v', voice, '-o', join(folder, `${i}.aiff`), say]);
      execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@48000', '-c', '1', join(folder, `${i}.aiff`), join(folder, `${i}.wav`)]);
    }
    const heard = await page.evaluate(async ([count, hints, room]) => {
      const audio = new AudioContext();
      const out = audio.createMediaStreamDestination();
      if (room) {
        // The quiet hiss every real microphone has. Without it Chrome does not notice that a sentence is over.
        const hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = hiss.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.002;
        const source = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true });
        source.connect(out);
        source.start();
      }
      const all = [];
      const states = [];
      let now = null;
      const recogniser = new igb.Recognizer({
        lang: 'en-US',
        engine: 'device',
        hints,
        track: out.stream.getAudioTracks()[0],
        onText: (text, final) => now?.events.push([Math.round(performance.now() - now.t0), final, text]),
        onStatus: (status) => states.push(status.state),
      });
      recogniser.start();
      await new Promise((resolve) => setTimeout(resolve, 2500));
      for (let i = 0; i < count; i++) {
        const buffer = await audio.decodeAudioData(await (await fetch(`/${i}.wav`)).arrayBuffer());
        const source = new AudioBufferSourceNode(audio, { buffer });
        source.connect(out);
        now = { t0: performance.now(), events: [] };
        all.push(now.events);
        source.start();
        await new Promise((resolve) => setTimeout(resolve, buffer.duration * 1000 + 2600));
      }
      recogniser.stop();
      return { all, states };
    }, [items.length, hints, !quiet]);
    items.forEach(({ say }, i) => known.set(say, heard.all[i]));
    const seen = everything.map((item) => ({ ...item, events: known.get(item.say) }));
    writeFileSync(file, `[\n${seen.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`);
    console.log(voice, seen.length, 'sentences,', seen.filter((one) => !one.events.length).length, 'not heard,', 'states:', heard.states.join(' '));
  }
} finally {
  await context.close();
  server.close();
}
