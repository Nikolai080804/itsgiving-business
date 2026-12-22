# This could've been a meme

A Chrome extension that puts business memes into your own picture in a video call. You trigger them with a
gesture, a look to the side, or a sentence like "What would Gordon Gekko say?". Built on the idea and the
gesture logic of [gazijarin/itsgiving](https://github.com/gazijarin/itsgiving).

Everything runs on your computer. The extension makes no network requests of its own. Its content security
policy forbids them in its own pages, and the build refuses them in the scripts that run inside a meeting page.
What does use the network is Chrome: it downloads its speech pack once, and if you allow Google's online
recogniser in the settings, it sends the audio there.

## Build and load

Node 22 or newer.

```bash
cd extension
npm install
npm run build        # writes dist/
```

Open `chrome://extensions`, switch on developer mode, choose "Load unpacked" and pick `extension/dist`.
Chrome 139 is the oldest version that works. Tabs that were already open need one reload.

The famous memes belong to somebody, so their pictures are not in this repository. `pack/reactions.json`
lists them with owner and source. A picture you put into `local/memes/` under the name given there is
included the next time you build. Everything else works without them. `npm run zip` always leaves them out.

## How it works

| Part | Runs in | Does |
|---|---|---|
| `src/page` | the meeting page | wraps `getUserMedia`, swaps camera frames for the ones with a meme, mixes sounds into the mic |
| `src/engine` | a hidden frame that belongs to the extension | MediaPipe, gestures, picks and draws the meme |
| `src/bridge` | content script | connects the two, follows the mute button, runs speech recognition |
| `src/ui` | popup and studio | switches, uploads, practising without a call |
| `src/core`, `src/voice` | anywhere | rules without browser APIs, so tests can run them directly |

Why three parts: meeting sites restrict what scripts on their page may load, and a frame of the extension
has its own rules. The page only passes pictures through. As long as nothing is shown, the camera frames go
out unchanged. If the engine fails or answers too late, the page sends the plain camera picture.

Google Meet replaces your background after our hook has seen the picture. So the page also follows the tracks
Meet makes itself and draws behind that step. Otherwise a meme would be blurred away with the background.

Speech recognition listens to the microphone the call uses, never to the computer's default one, and only
while the site's own mute button says that you can be heard. Meet and Teams keep the microphone open while you
are muted, so nothing else is reliable. On sites whose button we cannot read, speech stays off.

Any script on a meeting site could put up a second engine frame and ask it for your uploads. So the engine only
starts for a caller with a one-time key that our content script sends through `chrome.runtime`.

## Tests

```bash
npm run typecheck
npm test                                # rules, engine, interface
npm run e2e                             # Chromium, fake camera, a page with Meet's security headers, WebRTC loopback
node test/speech/record.mjs Daniel Rishi # macOS: Chrome's recogniser listens to computer voices, writes test data
node test/bench/extract.mjs talking     # what the detector sees in your own videos in local/bench/talking (also: films, poses)
node test/bench/judge.mjs               # false alarms per minute in them, and which photos and clips of poses are recognised
```

`npm test` plays back what Chrome really heard, so changes to the speech rules are measured against that.

The studio has a "Check my gestures" button that asks for every gesture once and can save a report: positions of
hands, body and 17 points of the face as numbers. Put it into `local/bench/checks` and `judge.mjs` runs today's
rules on it, so a missed gesture can be fixed without asking the person to hold it again.

## Adding to the pack

- A meme: entry in `pack/reactions.json`, picture in `pack/media/` if its licence allows sharing it, otherwise in `local/memes/`.
- A film character: entry in `pack/characters.json`. Every quote needs a page somebody has opened (`sourceUrl`).
- A sound: file in `pack/sounds/`, entry in `pack/sounds.json`.
- Then `npm run credits` and `npm test`.

## Updates from the original

`../scripts/sync-upstream.sh` merges them. Our code sits in its own folders and never edits the original's
files. The gesture rules are a TypeScript version of `its_giving_v2.py`. The script says when that file has
changed since we last carried it over.

## Licence

MIT, like the original. Licences of the code we use are in `licenses/`, pictures and sounds in
[`pack/CREDITS.md`](pack/CREDITS.md).
