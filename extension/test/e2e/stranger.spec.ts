import type { EngineStatus } from '../../src/shared/protocol.ts';
import { expect, test, type Hook } from './call.ts';

test('a script on the page gets nothing out of a second engine frame', async ({ call }) => {
  await call.join();
  const got = await call.page.evaluate(async () => {
    const real = document.getElementById('igb-engine') as HTMLIFrameElement;
    const frame = document.createElement('iframe');
    frame.src = real.src;
    const answers: unknown[] = [];
    addEventListener('message', (event) => event.source === frame.contentWindow && answers.push(event.data));
    await new Promise((resolve) => {
      frame.onload = resolve;
      document.body.append(frame);
    });
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => answers.push(data);
    frame.contentWindow!.postMessage({ igb: 'bridge', key: 'guessed' }, '*', [port2]);
    for (let i = 0; i < 6; i++) {
      frame.contentWindow!.postMessage({ igb: 'hello' }, '*');
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return answers;
  });
  expect(got).toEqual([]);
  // The one in use is not impressed.
  expect((await call.tell<EngineStatus>({ m: 'status?' })).video).toBe('live');
});

test('an engine frame that the site clears away comes back', async ({ call }) => {
  await call.join();
  await call.page.evaluate(() => document.getElementById('igb-engine')!.remove());
  await expect.poll(async () => (await call.tell<EngineStatus | undefined>({ m: 'status?' }))?.detector, { timeout: 60_000 }).toBe('ready');
  await call.tell({ m: 'fire', reactionId: 'money-rain' });
  await expect.poll(call.active).toBe('money-rain');
});

test('an engine frame that has crashed is replaced, and the call goes on meanwhile', async ({ call }) => {
  await call.join();
  // Playwright gives up on a page when one of its frames crashes. The page itself lives on, so ask it directly.
  const page = await call.context.newCDPSession(call.page);
  const hook = async () => (await page.send('Runtime.evaluate', { expression: '({ ...__igb })', returnByValue: true })).result.value as Hook;
  const frame = await call.context.newCDPSession(call.page.frames().find((one) => one.url().endsWith('/engine.html'))!);
  void frame.send('Page.crash').catch(() => {});
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(3000);
  const { frames, engine } = await hook();
  expect(engine).toBe('waiting');
  await wait(1000);
  expect((await hook()).frames - frames).toBeGreaterThan(10);
  // Until the new frame is up nobody is there to answer, which is an error for the sender.
  await expect.poll(async () => (await call.tell<EngineStatus | undefined>({ m: 'status?' }).catch(() => undefined))?.detector, { timeout: 80_000 }).toBe('ready');
  await call.tell({ m: 'fire', reactionId: 'money-rain' });
  await expect.poll(async () => (await hook()).active).toBe('money-rain');
});
