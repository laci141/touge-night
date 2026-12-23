// The old petrol station on Kurokami Pass. One flat photograph is folded over an office, a roof on two pillars
// and two pumps; a second picture lights the windows at night.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTexture } from './assets.js';
import { barrelGeometry } from './models.js';

const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

// The picture was cut from this box of raw/petrol.jpg; all numbers below are pixels of that file.
const SHEET = { x: 290, y: 190, w: 1490, h: 450 };
const SCALE = 0.0093;
const X = (px) => (px - 1010) * SCALE;
const Y = (py) => (632 - py) * SCALE;

/** Gives a shape the part [x0, y0, x1, y1] of the picture. */
function dressed(geometry, [x0, y0, x1, y1]) {
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i) - SHEET.x) / SHEET.w, 1 - (y1 - (y1 - y0) * uv.getY(i) - SHEET.y) / SHEET.h);
  return geometry;
}
/** A box whose front is one part of the picture and whose other faces are another. */
function block(front, rest, z, deep, [x0, y0, x1, y1] = front) {
  const [w, h] = [X(x1) - X(x0), Y(y0) - Y(y1)];
  const at = (g) => g.translate((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, z);
  const sides = [-1, 1].map((k) => at(dressed(new THREE.PlaneGeometry(deep, h).rotateY(k * Math.PI / 2).translate(k * w / 2, 0, -deep / 2), rest)));
  const flats = [-1, 1].map((k) => at(dressed(new THREE.PlaneGeometry(w, deep).rotateX(-k * Math.PI / 2).translate(0, k * h / 2, -deep / 2), rest)));
  return [at(dressed(new THREE.PlaneGeometry(w, h), front)), at(dressed(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, 0, -deep), rest)), ...sides, ...flats];
}

export function buildPetrol(group, track, { s, side }, lit, field, switches) {
  const photo = getTexture('petrol.webp');
  const glow = getTexture('petrol-glow.webp');
  if (!photo || !glow) return;
  const p = track.toWorld(s, 0);
  const at = track.toWorld(s, side * (p.rail + 7.6));
  const root = new THREE.Group();
  root.position.set(at.x, p.y - Math.tan(p.bank) * side * p.rail, at.z);
  root.rotation.y = p.heading - side * Math.PI / 2; // local +Z faces the road
  root.updateMatrixWorld(true);
  const add = (geometry, material, bake = true) => {
    if (bake) {
      const world = geometry.clone().applyMatrix4(root.matrixWorld);
      world.computeVertexNormals();
      field.bakeGeometry(world);
      geometry.setAttribute('aLight', world.attributes.aLight);
      geometry.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = bake;
    root.add(mesh);
    return mesh;
  };
  const plain = [1400, 285, 1480, 302]; // bare wall above the windows
  const board = [700, 203, 1100, 238]; // white boards of the roof edge
  const paint = lit({ map: photo, emissiveMap: glow, emissive: '#ffffff', roughness: 0.75 });
  switches.push({ set: (night) => { paint.emissiveIntensity = 0.15 + 2.2 * night; } });
  add(flat([
    // Office with its own roof, set back behind the pumps.
    ...block([1236, 282, 1712, 620], plain, -0.4, 4.6), ...block([1376, 240, 1768, 276], board, 0.1, 5.6, [1190, 240, 1768, 278]),
    // Roof over the pumps.
    ...block([306, 200, 1448, 240], board, 4.6, 6.4),
    // Pillars and pumps.
    ...[598, 1171].flatMap((x) => block([x - 13, 290, x + 13, 625], [x - 13, 290, x + 13, 625], 2.5, 0.26)),
    ...block([694, 408, 810, 634], [700, 535, 800, 625], 2.6, 0.62), ...block([968, 408, 1082, 634], [972, 560, 1078, 625], 2.6, 0.62),
  ]), paint);
  add(flat([[24, 0.3, 14.5, 1, -0.17, 0.1], [4, 0.16, 1.3, X(752), 0.06, 2.3], [4, 0.16, 1.3, X(1026), 0.06, 2.3], [X(1712) - X(1236) + 0.5, 0.2, 1.1, (X(1236) + X(1712)) / 2, 0.02, -0.1]]
    .map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z))), lit({ color: '#50504d', roughness: 0.95 }));

  // Tyres and barrels by the pillar, and a parked load of them at the office.
  const tyre = (x, y, z) => new THREE.TorusGeometry(0.25, 0.11, 8, 20).rotateX(Math.PI / 2).translate(x, y, z);
  const stacks = [[-6.2, 1.2, 6], [-5.4, 0.8, 4], [-6.9, 0.5, 1], [6.9, 0.4, 3]];
  add(flat(stacks.flatMap(([x, z, n]) => Array.from({ length: n }, (_, i) => tyre(x + (i % 2) * 0.04, 0.09 + i * 0.2, z)))), lit({ color: '#17181a', roughness: 0.9 }));
  const drum = getTexture('barrel.webp');
  if (drum) add(flat([-4.6, -7.7].flatMap((x) => barrelGeometry().map((g) => g.translate(x, 0, 0.3)))), lit({ map: drum, roughness: 0.6 }));

  // Neon tubes under the roof.
  const tube = new THREE.MeshBasicMaterial({ color: '#eaf6ff' });
  switches.push({ material: tube, night: 3, day: 0.7 });
  add(flat([-4, 0, 2.4].flatMap((x) => [new THREE.BoxGeometry(1.5, 0.05, 0.16).translate(x, Y(243) - 0.03, 2.6)])), tube, false);
  group.add(root);
}
