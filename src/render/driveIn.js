// The rest stop on Kurokami Pass and at Shiomi harbour. Its front is one photograph, straightened into strips and folded over a
// simple building: roof, upper wall, awning, front and step. A second picture lights the windows at night.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTexture } from './assets.js';
import { packedModel } from './models.js';
import { glowTexture, signTexture } from './textures.js';

const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// First row and height of each strip, as printed by tools/assets/cut-facade.py.
const SHEET = 600;
const STRIP = { roof: [8, 128], upper: [152, 48], awning: [216, 64], front: [296, 240], step: [552, 40] };
const WOOD = { x0: 0.872, x1: 0.992, y0: 306, y1: 470 }; // plain boards, used for the side walls

/** A sloped or upright panel between two horizontal edges, facing the road. */
function panel([row, tall], half, [y0, z0], [y1, z1]) {
  const v = (r) => 1 - r / SHEET;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-half, y0, z0, half, y0, z0, half, y1, z1, -half, y0, z0, half, y1, z1, -half, y1, z1], 3));
  const [a, b] = [v(row + tall), v(row)];
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, a, 1, a, 1, b, 0, a, 1, b, 0, b], 2));
  g.computeVertexNormals();
  return g;
}

/** End walls: boards from the photo, repeated in squares, with a gable on top. */
function endWall(side, x, { floor, eave, ridge, front, back, top }) {
  const position = [];
  const uv = [];
  const at = (z, y, u, t) => { position.push(side * x, y, z); uv.push(WOOD.x0 + (WOOD.x1 - WOOD.x0) * u, 1 - (WOOD.y1 + (WOOD.y0 - WOOD.y1) * t) / SHEET); };
  const face = (a, b, c) => { for (const p of side > 0 ? [a, b, c] : [a, c, b]) at(...p); };
  const bays = 4;
  for (let i = 0; i < bays; i++) {
    const za = front + ((back - front) * i) / bays;
    const zb = front + ((back - front) * (i + 1)) / bays;
    face([za, floor, 0, 0], [zb, floor, 1, 0], [zb, eave, 1, 1]);
    face([za, floor, 0, 0], [zb, eave, 1, 1], [za, eave, 0, 1]);
  }
  face([front, eave, 0, 0], [back, eave, 1, 0], [ridge, top, 0.5, 0.6]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function buildDriveIn(group, track, { s, side }, lit, field, switches) {
  const p = track.toWorld(s, 0);
  const at = track.toWorld(s, side * (p.rail + 8.6));
  const root = new THREE.Group();
  root.position.set(at.x, p.y - Math.tan(p.bank) * side * p.rail, at.z);
  // Local +Z faces the road.
  root.rotation.y = p.heading - side * Math.PI / 2;
  const add = (geometry, material, bake = true) => {
    root.updateMatrixWorld(true);
    if (bake) {
      const world = geometry.clone().applyMatrix4(root.matrixWorld);
      world.computeVertexNormals();
      field.bakeGeometry(world);
      geometry.setAttribute('aLight', world.attributes.aLight);
    }
    const mesh = new THREE.Mesh(geometry, material);
    root.add(mesh);
    return mesh;
  };
  const sign = (text, size, options) => {
    const material = new THREE.MeshBasicMaterial({ map: signTexture(text, { bg: '#080b0e', fg: '#ff6a83', border: false, ...options }) });
    material.color.setScalar(2.2);
    switches.push({ material, night: 2.2, day: 0.9 });
    return (x, y, z) => add(new THREE.PlaneGeometry(...size).translate(x, y, z), material, false);
  };
  const neon = new THREE.MeshBasicMaterial({ color: '#46e0cf' });
  neon.color.multiplyScalar(2.4);

  add(boxAt(26, 0.3, 13, 0, -0.16, 0.6).toNonIndexed(), lit({ color: '#2b2c2d', roughness: 0.9 }));
  const photo = getTexture('drivein.webp');
  const glow = getTexture('drivein-glow.webp');
  const signs = {};
  if (photo && glow) {
    const house = lit({ map: photo, bumpMap: photo, bumpScale: 1.5, emissiveMap: glow, emissive: '#ffffff', roughness: 0.75 });
    switches.push({ set: (night) => { house.emissiveIntensity = 0.35 + 2.4 * night; } });
    add(flat([
      panel(STRIP.step, 8.1, [-0.05, 1.55], [0.4, 1.55]), panel(STRIP.front, 7.2, [0.4, 0.6], [3.72, 0.6]),
      panel(STRIP.awning, 8.2, [3.3, 2.3], [3.95, 0.6]), panel(STRIP.upper, 7.2, [3.9, 0.58], [4.55, 0.58]),
      panel(STRIP.roof, 7.9, [4.4, 1.2], [6.1, -2.4]),
      ...[-1, 1].map((k) => endWall(k, 7.2, { floor: 0, eave: 4.5, front: 0.6, back: -5.4, ridge: -2.4, top: 6 })),
    ]), house);
    // Parts the photo cannot show: the deck, the undersides, the back of the roof, and posts.
    add(boxAt(16.2, 0.4, 7, 0, 0.19, -1.96).toNonIndexed(), lit({ color: '#6f6d67', roughness: 0.95 }));
    const slab = (half, [y0, z0], [y1, z1]) => {
      const deep = Math.hypot(y1 - y0, z1 - z0);
      return new THREE.BoxGeometry(half * 2, 0.07, deep).rotateX(-Math.atan2(y1 - y0, z1 - z0)).translate(0, (y0 + y1) / 2 - 0.055, (z0 + z1) / 2);
    };
    add(flat([slab(8.2, [3.3, 2.3], [3.95, 0.6]), slab(7.9, [4.4, 1.2], [6.1, -2.4]), slab(7.9, [6.1, -2.4], [4.4, -6]), boxAt(14.4, 4.4, 0.1, 0, 2.2, -5.4),
      ...[-7.75, 7.75].map((x) => boxAt(0.17, 3.05, 0.17, x, 1.85, 1.95))]), lit({ color: '#3f3a36', roughness: 0.85 }));
    add(flat([boxAt(16.4, 0.05, 0.05, 0, 3.24, 2.34), boxAt(0.05, 0.05, 1.7, -8.2, 3.24, 1.5), boxAt(0.05, 0.05, 1.7, 8.2, 3.24, 1.5)]), neon, false);
    signs.roof = sign(track.def.stop, [8.4, 1.05], { width: 1024, height: 128 })(0, 4.35, 1.75);
    signs.end = sign('DRIVE-IN', [3.2, 0.57], { width: 512, height: 96 })(5.6, 3.72, 2.2);
  } else {
    add(flat([boxAt(17, 3.6, 6, 0, 1.8, -2.4), boxAt(17.8, 0.3, 7.6, 0, 3.7, -1.7), boxAt(0.2, 3.6, 0.2, -8.4, 1.8, 1.7), boxAt(0.2, 3.6, 0.2, 8.4, 1.8, 1.7)]), lit({ color: '#74706a' }));
    const windows = new THREE.MeshBasicMaterial({ color: '#ffe2b0' });
    windows.color.multiplyScalar(0.62);
    add(flat([-6.3, -3.2, 0, 3.2, 6.3].map((x) => new THREE.PlaneGeometry(2.7, 2.2).translate(x, 1.65, 0.63))), windows, false);
    add(flat([boxAt(17.6, 0.06, 0.06, 0, 3.86, 2.12), boxAt(0.06, 0.06, 7.4, -8.85, 3.86, -1.6), boxAt(0.06, 0.06, 7.4, 8.85, 3.86, -1.6)]), neon, false);
    signs.roof = sign(track.def.stop, [10.4, 1.3], { width: 1024, height: 128 })(0, 4.65, 1.6);
    signs.end = sign('DRIVE-IN', [3.7, 0.66], { width: 512, height: 96 })(6.3, 3.17, 0.68);
  }
  // Parked beside the building, noses to the road, each on its own soft shadow.
  const shade = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: glowTexture(), transparent: true, opacity: 0.8, depthWrite: false });
  const park = (name, x, z, turn, color) => {
    const model = packedModel(name);
    const map = getTexture(`${name}.webp`);
    if (!model || !map) return;
    add(model.rotateY(turn).translate(x, 0.01, z).toNonIndexed(), lit({ map, color, roughness: 0.42, metalness: 0.1 })).castShadow = true;
    add(new THREE.PlaneGeometry(3.6, name === 'truck' ? 9.4 : 7).rotateX(-Math.PI / 2).rotateY(turn).translate(x, 0.02, z), shade, false);
  };
  park('sedan', -10.6, 1.4, 0.05, '#c9cdd0');
  if (track.def.scenery === 'coast') park('truck', 11, 0.2, Math.PI - 0.04, '#8f9a92');
  else park('sedan', 11, 0.8, Math.PI + 0.06, '#5d7894');
  group.add(root);
  return signs;
}
