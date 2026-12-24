// Heightfield fitted to the road. Near the asphalt it follows the road exactly; further out it blends
// into an inverse-distance surface plus noise, rising inside the loop and dropping away outside it.
// On the coast the outside ends in cliffs and sinks below the sea.

import { clamp, fbm2, lerp, smoothstep } from '../core/math.js';
import { FRONTAGE } from './track.js';

const MARGIN = 230;
const NEAR = 64;

/** Height of the sea around coastal circuits. */
export const SEA_LEVEL = 0;

export class Heightfield {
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
    this.sites = track.zones.filter((q) => q.type === 'drivein' || q.type === 'petrol').map((zone) => {
      const s = zone.s0 + track.deltaS(zone.s0, zone.s1) / 2;
      const p = track.toWorld(s, 0);
      const side = zone.side === 'left' ? 1 : -1;
      return { ...track.toWorld(s, side * (p.rail + 8)), y: p.y - Math.tan(p.bank) * side * p.rail - 0.4, heading: p.heading, slope: 0, long: 14, deep: 12 };
    });
    // Rows of buildings: short pads one after the other that rise and fall with the road.
    for (const zone of track.zones.filter((q) => FRONTAGE.includes(q.type))) {
      const span = track.deltaS(zone.s0, zone.s1);
      const count = Math.ceil(span / 24);
      const side = zone.side === 'left' ? 1 : -1;
      for (let i = 0; i < count; i++) {
        const p = track.toWorld(zone.s0 + ((i + 0.5) / count) * span, 0);
        const at = track.toWorld(zone.s0 + ((i + 0.5) / count) * span, side * (p.rail + 12));
        this.sites.push({ x: at.x, z: at.z, y: p.y - Math.tan(p.bank) * side * p.rail - 0.4, heading: p.heading, slope: p.slope, long: span / count / 2 + 2, deep: 13 });
      }
    }
    this.#build();
  }

  /** Flat ground under the buildings; the hill is cut back around them. */
  #level(y, x, z) {
    return this.sites.reduce((height, site) => this.#pad(site, height, x, z), y);
  }

  #pad(site, y, x, z) {
    const dx = x - site.x;
    const dz = z - site.z;
    const along = dx * Math.sin(site.heading) + dz * Math.cos(site.heading);
    const out = Math.abs(dx * Math.cos(site.heading) - dz * Math.sin(site.heading));
    return lerp(site.y + site.slope * along, y, smoothstep(0, 11, Math.hypot(Math.max(0, Math.abs(along) - site.long), Math.max(0, out - site.deep))));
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
    const { scenery } = track.def;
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
        const rise = this.#zoneRise(k, d, x, z);
        if (scenery === 'coast') {
          y = this.#coast(k, d, x, z, y, inside, rough, rise);
        } else if (scenery === 'touge') {
          y += inside
            ? Math.min(away, 60) * 0.34 + rough * 30 * smoothstep(13, 70, d)
            : -46 * (1 - Math.exp(-away / 62)) + rough * 26 * smoothstep(16, 90, d) - away * 0.12;
        } else {
          y += rough * 34 * smoothstep(16, 120, d) + away * 0.03;
        }
        if (scenery !== 'coast') y += rise;
        y = this.#level(y, x, z);
        const railD = track.half[nearest[k]] + track.railGap;
        // Keep the grid safely below the asphalt; the skirt mesh covers the seam.
        const gap = track.inZone(nearest[k] * track.ds, 'tunnel') ? 4.5 : 1.5;
        const under = 1 - smoothstep(railD + gap, railD + gap + 4, d);
        // In steep banking the inner edge lies well below the centre line.
        const dip = Math.max(0, Math.tan(Math.abs(track.bank[nearest[k]])) - 0.08) * railD;
        height[k] = lerp(y, Math.min(y, track.y[nearest[k]]) - 1.5 - dip, under);
      }
    }
  }

  #coast(k, d, x, z, road, inside, rough, rise) {
    const { track } = this;
    const s = this.nearest[k] * track.ds;
    const land = road + rise;
    let y;
    if (inside) {
      y = land + Math.min(Math.max(0, d - 13), 80) * 0.4 + rough * 30 * smoothstep(13, 70, d);
      if (track.inZone(s, 'village')) y = lerp(road - 0.4, y, smoothstep(19, 34, d));
    } else {
      // How far the ground goes on beyond the road before it breaks off.
      const reach = track.inZone(s, 'harbour') ? 10 : track.inZone(s, 'tunnel') ? 44 : track.inZone(s, 'lighthouse') ? 36 : track.inZone(s, 'shed') || track.inZone(s, 'seafront') ? 9 : 9 + 18 * fbm2(x * 0.011 + 3, z * 0.011 + 8, 2);
      y = lerp(land + rough * 8 * smoothstep(12, 40, d), -14, smoothstep(reach, reach + 9 + Math.max(0, road) * 0.62, d));
    }
    const bridge = track.inZone(s, 'bridge');
    if (!bridge) return y;
    // The inlet under the bridge: narrows inland and ends in a gully.
    const span = track.deltaS(bridge.s0, bridge.s1);
    const along = track.deltaS(bridge.s0, s);
    const ends = smoothstep(2, 24, along) * (1 - smoothstep(span - 24, span - 2, along));
    return lerp(y, -9, ends * (inside ? 1 - smoothstep(35, 120, d) : 1));
  }

  /** Cut slopes behind retaining walls, above the rock shed and over the tunnel. */
  #zoneRise(k, d, x, z) {
    const { track } = this;
    if (d > 90) return 0;
    const i = this.nearest[k];
    const s = i * track.ds;
    for (const type of ['wall', 'shed', 'cliff', 'tunnel']) {
      const zone = track.inZone(s, type);
      if (!zone) continue;
      const h = track.heading[i];
      const side = (x - track.x[i]) * Math.cos(h) - (z - track.z[i]) * Math.sin(h) > 0 ? 'left' : 'right';
      const wanted = type === 'shed' ? 'right' : zone.side;
      if (type !== 'tunnel' && side !== wanted) continue;
      const span = track.deltaS(zone.s0, zone.s1);
      const u = track.deltaS(zone.s0, s);
      const ramp = type === 'tunnel' ? 5 : 16;
      const ends = smoothstep(0, ramp, u) * (1 - smoothstep(span - ramp, span, u));
      const railD = track.half[i] + track.railGap;
      return { shed: 8, wall: 6.5, cliff: 8.5, tunnel: 9.6 }[type] * ends * (type === 'cliff' ? smoothstep(railD + 6.5, railD + 14, d) : type === 'tunnel' ? smoothstep(railD + 3, railD + 7, d) : smoothstep(railD + 1.5, railD + 7, d)) * (1 - smoothstep(40, 90, d));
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
}
