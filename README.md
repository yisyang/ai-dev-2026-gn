# Animal Atlas

**Play it:** <https://yisyang.github.io/ai-dev-2026-gn/>

**Trailer:** [watch or download it on GitHub](https://github.com/yisyang/ai-dev-2026-gn/blob/main/trailer/animal-atlas-trailer.mp4)
(24 seconds, an animation made with the game's art). It is stored with Git LFS, so
GitHub Pages does not serve it, and a clone needs Git LFS to fetch the video.

A map puzzle: build a country's outline out of animals, pin it on a world map, then
see your shape laid over the real one. Instructions come first. Each country is announced
before its one-minute clock starts; submitting early earns a time bonus. Pinning is not
timed. Your total earns an AI model name as a just-for-fun rank. Five rounds: US (continental) and China (mainland)
(easy), Brazil (mainland) and France (European mainland) (medium), South Africa
(mainland) (hard).

## Run

No build step or install is required. Serve the folder, then open
<http://localhost:8765> in a desktop browser:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

## Publish

GitHub Pages serves the root of the `main` branch, so pushing to `main` updates the
live game. `.nojekyll` makes Pages serve the files as they are.

## Test

```bash
node --test tests/*.test.js
```

## Layout

| Path | Holds |
| --- | --- |
| `src/scoring.js` | Shape and location scoring, with its tunable values. No DOM. |
| `src/music.js` | Background music and the mute button. |
| `public/assets/` | Media files, such as the background music. |
| `src/ranks.js` | End-of-game rank tiers and the line shown after each round. |
| `src/animals.js` | The ten animal outlines. |
| `src/view.js` | SVG pan and zoom. |
| `src/game.js` | Screens, piece controls and round flow. |
| `data/` | Generated map data. Regenerate with `tools/build-data.js`. |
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
- Licence texts are in `vendor/`. The animal artwork is in `src/animals.js`.

Each country outline is the outer border of its largest connected landmass in that
data; the exact coverage is described in `tools/build-data.js` and shown in the game.
Borders are as the data draws them and imply no endorsement of any claim.
