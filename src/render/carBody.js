// Geometry for each car type, cached: built from a photo sheet, with the wheels of a CC BY model.
// Returns { body, wheel, wheelX, axleZ, radius, exhausts } plus optional bolt-on parts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getModel } from './assets.js';
import { SHEETS } from './carSheets.js';
import { drawnRim } from './rims.js';
import { photoBody, sheetFrame, sideUv, table } from './photoCar.js';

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

/** Parts that guide the air, in dark carbon: a splitter that follows the nose, blades along the sills, fins under the
 *  tail and a wing on two struts. Everything is placed from the car's own outlines. */
function aeroParts(f, half, wing) {
  const wide = (x) => (table(f.wide, x) / f.half) * half;
  const low = (x) => f.y(table(f.low, x));
  const list = [];
  const start = f.nose + 0.03 * f.px;
  const plan = [];
  for (let i = 0; i <= 14; i++) {
    const x = start + 0.42 * f.px * (i / 14) ** 1.6;
    plan.push([wide(x) + 0.02, f.z(x) + 0.05 * (1 - i / 14)]);
  }
  const outline = new THREE.Shape([...plan.map(([x, z]) => new THREE.Vector2(x, z)), ...plan.reverse().map(([x, z]) => new THREE.Vector2(-x, z))]);
  list.push(new THREE.ExtrudeGeometry(outline, { depth: 0.018, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, low(start + 0.3 * f.px) + 0.012, 0));
  const [front, rear] = f.axleZ;
  const from = front - f.archR - 0.03;
  const to = rear + f.archR + 0.03;
  const sill = low((f.axles[0] + f.axles[1]) / 2);
  for (const s of [-1, 1]) {
    list.push(box(0.09, 0.016, from - to, s * (half * 0.965), sill + 0.012, (from + to) / 2));
    list.push(box(0.012, 0.075, 0.34, s * (half * 0.965 + 0.045), sill + 0.045, to + 0.2)); // small upright fin before the rear wheel
    for (const at of [0.2, 0.42]) list.push(box(0.014, 0.08, 0.3, s * half * at, low(f.tail - 0.3 * f.px) + 0.05, f.tailZ + 0.2));
  }
  const [share, height, inset, chord] = wing;
  const deck = f.y(table(f.top, f.tail - inset * f.px));
  const z = f.tailZ + inset;
  // A thin wing profile, its rear edge higher.
  const profile = new THREE.Shape([[0, 0], [0.12, 0.028], [0.4, 0.034], [1, 0.012], [1, 0.004], [0.4, 0.004]].map(([u, v]) => new THREE.Vector2(u * chord, v)));
  const span = half * 2 * share;
  list.push(new THREE.ExtrudeGeometry(profile, { depth: span, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-span / 2, 0, chord / 2).rotateX(0.13).translate(0, deck + height, z));
  for (const s of [-1, 1]) {
    list.push(box(0.014, height + 0.05, Math.min(chord * 0.5, 0.11), s * span * 0.3, deck + height / 2 - 0.02, z));
    list.push(box(0.012, 0.075, chord * 1.02, s * span * 0.5, deck + height + 0.006, z));
  }
  return { list, light: box(span * 0.56, 0.014, 0.012, 0, deck + height - 0.008, z - chord / 2 - 0.004) };
}

/** The photographed wheel, laid on the outer side of the tyre and slightly hollow. The picture is the front wheel of the side view. */
function wheelFace(f, width) {
  const rings = [0, 0.2, 0.45, 0.66, 0.74, 0.97];
  const hollow = [0.014, 0.018, 0.022, 0.012, 0.004, 0.002];
  const g = new THREE.RingGeometry(0.001, 1, 48, rings.length - 1);
  const { position, uv } = g.attributes;
  const steps = 49;
  for (let i = 0; i < position.count; i++) {
    const ring = Math.floor(i / steps);
    const a = ((i % steps) / 48) * Math.PI * 2;
    const r = rings[ring] * f.wheelR;
    const [y, z] = [Math.sin(a) * r, -Math.cos(a) * r];
    position.setXYZ(i, width / 2 + 0.006 - hollow[ring], y, z);
    uv.setXY(i, ...sideUv(f, f.axles[0] - z * f.px, f.ground - f.wheel - y * f.px));
  }
  g.computeVertexNormals();
  return g;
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
  const aero = f.aero && aeroParts(f, half, f.aero.wing);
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
    aero: aero ? merge(aero.list) : null, tail: aero?.light ?? null,
    wheel: { tyre: wheels(f.wheelR, width).tyre, face: wheelFace(f, width) }, radius: f.wheelR, axleZ: [f.axleZ[1], f.axleZ[0]],
    wheelX: [half - width / 2 - 0.012, half - width / 2 - 0.02],
    headlamps: f.lamps.head.map((p) => new THREE.Vector3(...p)), taillamps: f.lamps.tail.map((p) => new THREE.Vector3(...p)),
    exhausts: exhaust.x.map((x) => new THREE.Vector3(half * x, exhaust.y, f.tailZ + exhaust.inset - 0.1)),
  };
}

/** What a car is made of further away: a coarse shell and all four wheels in one piece each for rubber and rims. */
function distant({ body, wheel, wheelX, axleZ, radius }) {
  const shell = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(body.paint.attributes)) shell.setAttribute(name, attribute);
  shell.setIndex(body.paint.userData.coarse);
  const four = (g) => mergeGeometries([[1, 1], [1, -1], [0, 1], [0, -1]].map(([front, side]) => {
    const one = g.index ? g.toNonIndexed() : g.clone();
    return (side > 0 ? one : one.rotateY(Math.PI)).translate(side * wheelX[front], radius, axleZ[front]);
  }));
  return { shell, tyres: four(wheel.tyre), faces: wheel.face ? four(wheel.face) : null };
}

const WINGS = { sport: [0.84, 0.05, 0.13, 0.17], race: [0.92, 0.24, 0.2, 0.3] };
const tuned = new Map();
const once = (key, build) => { if (!tuned.has(key)) tuned.set(key, build()); return tuned.get(key); };

/** Rims and aero parts from the tuning page, in place of the car's own. */
export function tunedParts(spec, { rim, aero }) {
  const parts = { ...carParts(spec) };
  const id = parts.photo;
  if (aero !== 'stock') Object.assign(parts, once(`${id}/${aero}`, () => {
    const f = sheetFrame(id);
    const wing = [...WINGS[aero]];
    if (f.roofWing) { wing[2] += f.roofWing; wing[1] = aero === 'race' ? 0.13 : 0.035; } // hatchbacks carry it at the end of the roof
    const { list, light } = aeroParts(f, spec.width / 2, wing);
    return { aero: merge(list), tail: light };
  }));
  if (rim !== 'stock' && model()) parts.wheel = once(`${id}/${rim}`, () => {
    const width = spec.width * 0.118;
    const own = wheels(parts.radius, width);
    return rim === 'split' ? own : { ...own, ...drawnRim(rim, parts.radius, width / 2) };
  });
  return parts;
}

export function carParts(spec) {
  if (!cache.has(spec.id)) {
    const { shape } = spec.body;
    const parts = buildFromPhotos(spec, SHEETS[shape] ? shape : 'gt');
    parts.distant = distant(parts);
    cache.set(spec.id, parts);
  }
  return cache.get(spec.id);
}
