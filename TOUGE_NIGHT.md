# Touge Night: itt tartunk (2026-12-25, 20:38, Europe/Bucharest)

**A játék kész, játszható és kint van. Félbehagyott munka nincs.** Négy pálya, tíz autó, 3–9 ellenfél, bajnokság, napi kihívás, érmek, szellemfutam, tuning, kontroller.

| Mi | Hol |
| --- | --- |
| Játék | https://touge-night.pages.dev |
| Repó (nyilvános) | https://github.com/laci141/touge-night, ág: `main` |
| Utolsó játékos commit | `372a55a` (2026-12-25). Később: `git log -1 --format=%h -- src assets css index.html` |
| Feltöltés | A `main` ágra küldött változást a Cloudflare Pages magától kiteszi, 1–4 perc |
| Tartós memória | `TOUGE_NIGHT_MEMORY.md`: döntések, tanulságok, megoldott hibák |
| Szabályok Claude-nak | `CLAUDE.md` |
| Hogyan működik a kód | `docs/ARCHITECTURE.md` |
| Minden változás naponta | `CHANGELOG.md` |

## 1. Így folytasd holnap

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/touge-night` repót.
2. Másold be ezt:

```text
Olvasd el a CLAUDE.md, a TOUGE_NIGHT.md és a TOUGE_NIGHT_MEMORY.md fájlt, aztán folytassuk a Touge Night játékot. Előbb git pull és git status. Mutasd meg, mi van hátra, és ajánld a következő munkát.
```

- A felhős chat alapból csak a saját ágára tölt fel. A `main` ágra küldést az új chatben neked kell engedélyezned.
- Az új oldal (`touge-night.pages.dev`) már rajta van a Default felhős környezet engedélyezett oldalai között.

## 2. Ami hátravan

**Neked kell kipróbálnod** (a felhőben nincs videókártya, hang és igazi telefon), fontossági sorrendben:

- [ ] **Nehézség:** egy verseny `Easy`, egy `Hard` szinten. Jó-e a különbség? (`STRENGTH`, `BIG_ENGINE` a `src/race/session.js` fájlban)
- [ ] **Bajnokság végig:** jók-e a pontok, a futamok sorrendje és körülményei? (`POINTS`, `ROUNDS`, `FORM` a `src/race/cup.js` fájlban)
- [ ] **Rezgés Androidos telefonon:** nem túl erős-e? (`src/core/rumble.js`)
- [ ] **Igazi kontroller**, kábellel és Bluetooth-szal: kormány érzete és rezgés. Eddig csak utánzott kontrollerrel próbáltuk (`stick` a `src/core/gamepad.js`, `rate` a `src/physics/gamepadDriver.js` fájlban)
- [ ] **Hangok:** motorok (főleg a Raiden E4 villanymotorja), eső, mennydörgés
- [ ] **`Auto` grafika:** jó szintre áll-e be pár verseny után?
- [ ] **Solana telefon (Android 16):** `Test this device`, majd `Copy as text`
- [ ] **Kihívó link** igazi csevegőappban: megnyílik-e a másik telefonon?
- [ ] **PC, High, 9 ellenfél** folyamatos-e, főleg Shiomi Coast kikötőjénél (5 ellenféllel 91 FPS volt)
- [ ] Érmek nehézsége (`factor` a `src/race/medals.js` fájlban)
- [ ] Ellenfelek óvatossága (négy érték a `src/ai/aiDriver.js` elején)
- [ ] Esőfelhők éjjel elég világosak-e (`stormPower`), a Tejút nem zavar-e (`src/render/environment.js`)
- [ ] Telefonos gombok, Tuning oldal és az autó forgatása ujjal
- [ ] Igazi iPhone (Safari) és Androidos Firefox: ezeken még senki nem próbálta

**Claude megcsinálhatja, ha kéred:**

- [ ] **Online ranglista:** mások idejei és szellemei. Szerver, adatbázis és csalás elleni védelem kell hozzá. Akkor érdemes, ha már többen játszanak.
- [ ] **Kormány és nem szabványos kontroller:** oldal a gombok beállításához
- [ ] **3 kicsit negatív képpont** egy-egy nézetben (Kurokami vizes út 57,5 és 90 mp). A képen nem látszik, az oka nincs meg, ráér.

## 3. Ami ma (2026-12-25) elkészült

| Commit | Mi készült el | Hol a kódban |
| --- | --- | --- |
| `0a33894` | `Test this device`: megméri a készüléket és beállítást javasol | `src/core/device.js` |
| `5679e13` | `Basic` grafika régi telefonokra, kb. 2,5–3-szor gyorsabb a Low-nál | `src/render/surface.js` |
| `6eaba5e`, `262b7cf`, `15fbaa0` | A Tuning nem takarja a kocsit, `Save battery` (30 FPS), keskeny telefon | `css/style.css`, `src/core/loop.js`, `cameraRig.js` |
| `598557a` | PC-hibák, `Auto` grafika, grafika és hangerő a szünetben | `main.js` (`#learn`), `tools/check/desktop.cjs` |
| `e1955ba` | Böngészős tesztterv hibái: 320 px-es telefon, 44 px-es érintés, árnyalók | `css/hud.css`, `tools/check/hands.cjs` |
| `6dfd970` | Kontroller (Xbox, PlayStation) analóg vezérléssel és menüvel, rezgés | `gamepad.js`, `gamepadDriver.js`, `padMenu.js`, `rumble.js` |
| `6272d25`, `292ebcb` | Új cím: `touge-night.pages.dev`. A mentések átköltöztek, a régi oldal törölve | `tools/build.mjs` |
| `8ad3bb4` | Bajnokság: négy futam, pontok, mentés futamok között | `src/race/cup.js` |
| `fcbda66`, `ad7e611`, `372a55a` | Nehézség: `Easy`, `Normal`, `Hard`, az eredeti motorhoz igazítva | `STRENGTH` a `session.js` fájlban |

**Tegnap este (2026-12-24):** óvatosabb ellenfelek, új esőfelhők, napi kihívás és érmek, szellemfutam linkben, nagy gyorsítás Low szinten, állítható színű érintőgombok, Tuning oldal (felnik, csíkok, szárnyak).

## 4. Mért eredmények

| Készülék | Eredmény |
| --- | --- |
| Mate 10 Pro (Mali-G72, Android 10) | Basic 60 FPS, Low 42 FPS. Basic + `Save battery`: 10 perc után sem melegszik |
| PC (Radeon RX 580) | High 91 FPS, a többi szint 120 FPS, 5 ellenféllel |
| Firefox 162 és WebKitGTK 2.52 (a Safari motorja) | Az alapjáték és minden árnyaló jó, videókártya nélkül próbálva |

**Nehézség, a győztes ellenfél ideje a `Normal` szinthez képest:** `Easy` kb. 6–8%-kal lassabb, `Hard` kb. 10%-kal gyorsabb.

| Kocsik | `Easy` | `Hard` |
| --- | --- | --- |
| 600 lóerő felett: Fiamma V8, Vanta X1, Colosse 16, Raiden E4 | −30% | +45% |
| A többi hat | −20% | +35% |

## 5. A mai nap fő tanulságai és hibái

- **Igazi telefonon kell mérni.** A teszt először a processzort hibáztatta, pedig a grafikus chip volt a lassú.
- **A gombnak érezhető hatása legyen.** Csak több motorerőtől az ellenfelek alig lettek gyorsabbak, a tapadás és a bevárás is számít.
- **A feliraton szó legyen, ne százalék:** `Easy`, `Normal`, `Hard`.
- **Új feliratról előbb mintakép kell**, utána mehet az élő oldalra.
- **Más böngészőmotorban is próbáld ki:** a Firefox naplója mutatott meg egy hibás árnyalót, amit Chromiumban nem vettünk észre.
- **A próbát is ellenőrizd:** egy új próba a hiba visszatételekor is átment, a kapott tesztcsomag pedig jó játéknál is mindent pirosnak jelzett.

A részletes lista a `TOUGE_NIGHT_MEMORY.md` fájlban van.

## 6. Ellenőrzött állapot (`372a55a`)

- 106 teszt és 23 böngészős próba jó, a memória nem nő.
- Az élő oldal pontosan ez a változat.
- Az üveg-panel telefonon és asztali gépen is megvan.
