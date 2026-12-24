# Where the car pictures come from

Record of how the ten cars were made on 2026-12-24. It states only what can be checked in this repository and in the picture files.

## Facts

- The pictures were generated with Google Gemini by the project owner from text prompts. The prompts were written with the help of Claude.
- Every prompt asked for an original or fictional car and for no logos and no badges. From the Meridian GT edit onwards every prompt also said that the car must not resemble any existing car or brand.
- No photograph of a real car was handed over in this project.
- A first Meridian GT picture that came out too close to a real model was not used; it was changed with the edit prompt below.
- Falke 9, Fiamma V8 and Colosse 16 were redrawn afterwards (`821e02c`, `tools/assets/restyle-cars.py`): other lamps, openings and tails, and new aero parts.
- All names are invented, and the README says that the game is not connected to any manufacturer.

## Files

Each original file carries signed Content Credentials (C2PA) from Google LLC, which mark it as made by AI and mention SynthID. They can be read with a C2PA viewer such as https://contentcredentials.org/verify. The three redrawn cars no longer carry them in the current version, so use the commit in the table: `git show <commit>:<file> > picture.jpg`.

| Car | File | Commit with the original | SHA-256 of the original |
| --- | --- | --- | --- |
| Kaze R | `raw/car-coupe.jpg` | `574ff60` | `0600764b2b1824d379f4b66d7f8d7f8ac5d52d91efa7d909995ad412b1644290` |
| Meridian GT | `raw/car-gt.jpg` | `b138418` | `503199d6308301547c9a20504a35b643380254fd0a3ffdd3e9d2adc42e829248` |
| Vanta X1 | `raw/car-hyper.jpg` | `a9b95cc` | `68dcd107405f634c96fddf451c96844490989e29d122f8af52e1e8abff289564` |
| Tsubame S | `raw/car-hatch.jpg` | `a9b95cc` | `a88ab51865c785ca842c59c4d8765de0d962ed898829adf7a91e192d18ab77d6` |
| Ryusei 4 | `raw/car-rally.jpg` | `a9b95cc` | `cb5d0a7ab53050258c96faa345c9b079905b1699b89d4e9efc17506eeebed604` |
| Falke 9 | `raw/car-falke.jpg` | `13d50a3` | `74cfa56a2d3265423a043b917557daf3cab39db99b9dc731075020ababf3c841` |
| Fiamma V8 | `raw/car-fiamma.jpg` | `13d50a3` | `a5441eacc39b4c17a899f255c5fc4eb280b522bdb0fe0788f8d14bc9dd5d3858` |
| Raiden E4 | `raw/car-raiden.jpg` | `13d50a3` | `492b912a8d0e5b3ec494e1489485cf3cdaec995626bf018b149024cdf0265cad` |
| Colosse 16 | `raw/car-colosse.jpg` | `13d50a3` | `c156d2dce4164f43af532f912b2ebb8245da872db90828f33940f0a9176fd1ec` |
| Outlaw V8 | `raw/car-outlaw.jpg` | `13d50a3` | `f37b3cd33e8139d6166d693b90affc1153945a721ac94bbb653b2195f3b0cefc` |

## Prompts

### Kaze R

```text
Technical four-view photo sheet of ONE single car, an original fictional late 1990s Japanese two-door drift coupe: long low bonnet, slim swept headlights with visible inner lenses, wide front bumper with a large mesh intake and visible intercooler, flared fenders, side skirts, small ducktail lip on the boot, wide red tail lamps with inner segments, one round exhaust. Proportions: 4.32 m long, 1.84 m wide, 1.27 m high.
Layout, landscape 16:9: the left two thirds hold the exact side view at the top with the nose pointing LEFT, and directly below it the exact top view from above with the nose pointing LEFT, both the same length. The right third holds the exact front view at the top and the exact rear view below it, both the same size. The same car with identical details in all four views, each view complete, large, with a clear gap between them, nothing overlapping or cropped.
True orthographic views, no perspective, no lens distortion. Body paint one solid medium blue #2F6DB5, satin, clean. Opaque very dark tinted windows. Crisp fine detail: panel gaps, door handles, rubber seals, wipers, grille mesh, vents, lamp interiors, brake discs behind the wheels, tyre tread. Flat even studio light, no strong highlights, no reflections of surroundings, no shadow on the ground. Flat solid magenta background, exactly #FF00FF, no gradient, no pink tint on the car. No text, no logos, no badges, no licence plate, no people, no lines or labels. Photorealistic, razor sharp, highest resolution.
```

### Meridian GT (edit of an earlier picture)

```text
Edit this photograph into an ORIGINAL car that does not exist. Keep the photo quality, the layout, the position and size of all four views, the overall proportions, the blue paint and the magenta background exactly as they are.
Change the design in all four views in the same way:
- Remove the large framed front grille completely. The nose is smooth and painted, with one low, wide, black air intake at the bottom.
- Replace the headlights with narrow horizontal lamps under clear covers.
- Remove the separate panel behind the doors. The body side is one painted surface with one vertical black air intake behind each door.
- Replace the tail lamps with one unbroken red light bar across the full width.
- Replace the oval exhausts with two round exhaust pipes in a black diffuser.
- Make the roof and roof pillars black.
- Replace the wheels with plain seven-spoke wheels with blank centre caps.
Remove every logo, badge, ring symbol and lettering. It must not resemble any existing car brand. Still a real photograph, NOT a drawing.
```

### Falke 9

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a compact REAR-ENGINED sports coupe with a timeless shape. One smooth curve falls from the top of the windscreen over the rear window down to the tail, like a drop of water. Two doors, small rear side windows, a low bonnet that lies deeper than the front fenders, very wide rear hips. Its height is 29 percent of its length.
Front: smooth and closed, without a grille; one upright oval lamp on top of each fender with a ring of light and three small lenses inside; three narrow black slots low in the bumper.
Side: clean surfaces, one short horizontal air slot in front of the rear wheel.
Top: the bonnet carries two long shallow grooves; black slats lie under the rear window.
Rear: rounded, with one slim red light band that bends down at both ends, a row of upright black slats above it, and two oval exhausts close together in the middle. No wing.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, the car floats freely without any shadow, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Fiamma V8

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a dramatic MID-ENGINED Italian-style supercar full of curves. Low sharp nose, short cabin like a fighter canopy, muscular fenders that rise like waves over the wheels, a waist pinched behind the doors. Its height is 26 percent of its length.
Front: two slim upright lamps swept back along the fenders, a wide low mouth with two black fins, an open channel in the bonnet that lets air out in front of the windscreen.
Side: the door is carved by one deep curved hollow that ends in a large blue-edged intake at the rear hip; black sill.
Top: a clear glass window in the rear deck shows a red and silver V8 engine; three black slots on each side of it.
Rear: two pairs of round red ring lamps, a full-width black mesh between them, a high black diffuser and three round exhausts in a triangle in the centre. No wing.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, the car floats freely without any shadow, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Raiden E4

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is an ELECTRIC hypercar of today, built for record speed: low, very wide, sharp folded surfaces like cut stone, a long flat glass roof. There are no exhaust pipes and no engine vents, because it has four electric motors. Its height is 25 percent of its length.
Front: a closed blue shield without a grille; on each side a tall lamp shaped like the letter C, made of two thin white light lines; big vertical air channels at the outer corners.
Side: a black blade runs from the front wheel to the rear wheel and splits the door into two layers; flush handles; black wheel arch edges.
Top: a black glass roof from the windscreen to the tail with a narrow fin-shaped spine; two large air outlets in the bonnet.
Rear: a sharp cut-off tail, one row of twelve small upright red light bars across the full width, a huge black diffuser with four fins, no exhausts. Only a low lip, no wing.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, the car floats freely without any shadow, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Colosse 16

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a large LUXURY hypercar, heavy, round and powerful, like a polished river stone. A short rounded nose, broad shoulders, a small cabin that melts into a long round back. TWO-TONE body: the front part and the lower sides are blue; the roof, the engine cover and the rear part are glossy black, divided by one big sweeping curve on each side. Its height is 27 percent of its length.
Front: one wide low oval black mesh opening; on each side a group of four small square lamps in one row; two large rounded side intakes.
Side: one huge arc of bright metal starts at the roof, runs down behind the door and returns along the sill; a tall intake lies inside it.
Top: a central metal line from the nose to the tail; black engine cover with two round air scoops.
Rear: one single thin red light line in a black surface, a wide black mesh below it, one broad flat rectangular exhaust in the centre. No wing.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, the car floats freely without any shadow, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Outlaw V8

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is an American-style MUSCLE coupe: very long high bonnet, short boot, two doors, high waistline, small windows, wide stance, angry look. The front stands upright like a wall. Its height is 29 percent of its length and the bonnet takes almost half of it.
Front: one wide black rectangular grille with thin horizontal bars over the full width; inside it, at each end, two round lamps with white rings; a black chin spoiler.
Side: a strong crease rises over the rear wheel like a hip; a fixed small triangular window with three black louvres behind the door; black sill.
Top: a tall power bulge with one large black air scoop on the bonnet; two wide matte black stripes run over the bonnet, the roof and the boot.
Rear: a flat upright black panel with four wide horizontal red lamps in two rows on each side, a short ducktail lip that belongs to the boot, two large square exhausts far apart. No wing.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, the car floats freely without any shadow, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Vanta X1

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a modern HYPERCAR, extremely low and wide. One unbroken line runs from the pointed nose over a black glass teardrop canopy to the tail. Its height is one quarter of its length and the wheels reach almost to the top of the fenders.
Front: two razor-thin white light strips, each bent once like a tick mark, above two deep open air channels and a dark carbon splitter.
Side: the door skin folds inwards and feeds a tall black intake in front of the rear wheel; dark carbon sill.
Top: a narrow black louvred spine from the canopy to the tail.
Rear: one hair-thin red light line across the full width, below it an open black mesh panel, a tall carbon diffuser with five fins and two round exhausts side by side in the centre. No wing.
Wheels: dark, with many thin turbine blades.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, no shadow on the ground, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Tsubame S

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a small, light, BOXY three-door HATCHBACK from the middle of the 1980s. Straight lines, flat panels, sharp corners, thin pillars, tall windows. Its height is almost one third of its length and the wheels are small with thick tyres. No body kit, no flared fenders, no large air intakes.
Two colours: blue above the middle of the doors; matte black below it, including both bumpers, the sills and the wheel arch trims.
Front: a flat upright nose with one full-width narrow black band; two closed pop-up lamp lids lie flush in the bonnet; one slim clear lamp at each end of the black bumper.
Side: one long rear side window with a slanted rear edge and three short black air slots behind it; a thin black rubbing strip.
Top: flat bonnet with one shallow raised rectangle in the middle, a black sunroof.
Rear: a sloping glass hatch with a small black lip, one wide ribbed lamp panel, red outside and clear inside, with a black centre, and one thin exhaust on the left.
Wheels: small silver discs with twelve round holes.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, no shadow on the ground, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```

### Ryusei 4

```text
Four real studio PHOTOGRAPHS of one real car, taken with a professional camera and placed on one wide 16:9 picture. The car is a FOUR-DOOR rally SEDAN from the late 1990s: tall, upright, with three clear boxes, engine, cabin and a short boot. Two doors and two door handles on each side. Its height is one third of its length. Not a coupe and not low.
Front: two pairs of round lamps, each pair behind one square clear cover; a closed blue panel between them; below it one very wide black mesh opening with two large round yellow fog lamps inside it.
Side: square-edged box fenders over all four wheels, black mud flaps, a black sill.
Top: a wide low air scoop in the middle of the bonnet, two black slotted vents beside it, a small roof vent.
Rear: tall narrow red lamps standing upright at both corners, a black panel between them, a small lip on the boot, one large round exhaust on the right. No wing.
Wheels: white, with ten straight spokes.
Picture layout: on the left two thirds the exact side view at the top and the exact view from straight above below it, both with the nose pointing LEFT and equally long. On the right third the exact front view at the top and the exact rear view below it, equally wide. The same car with the same details in all four, each one large, complete and separate, seen without perspective.
Paint: one solid medium blue #2F6DB5, satin. Windows opaque black. Soft even light, no shadow on the ground, nothing reflected. Background flat solid magenta #FF00FF.
The design is original and must not resemble any existing car or brand: no logo, no badge, no lettering, no licence plate, blank wheel centres. Real photographs with real paint, glass, rubber and metal, NOT an illustration, NOT a cartoon, no black outlines.
```
