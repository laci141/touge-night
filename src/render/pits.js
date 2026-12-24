// The pit building of the race circuits. One photograph is folded over a real building: garages set back
// between pillars, a balcony with a glass rail, a window front and a wide flat roof. At night garages and offices are lit.

import * as THREE from 'three';
import { getTexture } from './assets.js';
import { addBaked, pavement, paving, Sheet, standing } from './photoKit.js';

const PHOTO = new Sheet({ cut: [60, 322, 1130, 368], scale: 0.036, middle: 624, ground: 655 });
export const PITS = { width: 1122 * 0.036, out: 10.5, deep: 11 };

const PILLARS = [[103, 143], [267, 311], [436, 477], [604, 645], [772, 813], [941, 982], [1106, 1144]];
const CLAD = [273, 526, 305, 654]; // white panels with a dark foot
const PLAIN = [269, 554, 309, 580];
const DARK = [140, 383, 300, 398];

function building() {
  const { deep } = PITS;
  const p = PHOTO;
  const inside = -0.9;
  return [
    // Ground floor.
    p.face([103, 520, 1144, 552], 0), p.deck(-1, [143, 1106], 552, [0, inside], PLAIN),
    ...PILLARS.flatMap(([a, b], i) => [p.face([a, 552, b, 655], 0),
      ...(i ? [p.side(-1, a, [552, 655], [0, inside], [a, 552, a + 10, 655])] : []), ...(i < 6 ? [p.side(1, b, [552, 655], [0, inside], [b - 10, 552, b, 655])] : [])]),
    ...PILLARS.slice(1).map(([b], i) => p.face([PILLARS[i][1], 552, b, 655], inside)),
    p.side(-1, 103, [520, 655], [0, -deep], CLAD, 7), p.side(1, 1144, [520, 655], [0, -deep], CLAD, 7),
    // Balcony and window front.
    p.face([63, 494, 1185, 520], 1.7), p.deck(-1, [63, 1185], 520, [1.7, -1.8], [180, 366, 1060, 377]), p.deck(1, [63, 1185], 494, [1.7, -0.3], [200, 660, 1100, 684]),
    p.side(1, 1185, [494, 520], [1.7, -deep], [180, 497, 500, 519], 2), p.deck(-1, [1131, 1185], 520, [-1.8, -deep], PLAIN),
    p.face([87, 363, 1131, 494], -0.3, [125, 380, 1131, 494]),
    p.side(1, 1131, [363, 494], [-0.3, -4.1], [836, 380, 916, 494], 1), p.side(1, 1131, [363, 494], [-4.1, -deep], CLAD, 4),
    // Wall on the left that carries the roof.
    p.face([63, 363, 87, 494], 1.7), p.side(1, 87, [363, 494], [1.7, -0.3], CLAD), p.side(-1, 63, [338, 520], [1.7, -deep], CLAD, 8),
    // Roof.
    p.face([63, 338, 1185, 363], 2), p.deck(-1, [63, 1185], 363, [2, -deep], [180, 366, 1060, 377]), p.deck(1, [63, 1185], 338, [2, -deep], DARK),
    p.side(1, 1185, [338, 363], [2, -deep], [180, 341, 500, 362], 2),
    p.face([115, 327, 1132, 338], -2), p.deck(1, [115, 1132], 327, [-2, -deep + 1], DARK), ...[[-1, 115], [1, 1132]].map(([k, x]) => p.side(k, x, [327, 338], [-2, -deep + 1], DARK)),
    p.back([63, 338, 1185, 655], -deep, [180, 498, 440, 518]),
  ];
}

/** Rail and posts of the balcony, and its glass. */
function balcony() {
  const [left, right, foot, top] = [PHOTO.X(92), PHOTO.X(1178), PHOTO.Y(494), PHOTO.Y(455)];
  const bar = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const span = right - left;
  const posts = Math.round(span / 1.6);
  return {
    steel: [bar(span, 0.05, 0.06, (left + right) / 2, top, 1.55), bar(0.06, 0.05, 1.8, right, top, 0.65),
      ...Array.from({ length: posts + 1 }, (_, i) => bar(0.04, top - foot, 0.05, left + (span * i) / posts, (top + foot) / 2, 1.5))],
    glass: [new THREE.PlaneGeometry(span, top - foot - 0.1).translate((left + right) / 2, (top + foot) / 2, 1.55), new THREE.PlaneGeometry(1.8, top - foot - 0.1).rotateY(Math.PI / 2).translate(right, (top + foot) / 2, 0.65)],
  };
}

export function buildPits(group, track, zone, { side, spots }, lit, field, switches) {
  const photo = getTexture('pits.webp');
  const glow = getTexture('pits-glow.webp');
  if (!photo || !glow) return;
  const places = spots.map((s) => standing(track, s, side, PITS.out, true));
  // Between two buildings a set-back wall closes the ground floor.
  const joint = () => PHOTO.face([1144, 520, 1225, 655], -1.6, [1108, 526, 1142, 654]);
  const joints = (side > 0 ? places.slice(0, -1) : places.slice(1)).map((place) => joint().applyMatrix4(place));
  const everywhere = (shapes) => places.flatMap((place) => shapes.map((g) => g.clone().applyMatrix4(place)));
  const paint = lit({ map: photo, emissiveMap: glow, emissive: '#ffffff', roughness: 0.6 });
  switches.push({ set: (night) => { paint.emissiveIntensity = 0.3 + 0.9 * night; } });
  addBaked(group, [...everywhere(building()), ...joints], paint, field);
  const { steel, glass } = balcony();
  addBaked(group, everywhere(steel), lit({ color: '#a9b0b3', metalness: 0.5, roughness: 0.4 }), field, false);
  const panes = addBaked(group, everywhere(glass), lit({ color: '#9fb9bd', transparent: true, opacity: 0.22, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false }), field, false);
  panes.receiveShadow = false;

  // Pit lane: asphalt up to the garages with a white line on either side.
  addBaked(group, pavement(track, zone, side, PITS.out + 2), paving(lit, '#c4c1ba', '#4b4b49'), field, false);
  const lines = [1.2, 5.6].map((out) => {
    const shapes = [];
    const span = track.deltaS(zone.s0, zone.s1);
    for (let u = 1; u < span - 1; u += 3) shapes.push(new THREE.PlaneGeometry(3.02, 0.14).rotateX(-Math.PI / 2).translate(0, 0.035, 0).applyMatrix4(standing(track, zone.s0 + Math.min(u, span - 2.6) + 1.5, side, out, true)));
    return shapes;
  }).flat();
  addBaked(group, lines, lit({ color: '#d9d8d2', roughness: 0.8 }), field, false);
}
