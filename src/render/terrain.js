// Heightfield fitted to the road. Near the asphalt it follows the road exactly; further out it blends
// into an inverse-distance surface plus noise, rising inside the loop and dropping away outside it.

import * as THREE from 'three';
import { clamp, fbm2, lerp, smoothstep } from '../core/math.js';
import { groundMaterial } from './ground.js';

const MARGIN = 230;
const NEAR = 64;

export class Terrain {
  constructor(track, { cell = 4.6 } = {}) {
    this.track = track;
    const minX = Math.min(...track.x) - MARGIN;
    const minZ = Math.min(...track.z) - MARGIN;
    const maxX = Math.max(...track.x) + MARGIN;
    const maxZ = Math.max(...track.z) + MARGIN;
    const size = Math.max(cell, Math.sqrt(((maxX - minX) * (maxZ - minZ)) / 70000));
    this.cell = size;
    this.minX = minX;
    this.minZ = minZ;
    this.cols = Math.ceil((maxX - minX) / size) + 1;
    this.rows = Math.ceil((maxZ - minZ) / size) + 1;
    const total = this.cols * this.rows;
    this.height = new Float32Array(total);
    this.distance = new Float32Array(total).fill(1e9);
    this.nearest = new Int32Array(total);
    const zone = track.zones.find((q) => q.type === 'drivein');
    if (zone) {
      const s = zone.s0 + track.deltaS(zone.s0, zone.s1) / 2;
      const p = track.toWorld(s, 0);
      const side = zone.side === 'left' ? 1 : -1;
      this.site = { ...track.toWorld(s, side * (p.rail + 8)), y: p.y - Math.tan(p.bank) * side * p.rail - 0.4, heading: p.heading };
    }
    this.#build();
  }

  /** Flat ground under the drive-in; the hill is cut back around it. */
  #level(y, x, z) {
    const { site } = this;
    if (!site) return y;
    const dx = x - site.x;
    const dz = z - site.z;
    const along = Math.abs(dx * Math.sin(site.heading) + dz * Math.cos(site.heading));
    const out = Math.abs(dx * Math.cos(site.heading) - dz * Math.sin(site.heading));
    return lerp(site.y, y, smoothstep(0, 11, Math.hypot(Math.max(0, along - 14), Math.max(0, out - 12))));
  }

  #build() {
    const { track, cols, rows, cell, minX, minZ, height, distance, nearest } = this;
    const total = cols * rows;
    const nearW = new Float64Array(total);
    const nearH = new Float64Array(total);
    for (let i = 0; i < track.n; i += 2) {
      const c0 = Math.max(0, Math.floor((track.x[i] - NEAR - minX) / cell));
      const c1 = Math.min(cols - 1, Math.ceil((track.x[i] + NEAR - minX) / cell));
      const r0 = Math.max(0, Math.floor((track.z[i] - NEAR - minZ) / cell));
      const r1 = Math.min(rows - 1, Math.ceil((track.z[i] + NEAR - minZ) / cell));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const k = r * cols + c;
          const d2 = (minX + c * cell - track.x[i]) ** 2 + (minZ + r * cell - track.z[i]) ** 2;
          const w = 1 / (d2 + 3) ** 2.2;
          nearW[k] += w;
          nearH[k] += w * track.y[i];
          if (d2 < distance[k]) { distance[k] = d2; nearest[k] = i; }
        }
      }
    }
    const coarse = [];
    for (let i = 0; i < track.n; i += Math.round(22 / track.ds)) coarse.push(i);
    const touge = track.def.scenery === 'touge';
    for (let r = 0; r < rows; r++) {
      const z = minZ + r * cell;
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        const x = minX + c * cell;
        let w = 0;
        let h = 0;
        let far = 1e9;
        let inside = false;
        for (let a = 0, b = coarse.length - 1; a < coarse.length; b = a++) {
          const i = coarse[a];
          const j = coarse[b];
          const d2 = (x - track.x[i]) ** 2 + (z - track.z[i]) ** 2;
          const q = 1 / (d2 + 60) ** 1.4;
          w += q;
          h += q * track.y[i];
          if (d2 < far) { far = d2; if (distance[k] > 1e8) nearest[k] = i; }
          if (track.z[i] > z !== track.z[j] > z && x < ((track.x[j] - track.x[i]) * (z - track.z[i])) / (track.z[j] - track.z[i]) + track.x[i]) inside = !inside;
        }
        const d = Math.sqrt(Math.min(distance[k], distance[k] > 1e8 ? far : 1e9));
        distance[k] = d;
        const farHeight = h / w;
        const nearHeight = nearW[k] > 0 ? nearH[k] / nearW[k] : farHeight;
        let y = lerp(nearHeight, farHeight, smoothstep(26, 60, d));
        const away = Math.max(0, d - 13);
        const rough = fbm2(x * 0.013 + 40, z * 0.013, 4) - 0.5;
        if (touge) {
          y += inside
            ? Math.min(away, 60) * 0.34 + rough * 30 * smoothstep(13, 70, d)
            : -46 * (1 - Math.exp(-away / 62)) + rough * 26 * smoothstep(16, 90, d) - away * 0.12;
        } else {
          y += rough * 34 * smoothstep(16, 120, d) + away * 0.03;
        }
        y += this.#zoneRise(k, d, x, z);
        y = this.#level(y, x, z);
        const railD = track.half[nearest[k]] + track.railGap;
        // Keep the grid safely below the asphalt; the skirt mesh covers the seam.
        const under = 1 - smoothstep(railD + 1.5, railD + 5.5, d);
        height[k] = lerp(y, Math.min(y, track.y[nearest[k]]) - 1.5, under);
      }
    }
  }

  /** Cut slopes behind retaining walls and above the rock shed. */
  #zoneRise(k, d, x, z) {
    const { track } = this;
    if (d > 90) return 0;
    const i = this.nearest[k];
    const s = i * track.ds;
    for (const type of ['wall', 'shed', 'cliff']) {
      const zone = track.inZone(s, type);
      if (!zone) continue;
      const h = track.heading[i];
      const side = (x - track.x[i]) * Math.cos(h) - (z - track.z[i]) * Math.sin(h) > 0 ? 'left' : 'right';
      const wanted = type === 'shed' ? 'right' : zone.side;
      if (side !== wanted) continue;
      const span = track.deltaS(zone.s0, zone.s1);
      const u = track.deltaS(zone.s0, s);
      const ends = smoothstep(0, 16, u) * (1 - smoothstep(span - 16, span, u));
      const railD = track.half[i] + track.railGap;
      return { shed: 8, wall: 6.5, cliff: 8.5 }[type] * ends * (type === 'cliff' ? smoothstep(railD + 6.5, railD + 14, d) : smoothstep(railD + 1.5, railD + 7, d)) * (1 - smoothstep(40, 90, d));
    }
    return 0;
  }

  heightAt(x, z) {
    const fx = clamp((x - this.minX) / this.cell, 0, this.cols - 1.001);
    const fz = clamp((z - this.minZ) / this.cell, 0, this.rows - 1.001);
    const c = Math.floor(fx);
    const r = Math.floor(fz);
    const u = fx - c;
    const v = fz - r;
    const k = r * this.cols + c;
    const h = this.height;
    return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + this.cols], h[k + this.cols + 1], u), v);
  }

  distanceAt(x, z) {
    const c = clamp(Math.round((x - this.minX) / this.cell), 0, this.cols - 1);
    const r = clamp(Math.round((z - this.minZ) / this.cell), 0, this.rows - 1);
    return this.distance[r * this.cols + c];
  }

  buildMesh(shared, field) {
    const { cols, rows, cell, minX, minZ, height } = this;
    const position = new Float32Array(cols * rows * 3);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) position.set([minX + c * cell, height[r * cols + c], minZ + r * cell], (r * cols + c) * 3);
    }
    const index = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let o = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        index.set([a, a + cols, a + 1, a + 1, a + cols, a + cols + 1], o);
        o += 6;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeVertexNormals();
    field.bakeGeometry(geometry);
    const mesh = new THREE.Mesh(geometry, groundMaterial(shared));
    mesh.receiveShadow = true;
    return mesh;
  }
}
