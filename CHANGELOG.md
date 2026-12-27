# Changelog

## 2026-12-27

### Added
- Phones and small windows: a bar with `Start driving` and `Settings ↓` stays in view while the real button is scrolled away.
- Loading page: after 15 seconds without progress it says so and offers `Reload`.
- Pause page: circuit, time of day, road and car being driven, and a `Mute` button for phones.
- Help on touch screens names the buttons on the screen instead of keys.
- `start.cjs` checks all of this. The checks take three.js from `node_modules`, and `daily.cjs` no longer depends on how fast a picture is drawn.

### Changed
- `TOUGE_NIGHT.md` and `TOUGE_NIGHT_MEMORY.md`: state, open work and lessons of the day; what `CLAUDE.md` already says is no longer repeated.
- The published page carries three.js itself instead of fetching it from another server, and no longer waits for the fonts.
- Before the start line a time trial says `Clock starts at the line` instead of `Warm-up`, which also broke the heading into two lines.
- The strip of keys lists all of them; L shows `Racing line on` or `off`; notes about camera, line and sound stay longer.
- The nitro tip on phones says that you still steer.
- Narrow phones: four or more choices stand below their name, so they have more room.

### Fixed
- Esc on the pause page in full screen leaves full screen and no longer resumes the race.
- Esc closes Tuning.
- The daily challenge always starts the day that is on its card, also around midnight UTC.

## 2026-12-26

### Changed
- `TOUGE_NIGHT.md` and `TOUGE_NIGHT_MEMORY.md`: state and lessons of the day.

### Fixed
- A few pixels of a barely visible sliver of the guardrail came out negative on the wet road: the baked lamp light can no longer go below zero.

## 2026-12-25

### Removed
- The first address (workers.dev), its `wrangler.jsonc`, and the code that carried laps over to the new one.

### Added
- `TOUGE_NIGHT.md` (state, open work, how to go on) and `TOUGE_NIGHT_MEMORY.md` (decisions, lessons, solved errors). They replace `docs/HANDOFF.md`.
- Difficulty, three buttons for races and the championship: Easy, Normal and Hard. They change the engines of the rivals: by −20 or +35 %, and by −30 or +45 % for cars above 600 hp. On Easy a rival behind hardly speeds up to catch the player. Tyres and brakes follow a little, so stronger rivals lap about 9 % faster; they also wait less for a player who falls behind.
- Championship: a race on each of the four circuits, in one car and against the same rivals, with 25 to 1 points. Saved after every race, so it can go on another day; the best result per pace is kept.
- `cup.cjs` drives a whole championship.
- New address: https://touge-night.pages.dev. The old one sends players on and hands over their laps, medals, ghosts and settings; the better lap stays, and challenge links go along.
- Controllers (Xbox, PlayStation and others with the standard layout): stick and triggers are analog, the garage, pause and results can be used with them too, and help texts name their buttons. Pulling the plug pauses the race.
- Vibration at hits, kerbs, drifts and nitro on controllers, and at hits, kerbs, nitro and the start on Android phones, with a switch in the garage.
- `pad.cjs` plays with a made-up controller; `gamepad.test.mjs` tests the rest.
- Auto graphics, the default for new players: starts with what suits the graphics chip or the device test, and goes a level down or up between two races, never during one.
- Graphics and volume on the pause page.
- `desktop.cjs` checks the garage, tips, messages and Auto on a computer.
- `hands.cjs` checks phone sizes from 320 px, several fingers at once, rotation, leaving the app, full screen, names of controls and every shader.
- Test this device, in the garage: shows what the phone or computer can do (graphics chip, largest picture, memory, screen), drives a few seconds of a race at each level of graphics and suggests a level and a number of rivals. The result stays on the device and can be copied as text.
- Save battery: holds the game at a steady 30 pictures a second. The device test suggests it on phones that need Low or Basic.
- Basic, a fourth level of graphics below Low, for old phones: simple shading instead of mirrors and roughness, shorter shaders, fewer plants. About 2.5 to 3 times as fast as Low in a software renderer.
- On slow devices the test also finds out what costs the time (pixels, shading, plants) and adds it to the copied text.
- `device.cjs` checks it; a unit test keeps every picture within the 4096 pixels that older phones allow.

### Changed
- Show FPS says only `60 FPS`; the resolution and milliseconds of code appear with `?debug` in the address.
- Moving the volume also ends Mute.
- Drift, Nitro, Reset, Camera and pause answer to a touch area of at least 44 px; they look the same as before.
- The note about a missing graphics card names what the browser draws with.
- Phones draw no more than 60 pictures a second, 30 in the garage and 10 while paused, to stay cooler.
- Phones with older graphics chips start on Basic instead of Medium.
- The sky is drawn last and only where nothing covers it, on every level.

### Fixed
- The device test called Windows 11 "Windows 19".
- On phones 320 px wide the speed lay under Right and Brake.
- On Basic the hidden cars that warm up the shaders asked for a lacquer layer their material does not have, so three shaders failed to compile. Nothing of it was visible.
- Without WebGL 2 the game spoke of Chrome settings in every browser.
- An empty ghost code was called a wrong one.
- Volume lay below the edge of the garage panel in a 1080p browser window. The circuits now stand side by side there, and in lower windows More settings shows that the panel goes on.
- "Stuck? Press R" appeared before the car had moved and stayed after a reset.
- "Go!" and other short messages stayed longer on slow computers.
- A refused full screen says so.
- The key hints broke between a key and its meaning, and the nitro tip left out Enter.
- On phones and tablets the tuning page covered the car. It is now one low panel (beside the car when held sideways) with one part at a time: rims, stripes or aero. Slim phones show the whole car.
- The picture could turn black for a moment when the game lowered its resolution.
- With the tuning page open its heading covered the device test and other windows on phones.
- The device test blamed the processor when the graphics chip was the slow part, and never showed less than 10 FPS.
- On Low with many cars the street lamps were missing from the wet road.

## 2026-12-24

### Added
- Tuning page in the garage for all ten cars: six new rims in seven colours, five kinds of stripes in seven colours, and Sport and Race aero parts with a wing. Saved per car; looks only, so lap times stay comparable.
- The car in the garage can be turned by dragging it or with Turn car, so its back can be seen too.
- Downforce of every car at 200 km/h among its data.
- Rivals have rims, stripes and wings of their own.
- `tuning.cjs` checks all of it.
- Touch buttons can be coloured (words and outlines, seven colours) and made see-through from 100 down to 25 %, with a sample in the garage; a pressed button always shows in full.
- Challenge a friend: a time trial lap, sent as a link of about 1,500 characters that holds the whole lap. The friend races a blue ghost with your name above it, in the same car and weather, has three laps to beat it and can send a lap back. No server.
- `challenge.cjs` plays it through in two browsers.
- Daily challenge: one circuit, car, time of day and surface a day, the same for everyone, with days in a row and a text to share. It leaves the garage settings alone.
- Medals: bronze, silver and gold for lap times on every circuit and surface (12 in all), measured by what the car can do, so slow cars count as much as fast ones. Laps driven before count too.
- `daily.cjs` checks both in the browser.
- Pit building with lit garages and a covered grandstand with a crowd on the start straights of Nordwald Ring and Ardenne GT.
- Red and white tyre walls on the outside of the tight corners of both circuits.
- A street of half-timbered houses on Nordwald Ring, with windows that glow at night.
- Photographed Milky Way in the night sky, ahead of the start line on every circuit.
- Test for rivals that leave room and drive round a parked car.
- Tests for level ground under rows of buildings and for the place of the tyre walls.
- Ryusei 4, a fifth car: a four-door rally sedan with strong traction.
- Five more cars, ten in all: Falke 9 (rear-engined), Fiamma V8 (supercar), Raiden E4 (electric, 494 km/h), Colosse 16 (two-tone hypercar) and Outlaw V8 (muscle coupe), each with its own handling and engine sound.
- Races with 3, 5, 7 or 9 rivals; the list on screen shows the leader and the cars around you.
- Two more checks: `sim.mjs` races every car on a circuit, `tour.cjs` photographs a whole lap.
- Record of how the car pictures were made (`docs/car-origins.md`): prompts, checksums and Google's signed AI label.

### Changed
- Touch buttons stand three times as far apart, sideways and between the rows, with larger words and clearer outlines; their size is as before.
- Much less work per picture, above all on Low and on phones (about half the drawing time and 40 to 65 % fewer triangles in a software renderer), with the same look:
  - ground, road, guardrails and tyre walls are drawn in tiles, so nothing behind the camera is drawn;
  - cars further away use a simple shell, one piece for all wheels and no small parts;
  - on Low, car paint and wet road have shorter shaders and textures are looked up 2 instead of 8 times;
  - spare cars kept in memory and scenery that never moves are no longer worked out for every picture, and the display no longer makes the browser lay out the page.
- Show FPS also gives the milliseconds of the game's own code, to tell a slow processor from a slow graphics chip.
- Rain by day and at night has new clouds: sharper, one picture all the way round the sky, grey instead of blue; the wet road and the cars mirror them by day.
- Lightning no longer whitens the sky by day, and its bolt comes out of the clouds instead of ending in a flat edge.
- `view.cjs` shows rain without lightning with `CALM=1`.
- Rivals leave room beside other cars, see a car moving over and brake earlier behind one: contacts caused by rivals fell by about 70 % at the same pace (80 simulated races).
- `sim.mjs` counts one long touch as one contact.
- Rain at sunrise and sunset has new clouds, lit from below, taken from Dark Frontier; lightning no longer whitens the picture there.
- Headlights no longer burn out the car ahead, and the wet road has no white patch without a lamp above it.
- High draws the cars finer: more pixels in the garage and in races, and panel gaps that catch light; the resolution still drops by itself on slow computers, separately for garage and race.
- Cars are clearly visible at night, in the garage and in races: edge light only where the body bends, less glow on the headlights, a faint light on the backs of the cars and long soft reflections along the flanks.
- Every car has its own photographed wheels; wings carry a brake light.
- Falke 9, Fiamma V8 and Colosse 16 have a design of their own: slim LED lamps, new tail lights, more air intakes, and a splitter, side blades, diffuser fins and a wing in 3D, with more downforce to match.
- README: all cars are fictional and not connected to any manufacturer.
- Pictures of cars that are not on screen leave the graphics memory.
- Vanta X1 and Tsubame S have new bodies from photo sheets; the game downloads about 1 MB less.
- Kaze R has a new body from a photo sheet with about five times the detail: lamp interiors, panel gaps, vents, intercooler.
- Meridian GT has a new body from a photo sheet: black roof, side intakes, full-width tail light, two exhausts.
- All cars mirror trees and road instead of a bright sky only, so their paint is no longer milky; smoother glass and shaped door mirrors.
- Sharper and longer Milky Way from a new photo in 2720 x 1530; smaller copies keep its stars calm on small screens.
- Project memory: details and lessons of the petrol station release (`08e26f1`).
- Project memory and handoff rewritten: the day's work, lessons and solved errors; outdated notes removed.

### Fixed
- Car paint: by day bonnets no longer turn cream in the sun, panel gaps are thin lines instead of white dashes, and splitters and side blades are dark instead of white.
- On Low the paint had hard seams between two photos of the car, for example on the nose of the Falke 9.
- Changing Graphics kept the old number of trees until another circuit was chosen.
- The results on phones scrolled down to the buttons and hid the heading.
- After a finished time trial the autopilot drove on in the player's name and could set records.
- The text to share linked to an old copy of the game.
- Finishing 7th to 10th showed "undefined place".
- Sector times ran into each other in small windows.
- Side walls of the village houses showed a pattern of tiles.
- A browser extension could cover the circuit panel in red, because it styled a class name the game used too.
- Streaks in the drawn part of the Milky Way.

## 2026-12-23

### Added
- Project memory (`CLAUDE.md`), handoff (`docs/HANDOFF.md`), prompts for the next pictures, and the browser checks in `tools/check/`.
- Old petrol station on Kurokami Pass that lights up at night, and cherry trees in bloom on both Japanese circuits.
- Photographed guardrail with rust and bolts, drink machines, and a weathered torii with a straw rope and paper strips.
- A second, larger fishing boat with a row of squid lamps in Shiomi harbour.
- Tsubame S, a fourth car: a light 1980s hatchback in two tones whose pop-up lamps rise at dusk.
- Photographed summer sky by day, autumn grass on the slopes, and fishing boats modelled from a four-view sheet.
- Container port in the bay of Shiomi Coast with cranes, a ship and floodlights, and an industrial skyline across the water that lights up at night.
- Sea of clouds under Kurokami Pass at sunrise, with a sun pillar over it.
- Old fishing village on Shiomi Coast with windows that glow at night, a photographed lighthouse, islands on the horizon, basalt cliffs, wind-bent pines and tunnel tiles.
- Photographed sunset sky, and storm clouds in the rain with lightning and thunder. With reduced motion the clouds only glow softly.
- Shiomi Coast, a fourth circuit along the sea: harbour straight, red arch bridge, tunnel, lighthouse cape, gallery above the water and a torii in the sea.
- Sea with waves, foam at the shore and a glitter path under the sun; boats, wave breakers and a turning lighthouse beam.
- Moss and ivy on old walls and tunnel mouths, parked cars and a small Japanese truck at the rest stops, barrels in the harbour, and a radio telescope on the hill, made from pictures of Ashfall and Dark Frontier.
- Tests that no terrain covers a road.
- Public address on Cloudflare, linked in the README.
- Build script, automatic tests on GitHub and settings for Cloudflare Workers.
- License: MIT for the code, a separate one for the pictures and the car model.
- Original pictures in `raw/`.

### Changed
- The live site is one page with all code inside.
- Sunset is bluer and paler, and plants and slopes in the shade are clearly visible; sea, haze and wet road take the colours of the storm clouds.
- Roofs of the tunnel and the rock shed disappear in the top-down camera.
- Circuits stand in two columns in the garage on short windows.

### Fixed
- The game did not start for a few minutes after a release, because players got files from two releases. Missing pictures are now fetched again, and an outdated page reloads itself once.
- Red pines looked as if they had several trunks.
- Ground covering the inner edge of the banked carousel on Nordwald Ring.

## 2026-12-22

### Added
- Three circuits: Kurokami Pass (night touge), Nordwald Ring and Ardenne GT.
- Three cars with metallic, matte and striped finishes.
- Keyboard driving with speed-sensitive steering, slip recovery, handbrake drift and nitro.
- Time trial with ghost sharing, race against 3 to 5 rivals, and checkpoint mode.
- Night, sunset and daylight, each with a dry, wet or rain surface.
- Synthesised engine, tire, wind, rain and impact sounds.
- Glass-panel garage, HUD, pause and results screens for desktop and mobile.
- Tests for track geometry, physics and race rules.
- Touch buttons for pause, camera and reset.
- Guided first lap with short tips, and a brake assist for beginners.
- Results screen for time trials, with a challenge line to copy.
- Full screen button and F key, camera choice in the garage, FPS readout.
- Photo-based Kaze R (1990s-style coupe) and Meridian GT (mid-engine), each built from a four-view picture sheet.
- Detailed body for the Vanta X1 and detailed wheels for all cars.
- Photographic cedars, red pines, maples, bamboo groves, bushes, azaleas, ferns, pampas grass and roadside grass.
- Rock faces beside the road, boulders on the slopes, and a photographic forest floor.
- Visible headlight beams, lamp cones and halos, tail-light glare.
- Sun shafts, lens flare, speed blur and colour grading.
- Sun shadows on Medium.
- Photographed far view: mountain range, valley with a town and a wooded ridge, lit for every time of day.
- Photographed asphalt with relief, concrete walls and drive-in building with windows that glow at night; beech trees.
- Sunrise as a time of day; stars in many sizes, the Milky Way and shooting stars at night.
- Fold buttons on the standings and on the map panel; phones start with the standings folded.
- Credits for the models and pictures.
- Note in the garage when the browser draws without a graphics card.

### Changed
- Night is brighter: stronger headlights, lit car edges, reflective road markings.
- The HUD says whose ghost you race and explains the warm-up to the start line.
- The key list includes pause, and switching the camera names the new view.
- More trees and thicker roadside growth.
- Distant slopes turn into treetops instead of bare soil; the ground around the drive-in is level.
- No moon in the night sky; starlight stays.
- The gear display shows 1 instead of N when standing.
- The garage fits short windows and no longer crops the drive-in sign.
- The chase camera sits further back on portrait screens.
- Touch controls and HUD panels no longer overlap on small phones.
- Shaders for every car are compiled once while loading; changing cars no longer compiles anything.
- Only the scene is multisampled, and bloom runs at half resolution. High renders at up to 1.5x pixel density.
- Smaller HUD that keeps to the corners: standings 20 % and rev counter 30 % smaller, sectors above the map, notes along the top edge.
- Phones: smaller, lower buttons, a compact speed display, and the charge shown on the Nitro button.
- Nitro presses the gas as well and refills slowly by itself.
- All files download at once instead of one level at a time.

### Fixed
- Hard vertical line down the middle of dense trees in sunlight.
- Phone layout: panels overlapped and the sector panel stretched across the road in low windows.
- Nitro on phones needed two buttons under the same thumb.
- Sound start on Safari, and a fallback for phones without floating-point render targets.
- Black band over half the screen on some graphics cards: a single invalid pixel was spread by the bloom blur. The formulas behind it are guarded, and invalid pixels are now replaced before the blur.
