// The old fishing village: five photographed houses, straightened into strips and folded over simple
// buildings, repeated in changing order along the road. Windows glow at night.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';
import { packedModel } from './models.js';

// First row and height of the strips, as in tools/assets/cut-houses.py. Each house is one column.
const SHEET = { width: 1600, height: 552, column: 320, gutter: 8 };
const STRIP = { roof: [8, 88], upper: [112, 160], eaves: [288, 56], ground: [360, 184] };
const BOARDS = { x: [13, 76], y: [257, 228] }; // weathered planks of the first house, below its sunny patch; upright, so they can be drawn out over a whole side wall
const HALF = 2.5;
const DEEP = 5.8;

function houseGeometry(kind) {
  const position = [];
  const uv = [];
  const quad = (corners, [u0, u1], [v0, v1]) => {
    const [a, b, c, d] = corners;
    position.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };
  const u = [(kind * SHEET.column + SHEET.gutter) / SHEET.width, ((kind + 1) * SHEET.column - SHEET.gutter) / SHEET.width];
  const rows = ([from, tall]) => [1 - (from + tall) / SHEET.height, 1 - from / SHEET.height];
  const front = (strip, half, [y0, z0], [y1, z1]) => quad([[-half, y0, z0], [half, y0, z0], [half, y1, z1], [-half, y1, z1]], u, rows(strip));
  front(STRIP.ground, HALF, [0, 0], [2.95, 0]);
  front(STRIP.eaves, HALF + 0.14, [2.72, 1], [3.5, 0]);
  front(STRIP.upper, HALF, [3.4, -0.05], [5.95, -0.05]);
  front(STRIP.roof, HALF + 0.2, [5.72, 0.8], [7.35, -DEEP / 2]);
  quad([[HALF + 0.2, 5.72, -DEEP - 0.8], [-HALF - 0.2, 5.72, -DEEP - 0.8], [-HALF - 0.2, 7.35, -DEEP / 2], [HALF + 0.2, 7.35, -DEEP / 2]], u, rows(STRIP.roof));
  const wall = [BOARDS.x.map((x) => x / SHEET.width), BOARDS.y.map((y) => 1 - y / SHEET.height)];
  for (const side of [-1, 1]) {
    for (let tile = 0; tile < 9; tile++) {
      const y0 = (tile % 3) * 1.984;
      const y1 = y0 + 1.984;
      const z = -Math.floor(tile / 3) * (DEEP / 3);
      const near = [side * HALF, z];
      const far = [side * HALF, z - DEEP / 3];
      const [a, b] = side > 0 ? [near, far] : [far, near];
      quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], Math.floor(tile / 3) % 2 ? [wall[0][1], wall[0][0]] : wall[0], [tile % 3, (tile % 3) + 1].map((row) => wall[1][0] + ((wall[1][1] - wall[1][0]) * row) / 3));
    }
    const gable = side > 0 ? [[HALF, 5.95, 0], [HALF, 5.95, -DEEP]] : [[-HALF, 5.95, -DEEP], [-HALF, 5.95, 0]];
    quad([...gable, [side * HALF, 7.3, -DEEP / 2], [side * HALF, 7.3, -DEEP / 2]], ...wall);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function buildVillage(group, track, zone, side, lit, field, concrete, switches) {
  const map = getTexture('houses.webp');
  const glow = getTexture('houses-glow.webp');
  if (!map || !glow) return;
  const rng = createRng(1868);
  const houses = [[], [], [], [], []];
  const yards = [];
  const trucks = [];
  const span = track.deltaS(zone.s0, zone.s1);
  let last = -1;
  let count = 0;
  for (let along = 4; along < span - 3; along += 5.25) {
    const s = zone.s0 + along;
    if (Math.abs(track.sample(s).curvature) > 1 / 75 || track.inZone(s, 'vending')) continue;
    const p = track.toWorld(s, 0);
    const spot = (out) => { const w = track.toWorld(s, side * (p.rail + out)); return { x: w.x, y: p.y - 0.12, z: w.z, yaw: p.heading - side * Math.PI / 2 }; };
    yards.push(spot(2.7));
    count++;
    if (count % 8 === 5) { trucks.push({ ...spot(3.9), yaw: spot(0).yaw + 0.05 }); continue; }
    let kind = Math.floor(rng() * 5);
    if (kind === last) kind = (kind + 2) % 5;
    last = kind;
    houses[kind].push(spot(4.6 + rng() * 0.5));
  }
  const place = (geometry, material, items, shadow = true) => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const light = new Float32Array(items.length * 3);
    const object = new THREE.Object3D();
    items.forEach((item, i) => {
      object.position.set(item.x, item.y, item.z);
      object.rotation.set(0, item.yaw, 0);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      const front = [Math.sin(item.yaw), Math.cos(item.yaw)];
      field.bake(item.x + front[0], item.y + 1.8, item.z + front[1], front[0], 0.3, front[1], light, i * 3);
    });
    geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  const material = lit({ map, bumpMap: map, bumpScale: 1.2, emissiveMap: glow, emissive: '#ffffff', roughness: 0.85 });
  switches.push({ set: (night) => { material.emissiveIntensity = 0.1 + 1.9 * night; } });
  houses.forEach((items, kind) => place(houseGeometry(kind), material, items));
  place(new THREE.BoxGeometry(5.5, 0.3, 4.6).translate(0, -0.13, 0), concrete, yards, false);
  const truck = packedModel('keitruck');
  const paint = getTexture('keitruck.webp');
  if (truck && paint) place(truck, lit({ map: paint, roughness: 0.6 }), trucks.map((t) => ({ ...t, y: t.y + 0.03 })));
}
