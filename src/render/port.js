// A container port out in the bay: a quay with two gantry cranes and stacks of containers, and a ship
// alongside. It is seen from the coast road only, so cranes and the ship's bridge are flat pictures.

import * as THREE from 'three';
import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';

const QUAY = { width: 40, length: 170, top: 3.2 };
const CRANE_TALL = 50;
const PAINT = ['#b4523a', '#3f6f96', '#4d7a55', '#c58a3c', '#a9aaa6', '#7a3f3a', '#5a6b78'];
export const CRANES = [-42, 34]; // along the quay

/** A container with its photo: long sides, roof, doors at one end. */
function containerGeometry() {
  const g = new THREE.BoxGeometry(2.44, 2.6, 12.2);
  const uv = g.attributes.uv;
  const area = { side: [0, 0, 512, 184], roof: [0, 184, 512, 328], doors: [0, 328, 184, 512], end: [184, 328, 368, 512] };
  // Faces of a box come in the order +x -x +y -y +z -z.
  ['side', 'side', 'roof', 'roof', 'doors', 'end'].forEach((name, face) => {
    const [x0, y0, x1, y1] = area[name];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      let u = uv.getX(i);
      let v = uv.getY(i);
      if (name === 'roof') [u, v] = [v, u];
      uv.setXY(i, (x0 + (x1 - x0) * u) / 512, 1 - (y1 - (y1 - y0) * v) / 512);
    }
  });
  return g;
}

/** Sides of a ship, bow towards +Z, with the hull photo every 11 metres. */
function shipGeometry(length, half, deck) {
  const stations = [[-0.5, 0.86], [-0.44, 1], [0.3, 1], [0.4, 0.78], [0.47, 0.36], [0.5, 0.02]];
  const position = [];
  const uv = [];
  const quad = (a, b, c, d, w) => {
    position.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const p of [a, b, c, a, c, d]) uv.push((w ? p[0] : p[2]) / 11, w === 2 ? p[2] / 11 : p[1] / 11);
  };
  for (let i = 0; i < stations.length - 1; i++) {
    const [z0, w0] = stations[i];
    const [z1, w1] = stations[i + 1];
    const lift = (z) => deck + Math.max(0, z - 0.3) * 18;
    const at = (side, z, w, y) => [side * half * w * (y < 0 ? 0.9 : 1), y, z * length - (y < 0 && z > 0.35 ? 5 : 0)];
    quad(at(1, z0, w0, -2), at(1, z1, w1, -2), at(1, z1, w1, lift(z1)), at(1, z0, w0, lift(z0)), 0);
    quad(at(-1, z1, w1, -2), at(-1, z0, w0, -2), at(-1, z0, w0, lift(z0)), at(-1, z1, w1, lift(z1)), 0);
    quad(at(1, z0, w0, lift(z0) - 1), at(1, z1, w1, lift(z1) - 1), at(-1, z1, w1, lift(z1) - 1), at(-1, z0, w0, lift(z0) - 1), 2);
  }
  quad([-half * 0.86, -2, -length / 2], [half * 0.86, -2, -length / 2], [half * 0.86, deck, -length / 2], [-half * 0.86, deck, -length / 2], 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function buildPort(group, [px, pz], lit, field, concrete, switches) {
  const pictures = ['crane', 'container', 'shipbridge', 'hull'].map((name) => getTexture(`${name}.webp`));
  if (pictures.some((p) => !p)) return;
  const [craneMap, containerMap, bridgeMap, hullMap] = pictures;
  const rng = createRng(2611);
  const add = (geometry, material, x, y, z, turn = 0) => {
    geometry.rotateY(turn).translate(px + x, y, pz + z);
    field.bakeGeometry(geometry);
    // Big faces have few corners; one beside a floodlight must not turn the whole face white.
    const { array } = geometry.attributes.aLight;
    for (let i = 0; i < array.length; i++) array[i] = Math.min(array[i], 1);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
  };
  add(new THREE.BoxGeometry(QUAY.width, 12, QUAY.length, 8, 1, 34), concrete, 0, QUAY.top - 6, 0);
  add(new THREE.BoxGeometry(130, 9, 9, 13, 1, 1), concrete, -80, QUAY.top - 4.8, 66); // causeway to the shore

  // Front and back legs of each crane are separate cards, which gives it depth from every side.
  const width = (CRANE_TALL * craneMap.image.width) / craneMap.image.height;
  const steel = lit({ map: craneMap, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
  const frame = lit({ color: '#a8502f', roughness: 0.8 });
  const lamps = [];
  for (const z of CRANES) {
    for (const deep of [-5, 5]) add(new THREE.PlaneGeometry(width, CRANE_TALL).translate(-width * 0.13, 0, 0), steel, 8, QUAY.top + CRANE_TALL / 2, z + deep, Math.PI);
    for (const x of [10.4, -8.6]) {
      for (const [w, h, d, y, dz] of [[1.3, 33, 1.3, 16.5, -5], [1.3, 33, 1.3, 16.5, 5], [1.5, 1.8, 11, 13.6, 0], [1.5, 2.2, 11, 32.5, 0]]) add(new THREE.BoxGeometry(w, h, d), frame, x, QUAY.top + y, z + dz);
    }
    lamps.push([8, QUAY.top + CRANE_TALL - 1, z], [38, QUAY.top + 32, z], [-14, QUAY.top + 32, z]);
  }

  const length = 150;
  const shipX = QUAY.width / 2 + 17;
  add(shipGeometry(length, 12.5, 11), lit({ map: hullMap, roughness: 0.6, side: THREE.DoubleSide }), shipX, 0, 6);
  const tall = 27;
  const wide = (tall * bridgeMap.image.width) / bridgeMap.image.height;
  const white = lit({ map: bridgeMap, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 });
  for (const deep of [0, 9]) add(new THREE.PlaneGeometry(wide, tall), white, shipX, 11 + tall / 2, -58 + deep, Math.PI);
  add(new THREE.BoxGeometry(wide * 0.66, 13, 8.6), lit({ color: '#b9b8b1', roughness: 0.8 }), shipX, 17.4, -53.5);

  const boxes = [];
  const stack = (x, y, z, high) => { for (let i = 0; i < high; i++) boxes.push([x, y + 1.3 + i * 2.62, z]); };
  for (let row = 0; row < 11; row++) {
    const z = -74 + row * 14;
    if (CRANES.some((c) => Math.abs(c - z) < 11)) continue;
    for (let k = 0; k < 6; k++) if (rng() > 0.18) stack(-16 + k * 2.7, QUAY.top, z, 1 + Math.floor(rng() * 3.4));
  }
  for (let row = 0; row < 7; row++) for (let k = 0; k < 8; k++) stack(shipX - 9.5 + k * 2.7, 10.2, -36 + row * 13, 2 + Math.floor(rng() * 3));
  const mesh = new THREE.InstancedMesh(containerGeometry(), lit({ map: containerMap, roughness: 0.75 }), boxes.length);
  const matrix = new THREE.Matrix4();
  const light = new Float32Array(boxes.length * 3);
  boxes.forEach(([x, y, z], i) => {
    mesh.setMatrixAt(i, matrix.makeTranslation(px + x, y, pz + z));
    mesh.setColorAt(i, new THREE.Color(PAINT[Math.floor(rng() * PAINT.length)]).multiplyScalar(1.25));
    field.bake(px + x, y, pz + z, 0, 0.6, 0, light, i * 3);
  });
  mesh.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);

  // Small bright lamps: red on the crane tops, white on booms and along the ship's bridge.
  for (let i = 0; i < 7; i++) lamps.push([shipX - 9 + i * 3, 27.5, -62.6]);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), lamps.length);
  lamps.forEach(([x, y, z], i) => {
    bulbs.setMatrixAt(i, matrix.makeTranslation(px + x, y, pz + z));
    bulbs.setColorAt(i, new THREE.Color(i < 6 && i % 3 === 0 ? '#ff3a24' : '#fff0d2'));
  });
  bulbs.computeBoundingSphere();
  switches.push({ set: (night) => bulbs.material.color.setScalar(0.5 + 11 * night) });
  group.add(bulbs);
}
