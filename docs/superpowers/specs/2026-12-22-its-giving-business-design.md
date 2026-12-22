# it's giving business: design

Date: 2026-12-22. Asked for by Nikolai, who handed over all open decisions for this first version.
Lines marked **[call]** are decisions the builder made, not things Nikolai said.

## Intent

A fork of [gazijarin/itsgiving](https://github.com/gazijarin/itsgiving) for the business school, startup and
finance crowd in Europe. You are in a video call, you make a gesture, and the meme that fits lands in your
picture. New on top of the original: business memes in English, speech ("What would Christian Lindner say
right now?" shows a real quote once you stop talking), sounds, an upload page for your own memes and sounds,
and switches to turn each part on and off.

## Goals

1. Works in Google Meet in Chrome without installing anything besides the extension.
2. Every part has its own switch in the popup: everything, gestures, speech, sounds (with a volume slider), bingo.
3. Upload page for memes (image or GIF) and sounds, with gesture, phrase, caption and sound per meme.
4. The original stays mergeable: upstream files are never edited.
5. It never breaks a call. If anything fails, the plain camera and mic go through.

## Non-goals

Chrome Web Store release, Safari/Firefox, changing how a person's face or body looks, cloned voices,
invented quotes, accounts or servers.

## Decisions

- **Chrome extension, Manifest V3 [call].** It switches on and off from the toolbar and needs no Python, OBS or
  virtual camera. The desktop apps of Zoom and Teams cannot be reached by an extension; for those,
  `desktop/run_business.py` runs the original Python program with our memes.
- **Fork, own branch `business` [call].** `upstream` is the original. Our code lives in `extension/`, `desktop/`,
  `scripts/`, `docs/`. `scripts/sync-upstream.sh` merges her updates and says when her gesture logic changed.
- **Image rights.** Most well-known memes are copyrighted film stills or stock photos. The repository only
  ships freely licensed or own material. Copyrighted ones live in `local/` (git-ignored) and are added to the
  build on this computer when the folder exists.
- **Quotes** need a source someone opened. Translations are marked as such.
- **Privacy.** Video never leaves the browser. Speech recognition runs on the device by default; the browser's
  online recogniser (audio goes to Google) must be allowed separately. Transcripts are never stored.
- **Speech and sounds are off after installing [call].** Both touch the microphone, so the user turns them on.
- **UI language English [call]**, because the calls and memes are in English.

## Architecture

```
page (Meet)                                        extension origin
┌──────────────────────────────┐   MessagePort   ┌─────────────────────────────┐
│ stage.js   MAIN world        │ frames 12/s →   │ engine.html  hidden iframe  │
│  wraps getUserMedia          │ ← anchors       │  MediaPipe, gesture logic   │
│  draws memes into the video  │ ← show/sound    │  picks memes, decodes media │
│  mixes sounds into the mic   │                 │  reads settings and uploads │
├──────────────────────────────┤                 └─────────────▲───────────────┘
│ bridge.js  isolated world    │  runtime messages             │
│  inserts the iframe          │ ──────────────────────────────┘
│  speech recognition          │        popup.html, studio.html, service worker
└──────────────────────────────┘
```

Why this split: Meet, Zoom and Teams restrict what scripts on their page may load. The iframe belongs to the
extension, so MediaPipe's WebAssembly runs there under our own rules and in its own process. The page only
draws. While nothing is shown, camera frames pass through unchanged, so there is no quality loss.

The studio page runs the same stage and engine without a call. It is the place to practise, calibrate, record
and upload.

## Behaviour

**Gestures.** Port of the original's `decide()` plus business gestures. A pose must be held (time per gesture,
scaled by sensitivity) and must be released before it can fire again. Shown while held, at least 1.6 s, at
most 6 s. Expressions are measured against the user's own resting face, as in the original's v2.

**Speech.** Request phrase plus a name shows that person's quote. It appears after the speaker has finished:
final result plus a pause (default 0.7 s, adjustable). The quote is chosen by topic words in the sentence,
otherwise the next one not shown lately. Other phrases fire memes and effects directly. A name on its own
never fires anything.

**Effects drawn by us:** euro notes raining from your hands; an air chart you draw with your finger; a
breaking-news banner with your next sentence as the headline; a BCG matrix whose quadrant follows your
head; a ticker of what this meeting costs; an "I'm out" stamp.

**Buzzword bingo.** A 3x3 card in the corner ticks off corporate buzzwords as you say them.

**Sounds.** Each meme can have one. Sounds go into the outgoing mic, volume by slider. When the switch is off
at the moment a call asks for the mic, the mic is left alone completely; turning it on later needs the mic to
be reselected or the call rejoined, and the popup says so.

**Stop button.** A keyboard shortcut and the popup switch remove everything at once.

## Failure rules

- No iframe, no WebGL, model fails: camera passes through, popup shows what is wrong.
- Drawing throws: that overlay is dropped, frames keep flowing.
- Processed track dies: fall back to the raw track.
- getDisplayMedia (screen sharing) is never touched.

## Testing

Pure logic with unit tests. Gesture recognition against real photos and real talking footage (false alarms per
minute). End to end in Chromium with a fake camera, a page that sends Meet's real security headers, and a
WebRTC loopback. Not testable here: a real Meet call with other people. That is the first thing Nikolai does.
