# Touge Night: átadás (2026-12-24, 17:30, Europe/Bucharest)

**Hol tartunk:** a játék kész, játszható és kint van. Négy pálya, tíz autó, legfeljebb kilenc ellenfél, négy napszak, száraz, vizes és esős út. Félbehagyott munka nincs, a következőt te választod.

| Mi | Hol |
| --- | --- |
| Játék | https://touge-night.pages.dev (a `main` ágra küldött változás után magától frissül, 1–4 perc) |
| Repó (nyilvános) | https://github.com/laci141/touge-night, ág: `main` |
| Utolsó commit, ami a játékot érinti | `git log -1 --format=%h -- src assets css` kiírja. Az átadáskor: `d1c5c19` |
| claude.ai oldal | Régi változat, nem frissítjük |

## Így folytasd az új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/touge-night` repót.
2. Írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Touge Night játékot. Előbb git pull és git status. Mutasd meg, mi van hátra, és ajánld a következő munkát.
```

A felhős chat alapból csak a saját ágára tölthet fel. A `main` ágra küldést az új chatben neked kell engedélyezned.

---

## 1. Ami hátravan

**Csak te tudod ellenőrizni** (itt nincs videókártya, hang és igazi telefon):

- [ ] Folyamatos-e High beállításon, kilenc ellenféllel. A High ma óta több képpontot rajzol. Ha lassú a gép, magától csökkenti a felbontást, és homályosabb lesz. Ilyenkor 5 ellenfél vagy Medium.
- [ ] A legnehezebb hely: Shiomi Coast, a kikötőnél
- [ ] Hangok: a motorok (főleg a Raiden E4 villanymotorja), eső, mennydörgés
- [ ] Milyen vezetni az új autókat
- [ ] Elég óvatosak-e az ellenfelek. Az ő hibájukból versenyenként kb. 8 helyett 2 koccanás lett, ugyanakkora tempóval. Ha te mész nekik, az ugyanúgy koccanás (`aiDriver.js`, négy állítható érték a fájl elején).
- [ ] Az új nappali és éjszakai esőfelhők: elég látványosak-e, éjjel elég világos-e az ég (`stormPower` az `environment.js` fájlban)
- [ ] A Tejút elég fényes-e, nem zavar-e vezetés közben
- [ ] Jó-e az érmek nehézsége (`factor` a `medals.js` fájlban) és tetszik-e a napi kihívás kártyája
- [ ] A kihívó link igazi telefonon, igazi csevegőappban: átmegy-e egészben
- [x] Huawei Mate 10 Pro (Mali-G72), 5 ellenfél: Basic 60 FPS (leglassabb 56, kód 8,6 ms), Low 42 FPS (28, kód 11,9 ms). Energiatakarékos módban a régi Low csak 13 FPS volt
- [x] PC, Radeon RX 580: High 91 FPS (leglassabb 88, kód 2,6 ms), Medium, Low és Basic 120 FPS, 5 ellenféllel mérve
- [x] Mate 10 Pro: Basic + `Save battery`, 10 perc játék után sem melegszik
- [ ] Nehézség (Easy −20/−30%, Hard +35/+45% motorerő, a nagyobb 600 lóerő felett): elég nagy-e a különbség (`STRENGTH` a `session.js` fájlban). Mérve: a Hard körülbelül 9%-kal gyorsabb kör
- [ ] Bajnokság végig vezetve: jó-e a nehézség és a pontozás (`cup.js`)
- [ ] Készülékteszt (`Test this device` a garázsban) régi és új telefonon: jó-e az ajánlás. A `Copy as text` szövegét érdemes elküldeni
- [x] Firefox 162 és WebKitGTK 2.52 (a Safari motorja): garázs, verseny, szünet, mind a négy grafikai szint árnyalói jók (2026-12-25, videókártya nélkül)
- [ ] Igazi iPhone/Safari és Firefox Androidon: még nem próbálta senki
- [ ] Igazi kontroller (USB és Bluetooth): kormányzás érzete (`stick` a `gamepad.js`, `rate` a `gamepadDriver.js` fájlban), rezgés ereje (`rumble.js`). Eddig csak utánzott kontrollerrel próbáltuk
- [ ] Rezgés Androidos telefonon: nem túl erős vagy zavaró-e
- [ ] Auto grafika valódi gépen és telefonon: jó szintre áll-e be két verseny között
- [ ] FPS telefonon Low beállításon: korábban 32–36 volt, a rajzolás munkája azóta kb. a felére csökkent. A Show FPS sora `?debug` címmel a kód idejét is írja (`code ... ms`): 12 ms fölött a processzor a szűk hely, alatta a videókártya
- [ ] Az új telefonos gombok: rés, betűméret, szín és áttetszőség (`--w`, `--gap`, `--size` a `hud.css`, `TONES` a `menu.js` fájlban)
- [ ] A Tuning oldal és az autó forgatása ujjal, igazi telefonon
- [ ] Igazi telefon, Safari és Firefox. Eddig csak Chromiumban néztük.

**Claude megcsinálhatja, ha kéred:**

- [ ] 3 képpont értéke kicsit negatív egy-egy nézetben (Kurokami eső 62,5 mp, Ardenne 90 mp, Nordwald 95 mp). A képen nem látszik, az oka nincs kiderítve.

**Ötletek, nincs eldöntve:** autótuning.

## 2. Ami 2026-12-24-én elkészült

| Commit | Mi készült el | Hol a kódban |
| --- | --- | --- |
| `98896ab` | Boxépület, lelátó, gumifal, favázas házak | `pits.js`, `grandstand.js`, `tyreWall.js`, `timbered.js` |
| `1356ef2`, `1209e02` | Tejút fényképből | `galaxy()` az `environment.js` fájlban, `cut-milkyway.py` |
| `bad54e9` | Böngésző-bővítmény nem takarja el a pályaválasztót | `tn-` kezdetű osztálynevek |
| `574ff60` | Új Kaze R fotóból, fákat és utat tükröző fényezés | `cut-carsheet.py`, `CAR_SKY` |
| `b138418` | Új Meridian GT | `gt` a `carSheets.js` fájlban |
| `a9b95cc` | Ryusei 4, új Vanta X1 és Tsubame S, 3–9 ellenfél | `RIVAL_COUNTS` a `menu.js` fájlban |
| `13d50a3` | Falke 9, Fiamma V8, Raiden E4, Colosse 16, Outlaw V8 | `carSpecs.js`, hangok az `audio.js` fájlban |
| `821e02c` | Három autó saját lámpákkal, légbeömlőkkel, szárnnyal | `restyle-cars.py`, `aeroParts` a `carBody.js` fájlban |
| `4d35475` | Az autóképek eredete | `docs/car-origins.md`, ne töröld |
| `57400b4` | Éjjel is jól látszó autók, saját felnik, élesebb High | `withRimLight` a `carMesh.js`, `wheelFace` a `carBody.js`, `sharp` a `world.js` fájlban |
| `d1c5c19` | Új esőfelhők napkeltéhez és naplementéhez, olvasható szektoridők, javított házfalak | `cut-rainsky.py`, `hud.js`, `village.js` |

A korábbi napok munkája a `CHANGELOG.md` fájlban van.

## 3. Fontos tanulságok

**Munkamenet**

- **Előbb `git pull`, és egyszerre egy chat dolgozzon a repóban.** Volt már, hogy kettő dolgozott egyszerre.
- **Nézd is meg, ne csak teszteld.** A legtöbb hibát csak a kép mutatta meg: éjjel, nappal, esőben, a garázsban és versenyben is.
- **Fényhibánál kapcsold ki egyesével a fényeket**, és hasonlítsd össze a képeket. Így derült ki, hogy a szegélyfény és a ragyogás mosta el az autókat.
- **Mutass eredetit és javítottat egymás mellett**, azonos helyről.
- **A képlapot az új felvételek után rakd össze.** Egyszer a régi képek kerültek bele, mert a próba még futott.
- **Lassú próbák:** legfeljebb három fusson egyszerre. A teljes sor nem fér bele 10 percbe, oszd több részre.

**Képek**

- **Drive-linket kérj, ne a chatbe húzott képet:** a chat lekicsinyíti.
- **2K kép elég egy autóhoz**, a 4K drágább.
- **Az autós prompt akkor jó, ha** fotót kér (nem „technical sheet”, mert abból rajz lesz), négy nézetet, perspektíva és árnyék nélkül, tiszta magenta háttéren. A jó promptok: `docs/image-prompts.md`.
- **Hasonló promptból hasonló autó lesz.** Minden autónál más legyen a lámpa, a tető és a hátulja.
- **Az eredeti képet változtatás nélkül mentsd el először**, mert benne van a Google aláírt MI-jelölése.
- **A te többi játékodban is lehet jó kép.** Az új esőfelhők a Dark Frontierből jöttek.

**Beállítások**

- **Másik Tejút-képnél** a sáv szögét a vágóban (`MIDDLE`, `SLOPE`) és a `MILKY` értékeiben is át kell írni.
- **A `restyle-cars.py` az eredeti képekre való** (`13d50a3`), a már átrajzoltra ne futtasd újra.
- **Az itteni FPS nem valódi.** Csak két változat összehasonlítására jó.

## 4. Hibák, amiket már megoldottunk

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| Éjjel fehér fátyol az autón, sötét felnik | A szegélyfény a sima felületekre és az ablakra is ráterült | Csak az éleken világít, halvány fény a kamera felől, saját felnik |
| A fényszóró kiégette az elöl menő autót | A fényezés fényének nem volt felső határa | A fény 0,5 fölött lassan 1 alá simul (`carMesh.js`) |
| Dupla lámpa az autó elején | A lámpát az oldalsó, a felső és az első kép is rárajzolta | A lámpa mindig az első vagy a hátsó képről jön (`photoCar.js`) |
| Teljesen fekete lett a Colosse 16 hátulja | Azon a nézeten nincs kék festés, a vágó nem tudott fényerőt mérni | Alapérték, ha nincs festés (`cut-carsheet.py`) |
| Tejszerű fényezés | Az autók csak a világos eget tükrözték | Külön tükrözött környezet az autóknak (`CAR_SKY`) |
| Kilógó kipufogó és hátsó lemezek | Rossz méretek | `inset` és `y` a `carSheets.js`, `aeroParts` a `carBody.js` fájlban |
| A szektoridők egymásra csúsztak | Három tizedes nem fért ki kis ablakban | Két tizedes |
| Csempés házfal a faluban | Napfoltos deszkakép ismétlődött | Egy sima deszkadarab a fal teljes magasságában (`BOARDS`) |
| Piros felület takarta a pályaválasztót | Egy böngésző-bővítmény a `slider` nevű elemet formázta | Saját osztálynevek (`tn-...`) és teszt |
| Hibás (NaN) képpontok a lelátón | Domborzati kép (bump) vékony lépcsőkön | Ott nincs bump |
| Frissítés után nem indult a játék | A régi és az új fájlok keveredtek | Egyetlen `index.html`, ujjlenyomat a képek nevében |
| A hiányzó kép hiányzó maradt | Az `immutable` fejléc a 404-et is eltette | Nincs `immutable` az `/assets/*` útvonalon |
| A domb rálógott az útra | A talaj nem követte a döntött kanyart | `dip` a `heightfield.js` fájlban, teszttel |
| Elszállt a shader | Fordított aposztróf a GLSL megjegyzésben | Ilyet ne írj shaderbe |

## 5. Ellenőrzött állapot (`d1c5c19`)

- 106 teszt jó.
- Böngészős próbák: billentyűk 29, verseny 7, szellemautó 10, egyéb 7, telefon 28, mind jó. A memória nem nő.
- 40 verseny (tíz autó, négy pálya, kilenc ellenfél, egy kör, gépi vezető): mind célba ért, senki nem akadt el.
- Mind a négy pálya végignézve 48 képen, különböző napszakban és időben.
- Az élő oldalon az új kép töltődik.
- Az üveg-panel telefonon és asztali gépen is megvan.
