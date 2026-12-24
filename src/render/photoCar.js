// Turns a four-view photo sheet into a car. The outlines in carSheets.js drive a lofted shell, and the
// photos are projected back onto it from the side, the top, the front and the rear. The surface normal
// picks the view. A mask says where paint, glass and lamps are, so the colour choice and the brake
// lights still work.

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { SHEETS } from './carSheets.js';

/** Monotone cubic through measured points: outlines never overshoot between two of them. */
export function table(points, x) {
  let i = 0;
  while (i < points.length - 2 && x > points[i + 1][0]) i++;
  const [a, va] = points[i];
  const [b, vb] = points[i + 1];
  const [p, vp] = points[Math.max(0, i - 1)];
  const [n, vn] = points[Math.min(points.length - 1, i + 2)];
  const h = b - a;
  const u = clamp((x - a) / h, 0, 1);
  const slope = (vb - va) / h;
  const limit = (m) => (m * slope <= 0 ? 0 : Math.sign(slope) * Math.min(Math.abs(m), 3 * Math.abs(slope)));
  const ma = limit(b === p ? 0 : (vb - vp) / (b - p)) * h;
  const mb = limit(n === a ? 0 : (vn - va) / (n - a)) * h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * va + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * vb + (u3 - u2) * mb;
}

/** Sheet measurements converted to metres in car space. */
export function sheetFrame(id) {
  const s = SHEETS[id];
  const z = (x) => (s.mid - x) / s.px;
  const y = (v) => (s.ground - v) / s.px;
  const nose = s.top[0][0];
  const tail = Math.max(...s.top.map((p) => p[0]));
  return { ...s, z, y, nose, tail, axleZ: s.axles.map(z), wheelR: s.wheel / s.px, archR: s.arch / s.px, noseZ: z(nose), tailZ: z(tail) };
}

/** Half cross-section at sheet position x: from the middle of the floor, round the side, to the roof. */
function section(f, x, W) {
  const { shape } = f;
  const m = (metres) => metres * f.px;
  const z = f.z(x);
  const w = (table(f.wide, x) / f.half) * W;
  const top = f.y(table(f.top, x));
  const low = Math.min(f.y(table(f.low, x)), top - 0.02);
  // Deck: what the bonnet and boot would be without the cabin between them.
  const [c0, c1, c2, c3] = f.cabin;
  const cabin = smoothstep(c0, c1, x) * (1 - smoothstep(c2, c3, x));
  const deck = lerp(top, f.y(lerp(...f.deck, clamp((x - c0) / (c3 - c0), 0, 1))), cabin);
  const tall = clamp((top - deck) / 0.36, 0, 1);
  const h = deck - low;
  const crown = shape.crown * smoothstep(f.nose + m(0.07), f.nose + m(0.43), x) * (1 - smoothstep(f.tail - m(0.28), f.tail - m(0.09), x));
  const shoulder = deck - crown;
  const end = 1 - smoothstep(f.nose, f.nose + m(0.33), x) + smoothstep(f.tail - m(0.14), f.tail, x);
  const bulge = shape.bulge * (Math.exp(-(((x - f.axles[0]) / m(0.33)) ** 2)) + Math.exp(-(((x - f.axles[1]) / m(0.36)) ** 2)));
  const waist = 1 - 0.018 * (1 - clamp(bulge * 1.4, 0, 1));
  const glassBase = Math.min(w * 0.925, W * shape.glass);
  const roofEdge = lerp(glassBase * 0.9, W * shape.roof, smoothstep(0.1, 0.95, tall));
  const p = [
    [0, low], [w * 0.55, low], [w * 0.88, low],
    [w * 0.955, low + h * 0.03], [w * 0.985 * waist, low + h * 0.14], [w * (0.985 + 0.01 * bulge) * waist, low + h * 0.3],
    [w * waist, low + h * 0.46], [w * waist * 1.002, low + h * 0.6], [w * lerp(0.992, 0.985, end), low + h * 0.72],
    [w * 0.975, shoulder - h * 0.12], [w * 0.955, shoulder - h * 0.045], [w * 0.925, shoulder],
  ];
  // Waist rail, then the side glass leaning in, then the roof with a rounded gutter. With no cabin the
  // same points lie across the bonnet, so every section has the same count.
  const g = top - deck;
  const inner = [
    [0.9, 0.2, glassBase, shoulder + 0.006], [0.86, 0.35, lerp(glassBase, roofEdge, 0.3), deck + g * 0.33],
    [0.8, 0.5, lerp(glassBase, roofEdge, 0.62), deck + g * 0.64], [0.72, 0.65, lerp(glassBase, roofEdge, 0.88), deck + g * 0.86],
    [0.6, 0.8, roofEdge * 0.95, top - g * 0.055], [0.45, 0.9, roofEdge * 0.8, top - g * 0.022], [0.24, 0.98, roofEdge * 0.42, top - g * 0.004],
  ];
  // Heights follow the glass at once; otherwise only the middle would rise and leave a ridge in front of the screen.
  const risen = clamp(g / 0.07, 0, 1);
  for (const [k, c, x1, y1] of inner) p.push([lerp(w * k, x1, tall), lerp(shoulder + crown * c, y1, risen)]);
  p.push([0, top]);
  let arch = 0;
  for (const axle of f.axleZ) {
    const dz = Math.abs(z - axle);
    if (dz < f.archR) arch = Math.max(arch, f.wheelR + Math.sqrt(f.archR ** 2 - dz * dz) - 0.004);
  }
  return p.map(([px, py], i) => {
    if (arch <= 0 || py >= arch || i > 9) return [px, py, z];
    return [i <= 2 ? Math.min(px, w * 0.6) : px, arch, z];
  });
}

export function photoBody(id, width) {
  const f = sheetFrame(id);
  const W = width / 2;
  const k = f.px / 290; // the fine steps below were chosen at 290 px per metre
  const xs = [];
  for (let i = 0; i <= 97; i++) xs.push(lerp(f.nose, f.tail, i / 97));
  for (const d of [0.5, 1, 2, 3.5, 5, 8, 11, 15, 20]) xs.push(f.nose + d * k);
  for (const d of [0.5, 2, 4, 7, 11, 16, 22, 26, 30, 34]) xs.push(f.tail - d * k);
  for (const axle of f.axleZ) for (let i = 0; i <= 22; i++) xs.push(f.mid - (axle + Math.cos((i / 22) * Math.PI) * f.archR) * f.px);
  xs.sort((a, b) => a - b);
  const rows = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 0.4 * k).map((x) => section(f, x, W));
  const half = rows[0].length;
  const cols = half * 2 - 1;
  const position = [];
  for (const row of rows) {
    for (let c = 0; c < cols; c++) {
      const flip = c >= half;
      const p = row[flip ? cols - 1 - c : c];
      position.push(flip ? -p[0] : p[0], p[1], p[2]);
    }
  }
  const index = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + cols;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // Close the shell: a flat cap at the nose and one at the tail, with their own vertices for a crisp edge.
  const shell = position.length / 3;
  for (const [row, facing] of [[0, 1], [rows.length - 1, -1]]) {
    const at = position.length / 3;
    for (let c = 0; c < cols; c++) position.push(...position.slice((row * cols + c) * 3, (row * cols + c) * 3 + 3));
    for (let c = 0; c < half - 1; c++) {
      const [a, b, d, e] = [at + c, at + c + 1, at + cols - 1 - c, at + cols - 2 - c];
      if (facing > 0) index.push(a, b, d, b, e, d); else index.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Bonnet, windows, roof and boot: smooth the normals, or reflections show every section as a stripe.
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  const soften = (from, to, gap, rounds) => {
    for (let round = 0; round < rounds; round++) {
      const old = n.array.slice();
      for (let r = 1; r < rows.length - 1; r++) for (let c = from; c <= to; c++) {
        const i = r * cols + c;
        v.set(0, 0, 0);
        for (const [k, share] of [[i, 2], [i - gap, 1], [i + gap, 1]]) { v.x += old[k * 3] * share; v.y += old[k * 3 + 1] * share; v.z += old[k * 3 + 2] * share; }
        v.normalize();
        n.setXYZ(i, v.x, v.y, v.z);
      }
    }
  };
  soften(11, cols - 12, cols, 6);
  soften(half - 6, half + 4, 1, 3);
  soften(7, 10, cols, 5); // fenders
  soften(cols - 11, cols - 8, cols, 5);
  // Nose and tail turn into their flat caps without an edge.
  if (f.tone) rows.forEach((row, r) => {
    const z = row[0][2];
    const ahead = 1 - smoothstep(0, 0.13, f.noseZ - z);
    const behind = 1 - smoothstep(0, 0.13, z - f.tailZ);
    for (let c = 0; c < cols && ahead + behind > 0; c++) {
      const i = r * cols + c;
      v.fromBufferAttribute(n, i).lerp(new THREE.Vector3(0, 0, ahead > behind ? 1 : -1), Math.max(ahead, behind)).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
  });
  // The same shell with about a tenth of the triangles, for cars further away: every fourth row and every second or third column.
  const thin = (count, step) => Array.from({ length: count }, (_, i) => i).filter((i) => i % step === 0 || i === count - 1);
  const across = [0, 3, 5, 8, 10, 11, 13, 16];
  const columns = [...across, half - 1, ...across.map((c) => cols - 1 - c).reverse()];
  const lines = thin(rows.length, 4);
  const coarse = [];
  for (let r = 0; r < lines.length - 1; r++) for (let c = 0; c < columns.length - 1; c++) {
    const [a, b, d, e] = [lines[r] * cols + columns[c], lines[r + 1] * cols + columns[c], lines[r] * cols + columns[c + 1], lines[r + 1] * cols + columns[c + 1]];
    coarse.push(a, b, d, d, b, e);
  }
  coarse.push(...index.slice((rows.length - 1) * (cols - 1) * 6)); // the flat caps
  g.userData.coarse = coarse;
  // Cap triangles can be degenerate, and a zero normal turns into a white pixel, so set them outright.
  for (let i = 0; i < cols * 2; i++) g.attributes.normal.setXYZ(shell + i, 0, 0, i < cols ? 1 : -1);
  return g;
}

// Atlas layout, see tools/assets/cut-car.py: x, y, width, height in atlas pixels.
const ATLAS = [1280, 1344];
const PLACE = { side: [0, 0, 1280, 395], top: [0, 400, 1280, 498], front: [0, 904, 640, 433], rear: [640, 904, 640, 428] };

/** Texture coordinates of a point of the side view, given in sheet pixels. */
export function sideUv(f, x, y) {
  const [ax, ay, aw, ah] = PLACE.side;
  const [x0, x1, y0, y1] = f.box.side;
  return [(ax + ((x - x0) / (x1 - x0)) * aw) / ATLAS[0], 1 - (ay + ((y - y0) / (y1 - y0)) * ah) / ATLAS[1]];
}

/** A photo is sampled at uv = offset + scale * (two car coordinates); the clamp keeps it inside its tile. */
function projection(view, box, [ku, u0], [kv, v0]) {
  const [ax, ay, aw, ah] = PLACE[view];
  const [x0, x1, y0, y1] = box;
  const sx = aw / (x1 - x0) / ATLAS[0];
  const sy = ah / (y1 - y0) / ATLAS[1];
  return {
    map: new THREE.Vector4(ax / ATLAS[0] + (u0 - x0) * sx, ku * sx, 1 - ay / ATLAS[1] - (v0 - y0) * sy, -kv * sy),
    tile: new THREE.Vector4((ax + 4) / ATLAS[0], (ax + aw - 4) / ATLAS[0], 1 - (ay + ah - 4) / ATLAS[1], 1 - (ay + 4) / ATLAS[1]),
  };
}

export function photoPaint(material, { id, map, mask, width, brake, lamps }) {
  const f = sheetFrame(id);
  const W = width / 2;
  const side = projection('side', f.box.side, [-f.px, f.mid], [-f.px, f.ground]);
  const top = projection('top', f.box.top, [-f.px, f.mid], [-f.half / W, f.centre]);
  const front = projection('front', f.box.front, [f.front[2] / W, f.front[0]], [-f.front[3], f.front[1]]);
  const rear = projection('rear', f.box.rear, [-f.rear[2] / W, f.rear[0]], [-f.rear[3], f.rear[1]]);
  const views = [side, top, front, rear];
  const [c0, c1, c2, c3] = f.cabin;
  const uniforms = {
    uPhoto: { value: map }, uMask: { value: mask }, uBrake: brake, uHead: lamps, uStripe: { value: 0 }, uStripeColor: { value: new THREE.Color(-1, 0, 0) }, uHalf: { value: W },
    uView: { value: views.map((v) => v.map) }, uTile: { value: views.map((v) => v.tile) },
    uEnds: { value: new THREE.Vector2(f.noseZ, -f.tailZ) },
    uCabin: { value: new THREE.Vector3(f.z(lerp(c0, c1, 0.25)), f.z(lerp(c2, c3, 0.35)), f.shape.roof) },
    uBelt: { value: new THREE.Vector4(f.z(c0), f.y(f.deck[0]), f.z(c3), f.y(f.deck[1])) },
    uBlack: { value: f.blackPillars ? 1 : 0 }, uGloss: { value: f.white ? 0 : 0.12 }, uTone: { value: f.tone ?? 0 }, uLacquer: { value: f.gloss ? 0.9 : 0.08 }, uFace: { value: f.tone ? 1.75 : 1.12 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uPhoto, uMask; uniform vec4 uView[4], uTile[4], uBelt; uniform vec3 uCabin; uniform vec2 uEnds; uniform float uHalf, uBlack, uGloss, uTone, uLacquer, uFace, uBrake, uHead, uStripe; uniform vec3 uStripeColor;
        varying vec3 vAt; varying vec3 vFace; vec3 gMask; vec3 gPhoto;
        void addView(vec2 uv, float w, vec2 dx, vec2 dy){ if (w < .004) return; gPhoto += textureGrad(uPhoto, uv, dx, dy).rgb * w; gMask += textureGrad(uMask, uv, dx, dy).rgb * w; }
        void addLite(vec2 uv, float w, vec2 dx, vec2 dy){
          if (w < .02) return;
          vec2 size = vec2(textureSize(uPhoto, 0)); dx *= size; dy *= size;
          float level = .5 * log2(max(min(dot(dx, dx), dot(dy, dy)) * 2., 1e-4));
          gPhoto += textureLod(uPhoto, uv, level).rgb * w; gMask += textureLod(uMask, uv, level + log2(float(textureSize(uMask, 0).x) / size.x)).rgb * w;
        }
        float band(float x, float a, float b, float soft){ return smoothstep(a - soft, a + soft, x) * (1. - smoothstep(b - soft, b + soft, x)); }
        // Stripes in metres on the car: 1 twin, 2 centre, 3 offset, 4 along the waist, 5 slashes behind the door.
        float stripes(vec3 at, float belt, float beside, vec3 soft){
          float x = abs(at.x), under = belt - at.y, upper = step(.5, at.y);
          if (uStripe < 1.5) return band(x, .095, .305, soft.x) * upper;
          if (uStripe < 2.5) return (band(x, -1., .19, soft.x) + band(x, .225, .25, soft.x)) * upper;
          if (uStripe < 3.5) return (band(at.x, .2, .48, soft.x) + band(at.x, .52, .55, soft.x)) * upper;
          if (uStripe < 4.5) return (band(under, .1, .2, soft.y) + band(under, .225, .245, soft.y)) * beside;
          float lean = (at.z + at.y * .6 + .95) / .19, s = (soft.z + soft.y) / .19;
          return band(fract(lean), .06, .6, s) * step(0., lean) * step(lean, 3.) * band(under, .05, .5, soft.y) * beside;
        }
        vec2 look(int i, vec2 p){ return clamp(uView[i].xz + uView[i].yw * p, uTile[i].xz, uTile[i].yw); }`)
      .replace('#include <color_fragment>', `
        vec3 f = vFace / max(length(vFace), 1e-4);
        vec2 sideUv = look(0, vAt.zy), topUv = look(1, vAt.zx), frontUv = look(2, vAt.xy), rearUv = look(3, vAt.xy);
        vec4 blend = vec4(abs(f.x) * 1.02, max(f.y, 0.) * .98, max(f.z, 0.) * uFace, max(-f.z, 0.) * uFace);
        vec4 sharp = blend * blend; sharp *= sharp; blend *= sharp * sharp; // ninth power
        // The bonnet and roof slope a little; only faces near the ends may use the end views.
        blend.z *= smoothstep(uEnds.x - .32, uEnds.x - .17, vAt.z);
        blend.w *= smoothstep(uEnds.y - .31, uEnds.y - .19, -vAt.z);
        blend /= dot(blend, vec4(1.)) + 1e-4;
        // Lamps come whole from the end views, also where they reach back over the fender.
        float headAt = textureLod(uMask, frontUv, 0.).b * step(.16, f.z) * smoothstep(uEnds.x - .85, uEnds.x - .75, vAt.z);
        float tailAt = textureLod(uMask, rearUv, 0.).b * step(.16, -f.z) * smoothstep(uEnds.y - .6, uEnds.y - .5, -vAt.z);
        blend = mix(mix(blend, vec4(0., 0., 1., 0.), headAt), vec4(0., 0., 0., 1.), tailAt);
        // Above the waist rail the split follows the roof gutter, not the normal, so the pillars stay clean.
        float belt = mix(uBelt.w, uBelt.y, clamp((vAt.z - uBelt.z) / (uBelt.x - uBelt.z), 0., 1.));
        float cabin = smoothstep(belt - .012, belt + .012, vAt.y) * step(uCabin.y, vAt.z) * step(vAt.z, uCabin.x);
        float gutter = smoothstep(uCabin.z * .95, uCabin.z * 1.025, abs(vAt.x) / uHalf);
        blend = mix(blend, vec4(gutter, 1. - gutter, 0., 0.), cabin);
        // Nearly every pixel uses one view, so skip the others; the gradients are taken before the branch.
        gPhoto = gMask = vec3(0.);
        #ifdef LITE
        // On Low every view is looked up at a fixed size: gradients are slow on phones.
        addLite(sideUv, blend.x, dFdx(sideUv), dFdy(sideUv)); addLite(topUv, blend.y, dFdx(topUv), dFdy(topUv));
        addLite(frontUv, blend.z, dFdx(frontUv), dFdy(frontUv)); addLite(rearUv, blend.w, dFdx(rearUv), dFdy(rearUv));
        #else
        vec4 growSide = vec4(dFdx(sideUv), dFdy(sideUv)), growTop = vec4(dFdx(topUv), dFdy(topUv)), growFront = vec4(dFdx(frontUv), dFdy(frontUv)), growRear = vec4(dFdx(rearUv), dFdy(rearUv));
        addView(sideUv, blend.x, growSide.xy, growSide.zw); addView(topUv, blend.y, growTop.xy, growTop.zw);
        addView(frontUv, blend.z, growFront.xy, growFront.zw); addView(rearUv, blend.w, growRear.xy, growRear.zw);
        #endif
        float pillar = uBlack * cabin * gutter * (1. - gMask.g);
        gMask.r *= 1. - pillar; gPhoto = mix(gPhoto, vec3(.012), pillar);
        float shade = dot(gPhoto, vec3(.3, .5, .2));
        vec3 coat = diffuseColor.rgb;
        vec3 softness = max(fwidth(vAt), vec3(.002));
        if (uStripe > .5) coat = mix(coat, uStripeColor.r >= 0. ? uStripeColor : dot(coat, vec3(.33)) > .4 ? vec3(.02) : vec3(.85), stripes(vAt, belt, step(.5, abs(f.x)), softness));
        // Keep the photo's light and dark, but swap its paint for the chosen one.
        vec3 painted = coat * mix(.5, 1., smoothstep(.0, .075, shade)) + vec3(clamp(shade - .12, 0., .3) * uGloss);
        // Newer sheets carry every gap and crease as a share of the plain paint.
        if (uTone > 0.) painted = coat * clamp(shade / uTone, .03, 1.5);
        diffuseColor.rgb = mix(gPhoto, painted, gMask.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, gPhoto * .1, gMask.g);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(.6, .3, uLacquer), roughnessFactor, gMask.r), .05, gMask.g);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= gMask.r;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Panel gaps, vents and creases of the photo also bend the surface a little, so they catch light. Close cars only.
        #ifndef LITE
        float detail = gMask.r * (1. - smoothstep(5., 15., length(vViewPosition)));
        if (detail > .01) {
          vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); vec3 across = cross(py, normal), along = cross(normal, px);
          float area = dot(px, across);
          // The slope of the photo two pixels on, slightly blurred. Taken from neighbouring pixels it broke thin gaps into dashes.
          float most = max(max(blend.x, blend.y), max(blend.z, blend.w));
          vec2 at = blend.x == most ? sideUv : blend.y == most ? topUv : blend.z == most ? frontUv : rearUv;
          vec4 grow = blend.x == most ? growSide : blend.y == most ? growTop : blend.z == most ? growFront : growRear;
          vec3 grey = vec3(.3, .5, .2); vec2 gx = grow.xy * 2., gy = grow.zw * 2.;
          vec2 rise = clamp(vec2(dot(textureGrad(uPhoto, at + grow.xy, gx, gy).rgb - textureGrad(uPhoto, at - grow.xy, gx, gy).rgb, grey), dot(textureGrad(uPhoto, at + grow.zw, gx, gy).rgb - textureGrad(uPhoto, at - grow.zw, gx, gy).rgb, grey)) * .02, -.02, .02);
          vec3 lean = (abs(area) > 1e-9 ? sign(area) : 0.) * (rise.x * across + rise.y * along) / max(abs(area), 1e-7);
          lean *= min(1., .55 / max(length(lean), 1e-4));
          normal = normalize(normal + lean * detail);
        }
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat *= clamp(gMask.r + gMask.g + gMask.b, uLacquer, 1.); // no lacquer on grilles, rubber and wheel arches
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float lit = gMask.b * (.35 + 1.9 * dot(gPhoto, vec3(.6, .3, .1)));
        totalEmissiveRadiance += vAt.z < 0. ? vec3(1., .035, .02) * lit * uBrake : vec3(.92, .96, 1.) * lit * uHead;`);
  };
  return uniforms;
}
