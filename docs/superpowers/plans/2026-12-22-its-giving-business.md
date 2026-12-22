# it's giving business Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox syntax.

**Goal:** A Chrome extension that drops business memes, real quotes, effects and sounds into your own video call picture, triggered by gestures and speech.

**Architecture:** A MAIN-world script (stage) wraps getUserMedia and draws; a hidden extension iframe (engine) runs MediaPipe and decides; an isolated content script (bridge) connects them and listens to speech. Popup and studio talk to the engine through runtime messages and to storage.

**Tech Stack:** TypeScript 6, esbuild, Preact, @mediapipe/tasks-vision 1.5.0, idb, vitest, Playwright 1.65.1 (Chromium 1255).

**Spec:** docs/superpowers/specs/2026-12-22-its-giving-business-design.md

> **As built:** the folder called `src/stage` below became `src/page` (hook in the page) and `src/engine/draw` (drawing).
> `check-pack` became a unit test, `fetch-memes` was a one-time step. The spec lists what changed and why.

## Global Constraints

- Never edit upstream files: `its_giving.py`, `its_giving_v2.py`, `assets/`, `models/`, `README.md`, `requirements.txt`, `calibration.json`, `LICENSE`.
- Contracts: `extension/src/core/types.ts`, `extension/src/shared/protocol.ts`, `extension/src/shared/settings.ts`. Change them only with a note in the task report.
- `src/core/` and `src/voice/` import no browser or chrome APIs except where a file says so (`voice/recognizer.ts`).
- UI text English, no em or en dashes, sentence case, no emojis. Code comments in English, only where the reason is not obvious.
- Nothing from `local/` is ever committed. No personal data in the repo.
- No remote code or assets at runtime. No analytics, no network requests from the extension besides the browser's own speech service when allowed.
- No new dependencies without a reason in the task report.
- Heavy processes one at a time (8 GB machine): vitest only for the files you touched, no dev servers, browsers only in tasks 8 and 9.

## Review Focus

1. Camera switched, turned off and on, or requested again during a call: picture must come back every time. (Task 3)
2. Tab in the background while presenting slides: video must keep running. (Tasks 3, 8)
3. Normal talking and gesturing for ten minutes: close to no false memes. (Tasks 1, 9)
4. Speech recogniser mangles German names: request must still hit the right person, and must not fire without a request phrase. (Task 2)
5. Broken or huge upload (corrupt file, 60 MB GIF, HEIC renamed to .png): clear message, nothing else breaks. (Task 5)

## File map

```
extension/
  src/core/       types, geometry, baseline, gestures (catalog, classify), arming, picker, merge (pack + overrides + user memes)
  src/voice/      normalize, names, intents, bingo, headline (pure) + recognizer (Web Speech wrapper)
  src/stage/      main (entry), capture (getUserMedia), video-pipe, audio-mix, compositor, draw/*
  src/engine/     main (entry), detector, director, media (decode), status
  src/bridge/     main (entry)
  src/background/ main (service worker: shortcuts, badge, first run)
  src/shared/     protocol, settings, store (chrome.storage), library (IndexedDB)
  src/ui/         popup/, studio/, components/, tokens.css, base.css
  pack/           business pack: reactions.json, people.json, sounds.json, buzzwords.json, media/, portraits/, sounds/
  scripts/        build, check-pack, zip
desktop/          run_business.py
scripts/          sync-upstream.sh, fetch-memes
```

### Task 1: Gestures (pure logic)

**Files:** create `src/core/{geometry,baseline,arming}.ts`, `src/core/gestures/{catalog,measure,classify}.ts`; tests in `test/unit/gestures/*.test.ts` with synthetic landmark builders in `test/fixtures/people.ts`.

**Produces:**
- `GESTURES: readonly GestureInfo[]` with `{ id: GestureId; label: string; how: string; group: 'hands'|'face'|'body'; holdMs: number }`, ordered by priority; `type GestureId`.
- `class Baseline { static from(stored: StoredBaseline | null): Baseline; z(name: string, value: number): number; neutralTurn: number; generic: boolean }`, `class BaselineCollector { add(f: RawFace): void; finish(now: Date): StoredBaseline | null; warnings(): string[] }`.
- `class GestureReader { constructor(baseline: Baseline, sensitivity: Sensitivity); setBaseline(b); setSensitivity(s); read(frame: RawFrame): { gesture: GestureId | null; debug: Record<string, number | boolean | string> } }` (keeps the short motion history it needs).
- `class Arming { constructor(sensitivity: Sensitivity); update(gesture: GestureId | null, ts: number): { fired: GestureId | null; held: GestureId | null; progress: number } }`: time-based hold, tolerates dropouts of 150 ms, fires once per pose until released for 400 ms, 1200 ms pause after any firing.
- `anchorsOf(frame: RawFrame): Anchors`.

- [ ] Tests first for every gesture (a positive case at two distances from the camera and the nearest confusable pose as negative), for Baseline maths against upstream values, for Arming timing.
- [ ] Implement, `npx vitest run test/unit/gestures`, commit.

### Task 2: Speech (pure logic plus recogniser wrapper)

**Files:** create `src/voice/{normalize,names,intents,bingo,headline,recognizer}.ts`; tests in `test/unit/voice/*.test.ts`.

**Produces:**
- `class IntentReader { constructor(o: { people: Person[]; reactions: Reaction[]; requestPhrases: string[]; delayMs: number }); update(o: Partial<...>): void; hear(text: string, final: boolean, ts: number): void; tick(ts: number): Intent | null }`
- `type Intent = { kind: 'quote'; personId: string; context: string } | { kind: 'reaction'; reactionId: string; context: string } | { kind: 'headline'; text: string }`
- `matchPerson(words: string, people: Person[], inRequest: boolean): { person: Person; score: number } | null`
- `pickQuote(person: Person, context: string, recent: string[]): Quote`
- `class Bingo { constructor(words: string[], random?: () => number); hear(text: string): { changed: boolean; completed: boolean }; state(): BingoState; reset(): void }`
- `class Recognizer { constructor(o: { lang; engine: 'device'|'cloud'; hints: string[]; onText(text, final); onStatus(s: VoiceStatus) }); start(): void; stop(): void }`, plus `installLanguagePack(lang): Promise<boolean>`.

- [ ] Tests with the mangled spellings, with sentences that mention a name without a request, partial then final results, two requests in a row, and a request without a known person.
- [ ] Implement, `npx vitest run test/unit/voice`, commit.

### Task 3: Stage

**Files:** create `src/stage/{main,capture,video-pipe,audio-mix,compositor,masquerade}.ts`, `src/stage/draw/{meme,quote,money-rain,air-chart,breaking-news,bcg-matrix,meeting-cost,im-out,bingo,text}.ts`; tests in `test/unit/stage/*.test.ts`.

**Consumes:** protocol.ts. **Produces:** `createStage(port: MessagePort): Stage` with `processVideo(track): MediaStreamTrack`, `processAudio(track): MediaStreamTrack`, `stop()`; used by `main.ts` in pages and by the studio directly.

### Task 4: Engine, bridge, service worker

**Files:** create `src/engine/{main,engine,detector,director,media}.ts`, `src/bridge/main.ts`, `src/background/main.ts`, `src/shared/{store,library}.ts`, `src/core/{picker,merge}.ts`, `public/manifest.json`, `public/engine.html`; tests in `test/unit/engine/*.test.ts`.

**Consumes:** Tasks 1, 2 and the protocol. **Produces:** `startEngine(port: MessagePort, o: { host: string; title: string }): Engine`, `library` API for the studio: `listUserMemes()`, `saveUserMeme(draft)`, `deleteUserMeme(id)`, `listUserSounds()`, `saveUserSound(draft)`, `deleteUserSound(id)`, `exportLibrary(): Promise<Blob>`, `importLibrary(file): Promise<{memes: number; sounds: number}>`.

### Task 5: Popup and studio

**Files:** `src/ui/**`, `public/{popup,studio}.html`. Design library tokens. Popup: status, switches, volume, meme board. Studio: Stage, Memes, Sounds, Voice, Settings.

### Task 6: Business pack

**Files:** `pack/**`, `scripts/{build,check-pack,zip}.mjs`, `pack/CREDITS.md`. Free material in the repo, copyrighted memes merged from `local/` at build time.

### Task 7: Desktop runner, upstream sync, docs

**Files:** `desktop/run_business.py`, `scripts/sync-upstream.sh`, `docs/business/README.md`, `ANLEITUNG.md`.

### Task 8: End-to-end tests

**Files:** `test/e2e/**`, `playwright.config.ts`. Page with Meet's headers, fake camera, WebRTC loopback.

### Task 9: Gesture bench

**Files:** `test/bench/**`. Confusion table from photos, false alarms per minute from talking footage, tune thresholds.

### Task 10: Review from several angles, fixes, handover

Whole-branch review: call safety, privacy and security, gesture quality, interface.
