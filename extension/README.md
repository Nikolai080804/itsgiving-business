# Meme Business, the extension

For people who want to change it. What it does and how to install it stands in the [README of the repository](../README.md).

Everything runs on your computer. The extension makes no network requests of its own. Its content security
policy forbids them in its own pages, and the build refuses them in the scripts that run inside a meeting page.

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
lists them with owner and source. A picture you put into `local/memes/` (in the folder above this one) under the name
given there is included the next time you build. A meme without its picture still works: `src/engine/draw/lettering.ts`
writes its caption over the person, and in the studio everybody can add a picture of their own.

`npm run zip` packs `meme-business-<version>.zip` for a release and always leaves the famous pictures out.

## Speech is on hold

The extension can also react to sentences ("What would Gordon Gekko say?"). That part is finished and tested but
switched off in every normal build. `SPEECH` in `src/shared/features.ts` decides it:

- off: nothing in popup or studio mentions it, no shortcut, the movie quotes are left out, and no recogniser is ever
  started, even if somebody's stored settings say so.
- `npm run build -- --speech` builds a version with it, `npm run e2e:speech` runs its browser tests. `npm test` always
  runs with it, so that it does not rot.
- To bring it back for good, set `SPEECH` in `scripts/build.mjs` to `true`.

With it, Chrome downloads a speech pack once. Only if you allow Google's online recogniser in the settings does it
send audio anywhere.

## How it works

| Part | Runs in | Does |
|---|---|---|
| `src/page` | the meeting page | wraps `getUserMedia`, swaps camera frames for the ones with a meme, mixes sounds into the mic |
| `src/engine` | a hidden frame that belongs to the extension | MediaPipe, gestures, picks and draws the meme |
| `src/bridge` | content script | connects the two, follows the mute button (and runs speech recognition, on hold) |
| `src/ui` | popup and studio | first run, switches, uploads, practising without a call |
| `src/core`, `src/voice` | anywhere | rules without browser APIs, so tests can run them directly |

Why three parts: meeting sites restrict what scripts on their page may load, and a frame of the extension
has its own rules. The page only passes pictures through. As long as nothing is shown, the camera frames go
out unchanged. If the engine fails or answers too late, the page sends the plain camera picture.

Google Meet replaces your background after our hook has seen the picture. So the page also follows the tracks
Meet makes itself and draws behind that step. Otherwise a meme would be blurred away with the background.

Speech recognition, when built in, listens to the microphone the call uses, never to the computer's default one, and only
while the site's own mute button says that you can be heard. Meet and Teams keep the microphone open while you
are muted, so nothing else is reliable. On sites whose button we cannot read, speech stays off.

Any script on a meeting site could put up a second engine frame and ask it for your uploads. So the engine only
starts for a caller with a one-time key that our content script sends through `chrome.runtime`.

## Tests

```bash
npm run typecheck
npm test                                # rules, engine, interface
npm run e2e                             # Chromium, fake camera, a page with Meet's security headers, WebRTC loopback
node test/preview/shoot.mjs /tmp popup  # contact sheet of all popup states, without building. Sets: popup, studio, editors, rest, camera, detect
node test/speech/record.mjs Daniel Rishi # macOS: Chrome's recogniser listens to computer voices, writes test data
node test/bench/extract.mjs talking     # what the detector sees in your own videos in local/bench/talking (also: films, poses)
node test/bench/judge.mjs               # false alarms per minute in them, and which photos and clips of poses are recognised
node test/bench/live.mjs take-1 0 40    # plays a film from local/bench/user to the finished extension as its camera and says which meme came when
```

`npm test` plays back what Chrome really heard, so changes to the speech rules are measured against that.

The studio has a "Check my gestures" button that asks for every gesture once and can save a report: positions of
hands, body and 17 points of the face as numbers. Put it into `local/bench/checks` and `judge.mjs` runs today's
rules on it, so a missed gesture can be fixed without asking the person to hold it again.

## The learned gestures

Rules (`src/core/gestures/rules-*.ts`) say what a gesture has to have. Four small nets (`learned.json`, read by
`learned.ts`) have seen how people show it. `classify.ts` puts both together, and `taught.ts` adds what a user has shown
in the studio with "Teach my way". The nets only know the gestures of the pack. Train again after a change to `features.ts` or
to the gestures of the pack. That needs recordings in `local/bench`, which are private, and a Python with numpy and torch:

```bash
node test/bench/rows.mjs 6              # recordings, photos and drawn people as rows of numbers, each six times a little different
python test/bench/train.py folds 3      # leaves out one session after the other
node test/bench/days.mjs 2 rules all    # how the session goes that the nets have not seen, against the rules alone
python test/bench/train.py ship 4       # writes learned.json from everything
node test/bench/trace.mjs take-2 s3 4 9 # look by look, after live.mjs. why.mjs clap: what was seen when it fired
```

The thresholds in `classify.ts` were chosen with these same recordings: one person, five sessions, one day. A new
recording is the only fair test.

## Adding to the pack

- A meme: entry in `pack/reactions.json` with captions, picture in `pack/media/` if its licence allows sharing it, otherwise in `local/memes/`.
- A film character: entry in `pack/characters.json`. Every quote needs a page somebody has opened (`sourceUrl`).
- A sound: file in `pack/sounds/`, entry in `pack/sounds.json`.
- Then `npm run credits` and `npm test`.

## Updates from the original

`../scripts/sync-upstream.sh` merges them. Our code sits in its own folders and never edits the original's
files. The one exception is `README.md`, which is ours: the script keeps it and refreshes `docs/original-readme.md`. The gesture rules are a TypeScript version of `its_giving_v2.py`. The script says when that file has
changed since we last carried it over.

## Licence

MIT, like the original. Licences of the code we use are in `licenses/`, pictures and sounds in
[`pack/CREDITS.md`](pack/CREDITS.md).
