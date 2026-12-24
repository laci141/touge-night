// Half-timbered houses that line the Nordwald Ring. One photograph of four houses is folded over four buildings
// with steep roofs, dormers and chimneys; they are repeated in changing order. Some windows are lit at night.

import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';
import { addBaked, pavement, paving, Sheet, standing } from './photoKit.js';

const PHOTO = new Sheet({ cut: [30, 136, 1192, 592], scale: 0.024, middle: 0, ground: 722 });
export const TIMBERED = { out: 4.4, deep: 9 };
const { deep } = TIMBERED;

const TILES = [1000, 214, 1080, 296]; // plain roof
const BESIDE = [1000, 1192]; // columns of the last house without a door, used for all side walls
const WOOD = [58, 440, 362, 448];
const EAVE = 0.5; // how far the roof hangs over the wall
const BRICK = [762, 232, 782, 268];

// Pixels of raw/timbered.jpg. `wall` left, right, upper end; `ridge` left, right, row.
// `dormers`: window front, then its roof. `hip` slopes the right end of the roof as in the picture.
const HOUSES = [
  { wall: [58, 366, 437], gable: [[36, 436], [75, 408], [115, 365], [155, 296], [207, 213], [262, 287], [300, 345], [335, 393], [372, 436]] },
  { wall: [368, 616, 330], eave: [358, 627], ridge: [364, 624, 166], dormers: [[[415, 257, 458, 302], [406, 223, 470, 257]], [[537, 257, 580, 302], [527, 223, 586, 257]]], chimney: [580, 603, 142] },
  { wall: [617, 900, 438], eave: [614, 907], ridge: [628, 881, 250], dormers: [[[668, 354, 742, 404], [659, 308, 748, 354]], [[804, 354, 858, 404], [789, 308, 865, 354]]], chimney: [761, 783, 228] },
  { wall: [905, 1192, 322], eave: [902, 1206], ridge: [886, 1064, 186], hip: true, chimney: [994, 1018, 164] },
];

/** Roof tiles over a panel between two sloping edges, repeated about every two metres and mirrored in turn. */
function tiled(a, b, c, d) {
  const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  const size = (p, q) => Math.max(1, Math.round(Math.hypot(...p.map((v, i) => v - q[i])) / 2));
  const [n, m] = [Math.max(size(a, b), size(d, c)), Math.max(size(a, d), size(b, c))];
  const list = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const at = (u, v) => mix(mix(a, b, u / n), mix(d, c, u / n), v / m);
    const [x0, x1] = i % 2 ? [TILES[2], TILES[0]] : [TILES[0], TILES[2]];
    list.push(PHOTO.patch([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], [[x0, TILES[3]], [x1, TILES[3]], [x1, TILES[1]], [x0, TILES[1]]]));
  }
  return list;
}

function chimney([x0, x1, y0], foot, z) {
  const p = PHOTO;
  const half = (p.X(x1) - p.X(x0)) / 2;
  return [p.face([x0, y0, x1, foot], z + half, BRICK), p.back([x0, y0, x1, foot], z - half, BRICK), p.side(1, x1, [y0, foot], [z + half, z - half], BRICK), p.side(-1, x0, [y0, foot], [z + half, z - half], BRICK), p.deck(1, [x0, x1], y0, [z + half, z - half], [762, 232, 782, 236])];
}

function house({ wall: [x0, x1, top], gable, eave, ridge, dormers = [], hip, chimney: stack }) {
  const p = PHOTO;
  const side = [BESIDE[0], top, BESIDE[1], 722];
  const eaves = gable ? top - 14 : top; // the walls end under the roof
  const list = [p.face([x0, top, x1, 722], 0), p.back([x0, top, x1, 722], -deep, [905, top, 1192, 722]),
    p.side(1, x1, [eaves, 722], [0, -deep], side, 2), p.side(-1, x0, [eaves, 722], [0, -deep], side, 2)];
  // Foundation: the ground falls away along the row.
  const stone = [70, 692, 160, 718];
  list.push(p.face([x0, 722, x1, 770], 0, stone), p.side(1, x1, [722, 770], [0, -deep], stone, 3), p.side(-1, x0, [722, 770], [0, -deep], stone, 3));
  if (gable) {
    // The gable faces the road and the roof runs back from it.
    const middle = gable[4];
    const under = [middle[0], top];
    for (let i = 0; i < gable.length - 1; i++) {
      const [a, b] = [gable[i], gable[i + 1]];
      list.push(p.shape([[...under, 0.02], [...b, 0.02], [...a, 0.02]]));
      list.push(p.patch([[p.X(under[0]), p.Y(top), -deep], [p.X(a[0]), p.Y(a[1]), -deep], [p.X(b[0]), p.Y(b[1]), -deep]], [under, a, b]));
      const [l, r] = [a, b].map(([x, y]) => [p.X(x), p.Y(y) + 0.03]);
      list.push(...tiled([...l, 0.4], [...r, 0.4], [...r, -deep - 0.4], [...l, -deep - 0.4]));
    }
    list.push(...chimney([264, 283, 232], 330, -3.2));
    return list;
  }
  const [e0, e1] = eave;
  const [r0, r1, peak] = ridge;
  const mid = -deep / 2;
  const run = EAVE - mid;
  const slope = (py) => EAVE - (run * (top - py)) / (top - peak); // depth of the roof at a row of the picture
  const right = hip ? r1 : e1;
  list.push(p.shape([[e0, top, EAVE], [e1, top, EAVE], [right, peak, mid], [hip ? r0 : e0, peak, mid]]));
  const at = (x, y, z) => [p.X(x), p.Y(y), z];
  const far = -deep - EAVE;
  list.push(...tiled(at(e1, top, far), at(e0, top, far), at(hip ? r0 : e0, peak, mid), at(right, peak, mid)));
  if (hip) list.push(...tiled(at(e1, top, EAVE), at(e1, top, far), at(r1, peak, mid), at(r1, peak, mid)));
  // Gable ends, painted with the gable of the first house.
  for (const k of hip ? [-1] : [-1, 1]) {
    const x = k < 0 ? x0 : x1;
    const y = top - (EAVE * (top - peak)) / run; // where the roof crosses the wall
    const lean = hip ? r0 + 14 - x : 0;
    const [a, b] = k > 0 ? [0, -deep] : [-deep, 0];
    list.push(p.patch([at(x, top, a), at(x, top, b), at(x, y, b), at(x, y, a)], [[92, 434], [326, 434], [320, 418], [98, 418]]));
    list.push(p.patch([at(x, y, a), at(x, y, b), at(x + lean, peak + 2, mid)], [[98, 418], [320, 418], [207, 226]]));
  }
  // Underside of the roof at the front, and the gutter's shadow line.
  list.push(p.deck(-1, [e0, e1], top, [EAVE, 0], WOOD));
  for (const [[a, y0, b, y1], [ra, ry0, rb, ry1]] of dormers) {
    const z = slope(y1) + 0.04;
    list.push(p.face([a, y0, b, y1], z));
    list.push(p.shape([[ra, ry1, z + 0.28], [rb, ry1, z + 0.28], [rb, ry0, slope(ry0)], [ra, ry0, slope(ry0)]]));
    for (const [k, x] of [[-1, a], [1, b]]) {
      const cheek = [at(x, y1, z), at(x, y0, slope(y0) - 0.5), at(x, y0, z)];
      list.push(p.patch(k > 0 ? cheek : [cheek[0], cheek[2], cheek[1]], [[WOOD[0], WOOD[3]], [WOOD[2], WOOD[1]], [WOOD[0], WOOD[1]]]));
    }
  }
  if (stack) list.push(...chimney(stack, peak + 40, mid + 0.6));
  return list;
}

/** Which house stands where; planLights uses the same list for the lamps at the doors. */
export function planTimbered(track, zone, side) {
  const rng = createRng(1410 + side);
  const span = track.deltaS(zone.s0, zone.s1);
  const list = [];
  let last = -1;
  for (let along = 0; ;) {
    let kind = Math.floor(rng() * HOUSES.length);
    if (kind === last) kind = (kind + 1 + Math.floor(rng() * 2)) % HOUSES.length;
    last = kind;
    const [x0, x1] = HOUSES[kind].wall;
    const width = (x1 - x0) * PHOTO.scale;
    if (along + width > span) return list;
    list.push({ kind, side, s: zone.s0 + along + width / 2, out: TIMBERED.out + rng() * 1.4 });
    along += width + 1.7 + (rng() < 0.35 ? 3.5 : 0);
  }
}

export function buildTimbered(group, track, zone, { side, houses }, lit, field, switches) {
  const map = getTexture('timbered.webp');
  const glow = getTexture('timbered-glow.webp');
  if (!map || !glow) return;
  const models = HOUSES.map((h) => house(h).map((g) => (g.index ? g.toNonIndexed() : g).translate(-PHOTO.X((h.wall[0] + h.wall[1]) / 2), 0, 0)));
  const material = lit({ map, emissiveMap: glow, emissive: '#ffffff', roughness: 0.85 });
  switches.push({ set: (night) => { material.emissiveIntensity = 0.1 + 2 * night; } });
  addBaked(group, houses.flatMap(({ kind, s, out }) => { const place = standing(track, s, side, out); return models[kind].map((g) => g.clone().applyMatrix4(place)); }), material, field);
  addBaked(group, pavement(track, zone, side, TIMBERED.out + 1.8, 0.06), paving(lit, '#d8cbb9', '#6d655b'), field, false);
}
