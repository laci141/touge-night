# Architecture

## Layers

The HUD layout is in `css/hud.css`: desktop rules first, then `body.touch`. Dependencies only point down. Everything above the line in the simulation half runs in Node without a browser.

```
main.js            screen state machine, wires the layers together
├── ui/            hud.js, menu.js                    DOM and 2D canvas
├── audio/         audio.js                           Web Audio synthesis
├── render/        world.js and friends               Three.js, reads the session, never writes it
│
├── race/          session, ghost, records, coach     rules, timing, standings, events, first-lap tips
│                  medals, daily, lapLink            laps in links; lap medals read from the records; the day's challenge from its date
├── ai/            aiDriver                           produces the same input object as the keyboard
├── physics/       vehicle, collision, keyboardDriver, carSpecs
├── track/         centerline, track, racingLine, trackData
└── core/          math, loop, input, storage
```

`RaceSession.step(dt)` is the only thing that advances a race. It reports what happened (`light`, `go`, `sector`, `lap`, `gate`, `impact`, `finish`) through an event queue. HUD, audio and effects read that queue, so the rules never call into presentation.

## Championship

`Cup` (`src/race/cup.js`) holds the order of finish of every race and works points and standings out of it. `ROUNDS` is the calendar, `POINTS` the scale, `FORM` how much the grid changes. `cup.next()` gives a race its settings; `startCup` in `main.js` starts it as an ordinary race and leaves the garage settings alone. A rival's name, car and colours belong together through `order`.

## Controllers and vibration

`Controller` (`src/core/gamepad.js`) is read once per screen refresh through `loop.before` and gives held keys, presses and menu directions. The device touched last is in charge (`#pollPad`, `#showPad` in `main.js`): its keys go to `session.step`, where `keys.pad` selects `GamepadDriver` instead of `KeyboardDriver`. Both end at the same steering limits. `padMenu.js` moves the focus to the nearest control. `Rumble` (`src/core/rumble.js`) shakes the controller along with the road and lets phones tick at events only.

## Frame loop

`FixedLoop` runs physics at 120 Hz and renders once per display refresh, blending the last two physics states. `loop.limit` caps the pictures a second (`#pace` in `main.js`: 60 on phones, 30 in their garage and with Save battery, 10 while paused); `loop.due` skips the wait once. Change the size of the picture only right before drawing (`resized`), because it empties the canvas. A slow frame is capped at 12 sub-steps, so a stall slows the game down instead of launching cars through a wall. The simulation takes no input from the clock, and its random numbers come from a seeded generator: the same seed and the same keys give the same race.

## Conventions

- Metres, seconds, kilograms, radians.
- Heading `h` points along `(sin h, cos h)` in `(x, z)`. Left is `(cos h, -sin h)`.
- Positive steer, yaw, curvature and lateral offset all mean left.
- A track position is `(s, d)`: distance along the centerline and offset from it.

## Track

A circuit is a list of corners `[x, z, height, radius]` plus dressing zones, in `trackData.js`. The builder turns it into a rounded polyline with exact radii, smooths the curvature, and resamples it every ~1.5 m. If two corners do not fit next to each other, it throws and names every overlap.

From that one table come the road mesh, the guardrails, the collision limits, the minimap, the racing line, the braking zones and the checkpoint spacing. They cannot disagree.

- **Racing line:** iterative minimum-curvature relaxation inside the road width.
- **Speed profile:** corner speed from grip, then a backward pass for braking and a forward pass for acceleration. It drives the AI, the line colours and the checkpoint clock.
- **Collision:** a guardrail test is one comparison of `|d|` with the rail offset, using the car's real corners. Car against car is three circles each.

To add a circuit, add an entry to `TRACKS` and run `node tools/plot-tracks.mjs` to print the geometry checks and write the plan to `tracks.svg`.

## Handling

A dynamic bicycle model with slip-curve tires and load transfer. Three things make on/off keys work:

1. **Slip-targeted steering.** The key asks for a tire slip angle relative to where the front axle is already travelling. Release the key and the wheel unwinds; slide and it counter-steers by itself. A held key cannot exceed peak front grip.
2. **Yaw governor.** Outside a drift it damps rotation and pulls the slip angle back to zero. In a drift it steers toward an angle set by the steering key.
3. **Traction budget.** Drive only uses the rear grip that cornering has left over.

### Beginner aids

**Brake assist** (`#assistBraking` in `session.js`) compares speed with the speed profile just ahead and lifts or brakes when the car is too fast. It steps aside in a drift.
**Coach** (`coach.js`) reads the session ten times a second and returns at most one tip. It never touches the race.

### Tuning

| To change | Edit | Now |
| --- | --- | --- |
| Steering strength by speed | `steeringAuthority` in `keyboardDriver.js` | 100 % to 90 km/h, 86 % at 200, 50 % at 320 |
| Steering response | `rate` in `KeyboardDriver.update` | full lock in 0.17 s slow, 0.42 s fast |
| Drift angle, grip, nitro refill | `drift` in `carSpecs.js` | 39° / 31° / 28° |
| Slip recovery | `3.4` and `6.5` in the yaw section of `vehicle.js` | |
| Surface grip | `WEATHER` in `session.js` | 1.00 dry, 0.93 wet, 0.82 rain |
| Medal times | `factor` in `medals.js` | gold 1.08, silver 1.15, bronze 1.25 times the ideal lap of the car |
| Work per level of graphics | `QUALITY` in `world.js` | trees, grass, rocks, `sharpness` (anisotropy), `carDetail` (metres of full cars: 7, 20, 50, 80); `plain` for simple shading |
| Advice of the device test | `recommend` and `SMOOTH` in `device.js` | the best level with 54 FPS or more; 3 to 9 rivals by the time the code takes |
| Difficulty: Easy, Normal, Hard | `STRENGTH` in `session.js` | power, grip and how much a leading rival waits; pace (`DIFFICULTY`) stays a separate choice |
| Auto graphics | `nextLevel` in `device.js`, `#learn` in `main.js` | between races only: down below 85 % of the wanted FPS or 70 % resolution, up with full resolution to spare (not on phones); a level that was too slow is not tried again |
| Rival caution | `SIDE_ROOM`, `FOLLOW_GAP`, `FOLLOW_BRAKING`, `REACTION` in `aiDriver.js` | 0.9 m beside, 1.5 m behind, 4 m/s2, 0.35 s |
| Rival pace | `DIFFICULTY` in `session.js` | 84 %, 90 %, 96 % of the ideal profile |
| Brake assist margin | `0.9` in `#assistBraking` | brakes to 90 % of the ideal speed |
| Reset cost | `RESET_*` in `session.js` | 1.2 s hold, 5 s cooldown, race and checkpoint only |

## Rendering

- **Cars** (`photoCar.js`) are each built from one sheet with four photo views. The outlines in `carSheets.js`, measured in sheet pixels, drive a lofted shell; the photos are projected back onto it, and the surface normal picks the view. A mask marks paint, glass and lamps, so colours, finishes and brake lights still work.
- **Paint** (`tone` in `carSheets.js`): it is stored as grey, so gaps and creases stay visible under every colour. Phones load the sheet at half size.
- **Car light at night** (`withRimLight` in `carMesh.js`): `RIM_LIGHT` marks only bends of the surface, `FILL_LIGHT` comes from the camera. Lamps are always taken from the front and rear views (`photoCar.js`), so they never appear twice. `wheelFace` in `carBody.js` lays the photographed front wheel on every tyre.
- **Aero parts** (`aeroParts` in `carBody.js`): splitter, side blades, diffuser fins and wing are built from a car's own outlines when its sheet has `aero`. `tools/assets/restyle-cars.py` redrew lamps and openings of three sheets.
- **Car reflections** (`CAR_SKY`): `environment.js` builds a second small studio with a line of trees and the road in it, only for cars.
- **Plants** (`nature.js`) are stars of crossed cards that share one photo, plus level cards for the top-down camera. Cards seen edge-on are dropped. A normal picture lets headlights shape them. The list is in `plants.js`.
- **Hillside** (`ground.js`) tiles one photo at two scales and angles and mixes in rock on steep faces. **Cliffs and boulders** (`rocks.js`) are noise shapes with a photo surface; a `cliff` zone in `trackData.js` places a face behind the guardrail and lifts the hill behind it.
- **Visible light** (`lightEffects.js`): headlight beams are rows of soft discs, because a cone surface vanishes when seen from behind. Street lamps get a cone and a halo, tail lights a glare that grows under braking. Rain makes all of it denser.
- **Far view** (`panorama.js`): three photos on rings that travel with the camera, so they act as if infinitely far. The shader adds light, haze and sun glow per time of day (`land`, `landPower`, `mist` in `TIMES`). Without the pictures the environment draws plain silhouettes.
- **Coast** (`sea.js`, `structures.js`, `coast.js`): circuits with `scenery: 'coast'` lie on a headland with the sea on their left. `heightfield.js` drops the outside into the water, cuts an inlet under a `bridge` zone and raises a hill beside a `tunnel` zone. The sea shader reads the ground heights to place shallows and foam.
- **Sky** (`environment.js`): drawn in the shader; sunset and rain mix in a photo of clouds that goes round twice (the storm by day and at night: once). At night a photo adds the glow of the Milky Way (`galaxy()`): `centerOn` turns it to stand ahead of the start line, the shader draws the sharp stars and carries the band on round the sky. `storm.js` decides when lightning strikes, the shader draws the bolt, `audio.js` plays the thunder later.
- **Village and lighthouse** (`village.js`, `lighthouse.js`): photos straightened into strips on simple houses, and one photo wrapped round a turned outline.
- **Container port** (`port.js`): stands in the sea where the circuit's `port` says. Cranes and the ship's bridge are pictures on two cards each; `tools/assets/cut-object.py` cuts such pictures.
- **Old walls** (`concrete.js`): the concrete photo with moss mixed in by noise, and ivy cards along the upper edges. **Vehicles and barrels** (`models.js`) come from packed files shared with Ashfall and Dark Frontier.
- **Race circuits** (`pits.js`, `grandstand.js`, `timbered.js`): straight front photos over real shapes. `photoKit.js` holds the common tools; its `Sheet` names parts of a picture in pixels of the raw file. The rows of the grandstand stand on steps, one strip of the picture each. Zones of these types (`FRONTAGE` in `track.js`) get level ground that follows the slope of the road, paving, and no plants.
- **Tyre walls** (`tyreWall.js`): `Track.tyreWalls()` finds the outside of corners under 60 m on `forest` circuits. The stacks stand where the guardrail was; collisions are unchanged.
- **Drive-in** (`driveIn.js`): one straightened photo folded over a simple building, plus a glow picture for the night.
- **Pipeline** (`pipeline.js`): the scene is drawn multisampled into one floating-point image, then copied clean, bloomed at half size and graded onto the screen. The clean copy replaces NaN and infinite pixels, because bloom would spread a single one over half the picture. Avoid `pow()` on values that can round below zero; real GPUs return NaN there while software renderers may not.
- **Warm-up** (`World.warmUp`): one hidden car of each type stays loaded, which keeps its shader programs alive, and compilation targets the off-screen image the scene really uses.
- **Final look** (`grade.js`): sun shafts and flare, speed blur that spares the car, slight colour fringing under nitro, colour balance per time of day, vignette. Reduced-motion settings switch blur and fringing off.
- **Missing files** never stop the game: cars fall back to a plain shell, plants are left out, the ground is drawn from noise.
- **Lamps** are baked into a per-vertex light attribute at load. Two real point lights follow the nearest lamps so cars pick up colour too.
- **Wet road** is one shader. The nearest lamps and all tail lights are passed in as up to 20 lights and drawn as stretched highlights. That is what makes it crisp: no screen-space reflections, so no noise and no smearing.
- **Headlights** are two spotlights with a flattened falloff.
- **Night contrast** comes from three small terms, all set per time of day in `TIMES`: `rim` lights the edges of the bodywork, `paintGlow` makes road markings reflect like glass beads, and `ambient` lifts the hillside.
- **Bloom** only touches values above 1, so it stays on lamps and brake strips.

| Quality | Pixel ratio | Bloom, beams, final look | Shadows | Trees | Reflections |
| --- | --- | --- | --- | --- | --- |
| High | 1.5 in the garage, 1.25 in races, up to 2 on fine screens | yes | sun and headlights | 3600 | 20 |
| Medium | up to 1.25 | yes | sun | 2600 | 14 |
| Low | 1 | halos only | no | 1100 | 8 |

The first start picks a level from the GPU name; without a graphics card it is Low, and the garage says why. If the median frame then takes longer than 1/52 s, the internal resolution drops in steps, to 55 % at the lowest.

## Releases

`tools/build.mjs` bundles `src/` with esbuild into `dist/index.html` and copies pictures under names that contain a fingerprint of their content. Cloudflare updates its servers one by one; this way a page always matches its own code. `assets.js` repeats failed downloads for about ten seconds. If a picture is still missing, the page is outdated and `main.js` reloads it, at most once in two minutes. Whitespace is minified but names are kept, because `withBakedLight` tells shader variants apart by function name.

## Adding pictures

- **Plant:** photograph or generate it on plain magenta, run `tools/assets/cut-plant.py`, add a line to `src/render/plants.js`.
- **Car sheet, new style:** the prompts in `docs/image-prompts.md`, then `tools/assets/cut-carsheet.py`.
- **Car sheet, old style:** four views stacked front, rear, left side, top, noses to the left. Add the car to `tools/assets/cut-car.py` and its outlines to `carSheets.js`.
- **Far view:** a wide landscape under a grey sky with magenta above it, then `tools/assets/cut-panorama.py` makes it repeat.
- **Surface tile:** `tools/assets/level-tile.py`. **Drive-in front:** `tools/assets/cut-facade.py`.
- **Evening rain clouds:** `tools/assets/cut-rainsky.py`, used by `apply()` for rain at sunrise and sunset.
- **Milky Way:** `tools/assets/cut-milkyway.py` keeps the glow and drops sky and most stars.
- **Sky, houses, lighthouse:** `cut-sky.py`, `cut-houses.py`, `cut-lighthouse.py` in `tools/assets/`. **Vehicle or boat from a four-view sheet:** `build-vehicle.py`. **Seamless surface:** `make-tile.py`.
- **Guardrail, petrol station, drink machines, torii:** `tools/assets/cut-roadside.py` makes all of them from `raw/`.
- **Pit building, grandstand, tyre wall, timbered houses:** `tools/assets/cut-circuit.py` makes all of them from `raw/`.
- **Strip of grass:** `tools/assets/cut-strip.py` first, for ragged ends, then `cut-plant.py`.
- **Car model:** `tools/assets/build-car-model.mjs` turns the GLB into the small JSON file.

## Ghost codes

`TNG1.` followed by base64: a short JSON header, 15 samples per second, and a checksum. Import checks the version, checksum, lengths, circuit, car and value ranges before anything is stored, and all names are inserted as text, never as HTML.

## Laps in links

`lapLink.js` puts a time trial lap behind `#lap=` in the address: name, circuit, car, surface, time of day, lap time and every second ghost sample. Only the change of the change of each value is stored, then compressed, which gives about 1,500 to 2,400 characters. `unpackLap` checks version, checksum, lengths, names and value ranges and answers null for anything else. The lap lives in `game.rival` and `session.rival`; it is never written to the player's records. The part behind `#` never reaches the server. It does not stop cheating: fine among friends, not enough for a public table.

## Verification

Measured on 2026-12-22 in Node and in headless Chromium with software rendering.

| Check | Result |
| --- | --- |
| Unit tests (2026-12-25) | 106 of 106 pass |
| Autopilot, 10 cars x 4 circuits, nine rivals, one lap (2026-12-24) | all 40 races finished, 0 resets; contacts that rivals cause on the player's car fell from 8 to 2 per race at the same pace, with the player driven by the old, less careful driver |
| AI driver, 3 cars x 3 circuits x dry and rain, two laps each | 0 guardrail hits, 0 resets |
| Kurokami ideal lap, by car and surface | 88 to 101 s |
| On/off key bot on Kurokami in the wet (Kaze R) | 1:42.9 |
| Player who never brakes, Kurokami, wet and rain | full lap with brake assist, 0 hard hits; the same driver without it crashes repeatedly |
| Physics cost, 6 cars | about 0.05 ms per step |
| Heaviest frame, Medium, 6 cars on the grid | 233 draw calls, 654k triangles |
| GPU memory over repeated restarts and circuit changes | flat |
| Browser run with real key events: every key, pause, reset, full screen, tips, ghosts, all modes, results, saved settings | passes, no console errors |
| Touch run on six phone and tablet sizes: two fingers at once, pause, camera, no overlapping panels | passes |

Not measured: frame rate on a physical GPU, and how the synthesised sound is perceived by ear.

## Where to go next

1. Tune handling and sound on real hardware with the table above.
2. Online ghosts: the share code is already a compact, validated format, so a server only has to store strings.
3. Wheels and controllers without the standard layout: a page to assign buttons, feeding `Controller.keys`.
