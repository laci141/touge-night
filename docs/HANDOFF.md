# Touge Night: átadás (2026-12-24, Europe/Bucharest)

**Hol tartunk:** a játék kész, játszható és kint van. Négy pálya, tíz autó, négy napszak, eső és vihar. Félbehagyott munka nincs. Az utolsó munka a boxépület, a lelátó, a gumifal, a favázas német házak és a Tejút volt. **Mind a tíz autó kész**, a következő munkát te választod.

| Mi | Hol |
| --- | --- |
| Játék | https://touge-night.laszlokasa6.workers.dev (minden push után magától frissül, 1–4 perc) |
| Repó (nyilvános) | https://github.com/laci141/touge-night, ág: `main` |
| Utolsó játékot érintő commit | `git log -1 --format=%h -- src assets` kiírja |
| claude.ai oldal | Régi változat, nem frissítjük. A fenti cím az érvényes. |

## Így folytasd az új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/touge-night` repót.
2. Írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Touge Night játékot. Előbb git pull és git status. Mutasd meg, mi van hátra, és ajánld a következő munkát.
```

---

## 1. Ami még hátravan

**A következő munka:**

- [ ] Nincs kijelölt munka.

**Kész (2026-12-24):**

| Mi | Hol a pályán | Hol a kódban |
| --- | --- | --- |
| Boxépület, éjjel kivilágítva | Nordwald és Ardenne, a rajtnál jobbra | `src/render/pits.js` |
| Lelátó nézőkkel, lépcsős sorokkal | Ugyanott, balra | `src/render/grandstand.js` |
| Gumifal a korlát helyén | A 60 méternél szűkebb kanyarok külső íve, mindkét pályán | `src/render/tyreWall.js`, a helye: `tyreWalls()` a `track.js` fájlban |
| Favázas német házak, éjjel világító ablakokkal | Nordwald 1290–1415 m, az út két oldalán | `src/render/timbered.js` |
| Vanta X1, Tsubame S új képből, és az új Ryusei 4 | Garázs és minden pálya | `hyper`, `hatch`, `rally` ugyanott |
| Falke 9, Fiamma V8, Raiden E4, Colosse 16, Outlaw V8 | Garázs és minden pálya | `carSpecs.js`, `carSheets.js`, hangok az `audio.js` fájlban |
| Falke 9, Fiamma V8, Colosse 16 saját lámpákkal, légbeömlőkkel, szárnnyal | Garázs és minden pálya | `restyle-cars.py`, `aeroParts` a `carBody.js` fájlban |
| Az autóképek eredete: promptok, ellenőrző összegek, Google-aláírás | | `docs/car-origins.md`, ne töröld |
| Verseny 3, 5, 7 vagy 9 ellenféllel | Race mód | `RIVAL_COUNTS` a `menu.js`, `RIVALS` a `session.js` fájlban |
| Új Meridian GT fotóból, fekete tetővel | Garázs és minden pálya | `gt` ugyanott |
| Új Kaze R, kb. ötször részletesebb képből | Garázs és minden pálya | `cut-carsheet.py`, `coupe` a `carSheets.js` fájlban |
| Szebb fényezés minden autón: fákat és utat tükröz, nem csak eget | | `CAR_SKY` a `carMesh.js` és az `environment.js` fájlban |
| Tejút fényképből, a rajttal szemben | Mind a négy pálya, éjjel, eső nélkül | `galaxy()` és `centerOn()` az `environment.js` fájlban, kép: `cut-milkyway.py`. Másik képnél a sáv szögét a vágóban (`MIDDLE`, `SLOPE`) és a `MILKY` értékeiben is át kell írni. |
| Közös eszközök képből készült épülethez | | `src/render/photoKit.js` |
| Képvágó a négy épülethez | | `tools/assets/cut-circuit.py` |

A gumifal csak a látványt változtatja: az autó ugyanott és ugyanúgy ütközik, mint a korlátnál.

**Csak te tudod ellenőrizni:**

- [ ] High most több képpontot rajzol (garázs 1,5×, verseny 1,25×): folyamatos-e, és nem lesz-e egy idő után homályosabb (magától csökkenti)
- [ ] Verseny kilenc ellenféllel High beállításon: folyamatos-e (kb. 450 MB videómemória a tíz autó képe)
- [ ] Az öt új motorhang, főleg a Raiden E4 villanymotorja
- [ ] FPS a saját gépeden High beállításon, főleg a Shiomi Coast kikötőjénél (ez a legnehezebb pálya)
- [ ] Igazi videokártyán és telefonon: a benzinkút éjjel, és a korlát közelről
- [ ] Tejút a saját képernyődön: elég fényes-e, nem zavar-e vezetés közben. Az erejét a `vec3(.34, .345, .37)` állítja az `environment.js` fájlban.
- [ ] Eltűnt-e a fekete csík, amit a képernyőképen küldtél. A javítás kint van, de visszajelzés még nem jött róla.
- [ ] Milyen vezetni a Tsubame S autót
- [ ] Hangok: motor, eső, mennydörgés. Itt nem lehet hangot hallani.
- [ ] Igazi telefon, Safari és Firefox. Eddig csak Chromiumban és telefonméretű ablakban néztem.

**Amit Claude megnézhet:**

- [ ] Kurokami, eső, éjszaka, 62,5 másodperc: 3 képpont értéke kicsit negatív (`nan.cjs rain`). Hibás (NaN) képpont nincs. Az oka nincs kiderítve, a képen nem kerestem.

**Későbbi ötletek (nincs eldöntve):**

- [ ] Érmek, napi kihívás, szellemautó megosztása linkkel, autótuning

## 2. A 2026-12-23-i kész munkák

| Commit | Mi készült el |
| --- | --- |
| `a08b4a4` | A játék feltöltése GitHubra és Cloudflare-re |
| `ec54566` | Negyedik pálya: Shiomi Coast (tenger, híd, alagút, világítótorony) |
| `d08e86d` | Moha, borostyán, parkoló autók, kisteherautó, hordók, rádiótávcső |
| `bed76fe` | Halászfalu, szigetek, naplemente-ég, vihar villámmal |
| `566b66c` | Egyfájlos oldal, hogy frissítéskor ne keveredjen a régi és az új |
| `5ff30bb` | Felhőtenger napkeltekor a Kurokami Pass alatt |
| `3d26246` | Konténerkikötő, kékebb és világosabb naplemente |
| `e4f1b98` | Tsubame S autó felnyíló lámpákkal, nyári ég, füves domboldal, 3D halászhajó |
| `08e26f1` | Benzinkút, cseresznyefák, rozsdás korlát, italautomaták, új torii, második hajó |

### A `08e26f1` részletei (a sci-fi beszélgetésben készült)

| Mi | Hol a kódban |
| --- | --- |
| Régi benzinkút a Kurokami Pass közepén, éjjel világít | `src/render/petrol.js`, `petrol` zóna a `trackData.js` fájlban |
| Sík talaj több épület alatt (előtte csak egy lehetett) | `sites` a `heightfield.js` fájlban |
| Fényképes, rozsdás szalagkorlát mind a négy pályán | `railPicture()` a `trackMesh.js` fájlban |
| Piros és fehér italautomata, éjjel világító ablakkal | `props.js` |
| Torii festett fával, kötéllel, papírcsíkokkal | `toriiWood()` a `props.js` fájlban |
| Virágzó cseresznyefa a két japán pályán | `plants.js` |
| Nagyobb halászhajó lámpasorral a kikötőben | `coast.js`, `trawler` a `build-vehicle.py` fájlban |
| Képvágó eszköz mindehhez | `tools/assets/cut-roadside.py`, `pink` mód a `cut-plant.py` fájlban |

Ellenőrizve akkor: 50 teszt jó, mind a négy pálya hiba nélkül elindult és ment a kész builden, az élő oldalon a Kurokami is. A GitHub és a Cloudflare build sikeres volt.

## 3. Fontos tanulságok

- **Munka előtt mindig `git pull`.** Ma két chat dolgozott ugyanebben a repóban. Csak azért derült ki, mert az élő oldalon 76 kép volt, a helyi mappában 65.
- **Egyszerre egy chat dolgozzon egy repóban**, különben felülírhatják egymást.
- **Nézd is meg, ne csak teszteld.** A kilógó kipufogót, a rózsaszín pirosat és a szürke nappali eget csak a kép mutatta meg, a tesztek nem.
- **A képprompt akkor jó, ha** szemből néz, nincs perspektíva és árnyék, és a háttér tiszta magenta (#FF00FF). Növénynél zöld háttér kell, ha a virág rózsaszín.
- **Négynézetű képből igazi 3D modell lesz.** Autóhoz `cut-car.py`, hajóhoz és teherautóhoz `build-vehicle.py`.
- **Az „illeszthető” kép széle sokszor nem illik össze.** A `make-tile.py` összezárja, és leszedi a sötét szegélyt.
- **Fehér autó képe jó alap a színezéshez**, de a fényt ki kell venni belőle (`white: true`), különben a piros rózsaszín lesz.
- **A kép közepe maradjon szabad.** A kiírások a szélén legyenek, telefonon kicsik és becsukhatók.
- **Az itteni FPS nem valódi**, mert nincs videókártya. Csak két változat összehasonlítására jó.
- **Lámpa fényes tárgy előtt:** az automata elé tett lámpa fényudvara kiégette a fehér gépet. `halo: false` kell, és a gép ne kapjon fényt a saját lámpájától.
- **A korlát képe 12 méterenként ismétlődik** (három 4 méteres mező), így a csavarok az oszlopokhoz esnek.
- **Cseresznyefa:** a szokásos magenta-tisztítás elviszi a rózsaszínt, ezért van külön `pink` mód.
- **Új épülethez három dolog kell:** egy zóna, sík talaj (`sites`) és tiltott hely a növényeknek (`keepOut`).
- **Lassú próbák:** legfeljebb három fusson egyszerre. Négy magon ennél több időtúllépést ad, ami hibának látszik.

## 4. Hibák, amiket már megoldottunk

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| Frissítés után 2–3 percig nem indult a játék | A régi és az új fájlok keveredtek | Egyetlen `index.html`, a képek nevében ujjlenyomat, hiányzó kép újratöltése |
| A hiányzó kép hiányzó maradt | Az `immutable` fejléc a 404-et is eltette | Nincs `immutable` az `/assets/*` útvonalon, ne is tedd vissza |
| A domb rálógott a Nordwald körhintájára | A talaj nem követte a döntött utat | `dip` a `heightfield.js` fájlban, és teszt minden pályára |
| Zavaró hold, sötét növények, túl narancs naplemente | Rossz fényértékek | Hold kivéve, kékebb és világosabb naplemente |
| A kipufogó az autó alatt lebegett | Rossz magasság a mérőlapon | `exhaust.y` a `carSheets.js` fájlban |
| Szürke, borús lett a nyári ég | A kép fényereje túl alacsony volt | `uTint` nappalra az `environment.js` fájlban |
| Sárgásbarna lett a fű | A kép túl meleg színű | Színarány a `make-tile.py` végén |
| Hibás (NaN) képpontok az Ardenne pályán | Domborzati kép (bump) a lelátó vékony lépcsőin, messziről nézve | A lelátó betonja domborzat nélküli |
| Piros felület takarta a pályaválasztót, „OFF” felirattal | Egy böngésző-bővítmény saját `slider` stílusa ráült a hangerő-sorra | Egyedi osztálynevek (`tn-...`) és teszt |
| Tejszerűen fakó fényezés | Az autók oldala csak a világos eget tükrözte | Külön tükrözött környezet fasorral és úttal (`CAR_SKY`) |
| Éjjel elmosódott, fekete kocsik, sötét felnik | A szegélyfény a sima felületekre is ráterült, a lámpák túl erősen ragyogtak | Szegélyfény csak az éleken, `FILL_LIGHT`, saját felnik (`wheelFace`) |
| Elszállt a shader | Fordított aposztróf a GLSL megjegyzésben | Ilyet ne írj shaderbe |
| A képpont-próba „elhasalt” | Két perc alatt nem fért bele négy autó | `CAR=tsubame` egyetlen autóra |

## 5. Állapot 2026-12-24-én

- 72 teszt zöld (többek közt: sík talaj az épületsorok alatt, gumifalak helye, egyedi osztálynevek).
- Böngészős próbák: billentyűk 29, verseny 7, szellemautó 10, egyéb 7, telefon 28, mind jó. A memória nem nő.
- A Nordwald és az Ardenne pályán nincs hibás (NaN) képpont. 3 képpont értéke itt is kicsit negatív egy-egy nézetben (Ardenne 90 s, Nordwald 95 s, motorháztető-nézet).
- Az új részek nem lassítanak mérhetően (`cost.cjs`, régi és új változat ugyanazon a gépen).

## 6. Állapot 2026-12-23-án (`08e26f1`)

- 50 teszt zöld.
- Böngészős próbák: billentyűk 29, verseny 7, szellemautó 10, egyéb 7, telefon 28, mind jó.
- A memória nem nő újraindításkor és pályaváltáskor.
- A gépi vezető a Tsubame S autóval mind a négy pályán végigment, szárazon és esőben is. Ez az `e4f1b98` commiton futott.
- Az üveg-panel telefonon és asztali gépen is megvan.
