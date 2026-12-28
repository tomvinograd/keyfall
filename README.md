# Keyfall

A piano tiles game that makes its own maps: pick a song, and its notes become falling tiles. An installable site, no server.
Play: https://tomvinograd.github.io/keyfall/

- **Song name:** searches [Audius](https://audius.co), a free music site with an open API. The whole song is streamed as sound (Open Music License), and the device listens to it, so every tile sits on a real note. Songs of 1 to 8 minutes. Few famous originals are there.
- **Styles:** the home screen lists Audius's most played songs in ten electronic styles. Newgrounds refuses requests from other programs, so its songs only work as downloaded files.
- **Download:** keeps a song in the game (IndexedDB) for playing offline. It goes on while you browse or play, and the song opens by itself when it is done. While it runs, the same button cancels it, and so does Cancel on the home screen. A Newgrounds song in the Android app cannot be stopped by the page, so a cancelled one is thrown away when it arrives.
- **Newgrounds:** a name, a song number or a link opens Newgrounds; the downloaded file comes back through the Share menu or Open a music file.
- **Android app (`android/`):** shows the live site, so the game updates by itself. Newgrounds opens inside it, and a song downloaded there goes straight into the game. `android/build.ps1` makes `docs/Keyfall.apk`; `android/tests/serve.js` has a stand-in song page for trying it on an emulator.
- **Links:** an Audius link opens the song. A Spotify link only gives the name to search for: apps cannot read Spotify's sound.
- **Not YouTube:** a page cannot hear a video, and YouTube does not allow hiding it. Versions 2 to 4 did it by guessing the beat, and it was not good enough.
- **Music file:** the whole song. The file stays on the device.
- **Share menu (Android, installed):** a music file or a link shared to Keyfall opens in it. `sw.js` receives it.
- **Tile speed:** 0.4 to 2 times the normal one, on the song page and in a paused game. It only changes how fast tiles fall, not the notes.
- **Swipe:** a finger that slides into another column clicks the next tile there too. One finger can go on from tile to tile without lifting.
- **Slides:** a long tile that bends into other columns; the finger holds it and follows. It bends where the sound itself moves, up = right, down = left: at a glide in pitch (clear lines in the sound that bend together), and where one ringing note goes straight over into another. If the tune steps on right after a bend, it bends there too, so that note is not lost (drums during it get no tile, as with long tiles). A steady tone stays a straight long tile. Nothing else falls meanwhile. A finger may be almost a column off, or away for 0.28 seconds. 50 points a bend. In a map: `path: [[seconds after the start, column], ...]`.
- **Flick tiles:** a short tile shaped like an arrow: tap it, then move the finger the way it points (0.28 of a column within 0.4 seconds) for 50 more points. Without the flick the tap still counts. They come only on sounds that go like a flick: a short one that shoots up or down, the end of a quick run, a big leap in the tune, a hit after which everything stops, or a hit far above all others around it. They point the way the pitch goes, and never off the screen, where Android's own back swipe is. `tests/movetune.js` is a made-up song with all of these at known times. In a map: `flick: 1` (right) or `-1`.
- **Your own maps (`edit.js`):** an editor on the song page. Tap to add a tile, drag it or its end (sideways: it bends), tap along with the song, try it from any point, undo. Starts empty or from the game's own tiles. Kept on the device as `mine:` + song, apart from the made tiles, so a new TILES number does not touch them.
- **Long tiles:** where a note of the tune is held. Its overtones are followed, so drums over it do not end it; the next note of the tune does. Drum hits during a long tile get no tile.
- **The look (`scene.js`):** a dark room lit by the song: its cover and colour are the background, its low notes move the line, and each tile is glass with a light inside. The light is as high as the Perfect window, so it lies on the line exactly while a tap is Perfect. Other hits say Early or Late. Glow is drawn once into small pictures and then copied; a new colour is painted one picture per frame, so nothing stutters.
- **Vibration:** a short one on every hit, felt at once also when Bluetooth sound is late. It can be turned off in a paused game. The Android app needs version 1.1 for it.
- **Score:** 100, 70 or 40 a tile (within 45 ms, within 90 ms, or any time the tile touches the line), up to double for tiles in a row, and up to 50 for holding a long tile.

`docs/` is the site: `analyze.js` turns sound into tiles, `game.js` plays them, `scene.js` draws them, `app.js` finds and keeps songs, `demo.js` is the built-in tune. The fonts are Rubik and Unbounded (SIL Open Font License).
An update keeps the files that already arrived and tries again by itself; fonts and pictures are copied from the version before, so a changed one needs a new name.
A change needs a new number in `sw.js` (CACHE) and `app.js` (VERSION). If it changes the tiles, also TILES in `app.js`: made tiles are kept on the device.

Tests: `node tests/map.test.js`, and `PW=<playwright-core folder> node tests/browser.js`.
