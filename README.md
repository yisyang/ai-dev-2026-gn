# Animal Atlas

**Play it:** <https://yisyang.github.io/ai-dev-2026-gn/>

**Trailer:** [watch or download it on GitHub](https://github.com/yisyang/ai-dev-2026-gn/blob/main/trailer/animal-atlas-trailer.mp4)
(24 seconds, an animation made with the game's art). It is stored with Git LFS, so
GitHub Pages does not serve it, and a clone needs Git LFS to fetch the video.

A map puzzle: build a country's outline out of animals, pin it on a world map, then
see your shape laid over the real one. Instructions come first. Each country is announced
before its one-minute clock starts; submitting early earns a time bonus. Pinning is not
timed. Your total earns an AI model name as a just-for-fun rank.

Each game has five rounds. The first is always US (continental), the only easy country.
Then come three medium countries and one hard one, drawn at random for each game with no
repeats, from 13 medium and 11 hard. A country's rating is a judgement of how famous it is
worldwide, not of how hard its outline is to build. The countries and ratings are in
`tools/build-data.js`.

## Run

No build step or install is required. Serve the folder, then open
<http://localhost:8765> in a browser. The game works with a mouse and keyboard, and
with touch on a phone held upright: drag to move, and pinch to zoom.

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

## Publish

GitHub Pages serves the root of the `main` branch, so pushing to `main` updates the
live game. `.nojekyll` makes Pages serve the files as they are.

## Leaderboard

**Your best games** lists your ten best finished games. The list is kept only in your
browser's local storage. It needs no server, nothing about your play is sent anywhere,
and other players do not see it.

A finished game that makes the list is saved at once. On the final screen you can give it
a name of up to 20 characters; the browser offers your last name again next time. To see
what you built over each real outline, use **Compare your shapes** on the final screen, or
**Shapes** beside any game on the list.

Each game is saved with the evidence of how it was played: every placement, move,
rotation, resize, keyboard step and deletion with its time, plus the final pieces and
your pin. Drag positions less than a tenth of a second apart are merged. Before a game
is saved or listed, `src/board.js` replays that evidence with the rules the game
records it by (`src/replay.js`). The game passes only if:

- every step could have happened, in order, and each round ends with the shape locked;
- each replay gives exactly the saved final pieces;
- the shape score, time bonus and location bonus computed from the replay and pin
  equal the saved ones, and together they equal the saved total.

The countries must also be ones a game could ask for: the US first, then the difficulties
in order, with no country twice. A name is only a label and is not checked. Games saved
before the countries were randomized are still read, with the five countries every game
asked for then.

A game that fails is hidden, and removed the next time a game is saved.

**This catches inconsistent saved data, such as an edited score. It does not stop
deliberate cheating**, because you control the browser. Made-up evidence that follows
the rules passes, as does a changed game. There is no outside clock, so timestamps
edited together with their scores can raise the time bonus.

- Clearing the site's data erases the list and the remembered name. Neither follows you
  to another browser or device.
- If a change to the scoring or map outlines alters a saved game's scores, that game
  no longer passes and is dropped.
- If the browser blocks storage or it is full, the game plays as usual and says the
  result was not saved.

## Map data

`data/` is generated, so edit `tools/build-data.js` and run it instead of changing those
files. It reads the maps from [world-atlas](https://github.com/topojson/world-atlas)
2.0.2, which is not kept in the repository. This installs a copy in a temporary folder:

```bash
npm install --prefix /tmp/atlas world-atlas@2.0.2
```

```bash
node tools/build-data.js /tmp/atlas/node_modules
```

To add or re-rate a country, edit the list in the script, then update the expected
countries in `tests/scoring.test.js` and the counts at the top of this file. Saved games
refer to countries by id, so never change an id. Removing a country, or changing its
outline or rating, can drop saved games that asked for it.

## Test

The tests need Node.js and no packages.

```bash
node --test tests/*.test.js
```

## Layout

| Path | Holds |
| --- | --- |
| `index.html` | The page: the instructions and the layout of every screen. |
| `style.css` | Layout and style, including the one-column layout for upright phones. |
| `src/game.js` | Screens, piece controls and round flow. |
| `src/rounds.js` | Which countries each game asks for. No DOM. |
| `src/scoring.js` | Shape and location scoring, with its tunable values. No DOM. |
| `src/ranks.js` | End-of-game rank tiers and the line shown after each round. |
| `src/replay.js` | The evidence of how a shape was built, and the rules for recording and replaying it. |
| `src/board.js` | The leaderboard in local storage and the check on each saved game. No DOM. |
| `src/records.js` | The name field, the list of best games and the shape comparisons. |
| `src/art.js` | Drawing the animal pieces, and a built shape over the real country. |
| `src/animals.js` | The ten animal outlines. |
| `src/view.js` | SVG pan and zoom, with mouse and touch gestures. |
| `src/music.js` | Background music and the mute button. |
| `public/assets/` | Media files, such as the background music. |
| `data/` | Generated map data. See Map data above. |
| `tools/` | The script that generates the map data. |
| `tests/` | Automated checks. |
| `trailer/` | The trailer video, stored with Git LFS. |
| `vendor/` | d3-array, d3-geo and topojson-client browser builds, with licences. |

What the game must do is recorded in `openwish/needs/`.

## Credits

- **Country outlines and world map:** made with [Natural Earth](https://www.naturalearthdata.com/).
  Free vector and raster map data @ naturalearthdata.com. Version 4.1.0, 1:50m;
  Natural Earth data is [public domain](https://www.naturalearthdata.com/about/terms-of-use/).
- **Packaging of that data:** [world-atlas](https://github.com/topojson/world-atlas)
  2.0.2, © 2013-2019 Michael Bostock, ISC licence.
- **Map drawing:** [d3-geo](https://github.com/d3/d3-geo) and d3-array;
  [topojson-client](https://github.com/topojson/topojson-client).
- **Music:** “The Solution Path”, the background music of the game and the trailer, was
  generated with Suno Pro. The rights to it are owned by the author, yisyang.
- Licence texts for the libraries and map packaging are in `vendor/`. The animal artwork
  is in `src/animals.js`.

Each country outline is the outer border of its largest connected landmass in that
data; the exact coverage is described in `tools/build-data.js` and shown in the game.
Borders are as the data draws them and imply no endorsement of any claim.
