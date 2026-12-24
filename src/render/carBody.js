// Geometry for each car type, cached: built from a photo sheet, or from the model fitted to the car's size.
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
  shared = { axles: file.axles, body: open('body'), wheel: open('wheel') };
  shared.wheel.tyre.computeBoundingBox();
  shared.radius = shared.wheel.tyre.boundingBox.max.y;
  shared.half = shared.wheel.tyre.boundingBox.max.x;
  shared.bounds = new THREE.Box3();
  for (const key of ['paint', 'trim', 'dark']) shared.bounds.union(new THREE.Box3().setFromBufferAttribute(shared.body[key].attributes.position));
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
      list.push(box(0.04, 0.6, radius * 2, s * (width / 2 - 0.48), 0.42, axle));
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
  for (const s of [-1, 1]) {
    (mirror.dark ? stalks : painted).push(mirrorShell().scale(...mirror.size).rotateY(s * -0.18).translate(s * half * mirror.x, mirror.y, mirror.z));
    stalks.push(box(0.12, 0.03, 0.07, s * half * (mirror.x - 0.1), mirror.y - 0.055, mirror.z));
  }
  const pipes = f.exhaust.x.map((x) => pipe(half * x, f.exhaust.y, f.tailZ + f.exhaust.inset, f.exhaust.radius));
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
    photo: id, body: { paint: photoBody(id, spec.width) }, painted: painted.length ? merge(painted) : null, pipes: merge(pipes.map((p) => p.tube)),
    fittings: merge([...stalks, ...pipes.map((p) => p.hole), ...wells(spec.width, f)]),
    wheel: wheels(f.wheelR, width), radius: f.wheelR, axleZ: [f.axleZ[1], f.axleZ[0]],
    wheelX: [half - width / 2 - 0.012, half - width / 2 - 0.02],
    headlamps: f.lamps.head.map((p) => new THREE.Vector3(...p)), taillamps: f.lamps.tail.map((p) => new THREE.Vector3(...p)),
    exhausts: f.exhaust.x.map((x) => new THREE.Vector3(half * x, f.exhaust.y, f.tailZ + f.exhaust.inset - 0.1)),
  };
}

function buildFromModel(spec) {
  const m = model();
  const { bounds, axles, radius } = m;
  const ground = axles.rear[1] - radius;
  const scale = [
    (spec.width / 2 - 0.01) / (axles.rear[0] + m.half),
    0.93,
    spec.length / (bounds.max.z - bounds.min.z),
  ];
  const midZ = (bounds.max.z + bounds.min.z) / 2;
  const matrix = new THREE.Matrix4().makeScale(...scale).multiply(new THREE.Matrix4().makeTranslation(0, -ground, -midZ));
  const body = Object.fromEntries(Object.entries(m.body).map(([k, g]) => [k, g.clone().applyMatrix4(matrix)]));
  const at = body.paint.attributes.position;
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) uv.set([at.getX(i) / spec.width + 0.5, at.getZ(i) / spec.length + 0.5], i * 2);
  body.paint.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  const lamps = [body.tail];
  delete body.tail;
  const shell = [body.paint, body.trim, body.dark].map((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  const ray = new THREE.Raycaster();
  const from = new THREE.Vector3();
  const ahead = new THREE.Vector3(0, 0, 1);
  const surface = (x, y) => {
    ray.set(from.set(x, y, -5), ahead);
    return ray.intersectObjects(shell)[0]?.point.z ?? null;
  };
  /** A light blade projected onto the tail, so it follows the curve of the body. */
  const blade = (x0, x1, y, h, steps) => {
    const position = [];
    let last = null;
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const low = surface(x, y);
      const high = surface(x, y + h);
      const now = low === null || high === null ? null : [x, low - 0.008, high - 0.008];
      if (now && last) position.push(last[0], y, last[1], last[0], y + h, last[2], now[0], y, now[1], now[0], y, now[1], last[0], y + h, last[2], now[0], y + h, now[2]);
      last = now;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.computeVertexNormals();
    return g;
  };
  const half = spec.width / 2;
  const y = (bounds.max.y - ground) * scale[1] * 0.62;
  lamps.push(blade(-half * 0.86, half * 0.86, y, 0.022, 44));
  for (const s of [-1, 1]) for (const k of [1, 2]) lamps.push(blade(s * half * 0.46, s * half * 0.84, y - 0.042 * k, 0.016, 14));

  const ex = 0.13;
  const ey = 0.36;
  const tailZ = surface(ex, ey) ?? -spec.length / 2;
  const pipes = [-ex, ex].map((x) => pipe(x, ey, tailZ, 0.06));
  const fittings = pipes.map((p) => p.hole);
  shell.forEach((mesh) => mesh.material.dispose());
  return {
    body, tail: merge(lamps), pipes: merge(pipes.map((p) => p.tube)), fittings: merge(fittings),
    wheel: wheels(radius * scale[1], m.half * 2 * scale[0]), radius: radius * scale[1],
    wheelX: [axles.rear[0] * scale[0], axles.front[0] * scale[0]],
    axleZ: [(axles.rear[2] - midZ) * scale[2], (axles.front[2] - midZ) * scale[2]],
    headlamps: [-1, 1].map((s) => new THREE.Vector3(s * half * 0.7, y * 0.84, spec.length / 2 - 0.35)),
    taillamps: [-1, 1].map((s) => new THREE.Vector3(s * half * 0.62, y, (surface(half * 0.62, y) ?? tailZ) - 0.03)),
    exhausts: [-ex, ex].map((x) => new THREE.Vector3(x, ey, tailZ - 0.06)),
  };
}

export function carParts(spec) {
  if (!cache.has(spec.id)) {
    const { shape } = spec.body;
    cache.set(spec.id, SHEETS[shape] ? buildFromPhotos(spec, shape) : model() ? buildFromModel(spec) : buildFromPhotos(spec, 'gt'));
  }
  return cache.get(spec.id);
}
