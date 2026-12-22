/** What is looked at. `setup` fills the fake extension APIs, `act` clicks before the picture is taken. */
const settings = (change = {}) => ({ settings: { voice: true, sounds: true, ...change } });
const status = (change = {}) => ({
  title: 'Weekly',
  host: 'meet.google.com',
  video: 'live',
  mic: 'mixed',
  detector: 'ready',
  voice: { state: 'listening', where: 'device' },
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

const popup = (name, setup, more = {}) => ({ name, url: 'popup.html', size: POPUP, setup: { tabUrl: MEET, ...setup }, ...more });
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
  await page.setInputFiles('input[type=file]', `${root}/../local/sounds/opening-bell.mp3`);
  await page.waitForSelector('.wave');
};

const startAndFire = async (page) => {
  await page.click('text=Start camera');
  await page.waitForTimeout(900);
  await page.fill('.speech-test input', 'Straight to the moon');
  await page.click('text=Test it');
  await page.waitForTimeout(1500);
};

export const SETS = {
  popup: {
    columns: 4,
    width: 1500,
    scenes: [
      popup('live', { stored: settings(), status: status() }),
      popup('pose', { stored: settings({ voice: false, sounds: false }), status: status({ voice: { state: 'off' }, gesture: { id: 'thumb_up', progress: 0.6 } }) }, { act: (p) => p.hover('.board-grid button') }),
      popup('needs pack', { stored: settings({ bingo: true }), status: status({ mic: 'raw', voice: { state: 'needs-language-pack' } }) }),
      popup('fresh, reload', { stored: {}, status: undefined }),
      popup('live dark', { stored: settings(), status: status({ detector: 'failed' }) }, { dark: true }),
      popup('off dark', { stored: settings({ enabled: false }), status: status() }, { dark: true }),
      popup('no site', { stored: settings({ voice: false, bingo: true, sounds: false }), tabUrl: undefined }, { act: (p) => p.fill('input[type=search]', 'zzz') }),
      popup('blocked', { stored: settings(), status: status({ voice: { state: 'blocked', reason: 'Allow the microphone for this site, then switch speech on again.' } }) }, { dark: true }),
    ],
  },
  studio: {
    columns: 2,
    width: 1900,
    scenes: [
      studio('stage', 'stage'),
      studio('memes', 'memes'),
      studio('sounds', 'sounds'),
      studio('quotes', 'quotes'),
      studio('settings', 'settings'),
      studio('welcome', 'welcome', { size: NARROW }),
    ],
  },
  editors: {
    columns: 2,
    width: 1900,
    scenes: [
      studio('edit shipped', 'memes', { act: (p) => p.click('.meme-open') }),
      studio('new meme', 'memes', { size: NARROW, dark: true, act: async (p) => { await addPicture(p); await p.waitForSelector('.drawer'); await p.waitForTimeout(200); } }),
      studio('mine empty, refused', 'memes', {
        size: NARROW,
        act: async (p) => {
          await p.click('.os-chip:nth-child(2)');
          await p.setInputFiles('input[type=file]', { name: 'IMG_2231.HEIC', mimeType: 'image/heic', buffer: Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1') });
          await p.waitForTimeout(200);
        },
      }),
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
      studio('welcome 2', 'welcome', { size: NARROW, act: async (p) => { await p.click('text=Start camera'); await p.waitForTimeout(700); await p.click('text=Next'); await p.waitForTimeout(200); } }),
      studio('welcome 3', 'welcome', { size: NARROW, dark: true, act: async (p) => { await p.click('text=Next'); await p.click('text=Do this later'); await p.waitForTimeout(200); } }),
      studio('settings, shortcuts', 'settings', { size: NARROW, act: (p) => p.mouse.wheel(0, 700) }),
      studio('settings, end', 'settings', { size: NARROW, dark: true, act: async (p) => { await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true))); await p.waitForTimeout(150); await p.evaluate(() => document.querySelector('main').lastElementChild.scrollIntoView({ block: 'end' })); await p.waitForTimeout(150); } }),
      studio('sound added', 'sounds', { size: NARROW, act: async (p, set) => { await addSound(p, set); await p.click('.drawer footer .end .os-knopf:last-child'); await p.waitForTimeout(600); } }),
      studio('stage, wide, dark', 'stage', { dark: true }),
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
