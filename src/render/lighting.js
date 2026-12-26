// Static light sources and the three cheap tricks built on them:
//  - baking: every lamp is accumulated into a per-vertex `aLight` attribute once at load time;
//  - reflections: the nearest lamps plus car tail lights feed the wet-asphalt shader each frame;
//  - pool lights: two real point lights follow the lamps closest to the camera so cars light up too.

import * as THREE from 'three';
import { clamp } from '../core/math.js';

export const MAX_REFLECTIONS = 20;

export class LampField {
  constructor() {
    this.lamps = [];
    this.cells = new Map();
    this.cellSize = 40;
  }

  /** @param pool how strongly it lights passing cars and the road near them
   *  @param halo draw a glow in the air; off for light that comes from a whole wall or sign
   *  @param s track position, used so reflections never leak through from another switchback leg */
  add({ x, y, z, color, power, range = 26, s = null, mirror = 1, up = 0, pool = 1, halo = true }) {
    const c = new THREE.Color(color);
    const lamp = { x, y, z, r: c.r, g: c.g, b: c.b, power, range, s, mirror, up, pool, halo, score: 0 };
    this.lamps.push(lamp);
    const reach = Math.ceil(range / this.cellSize);
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const key = `${cx + i},${cz + j}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(lamp);
      }
    }
    return lamp;
  }

  /** Accumulated light at a surface point. A soft wrap term keeps vertical faces readable. */
  bake(x, y, z, nx, ny, nz, out, offset) {
    let r = 0;
    let g = 0;
    let b = 0;
    const list = this.cells.get(`${Math.floor(x / this.cellSize)},${Math.floor(z / this.cellSize)}`);
    if (list) {
      for (const lamp of list) {
        const dx = lamp.x - x;
        const dy = lamp.y - y;
        const dz = lamp.z - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const range2 = lamp.range * lamp.range;
        if (d2 > range2) continue;
        const d = Math.sqrt(d2) || 1;
        const facing = clamp((dx * nx + dy * ny + dz * nz) / d * 0.75 + 0.25, 0, 1);
        const window = (1 - d2 / range2) ** 2;
        const e = (lamp.power * facing * window) / (1 + d2 / 14);
        r += lamp.r * e;
        g += lamp.g * e;
        b += lamp.b * e;
      }
    }
    out[offset] = r;
    out[offset + 1] = g;
    out[offset + 2] = b;
  }

  bakeGeometry(geometry) {
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    const light = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      this.bake(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), light, i * 3);
    }
    geometry.setAttribute('aLight', new THREE.BufferAttribute(light, 3));
    return geometry;
  }
}

export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    uWet: { value: 0.85 },
    uRain: { value: 0 },
    uLampGain: { value: 1 },
    uPaintGlow: { value: 0 },
    uSkyTop: { value: new THREE.Color() },
    uSkyHorizon: { value: new THREE.Color() },
    uReflPos: { value: Array.from({ length: MAX_REFLECTIONS }, () => new THREE.Vector4()) },
    uReflCol: { value: Array.from({ length: MAX_REFLECTIONS }, () => new THREE.Vector3()) },
    uReflCount: { value: 0 },
    uShore: { value: -1e4 }, // height of the sea on coastal circuits; far below the ground elsewhere
    uRelief: { value: 1 }, // 0 leaves out the stones' own shading on Low
  };
}

/** Adds the baked lamp light to a built-in material. Works for plain and instanced meshes. */
export function withBakedLight(material, shared, extra = null) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLampGain = shared.uLampGain;
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLight;\nvarying vec3 vBaked;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaked = aLight;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLampGain;\nuniform float uTime;\nvarying vec3 vBaked;')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * max(vBaked, 0.0) * uLampGain;\n#include <opaque_fragment>');
    extra?.(shader);
  };
  material.customProgramCacheKey = () => `baked-${extra ? extra.name : ''}`;
  return material;
}

/** Chooses which lights the road mirrors this frame. Fades by rank so nothing ever pops. */
export class ReflectionPicker {
  constructor(shared, field, track) {
    Object.assign(this, { shared, field, track });
    this.pool = [];
  }

  update(camera, cameraS, carLights, budget) {
    const { uReflPos, uReflCol, uReflCount } = this.shared;
    const cars = carLights.sort((a, b) => (a.x - camera.x) ** 2 + (a.z - camera.z) ** 2 - (b.x - camera.x) ** 2 - (b.z - camera.z) ** 2).slice(0, Math.min(6, Math.floor(budget / 2))); // street lamps keep at least half of the places
    const slots = budget - cars.length;
    this.pool.length = 0;
    for (const lamp of this.field.lamps) {
      const dx = lamp.x - camera.x;
      const dz = lamp.z - camera.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 190 * 190) continue;
      if (lamp.s !== null) {
        const ahead = this.track.deltaS(cameraS, lamp.s);
        if ((ahead < -45 || ahead > 230) && d2 > 34 * 34) continue;
      }
      lamp.score = d2 / (lamp.mirror * lamp.mirror);
      this.pool.push(lamp);
    }
    this.pool.sort((a, b) => a.score - b.score);
    const cutoff = this.pool.length > slots ? this.pool[slots].score : 190 * 190;
    let k = 0;
    for (; k < Math.min(slots, this.pool.length); k++) {
      const lamp = this.pool[k];
      const fade = clamp((1 - lamp.score / cutoff) * 4, 0, 1);
      uReflPos.value[k].set(lamp.x, lamp.y, lamp.z, 0.05);
      uReflCol.value[k].set(lamp.r, lamp.g, lamp.b).multiplyScalar(lamp.power * lamp.mirror * fade * this.shared.uLampGain.value);
    }
    for (const light of cars) {
      uReflPos.value[k].set(light.x, light.y, light.z, 0.09);
      uReflCol.value[k].set(light.r, light.g, light.b);
      k++;
    }
    uReflCount.value = k;
  }
}
