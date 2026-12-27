# Touge Night: memória

Tartós tudás: döntések, tanulságok, megoldott hibák. A napi állapot és a hátralévő munka a `TOUGE_NIGHT.md` fájlban van. Ha valami már nem igaz, javítsd vagy töröld innen, ne írj mellé újat.

## Döntések

- **Cím:** csak https://touge-night.pages.dev (Cloudflare Pages, `npm run build`, kimenet: `dist`). A régi workers.dev oldal törölve, ne hozd vissza.
- **Nehézség:** három gomb, `Easy`, `Normal`, `Hard`, százalék nélkül. 600 lóerő felett −30% / +45%, alatta −20% / +35% motorerő. A játékos autója nem változik. A `Pace` (`Relaxed`, `Street`, `Ace`) külön választás: azt adja meg, milyen ügyesen vezetnek.
- **Bajnokság:** Kurokami (éjjel, vizes), Shiomi (naplemente, száraz), Nordwald (nappal, száraz), Ardenne (napkelte, eső). Pontok: 25, 18, 15, 12, 10, 8, 6, 4, 2, 1. Végig egy autó és ugyanazok az ellenfelek.
- **Grafika:** `Auto` az alap új játékosnál, csak két verseny között vált. Telefonon nem lép feljebb, hogy ne melegedjen.
- **Telefon:** legfeljebb 60 kép másodpercenként, garázsban 30, szünetben 10. `Save battery`: 30.
- **Érintőgombok:** a látható méretük maradjon (58×48), köztük 18 px rés (350 px alatt 8). Az érintési felület nagyobb lehet a gombnál.
- **Betöltés:** a kiadott oldal nem függ idegen szervertől. A 3D motor az oldalban van (kb. 320 kB tömörítve), csak a betűtípus jön kívülről, és arra nem vár.
- **Súgó:** azt mutatja, amit a játékos használ: billentyűk, érintőgombok (`TOUCH_KEYS`) vagy kontroller.
- **Kontroller:** ugyanaz a kormányzási határ, mint billentyűzettel, így a köridők összevethetők.
- **Tuning:** csak kinézet, a köridőt nem változtatja.
- **Éjjel nincs hold.** A kép közepe szabad a panelektől. Az üveg-panel telefonon és PC-n is marad.
- **Valódi márka- és autónév nincs a játékban.**

## Tanulságok

**Munkamenet**

- Előbb `git pull`, és egyszerre egy chat dolgozzon a repóban. Volt már, hogy kettő dolgozott egyszerre.
- Nézd is meg, ne csak teszteld: éjjel, nappal, esőben, a garázsban, versenyben, telefonon is. A legtöbb hibát csak a kép mutatta meg.
- Látható változásról előbb mintaképet mutass, eredetit és javítottat egymás mellett, azonos helyről.
- A képlapot az új felvételek után rakd össze. Egyszer a régi képek kerültek bele, mert a próba még futott.
- Új próbánál tedd vissza a hibát, és nézd meg, hogy tényleg elbukik-e.
- Új felhős gépen a `build` előtt `npm install` kell. Ha minden próba `404 /` hibával bukik el, nincs `dist` mappa.
- A próbasor előtt nézd meg, hogy a `build` tényleg lefutott.
- Más MI tesztjelentését előbb ellenőrizd a kódban: a 2026-12-27-i jelentésben volt nem létező pálya és téves napszak is (a napfelkelte is narancs).

- Ha egy próba elbukik, futtasd le a régi változaton is (`git worktree`): így derül ki, hogy a játék rossz, vagy a próba.
- Rövid ideig látszó üzenetet a próba gyűjtse (`MutationObserver`), ne egy pillanatban keresse: lassú gépen addigra eltűnik.
- A próbák ne függjenek idegen szervertől: a three.js a `node_modules` mappából jön (`lib.cjs`).
- `IntersectionObserver` nem szól, ha egy ugrásnál az elem átlép a képen. Gomb elrejtéséhez a `scroll` és `resize` eseményt figyeld.

**Sebesség**

- A felhőben mért FPS nem valódi, csak két változat összehasonlítására jó. A valódi számot a `Test this device` adja.
- Ha a kód ideje (`?debug` a cím végén, `code ... ms`) sokkal kisebb, mint egy kép teljes ideje, a grafikus chip a lassú.
- A telefon energiatakarékos módja sokat lassít.
- Régi telefon legfeljebb 4096 képpontos képet tud (Mate 10 Pro), az újabb 8192-t. WebGPU-s projektben ne kérj fix 8192-t, hanem amit az `adapter.limits` enged, különben régi telefonon nem indul.
- Ha PC-n sárga figyelmeztetés van (`No graphics card in use`), a böngészőben ki van kapcsolva a hardveres gyorsítás.

**Ellenfelek**

- A motorerő önmagában alig számít kanyargós úton. A tapadás, a fék és a `wait` / `chase` érték együtt adja az érezhető különbséget.
- Fényhibánál kapcsold ki egyesével a fényeket, és hasonlítsd össze a képeket.

**Képek**

- Drive-linket kérj, ne a chatbe húzott képet, mert a chat lekicsinyíti. 2K elég egy autóhoz.
- Az autós prompt fotót kérjen (nem „technical sheet”), négy nézetet, perspektíva és árnyék nélkül, tiszta magenta háttéren. A jó promptok: `docs/image-prompts.md`.
- Hasonló promptból hasonló autó lesz: a lámpa, a tető és a hátulja mindig legyen más.
- Az eredeti képet változtatás nélkül mentsd el először, mert benne van a Google aláírt MI-jelölése. Az eredet leírása: `docs/car-origins.md`, ne töröld.
- Másik Tejút-képnél a sáv szögét a vágóban (`MIDDLE`, `SLOPE`) és a `MILKY` értékeiben is írd át.

## Megoldott hibák

Ami szabály lett belőlük, az a `CLAUDE.md` „Traps” részében van, itt nem ismételjük.

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| Fekete villanás menet közben | A kép átméretezése kiüríti a vásznat | Csak közvetlenül rajzolás előtt méretez (`resized`, `loop.due`) |
| Hibás árnyaló `Basic` szinten | Az egyszerű anyag is lakkréteget kért | Lakk csak annak, aki tudja (`applyFinish`) |
| Low szinten eltűntek a lámpák a vizes útról | Az autók lámpái elvették az összes helyet | A lámpáknak a helyek fele megmarad (`lighting.js`) |
| A Tuning eltakarta a kocsit | Hosszú, görgethető panel telefonon | Alacsony panel, egyszerre egy rész |
| „Stuck?” tipp álló autónál | Nem nézte, hogy mentél-e már | Csak vezetés után, visszatételkor eltűnik (`coach.js`) |
| „Go!” sokáig kint maradt lassú gépen | A képkockákat számolta | Valódi óra szerint tűnik el (`hud.js`) |
| `Easy` alig volt könnyebb | A lemaradó ellenfél gyorsított | `chase: 0.2` |
| Automata vezető rekordot írt be a cél után | A verseny végén is mért | Cél után nincs rekord (`session.js`) |
| Fehér vonalkák az autók élein | A fotó mintája domborzatnak számított | A hajlás a sima felületből jön (`photoCar.js`) |
| Éjjel fehér fátyol az autón | A szegélyfény a sima felületekre is ráterült | Csak az éleken világít |
| Dupla lámpa az autó elején | Három nézet is rárajzolta | Az első vagy a hátsó képről jön |
| Fekete lett a Colosse 16 hátulja | Nincs kék festés azon a nézeten | Alapérték a vágóban (`cut-carsheet.py`) |
| Frissítés után nem indult a játék | Régi és új fájlok keveredtek | Egyetlen `index.html`, ujjlenyomat a képek nevében |
| A domb rálógott az útra | A talaj nem követte a döntött kanyart | `dip` a `heightfield.js` fájlban |
| Negatív képpont a szalagkorláton (vizes út) | A hajszálvékony háromszögön a beégetett fény túlfutott nulla alá | `max(vBaked, 0.0)` (`lighting.js`) |
| „Loading the 3D engine” képernyőn ragadt | Ha a jsdelivr szerverről egy fájl nem jött meg, a játék nem indult (próbában megismételve) | A three.js az oldalban van, a betűkre nem vár, 15 mp után `Reload` gomb |
| Telefonon nem látszott a `Start driving` | A gomb az autós panel alatt volt | Rögzített sáv, amíg az igazi gomb nincs képben (`#start-bar`) |
| Esc teljes képernyős szünetben elindította a versenyt | A böngésző a lapnak is elküldheti az Esc-et | Előbb a teljes képernyőből lép ki (`leftFull`, `main.js`) |
