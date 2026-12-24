// The covered grandstand of the race circuits. The photograph shows it in depth, so cut-circuit.py pulls roof
// and rows straight first; here every row stands on its own step and moves against the next one while driving past.

import * as THREE from 'three';
import { getTexture } from './assets.js';
import { addBaked, flat, pavement, paving, standing, tiledBox } from './photoKit.js';

// Rows of assets/grandstand.webp, as printed by tools/assets/cut-circuit.py: [first row, height].
const HEIGHT = 528;
const PART = { roof: [0, 160], edge: [160, 16], heads: [176, 40], steps: [216, 264], wall: [480, 48] };
const STEPS = 11;
const RISE = 0.62;
const TREAD = 0.85;
const BASE = 1.1;
export const STAND = { width: 41, out: 5.2, deep: 10.8 };
const HALF = STAND.width / 2;
const BAYS = 10;
const top = BASE + RISE * STEPS;
const back = -TREAD * STEPS;
const ROOF = { front: [12.3, 2.2], back: [10.2, back - 1.4], thick: 0.28 };
const underRoof = (z) => ROOF.back[0] + ((ROOF.front[0] - ROOF.back[0]) * (z - ROOF.back[1])) / (ROOF.front[1] - ROOF.back[1]);

/** A strip across the whole stand between two edges [y, z], with rows [from, to] of the picture; `flip` turns it over. */
function strip([y0, z0], [y1, z1], [from, to], flip = false) {
  const position = [];
  const uv = [];
  for (let i = 0; i < BAYS; i++) {
    const [a, b] = [i / BAYS, (i + 1) / BAYS];
    const corners = [[a, 0], [b, 0], [b, 1], [a, 1]];
    for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      const [u, v] = corners[k];
      position.push((u * 2 - 1) * HALF, v ? y1 : y0, v ? z1 : z0);
      uv.push(u, 1 - (v ? from : to) / HEIGHT);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function painted() {
  const rows = ([from, tall]) => [from + 0.5, from + tall - 0.5];
  const step = PART.steps[1] / STEPS;
  const list = [
    strip([0, 1.1], [BASE + 0.12, 1.1], rows(PART.wall)),
    strip([ROOF.front[0] - 0.06, ROOF.front[1] + 0.03], [ROOF.front[0] + ROOF.thick, ROOF.front[1] + 0.03], rows(PART.edge)),
    strip([top, back], [top + 1.05, back], rows(PART.heads)),
  ];
  for (let i = 0; i < STEPS; i++) {
    const y = BASE + RISE * i;
    const row = PART.steps[0] + step * (STEPS - i);
    list.push(strip([y, -TREAD * i], [y + RISE, -TREAD * i], [row - step, row]));
  }
  return list;
}

const ceiling = () => strip(ROOF.front, ROOF.back, [PART.roof[1] - 0.5, 0.5], true);
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Columns, the upper side of the roof, and the hand rails at both ends. */
function steel() {
  const list = [];
  for (let i = 0; i < 8; i++) {
    const x = (i / 7 - 0.5) * (STAND.width - 1);
    for (const [z, foot] of [[-TREAD * 4 + 0.12, BASE + RISE * 4], [back - 0.35, 0]]) list.push(box(0.2, underRoof(z) - foot, 0.2, x, (underRoof(z) + foot) / 2, z));
  }
  const pitch = Math.atan2(ROOF.front[0] - ROOF.back[0], ROOF.front[1] - ROOF.back[1]);
  const long = Math.hypot(ROOF.front[0] - ROOF.back[0], ROOF.front[1] - ROOF.back[1]);
  list.push(new THREE.BoxGeometry(STAND.width, ROOF.thick, long).rotateX(-pitch).translate(0, (ROOF.front[0] + ROOF.back[0] + ROOF.thick) / 2 + 0.02, (ROOF.front[1] + ROOF.back[1]) / 2));
  const climb = Math.atan2(RISE, TREAD);
  const rail = Math.hypot(RISE, TREAD) * STEPS;
  for (const x of [-HALF - 0.04, HALF + 0.04]) {
    for (const h of [0.55, 1.1]) list.push(new THREE.BoxGeometry(0.05, 0.05, rail).rotateX(climb).translate(x, (BASE + top) / 2 + h + RISE / 2, back / 2));
    for (let i = 0; i <= STEPS; i += 1) list.push(box(0.05, 1.1, 0.05, x, BASE + RISE * (i + 0.5) + 0.55, -TREAD * i));
  }
  list.push(box(STAND.width, 0.05, 0.05, 0, top + 1.15, back - 0.1));
  return list;
}

/** Concrete the picture does not show: treads, ends and the wall behind. */
function concreteParts() {
  const list = [tiledBox(STAND.width, 0.06, 1.1, 0, BASE - 0.02, 0.55), tiledBox(STAND.width, top + 0.4, 0.15, 0, top / 2, back - 0.12)];
  for (let i = 0; i < STEPS; i++) {
    const tall = BASE + RISE * (i + 1);
    list.push(tiledBox(STAND.width - 0.02, 0.04, TREAD, 0, tall - 0.02, -TREAD * (i + 0.5)));
    for (const x of [-HALF + 0.05, HALF - 0.05]) list.push(tiledBox(0.12, tall + 0.6, TREAD, x, (tall - 0.6) / 2, -TREAD * (i + 0.5)));
  }
  for (const x of [-HALF + 0.05, HALF - 0.05]) list.push(tiledBox(0.12, BASE + 0.6, 1.1, x, (BASE - 0.6) / 2, 0.55));
  return list;
}

export function buildGrandstand(group, track, zone, { side, spots }, lit, field, switches) {
  const photo = getTexture('grandstand.webp');
  if (!photo) return;
  const places = spots.map((s) => standing(track, s, side, STAND.out, true));
  const everywhere = (shapes) => places.map((place) => flat(shapes.map((g) => g.clone())).applyMatrix4(place));
  addBaked(group, everywhere(painted()), lit({ map: photo, alphaTest: 0.5, roughness: 0.9 }), field);
  // By day the light from the ground reaches the underside of the roof; the sky light of the scene does not.
  const shade = lit({ map: photo, emissiveMap: photo, emissive: '#ffffff', roughness: 0.9 });
  switches.push({ set: (night) => { shade.emissiveIntensity = 0.45 * (1 - night); } });
  addBaked(group, everywhere([ceiling()]), shade, field, false);
  addBaked(group, everywhere(steel()), lit({ color: '#8b9294', metalness: 0.35, roughness: 0.5 }), field);
  // No bump picture here: on thin steps seen from far away it gives broken pixels.
  const cast = getTexture('concrete.webp');
  addBaked(group, everywhere(concreteParts()), lit({ map: cast, color: cast ? '#a9a69d' : '#6b6a64', roughness: 0.92 }), field);
  addBaked(group, pavement(track, zone, side, STAND.out + 1), paving(lit, '#ded8cc', '#6d6a64'), field, false);
  // Floodlight strips under the front edge of the roof.
  const tube = new THREE.MeshBasicMaterial({ color: '#fff3dc' });
  switches.push({ material: tube, night: 4, day: 0.6 });
  const tubes = [-15, -5, 5, 15].map((x) => box(2.4, 0.08, 0.2, x, underRoof(1.4) - 0.1, 1.4));
  group.add(new THREE.Mesh(flat(everywhere(tubes)), tube));
}
