// Turns the CC BY "Car Concept" GLB into a small JSON of quantised, simplified meshes, one per role.
// Usage: npm install --no-save meshoptimizer@0.22.0 && node tools/assets/build-car-model.mjs CarConcept.glb assets/car-hyper.json
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const glb = readFileSync(process.argv[2]);
const jsonLength = glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20, 20 + jsonLength));
const bin = glb.subarray(28 + jsonLength);
const TYPES = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] };

function read(id) {
  const a = doc.accessors[id];
  const view = doc.bufferViews[a.bufferView];
  const [Type, scale] = TYPES[a.componentType];
  const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const size = Type.BYTES_PER_ELEMENT;
  const stride = view.byteStride ?? width * size;
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float64Array(a.count * width);
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < width; k++) out[i * width + k] = data[get](start + i * stride + k * size, true) / (a.normalized ? scale : 1);
  return out;
}

const multiply = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

const SKIP = /Wipers$|Engine|HoodInterior|HoodUnder|Pedal|SteeringHandle|SteeringEmblem|InteriorFloor|InteriorCage|InteriorPillar|SeatsFrame|RearHatch|License|DoorL0[3-6]|DoorR0[3-6]|Gasket|InteriorRear/;
const role = (name, m) => (/^Paint 1/.test(m) ? 'paint' : /^Paint 2/.test(m) ? 'trim' : m === 'Glass' ? 'glass' : m === 'Brakelight' ? 'tail' : m === 'Headlight' ? 'head'
  : /^Interior 3/.test(m) ? 'seats' : /^Interior/.test(name) ? 'interior' : 'dark');
const wheelRole = (m) => (/^Tire/.test(m) ? 'tyre' : m === 'Disc' ? 'disc' : m === 'Brake' ? 'caliper' : m === 'Rim1' ? 'rim' : 'rimDark');
// Share of triangles to keep per role; big smooth panels need them, hidden parts do not.
const KEEP = { paint: 0.5, trim: 0.45, glass: 0.4, tail: 1, head: 1, seats: 0.3, interior: 0.22, dark: 0.4, tyre: 1, disc: 0.5, caliper: 0.12, rim: 0.4, rimDark: 0.3 };
const groups = {};
const axles = {};

function visit(id, parent, wheel) {
  const n = doc.nodes[id];
  const world = multiply(parent, local(n));
  let inWheel = wheel;
  if (/^Wheel(Front|Rear)[LR]$/.test(n.name ?? '')) {
    inWheel = n.name;
    axles[n.name] = world.slice(12, 15);
  }
  if (n.mesh !== undefined && !(inWheel && inWheel !== 'WheelRearL') && !SKIP.test(n.name ?? '')) {
    for (const p of doc.meshes[n.mesh].primitives) {
      const m = doc.materials[p.material].name;
      const key = inWheel ? `wheel:${wheelRole(m)}` : `body:${role(n.name ?? '', m)}`;
      const g = (groups[key] ??= { position: [], normal: [], index: [] });
      const base = g.position.length / 3;
      const P = read(p.attributes.POSITION);
      const N = read(p.attributes.NORMAL);
      const w = world;
      for (let i = 0; i < P.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          g.position.push(w[k] * P[i] + w[4 + k] * P[i + 1] + w[8 + k] * P[i + 2] + w[12 + k] - (inWheel ? axles[inWheel][k] : 0));
          g.normal.push(w[k] * N[i] + w[4 + k] * N[i + 1] + w[8 + k] * N[i + 2]);
        }
      }
      for (const v of read(p.indices)) g.index.push(base + v);
    }
  }
  for (const c of n.children ?? []) visit(c, world, inWheel);
}
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
for (const root of doc.scenes[doc.scene ?? 0].nodes) visit(root, identity, null);

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;
const out = { source: 'Car Concept by Eric Chadwick, Darmstadt Graphics Group GmbH, CC BY 4.0. Simplified, logos removed.', unit: 0.0005, axles: { front: axles.WheelFrontL, rear: axles.WheelRearL }, body: {}, wheel: {} };
let total = 0;
for (const [key, g] of Object.entries(groups)) {
  const [part, name] = key.split(':');
  const position = new Float32Array(g.position);
  const normal = new Float32Array(g.normal);
  const target = Math.floor((g.index.length * KEEP[name]) / 3) * 3;
  const [index] = KEEP[name] < 1
    ? MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index), position, 3, normal, 3, [0.6, 0.6, 0.6], null, target, 0.01, part === 'body' ? ['LockBorder'] : [])
    : [new Uint32Array(g.index)];
  const map = new Map();
  const mesh = { p: [], n: [], i: [] };
  for (const v of index) {
    const p = [0, 1, 2].map((k) => Math.round(position[v * 3 + k] / out.unit));
    const len = Math.hypot(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]) || 1;
    const nn = [0, 1, 2].map((k) => Math.round((normal[v * 3 + k] / len) * 120));
    const id = `${p}|${nn.map((x) => Math.round(x / 6))}`;
    if (!map.has(id)) { map.set(id, mesh.p.length / 3); mesh.p.push(...p); mesh.n.push(...nn); }
    mesh.i.push(map.get(id));
  }
  out[part][name] = mesh;
  total += mesh.i.length / 3;
  console.log(key.padEnd(16), String(g.index.length / 3).padStart(7), '->', mesh.i.length / 3, 'verts', mesh.p.length / 3);
}
delete out.body; // the game only uses the wheels
writeFileSync(process.argv[3], JSON.stringify(out));
console.log('triangles', total, '(wheel counted once), bytes', JSON.stringify(out).length);
