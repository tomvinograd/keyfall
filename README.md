# Keyfall

A piano tiles game that makes its own maps: pick a song, and its notes become falling tiles. An installable site, no server.
Play: https://tomvinograd.github.io/keyfall/

- **Song name:** `docs/songs.txt` lists about 38,000 songs with their YouTube video, made from Wikidata (CC0) by `tools/catalog.py`. Other songs are found at Apple, and the player chooses the video once.
- **Spotify link:** only says which song it is (its public oEmbed service). Apps cannot read Spotify's sound.
- **YouTube link:** the whole song. The video plays in YouTube's own player above the tiles, never covered. A page cannot hear a video, so Apple's clip of the same song gives the tempo and note pattern, 8 taps from the player place the beat, and each game corrects it a little (`whole.js`, `tube.js`).
- **Music file:** the whole song. The file stays on the device.
- **Score:** 100, 70 or 40 a tile (within 45, 90 or 140 ms), up to double for tiles in a row, and up to 50 for holding a long tile.

`docs/` is the site: `analyze.js` turns sound into tiles, `game.js` plays them, `app.js` finds and keeps songs, `demo.js` is the built-in tune. The font is Rubik (SIL Open Font License).
A change needs a new number in `sw.js` (CACHE) and `app.js` (VERSION).

Tests: `node tests/map.test.js`, and `PW=<playwright-core folder> node tests/browser.js`.
