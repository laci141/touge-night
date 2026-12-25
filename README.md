# Touge Night

**Play it live: https://touge-night.laszlokasa6.workers.dev**

A 3D racing game for the browser, set on Japanese mountain and coast roads. Tuned for the keyboard, with buttons for phones.
Plain ES modules and Three.js: it runs straight from the source, without a build or installs. The road, props and all sounds are generated in code; cars, plants, surfaces and the far view come from a few small files in `assets/`.

## Run it

```bash
npm start
```

Open <http://localhost:5173>. Any static file server works too; opening `index.html` from disk does not, because browsers block ES modules on `file://`.
Three.js 0.180.0 and the two fonts load from a CDN, so the first start needs a connection.

```bash
npm test
```

runs the track, physics and race-rule tests in Node (22 or newer).

## Controls

| Action | Keys |
| --- | --- |
| Steer, gas, brake (reverse when stopped) | `W A S D` or arrow keys |
| Handbrake drift | `Space` |
| Nitro | `E` or `Enter` |
| Reset to the centerline | `R` |
| Camera: chase, hood, top-down | `C` |
| Racing line | `L` |
| Mute | `M` |
| Pause | `Esc` or `P` |
| Full screen | `F` |

A controller with the standard layout works as well (Xbox names; PlayStation buttons in the same places):

| Action | Controller |
|---|---|
| Steer | Left stick or D-pad |
| Gas, brake | `RT`, `LT` |
| Handbrake drift | `A` |
| Nitro | `B` or `RB` |
| Reset, camera, pause | `View`, `Y`, `Menu` |
| Garage and menus | Stick or D-pad, `A` picks, `B` goes back, `LB` and `RB` change the car, right stick turns it |

Nitro is not on Shift or Ctrl on purpose: five taps on Shift open the Windows Sticky Keys dialog, and Ctrl+W closes the tab.
Touch devices get on-screen buttons for all of these except the racing line and mute. Nitro and Drift hold the gas too, and a thumb can slide from one button to the next. On a touch laptop they appear after the first tap and leave when you use a key.

**Drifting:** hold a direction, tap `Space`, stay on the gas. The steering key sets the angle, releasing it straightens the car.
Nitro holds the gas for you and trickles back slowly on its own. Holding an angle refills it about seven times faster, and linking the next corner within 2.6 s raises the multiplier up to 2x.

## First time here

The first lap is guided by short tips, which switch themselves off once you finish it.
**Brake assist** in the garage slows the car for corners by itself. It adds no grip or speed, so assisted lap times are ordinary lap times.
In a time trial, pause and choose **Finish and see results** for your lap table and a challenge line to send to a friend.

## What is in it

- **Circuits:** Kurokami Pass (2.7 km, five hairpins, 71 m of climb), Shiomi Coast (3.4 km, sea cliffs, a red arch bridge, a tunnel and a lighthouse), plus two variants: Nordwald Ring (3.9 km, banked carousel) and Ardenne GT (4.4 km, wide and fast).
- **Cars:** Kaze R (drift coupe), Meridian GT (balanced), Vanta X1 (hypercar, brake early), Tsubame S (light 1980s hatchback with pop-up lamps), Ryusei 4 (four-door rally sedan), Falke 9 (rear-engined), Fiamma V8 (supercar), Raiden E4 (electric), Colosse 16 (luxury hypercar), Outlaw V8 (muscle coupe). Races with up to ten cars. Metallic, matte or striped paint.
- **Modes:** time trial against your ghost, race against 3 to 9 rivals, checkpoint (+10 s per gate).
- **Daily challenge and medals:** the same circuit, car and weather for everyone each day (new at midnight UTC), and bronze, silver and gold lap times on every circuit and surface.
- **Conditions:** starry night, sunrise (above a sea of clouds on Kurokami), day or sunset; dry, wet or rain.
- **Timing:** three sectors per lap. Green is a personal best, purple is the best in any car on that circuit and surface.
- **Device test:** measures your phone or computer for a few seconds and suggests settings.
- **Tuning:** rims, stripes and wings for every car. They change the looks, not the lap times.
- **Challenge a friend:** finish a time trial and send your lap as a link. Your friend races your ghost in the same car; the whole lap is in the link.
- **Ghost sharing:** the garage can export your best lap as a text code and load one from a friend.

Records, ghosts and settings live in this browser's `localStorage`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it works and where to tune it.

## Folders

| Folder | Content |
| --- | --- |
| `src/` | Game code: `core`, `track`, `physics`, `ai`, `race`, `render`, `audio`, `ui` |
| `assets/` | Pictures and the car model the game loads |
| `raw/` | Original pictures, as far as they were kept |
| `tools/` | Local server, build, and the scripts that prepare pictures |
| `tests/` | Track, physics and race-rule tests |

## Deploy

Cloudflare Workers is connected to this GitHub repository (Git integration): every push to `main` is built and deployed automatically. The build puts all code into one page and gives every picture a name with a fingerprint, so players never get a mix of two releases. `wrangler.jsonc` says that only the static files in `dist` are served.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Node version | 22, from `.nvmrc` |

## License

All cars are fictional. The game is not affiliated with, endorsed by or connected to any car manufacturer.

- **Code:** MIT, see [LICENSE](LICENSE).
- **Pictures:** all rights reserved, see [ASSETS-LICENSE.md](ASSETS-LICENSE.md). They were generated with Google Gemini, some with OpenAI and Muse.
- **Car model:** CC BY 4.0. All sources are in [CREDITS.md](CREDITS.md).

## Known limits

- Never measured on a real phone, and never run in Safari or Firefox.
