# Touge Night: átadás (2026-12-23, Europe/Bucharest)

**Hol tartunk:** a játék kész, játszható és kint van. Négy pálya, négy autó, négy napszak, eső és vihar. Félbehagyott munka nincs. **A következő munka: boxépület, lelátó, gumifal és favázas német házak a Nordwald és az Ardenne pályára.**

| Mi | Hol |
| --- | --- |
| Játék | https://touge-night.laszlokasa6.workers.dev (minden push után magától frissül, 1–4 perc) |
| Repó (nyilvános) | https://github.com/laci141/touge-night, ág: `main` |
| Utolsó játékot érintő commit | `08e26f1` |
| claude.ai oldal | Régi változat, nem frissítjük. A fenti cím az érvényes. |

## Így folytasd az új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/touge-night` repót.
2. Csatold az elkészült képeket (6–9.), és írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Touge Night játékot. Előbb git pull és git status. A csatolt képekből építsd be a boxépületet, a lelátót, a gumifalat és a favázas német házakat.
```

Ha még nincs kép, a kész promptok itt vannak: `docs/image-prompts.md`.

---

## 1. Ami még hátravan

**A következő munka (a képek még nem készültek el):**

- [ ] **6. Boxépület** a Nordwald és az Ardenne rajtegyeneséhez
- [ ] **7. Lelátó nézőkkel** a boxszal szemben
- [ ] **8. Gumifal** a kanyarok külső oldalára
- [ ] **9. Favázas német házak** a Nordwald mellé

| Mi | Hová | Melyik meglévő kód a minta |
| --- | --- | --- |
| Boxépület | Nordwald 65–500 m, Ardenne 50–315 m (ezek a rajtnál lévő egyenesek) | `src/render/petrol.js` (kép ráhajtva dobozokra, éjjeli ablakfény külön képből) |
| Lelátó | Ugyanott, a másik oldalon | `petrol.js`; a nézők sorai lépcsős lapok legyenek, ne egy sík kép |
| Gumifal | A szűk kanyarok külső íve, a korlát előtt vagy helyette | A korlát szalagja a `src/render/trackMesh.js` fájlban |
| Német házak | Nordwald egyik hosszú egyenese, például 1290–1415 m | `src/render/village.js` és `tools/assets/cut-houses.py` |

Minden új helyhez kell egy sor a `zones` listába (`src/track/trackData.js`), és sík talaj a `src/track/heightfield.js` fájlban (`sites`). Fák ne nőjenek bele: `keepOut` a `props.js` fájlban.

**Csak te tudod ellenőrizni:**

- [ ] FPS a saját gépeden High beállításon, főleg a Shiomi Coast kikötőjénél (ez a legnehezebb pálya)
- [ ] Eltűnt-e a fekete csík, amit a képernyőképen küldtél. A javítás kint van, de visszajelzés még nem jött róla.
- [ ] Milyen vezetni a Tsubame S autót
- [ ] Hangok: motor, eső, mennydörgés. Itt nem lehet hangot hallani.
- [ ] Igazi telefon, Safari és Firefox. Eddig csak Chromiumban és telefonméretű ablakban néztem.

**Amit Claude megnézhet:**

- [ ] Kurokami, eső, éjszaka, 62,5 másodperc: 3 képpont értéke kicsit negatív (`nan.cjs rain`). Hibás (NaN) képpont nincs. Az oka nincs kiderítve, a képen nem kerestem.

**Későbbi ötletek (nincs eldöntve):**

- [ ] 5. kép: Tejút az éjszakai égre (prompt kész)
- [ ] Érmek, napi kihívás, szellemautó megosztása linkkel, autótuning

## 2. Mai kész munkák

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

A `08e26f1` commitot nem az a chat készítette, amelyik ezt a fájlt írta. A tartalmát a változásokból és a próbákból ismerem.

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
| Elszállt a shader | Fordított aposztróf a GLSL megjegyzésben | Ilyet ne írj shaderbe |
| A képpont-próba „elhasalt” | Két perc alatt nem fért bele négy autó | `CAR=tsubame` egyetlen autóra |

## 5. A nap végi állapot (`08e26f1`)

- 50 teszt zöld.
- Böngészős próbák: billentyűk 29, verseny 7, szellemautó 10, egyéb 7, telefon 28, mind jó.
- A memória nem nő újraindításkor és pályaváltáskor.
- A gépi vezető a Tsubame S autóval mind a négy pályán végigment, szárazon és esőben is. Ez az `e4f1b98` commiton futott.
- Az üveg-panel telefonon és asztali gépen is megvan.
