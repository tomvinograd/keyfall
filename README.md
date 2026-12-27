# Keyfall

A piano tiles game that makes its own maps: pick a song, and its notes become falling tiles. An installable site, no server.
Play: https://tomvinograd.github.io/keyfall/

- **Spotify link:** Spotify only says which song it is (its public oEmbed service). Apps cannot read Spotify's sound. The sound is the free 30-second clip of the same song from Apple's iTunes Search service.
- **Music file:** the whole song. The file stays on the device.
- **Score:** 100, 70 or 40 a tile (within 45, 90 or 140 ms), up to double for tiles in a row, and up to 50 for holding a long tile.

`docs/` is the site: `analyze.js` turns sound into tiles, `game.js` plays them, `app.js` finds and keeps songs, `demo.js` is the built-in tune.
A change needs a new number in `sw.js` (CACHE) and `app.js` (VERSION).

Tests: `node tests/map.test.js`, and `PW=<playwright-core folder> node tests/browser.js`.
