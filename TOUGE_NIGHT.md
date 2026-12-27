# Touge Night: itt tartunk (2026-12-27, Europe/Bucharest)

**A játék kész, játszható és kint van. Félbehagyott munka nincs.** Négy pálya, tíz autó, 3–9 ellenfél, bajnokság, napi kihívás, érmek, szellemfutam, tuning, kontroller.

| Mi | Hol |
| --- | --- |
| Játék | https://touge-night.pages.dev |
| Repó (nyilvános) | https://github.com/laci141/touge-night, ág: `main` |
| Utolsó játékos commit | `git log -1 --format=%h -- src assets css index.html` |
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

- [ ] **A 2026-12-27-i javítások telefonon:** látszik-e a `Start driving` álló és fekvő tartásban, jó-e a súgó és a `Mute`?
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

## 3. Ami ma (2026-12-27) elkészült

A külső tesztjelentés hibáinak javítása:

| Hiba | Megoldás | Hol a kódban |
| --- | --- | --- |
| Betöltéskor elakadt | A three.js az oldalban van, a betűkre nem vár, 15 mp után `Reload` gomb | `tools/build.mjs`, `index.html` |
| Telefonon nem látszott a `Start driving` | Rögzített sáv, `Settings ↓` gombbal | `#wireStartBar` a `src/ui/menu.js` fájlban |
| Esc teljes képernyős szünetben elindította a versenyt | Csak a teljes képernyőből lép ki | `leftFull` a `src/main.js` fájlban |
| Esc nem zárta a Tuningot, L nem jelzett, hiányos billentyűsáv | Javítva | `src/main.js`, `src/ui/menu.js` |
| Telefonon billentyűs súgó, nincs némítás | Érintős súgó, `Mute` a szünetben | `TOUCH_KEYS` a `src/core/input.js` fájlban |
| `Warm-up` érthetetlen, a fejléc két sorba tört | `Clock starts at the line` | `src/ui/hud.js` |
| „A napi kártya mást ír” | Nem volt hiba: napfelkelte volt, csak az ég narancs. A szünet oldal már kiírja | `showPlace` a `src/ui/menu.js` fájlban |

**A jelentés ötletei, amik nem készültek el:** kormányérzékenység, megerősítés kilépés előtt, fekvő tartás ajánlása, nagyobb szünet gomb, sötét Vanta X1 a garázsban.

**Korábbi napok:** minden változás a `CHANGELOG.md` fájlban van.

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

## 5. A mai nap tanulságai

- Más tesztjelentését előbb a kódban ellenőrizd: volt benne nem létező pálya és téves napszak is.
- A betöltési elakadás próbában előjött, amikor a jsdelivr egy fájlt nem adott ki. Ha mégis újra látod, az kell, milyen szöveg van a betöltő oldalon.

A részletes lista a `TOUGE_NIGHT_MEMORY.md` fájlban van.

## 6. Ellenőrzött állapot

- 106 teszt és a teljes böngészős próbasor jó, a memória nem nő.
- Az üveg-panel telefonon és asztali gépen is megmaradt, az új sáv is üveg.
