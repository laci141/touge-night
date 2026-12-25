// Trees and bushes from photographs. Each plant is a star of crossed cards that share one picture, plus
// a few level cards with the canopy seen from above. Cards that would be seen edge-on are left out, so
// no angle gives the trick away. Pictures carry normals, so headlights and street lamps shape them.

import * as THREE from 'three';
import { clamp, createRng, fbm2, lerp } from '../core/math.js';
import { SEA_LEVEL } from '../track/heightfield.js';
import { getTexture } from './assets.js';
import { withBakedLight } from './lighting.js';
import { PLANTS } from './plants.js';
import { SURFACE } from './surface.js';

const CANOPY = 256; // square at the lower right of every plant picture

function starGeometry(plant, image) {
  const tree = plant.height > 4;
  const low = plant.height < 0.8;
  const share = (image.width - CANOPY) / image.width;
  const half = (plant.height * (image.width - CANOPY)) / image.height / 2;
  const position = [];
  const normal = [];
  const right = [];
  const up = [];
  const uv = [];
  const index = [];
  const card = (centre, r, u, w, h, box) => {
    const at = position.length / 3;
    const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) position.push(centre[k] + r[k] * a * w + u[k] * b * h);
      normal.push(...n);
      right.push(...r);
      up.push(...u);
      uv.push(lerp(box[0], box[2], (a + 1) / 2), lerp(box[1], box[3], b));
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  // The trunk stands on the axis, also when it is not in the middle of the picture.
  const shift = (0.5 - (plant.root ?? 0.5)) * 2 * half;
  const cards = plant.turns ? 1 : tree ? 4 : low ? 2 : 3;
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI;
    card([Math.cos(a) * shift, 0, Math.sin(a) * shift], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], half, plant.height, [0.002, 0, share - 0.002, 1]);
  }
  const box = [share + 0.004, 0, 1, CANOPY / image.height - 0.002];
  for (const [y, k] of plant.turns ? [] : tree ? [[0.3, 0.95], [0.52, 0.72], [0.74, 0.42]] : [[0.62, 0.85]]) {
    const w = half * k;
    card([0, plant.height * y, w], [1, 0, 0], [0, 0, -1], w, w * 2, box);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aRight', new THREE.Float32BufferAttribute(right, 3));
  g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function plantMaterial(plant, map, normals, shared) {
  const { width, height } = map.image;
  const base = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
  if (SURFACE.plain) base.defines = { PLAIN: '' };
  return withBakedLight(base, shared, function plantCard(shader) {
    shader.uniforms.uNormals = { value: normals };
    shader.uniforms.uPicture = { value: new THREE.Vector2(width, height) };
    shader.uniforms.uTall = { value: plant.height };
    shader.uniforms.uTurns = { value: plant.turns ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRight, aUp; uniform float uTall, uTurns; uniform float uTime; varying vec3 vCardN, vCardR, vCardU, vPlant;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = position.y / uTall; bend *= bend * uTall * .012;
        transformed.x += bend * sin(uTime * 1.1 + instanceMatrix[3].x * .7);
        transformed.z += bend * sin(uTime * .83 + instanceMatrix[3].z * .7);
        mat3 turn = mat3(instanceMatrix);
        vCardN = normalize(turn * normal); vCardR = normalize(turn * aRight); vCardU = normalize(turn * aUp);
        if (uTurns > .5) {
          // A crooked tree cannot be a star of cards. It is one card that turns to the viewer, and leans
          // away when seen from high above.
          vec3 toEye = cameraPosition - instanceMatrix[3].xyz; float level = length(toEye.xz); vec3 ahead = vec3(toEye.x, 0., toEye.z) / max(level, .01);
          vCardR = vec3(ahead.z, 0., -ahead.x) * (instanceMatrix[0].x < 0. ? -1. : 1.);
          vCardU = normalize(mix(vec3(0., 1., 0.), -ahead, smoothstep(1., 3., toEye.y / max(level, .01))));
          vCardN = normalize(cross(vCardR, vCardU));
          float size = length(turn[0]);
          transformed = transpose(turn) * ((vCardR * transformed.x + vCardU * transformed.y) * size) / (size * size);
        }
        vPlant = (instanceMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNormals; uniform vec2 uPicture; varying vec3 vCardN, vCardR, vCardU, vPlant;')
      .replace('#include <map_fragment>', `
        vec3 eye = cameraPosition - vPlant;
        float facing = dot(normalize(eye), vCardN);
        float grain = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584))));
        if (abs(facing) < .16 + grain * .16) discard;
        vec4 leaf = texture2D(map, vMapUv);
        // Smaller mipmaps average the gaps away; lift alpha so distant trees do not go bald.
        vec2 step2 = fwidth(vMapUv) * uPicture;
        leaf.a *= 1. + .28 * max(0., log2(max(max(step2.x, step2.y), 1e-4)));
        diffuseColor *= leaf;`)
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.;
        #ifdef PLAIN
        vec3 normal = normalize((viewMatrix * vec4(normalize(eye) + vec3(0., .6, 0.), 0.)).xyz);
        vec3 nonPerturbedNormal = normal;
        #else
        vec3 relief = texture2D(uNormals, vMapUv).xyz * 2. - 1.;
        vec3 world = relief.x * vCardR + relief.y * vCardU + relief.z * vCardN * sign(facing);
        // Upright cards share one round shape turned to the viewer. Lit each by its own direction, they
        // would meet in a hard line down the middle of the crown.
        if (abs(vCardN.y) < .5) {
          vec3 toEye = normalize(vec3(eye.x, 0., eye.z) + 1e-4);
          vec3 across = vec3(toEye.z, 0., -toEye.x);
          world = relief.x * sign(dot(vCardR, across)) * across + vec3(0., relief.y, 0.) + relief.z * toEye;
        }
        vec3 normal = normalize((viewMatrix * vec4(world, 0.)).xyz);
        vec3 nonPerturbedNormal = normal;
        #endif`);
  });
}

export class Nature {
  constructor(group, track, terrain, shared, field, amount, keepOut) {
    this.materials = [];
    this.meshes = [];
    const lists = this.#plant(track, terrain, field, amount, keepOut);
    for (const plant of PLANTS) {
      const items = lists.get(plant);
      const map = getTexture(`${plant.file}.webp`);
      const normals = getTexture(`${plant.file}-normal.webp`);
      if (items?.length && map && normals) this.#build(group, plant, items, map, normals, shared);
    }
  }

  /** Photographs are already bright; at night they would glow in the headlights. */
  setNight(amount) {
    for (const m of this.materials) m.color.setRGB(lerp(1.05, 0.36, amount), lerp(1.12, 0.42, amount), lerp(0.98, 0.34, amount));
  }

  #plant(track, terrain, field, { trees: total, grass }, keepOut) {
    const rng = createRng(2024);
    const { scenery } = track.def;
    const dry = (p) => scenery !== 'coast' || terrain.heightAt(p.x, p.z) > SEA_LEVEL + 2.6;
    const lists = new Map(PLANTS.map((p) => [p, []]));
    const pick = (zones, x, z) => {
      const pool = PLANTS.filter((p) => zones.includes(p.zone));
      const share = pool.map((p, i) => p.weight[scenery] * (p.grove ? clamp((fbm2(x * 0.02 + i * 31, z * 0.02 + i * 17, 2) - 0.52) * 14, 0, 2.4) : 1));
      let roll = rng() * share.reduce((sum, v) => sum + v, 0);
      return pool.find((p, i) => (roll -= share[i]) <= 0) ?? pool[0];
    };
    const light = new Float32Array(3);
    const put = (plant, x, z, factor = 1) => {
      const scale = lerp(...plant.size, rng()) * factor;
      const y = terrain.heightAt(x, z) - 0.03 * plant.height * scale;
      field.bake(x, y + plant.height * scale * 0.35, z, 0, 0.1, 0, light, 0);
      const t = 1 - plant.tint / 2 + rng() * plant.tint;
      lists.get(plant).push({ x, y, z, scale, turn: rng() * Math.PI * 2, light: [...light], color: [t * (0.94 + rng() * 0.12), t, t * (0.88 + rng() * 0.14)] });
    };
    const edge = (s) => track.valueAt(track.half, s) + track.railGap;
    const clear = (p, s, gap, room) => dry(p) && terrain.distanceAt(p.x, p.z) > edge(s) + gap && !keepOut.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < room);

    for (let tries = 0, placed = 0; tries < total * 14 && placed < total; tries++) {
      const s = rng() * track.length;
      const side = rng() < 0.5 ? -1 : 1;
      const p = track.toWorld(s, side * (edge(s) + 4.4 + rng() ** 1.7 * 110));
      if (scenery === 'coast' && side < 0 && track.inZone(s, 'village') && terrain.distanceAt(p.x, p.z) < 24) continue;
      if (scenery === 'coast' && side > 0 && ['shed', 'seafront', 'harbour'].some((type) => track.inZone(s, type))) continue; // keep the view
      if (!clear(p, s, 4, 19) || fbm2(p.x * 0.021 + 9, p.z * 0.021, 2) < (scenery === 'forest' ? 0.3 : 0.38)) continue;
      const near = terrain.distanceAt(p.x, p.z);
      put(pick(near < 32 ? ['forest', 'edge'] : ['forest'], p.x, p.z), p.x, p.z, near < 15 ? 0.8 : 1);
      placed++;
    }
    // The verge grows in clumps right behind the guardrail, where it is seen at speed.
    for (let i = 0; i < total * 1.5; i++) {
      const s = rng() * track.length;
      const side = rng() < 0.5 ? -1 : 1;
      if (track.walled(s, side) || fbm2(s * 0.03, side * 7 + 3, 2) < 0.38) continue;
      const p = track.toWorld(s, side * (edge(s) + 1.6 + rng() ** 1.6 * 9));
      if (clear(p, s, 1.3, 17)) put(pick(['verge'], p.x, p.z), p.x, p.z);
    }
    // Short grass hides the line where the bank meets the hill.
    for (let i = 0; i < total * grass; i++) {
      const s = rng() * track.length;
      const side = rng() < 0.5 ? -1 : 1;
      if (track.walled(s, side)) continue;
      const p = track.toWorld(s, side * (edge(s) + 0.75 + rng() ** 1.8 * 5.5));
      if (clear(p, s, 0.55, 14)) put(pick(['grass'], p.x, p.z), p.x, p.z);
    }
    return lists;
  }

  #build(group, plant, items, map, normals, shared) {
    const mesh = new THREE.InstancedMesh(starGeometry(plant, map.image), plantMaterial(plant, map, normals, shared), items.length);
    const object = new THREE.Object3D();
    const light = new Float32Array(items.length * 3);
    items.forEach((item, i) => {
      object.position.set(item.x, item.y, item.z);
      object.rotation.y = item.turn;
      object.scale.setScalar(item.scale);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      mesh.setColorAt(i, new THREE.Color(...item.color));
      light.set(item.light, i * 3);
    });
    mesh.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1; // after the solid ground, so hidden leaves cost nothing
    mesh.castShadow = plant.height > 4;
    group.add(mesh);
    this.meshes.push(mesh);
    this.materials.push(mesh.material);
  }
}
