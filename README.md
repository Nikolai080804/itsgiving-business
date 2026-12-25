# Meme Business

A Chrome extension that puts business memes into your own camera picture during a video call.

Hold your thumb up for about half a second. A line like LOOKS GOOD TO ME appears across your picture in white
meme letters, and everyone in the call sees it. Point both thumbs up, and the call hears an air horn. You can also
click the icon in the toolbar and pick a meme by hand, or switch the sounds off there.

## Install

You need Chrome 139 or newer on a computer.

1. Download the zip from [Releases](../../releases/latest) and unzip it. Keep the folder, Chrome runs the extension from there.
2. Open `chrome://extensions` and switch on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the folder.
4. A page opens. Start the camera there and hold your thumb up. That is your first meme.

If a call is already open in a tab, reload that tab once.

To update, unzip the new version over the same folder and click the reload arrow on the extension's card. Your
own memes and settings stay.

## Poses

Hold the pose until the meme appears. To get the same one again, let go first.

| Pose | Meme | One of its captions |
|---|---|---|
| Thumb up | Mr. Bean | LOOKS GOOD TO ME |
| Two thumbs up | Stonks | REVENUE UP 4 EUROS |
| Thumb down | Not Stonks | PASSED WITH 50.1 % |
| Finger guns with both hands | Michael Scott | NAILED IT |
| Clapping | Wolf of Wall Street, applause | ONE SLIDE. RESPECT. |
| A glass or mug next to your face while you laugh | Leo laughing | "QUICK CALL" |
| One finger pointing at the screen or to the side | Leo pointing at the TV | HE SAID SYNERGY! |
| Fist on the chest | Wolf of Wall Street, rookie numbers | 80 HOUR WEEK? ROOKIE NUMBERS. |
| Eyes to the side, head still | Monkey Puppet | WHO BROKE THE MODEL? |
| Both hands on your head | This Is Fine | RUNWAY: 3 WEEKS |
| A T with both hands | What this meeting costs | a running counter |
| Both arms up | Party | dollar bills and disco light |
| A heart with both hands | Rainbow | BUY HIGH SELL LOW |

Facepalm, shrug and six more poses are recognised and free for memes of your own.

## Where the pictures are

The film stills and photos behind these memes belong to other people, so they are not in the download. You are the
picture instead. If you have one you are allowed to use, open the studio, go to **Memes**, click the meme and
choose **Add your picture**. New memes and sounds are added there too.

## Where it works

In calls that run in a Chrome tab. It has been tested in a rebuilt Google Meet page with two participants, not yet
in a real call. Zoom, Teams, Discord, Whereby, Jitsi and Webex in the browser are set up but untested. The
desktop apps of Zoom and Teams do not load Chrome extensions.

If nobody hears the sounds, switch off noise cancellation in the audio settings of the call. It removes everything
that is not a voice.

## Privacy

Your camera picture is read on your computer and goes to nobody but the call you are in. There is no account, and the
extension sends nothing anywhere. Your memes, sounds and settings stay in your Chrome profile.

## Build it yourself

Node 22 or newer.

```bash
git clone https://github.com/Nikolai080804/itsgiving-business.git
cd itsgiving-business/extension
npm install
npm run build
```

Then load the folder `extension/dist` as in step 3 above. How the code is put together and how to test it stands in
[extension/README.md](extension/README.md).

## Where it comes from

The idea and the gesture logic are from [gazijarin/itsgiving](https://github.com/gazijarin/itsgiving) (MIT), a Python
program that does this through a virtual camera. It is still in this repository, with its own guide in
[docs/original-readme.md](docs/original-readme.md). Ours is under the [MIT licence](LICENSE) as well. Sounds and
libraries are credited in [extension/pack/CREDITS.md](extension/pack/CREDITS.md).
