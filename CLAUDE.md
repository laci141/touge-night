# Touge Night: project memory

Browser racing game in three.js 0.180 for keyboard, touch and controllers. Plain ES modules, no framework. Current state and open work are in `TOUGE_NIGHT.md`: read it before starting. Decisions, lessons and solved errors are the memory below. How the code works is in `docs/ARCHITECTURE.md`.

@TOUGE_NIGHT_MEMORY.md

## How to work here

- `git pull` first: more than one chat has pushed to this repository.
- Chat in short Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English.
- Push to `main`; no pull request unless asked. Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`).
- Commit messages end with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- `git add` by file name. `dist/`, `.claude/` and `PROMPT.md` stay out of commits.
- At the end of a day update `TOUGE_NIGHT.md` (done, open, how to go on). What stays true goes into `TOUGE_NIGHT_MEMORY.md`; remove from there what no longer holds.
- New or changed words and layouts: show a picture first, then publish.
- The repository is public: no private data, no keys, nothing from private projects.
- A push to `main` deploys (Cloudflare Pages) https://touge-night.pages.dev by itself in 1 to 4 minutes. Check it with `node tools/check/rollout.cjs 60`.
- Keep the glass panels on phone and desktop and say so in the answer. The middle of the picture stays free of panels. No moon in the night sky.
- No real brand or car names in the game. How the car pictures were made is recorded in `docs/car-origins.md`: keep it, add every new car there (prompt, commit, checksum), and commit the untouched original first because it carries Google's signed AI label.

## Adding things

- **A `src` file:** add its `modulepreload` line to `index.html`.
- **A picture:** original in `raw/`, cut version in `assets/`, name in `loadAssets` (`src/render/assets.js`), source in `CREDITS.md`.
- **A place beside the road:** a zone in `src/track/trackData.js`, flat ground in `src/track/heightfield.js` (`sites`), the building in its own file in `src/render/` (pattern: `petrol.js`), called from `props.js`; add it to `keepOut` there so no tree grows in it. For a whole row on a straight add its type to `FRONTAGE` (`src/track/track.js`): ground, paving room and `keepOut` follow by themselves (pattern: `pits.js`, tools in `photoKit.js`).
- **A car:** `src/physics/carSpecs.js`, outlines in `src/render/carSheets.js`, fallback rim colour (`RIMS`) in `carMesh.js`, engine tone in `src/audio/audio.js`, id in `tools/check/nan.cjs`. Picture: one sheet with four views on magenta, blue paint, prompts in `docs/image-prompts.md`; cut it with `tools/assets/cut-carsheet.py`, which prints the outlines. The wheels come from the side view.
- **A rim, stripe or wing:** its name in `src/render/tuning.js`; rims are outlines in `src/render/rims.js`, stripes are formulas in `photoCar.js` (order as in `STRIPES`), wings are `WINGS` in `carBody.js`. Looks only: tuning may never change how a car drives.
- **A sky:** `tools/assets/cut-sky.py`, then `apply()` and `TIMES` in `src/render/environment.js`.

## Traps

- Never put `immutable` caching on `/assets/*` in `_headers`: Cloudflare applies it to missing files too.
- The build may only remove whitespace. Function names are part of the shader cache keys.
- The version of three.js stands twice: import map in `index.html` (development) and `package.json` (build, inside the page). Change both.
- No backticks inside GLSL comments; they end the JavaScript string.
- Lamps that switch on at night go into the `switches` list with a `night` and a `day` value.
- A lamp in front of a bright object burns it out: use `halo: false`, and do not bake the lamp's light into that object.
- The guardrail picture repeats every 12 m (three fields of 4 m) so that its bolts meet the posts. Keep both in step.
- Pink blossom needs the `pink` mode of `cut-plant.py`; the normal magenta cleaning removes the pink.
- Car paint may not go above 1 (`withRimLight` in `carMesh.js`), or headlights burn the car ahead out. Edge light belongs on bends only, never on flat panels or glass.
- `tools/assets/restyle-cars.py` works on the original sheets of commit `13d50a3`, not on its own results.
- No `bumpMap` on thin steps or posts that are seen from far away: it divides by zero there and gives NaN pixels (`nan.cjs` finds them).
- Class names must be the game's own (`tn-...`): browser extensions style common ones such as `slider` or `overlay` on every page.
- Raise `VERSION` in `src/race/lapLink.js` when a circuit changes shape: laps in old links would no longer fit the road.
- Long meshes go through `tiled()` or `tiledInstances()` (`src/render/tiles.js`), or all of them is drawn all the time. Groups under `trackGroup` never move: their places are worked out once.
- No picture wider or higher than 4096: older phones (Huawei Mate 10 Pro, Android 10) allow no more, newer ones (Android 16) 8192.
- New lit materials come from `surface()` (`src/render/surface.js`), not from `new THREE.MeshStandardMaterial`: Basic needs the simple kind. `PLAIN` marks its shader parts.
- `settings.quality` may be `auto`: the level in use is `game.level`. Names of keys and touch buttons in help texts come from `KEYS` and `TOUCH_KEYS` in `src/core/input.js`.
- `LITE` in a shader is the shorter version for Low. Compare both when changing one.

## Tests

- `npm test` (106 tests, seconds). `npm run build` writes `dist/`.
- Browser checks are in `tools/check/`; each file starts with its usage. `GROOT=dist` tests the build, pictures land in `CHECK_OUT`.
- Before a push: `start.cjs load`, `phone` and `desktop`, `play.cjs keys`, `race`, `ghost` and `rest`, `daily.cjs`, `challenge.cjs`, `tuning.cjs`, `device.cjs`, `desktop.cjs garage`, `race` and `auto`, `hands.cjs sizes`, `fingers` and `desktop`, `pad.cjs desktop` and `phone`, `cup.cjs`, `phone.cjs 390x664 844x340`, `leak.cjs`, `nan.cjs`. Run at most three together and split them over several commands: the full set takes more than ten minutes.
- After changes to cars or driving: `sim.mjs <circuit>` races all ten cars without a browser; `tour.cjs <circuit>` takes 12 pictures round a lap.
- Look at pictures as well (`view.cjs`, `race.cjs`, `car.cjs`): day and night, dry and rain. Most faults were only visible there.
- Frame times from a cloud machine have no graphics card behind them. Use `cost.cjs` only to compare two versions.
- The Python tools need `opencv-python-headless numpy scipy scikit-image fast-simplification pillow` in a virtual environment.
