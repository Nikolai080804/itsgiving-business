/** What is looked at. `setup` fills the fake extension APIs, `act` clicks before the picture is taken. */
const settings = (change = {}) => ({ settings: { sounds: true, ...change } });
const status = (change = {}) => ({
  title: 'Weekly',
  host: 'meet.google.com',
  video: 'live',
  mic: 'mixed',
  detector: 'ready',
  voice: { state: 'off' },
  gesture: null,
  lastShown: null,
  lastHeard: '',
  detectMs: 21,
  error: null,
  ...change,
});
const MEET = 'https://meet.google.com/abc';
const POPUP = { width: 360, height: 600 };
const WIDE = { width: 1440, height: 900 };
const NARROW = { width: 1100, height: 800 };

/** The picture is cut to the height of the window, which is also printed. */
const popup = (name, setup, more = {}) => ({ name, url: 'popup.html', size: POPUP, fit: '.popup', setup: { tabUrl: MEET, connected: true, ...setup }, ...more });
const studio = (name, page, more = {}) => ({ name, url: `studio.html#${page}`, size: WIDE, setup: { stored: settings() }, ...more });

/** A tiny real picture and a one second beep, made in the page and given to the file field. */
const addPicture = async (page) => {
  const png = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(480, 360);
    const c = canvas.getContext('2d');
    c.fillStyle = '#8c1d2f';
    c.fillRect(0, 0, 480, 360);
    c.fillStyle = '#f0c36a';
    c.fillRect(90, 80, 300, 200);
    return [...new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())];
  });
  await page.setInputFiles('input[type=file]', [
    { name: 'my-boss_when (2).png', mimeType: 'image/png', buffer: Buffer.from(png) },
    { name: 'IMG_2231.HEIC', mimeType: 'image/heic', buffer: Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1') },
  ]);
};
const addSound = async (page, { root }) => {
  await page.setInputFiles('input[type=file]', `${root}/pack/sounds/opening-bell.mp3`);
  await page.waitForSelector('.wave');
};

const startAndFire = async (page) => {
  await page.click('text=Start camera');
  await page.waitForTimeout(900);
  await page.selectOption('.show-meme select', { label: 'Stonks' });
  await page.click('.show-meme .os-knopf');
  await page.waitForTimeout(1200);
};
const hover = (n) => (page) => page.hover(`.board-grid li:nth-child(${n}) button`);

/** Puts own memes into the page's library, so that there are many. */
const withMany = (then) => async (page) => {
  await page.evaluate(async () => {
    const db = await new Promise((done) => (indexedDB.open('its-giving-business', 1).onsuccess = (e) => done(e.target.result)));
    const names = ['Budget cat', 'Sprint dog', 'Q4 goose', 'Friday face', 'Deck fox'];
    const tx = db.transaction(['files', 'memes'], 'readwrite');
    for (let i = 0; i < 27; i++) {
      const canvas = new OffscreenCanvas(320, 240);
      const c = canvas.getContext('2d');
      c.fillStyle = `hsl(${i * 47} 35% ${45 + (i % 4) * 8}%)`;
      c.fillRect(0, 0, 320, 240);
      c.fillStyle = '#fff8';
      c.beginPath();
      c.arc(100 + (i * 37) % 140, 120, 50, 0, 7);
      c.fill();
      const bytes = canvas.transferToImageBitmap();
      const small = document.createElement('canvas');
      small.width = 320;
      small.height = 240;
      small.getContext('2d').drawImage(bytes, 0, 0);
      const blob = new Blob([Uint8Array.from(atob(small.toDataURL('image/png').split(',')[1]), (x) => x.charCodeAt(0))], { type: 'image/png' });
      const id = `meme-${i}`;
      tx.objectStore('files').put(blob, id);
      tx.objectStore('memes').put({ id, kind: 'meme', title: `${names[i % 5]} ${i + 1}`, media: { store: 'user', key: id }, captions: [], gesture: null, phrases: [], sound: null, layout: 'side', durationMs: 3500, enabled: true, origin: 'user' });
    }
    await new Promise((done) => (tx.oncomplete = done));
  });
  await page.reload();
  await page.waitForTimeout(500);
  await then?.(page);
};

export const SETS = {
  popup: {
    columns: 4,
    width: 1500,
    scenes: [
      popup('no call open', { stored: {}, tabUrl: undefined, connected: false }),
      popup('tab older than the extension', { stored: {}, connected: false }),
      popup('call without camera', { stored: {} }),
      popup('live, new user', { stored: {}, status: status({ mic: 'raw' }) }, { act: hover(2) }),
      popup('live, pose held, sounds', { stored: settings(), status: status({ gesture: { id: 'thumb_up', progress: 0.6 } }) }),
      popup('sounds need a rejoin', { stored: settings(), status: status({ mic: 'raw' }) }, { act: async (p) => { await p.click('.board-grid li:nth-child(4) button'); } }),
      popup('gestures did not start, dark', { stored: settings(), status: status({ detector: 'failed' }) }, { dark: true, act: hover(7) }),
      popup('off, dark', { stored: settings({ enabled: false }), status: status() }, { dark: true }),
      popup('40 memes', { stored: settings(), status: status() }, { act: withMany(hover(3)) }),
      popup('40 memes, found', { stored: settings(), status: status() }, { dark: true, act: withMany((p) => p.fill('.search input', 'goose')) }),
    ],
  },
  studio: {
    columns: 2,
    width: 1900,
    scenes: [
      studio('memes', 'memes'),
      studio('sounds', 'sounds'),
      studio('settings', 'settings'),
      studio('welcome', 'welcome', { size: NARROW }),
      studio('welcome, before the call', 'welcome', { size: NARROW, act: async (p) => { await p.click('text=Next'); await p.waitForTimeout(200); } }),
      studio('stage', 'stage'),
    ],
  },
  editors: {
    columns: 2,
    width: 1900,
    scenes: [
      studio('edit shipped', 'memes', { act: (p) => p.click('.meme-open') }),
      studio('own picture for a shipped meme', 'memes', {
        act: async (p) => {
          await p.click('.meme-open');
          const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('.own-picture .os-knopf')]);
          await chooser.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(async () => [...new Uint8Array(await (await new OffscreenCanvas(300, 200).convertToBlob()).arrayBuffer())])) }).catch(console.error);
          await p.waitForTimeout(400);
        },
      }),
      studio('new meme', 'memes', { size: NARROW, dark: true, act: async (p) => { await addPicture(p); await p.waitForSelector('.drawer'); await p.waitForTimeout(200); } }),
      studio('new sound', 'sounds', { size: NARROW, dark: true, act: addSound }),
      studio('discard', 'memes', { size: NARROW, act: async (p) => { await p.click('.meme-open'); await p.fill('textarea', 'CHANGED'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); } }),
      studio('delete all', 'settings', { size: NARROW, dark: true, act: async (p) => { await p.click('text=Delete everything of mine'); await p.waitForTimeout(200); } }),
    ],
  },
  /** What only shows after a click or further down. */
  rest: {
    columns: 3,
    width: 2100,
    scenes: [
      studio('memes, own and changed', 'memes', { act: withMany() }),
      studio('before the call, pinned, dark', 'welcome', { size: NARROW, dark: true, setup: { stored: settings(), pinned: true }, act: async (p) => { await p.click('text=Next'); await p.waitForTimeout(200); } }),
      studio('settings, shortcuts', 'settings', { size: NARROW, act: (p) => p.mouse.wheel(0, 700) }),
      studio('settings, end', 'settings', { size: NARROW, dark: true, act: async (p) => { await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true))); await p.waitForTimeout(150); await p.evaluate(() => document.querySelector('main').lastElementChild.scrollIntoView({ block: 'end' })); await p.waitForTimeout(150); } }),
      studio('sound added', 'sounds', { size: NARROW, act: async (p, set) => { await addSound(p, set); await p.click('.drawer footer .end .os-knopf:last-child'); await p.waitForTimeout(600); } }),
      studio('memes, dark', 'memes', { size: NARROW, dark: true }),
    ],
  },
  /** The running stage without detection: camera, memes in the picture, recording. */
  camera: {
    columns: 2,
    width: 1900,
    scenes: [
      studio('meme in the mirror', 'stage', { size: NARROW, act: startAndFire }),
      studio('say it, 9:16, recording', 'stage', {
        size: NARROW,
        dark: true,
        act: async (page, { out }) => {
          await page.click('text=Start camera');
          await page.waitForTimeout(900);
          await page.click('text=9:16');
          await page.click('.record .os-knopf');
          await page.fill('.speech-test input', 'Straight to the moon');
          await page.click('text=Test it');
          await page.waitForTimeout(1800);
          const download = page.waitForEvent('download');
          const before = await page.screenshot();
          await page.click('.record .os-knopf');
          const file = await download;
          await file.saveAs(`${out}/${file.suggestedFilename()}`);
          console.log(file.suggestedFilename());
          await page.evaluate((png) => {
            const image = new Image();
            image.src = `data:image/png;base64,${png}`;
            image.style.cssText = 'position:fixed;inset:0;z-index:99';
            document.body.append(image);
            return image.decode();
          }, before.toString('base64'));
        },
      }),
    ],
  },
  /** With models and a face in front of the camera. */
  detect: {
    columns: 2,
    width: 1900,
    detect: true,
    camera: 'face.mjpeg',
    scenes: [
      studio('first run, first meme', 'welcome', {
        size: NARROW,
        setup: { stored: {} },
        act: async (page) => {
          const started = Date.now();
          await page.click('text=Start camera');
          await page.waitForSelector('.welcome-optional', { timeout: 20000 });
          console.log(`first meme ${((Date.now() - started) / 1000).toFixed(1)} s after the click on Start camera`);
          await page.waitForTimeout(600);
        },
      }),
      studio('learn my face', 'stage', {
        size: NARROW,
        act: async (page) => {
          await page.click('text=Start camera');
          await page.click('.numbers summary');
          const ready = page.waitForSelector('.learn-row .os-knopf:not(:disabled)', { timeout: 20000 });
          const talk = setInterval(() => page.textContent('.numbers').then(console.log, () => {}), 2500);
          await ready.finally(() => clearInterval(talk));
          await page.click('.learn-row .os-knopf');
          await page.waitForTimeout(1500);
          console.log(await page.textContent('.learn'));
          await page.waitForSelector('.learn [role=alert], .toasts > *', { timeout: 15000 }).catch(() => {});
          console.log(await page.textContent('.camera'), await page.textContent('.learn-row'), await page.textContent('.toasts'), await page.textContent('.numbers'));
        },
      }),
    ],
  },
};
