// Geometry for each car type, cached: built from a photo sheet, with the wheels of a CC BY model.
// Returns { body, wheel, wheelX, axleZ, radius, exhausts } plus optional bolt-on parts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getModel } from './assets.js';
import { SHEETS } from './carSheets.js';
import { photoBody, sheetFrame } from './photoCar.js';

const cache = new Map();
const plain = (g) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  return flat;
};
const merge = (list) => mergeGeometries(list.map(plain));
const box = (w, h, d, x, y, z, rx = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z);

/** Unpacks one quantised mesh from the model file. */
function unpack({ p, n, i }, unit) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v * unit), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, (v) => v / 120), 3));
  g.setIndex(i);
  return g;
}

let shared = null;
function model() {
  const file = getModel('car-hyper.json');
  if (!file || shared) return shared;
  const open = (part) => Object.fromEntries(Object.entries(file[part]).map(([k, mesh]) => [k, unpack(mesh, file.unit)]));
  shared = { wheel: open('wheel') };
  shared.wheel.tyre.computeBoundingBox();
  shared.radius = shared.wheel.tyre.boundingBox.max.y;
  shared.half = shared.wheel.tyre.boundingBox.max.x;
  return shared;
}

/** The model's wheel resized, or a plain one when the model file is missing. */
function wheels(radius, width) {
  const m = model();
  if (m) {
    const k = radius / m.radius;
    return Object.fromEntries(Object.entries(m.wheel).map(([key, g]) => [key, g.clone().scale(width / 2 / m.half, k, k)]));
  }
  const tyre = new THREE.CylinderGeometry(radius, radius, width, 32).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width * 1.02, 10).rotateZ(Math.PI / 2);
  return { tyre, rim };
}

/** Door mirror: a rounded box, blunt in front and cut flat behind. */
function mirrorShell() {
  const g = new THREE.SphereGeometry(0.5, 28, 20);
  const p = g.attributes.position;
  const square = (v) => Math.sign(v) * 0.5 * Math.abs(v * 2) ** 0.62;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, square(p.getX(i)), square(p.getY(i)), p.getZ(i) < 0 ? p.getZ(i) * 0.3 : p.getZ(i));
  g.computeVertexNormals();
  return g;
}

function pipe(x, y, z, radius) {
  return {
    tube: new THREE.CylinderGeometry(radius, radius * 0.94, 0.22, 24, 1, true).rotateX(Math.PI / 2).translate(x, y, z + 0.06),
    hole: new THREE.CircleGeometry(radius * 0.9, 24).rotateY(Math.PI).translate(x, y, z + 0.03),
  };
}

/** Dark liners, so nobody sees through the body above the wheels. */
function wells(width, f) {
  const list = [];
  const radius = f.archR + 0.01;
  for (const axle of f.axleZ) {
    for (const s of [-1, 1]) {
      list.push(new THREE.CylinderGeometry(radius, radius, 0.4, 20, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(s * (width / 2 - 0.3), f.wheelR, axle));
      list.push(box(0.04, 0.44, radius * 2, s * (width / 2 - 0.48), 0.5, axle));
    }
  }
  return list;
}

function buildFromPhotos(spec, id) {
  const f = sheetFrame(id);
  const half = spec.width / 2;
  const width = spec.width * 0.118;
  const { mirror } = f;
  const painted = [];
  const stalks = [];
  if (mirror) for (const s of [-1, 1]) { // the hypercar has cameras instead
    (mirror.dark ? stalks : painted).push(mirrorShell().scale(...mirror.size).rotateY(s * -0.18).translate(s * half * mirror.x, mirror.y, mirror.z));
    stalks.push(box(0.12, 0.03, 0.07, s * half * (mirror.x - 0.1), mirror.y - 0.055, mirror.z));
  }
  const exhaust = f.exhaust ?? { x: [] }; // electric cars have none
  const pipes = exhaust.painted ? [] : exhaust.x.map((x) => pipe(half * x, exhaust.y, f.tailZ + exhaust.inset, exhaust.radius));
  // Lamps in little housings, drawn down below the bonnet by day.
  const popups = f.popups && [-1, 1].map((s) => {
    const { at: [x, z], bonnet, size: [w, h, d] } = f.popups;
    const place = (g) => g.translate(s * x, bonnet, z);
    return {
      shell: place(box(w, h, d, 0, h / 2 - 0.04, 0)), frame: place(box(w - 0.02, h - 0.03, 0.012, 0, h / 2 - 0.035, d / 2)),
      lens: place(box(w - 0.08, h - 0.075, 0.012, 0, h / 2 - 0.03, d / 2 + 0.008)), drop: h,
    };
  });
  return {
    popups,
    photo: id, body: { paint: photoBody(id, spec.width) }, painted: painted.length ? merge(painted) : null, pipes: pipes.length ? merge(pipes.map((p) => p.tube)) : null,
    fittings: merge([...stalks, ...pipes.map((p) => p.hole), ...wells(spec.width, f)]),
    wheel: wheels(f.wheelR, width), radius: f.wheelR, axleZ: [f.axleZ[1], f.axleZ[0]],
    wheelX: [half - width / 2 - 0.012, half - width / 2 - 0.02],
    headlamps: f.lamps.head.map((p) => new THREE.Vector3(...p)), taillamps: f.lamps.tail.map((p) => new THREE.Vector3(...p)),
    exhausts: exhaust.x.map((x) => new THREE.Vector3(half * x, exhaust.y, f.tailZ + exhaust.inset - 0.1)),
  };
}

export function carParts(spec) {
  if (!cache.has(spec.id)) {
    const { shape } = spec.body;
    cache.set(spec.id, buildFromPhotos(spec, SHEETS[shape] ? shape : 'gt'));
  }
  return cache.get(spec.id);
}
