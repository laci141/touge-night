// Runtime track queries: sampling, projection, surface height and named zones.
// Pure math; the renderer builds its meshes from exactly these samples, so what you see is what you hit.

import { clamp, lerp, lerpAngle, mod, wrapAngle } from '../core/math.js';
import { buildCenterline } from './centerline.js';
import { solveRacingLine } from './racingLine.js';

const SECTORS = 3;

/** Zones with a row of buildings on level ground, and paving up to the guardrail. */
export const FRONTAGE = ['pits', 'grandstand', 'timbered'];

export class Track {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    Object.assign(this, buildCenterline(def));
    this.railGap = def.railGap;
    this.startS = mod(this.sAtVertex(def.start), this.length);
    this.sectorCount = SECTORS;
    this.zones = (def.zones ?? []).map((zone) => ({
      ...zone, s0: mod(this.sAtVertex(zone.from), this.length), s1: mod(this.sAtVertex(zone.to), this.length),
    }));
    Object.assign(this, solveRacingLine(this));
  }

  /** Arc length at a fractional vertex index: 3.5 is halfway between the apexes of vertices 3 and 4. */
  sAtVertex(v) {
    const count = this.vertexS.length;
    const i = Math.floor(v);
    const a = this.vertexS[mod(i, count)];
    let b = this.vertexS[mod(i + 1, count)];
    if (b < a) b += this.length;
    return mod(lerp(a, b, v - i), this.length);
  }

  /** Lap coordinate: 0 at the start line, growing in the driving direction. */
  lapS(s) {
    return mod(s - this.startS, this.length);
  }

  fromLapS(lapS) {
    return mod(lapS + this.startS, this.length);
  }

  /** Signed shortest distance from s0 to s1 along the loop. */
  deltaS(s0, s1) {
    const d = mod(s1 - s0, this.length);
    return d > this.length / 2 ? d - this.length : d;
  }

  inZone(s, type) {
    return this.zones.find((zone) => zone.type === type && this.#within(zone, s)) ?? null;
  }

  #within(zone, s) {
    return zone.s0 <= zone.s1 ? s >= zone.s0 && s <= zone.s1 : s >= zone.s0 || s <= zone.s1;
  }

  sample(s, out = {}) {
    const f = mod(s, this.length) / this.ds;
    const i = Math.floor(f) % this.n;
    const j = (i + 1) % this.n;
    const t = f - Math.floor(f);
    out.x = lerp(this.x[i], this.x[j], t);
    out.y = lerp(this.y[i], this.y[j], t);
    out.z = lerp(this.z[i], this.z[j], t);
    out.heading = lerpAngle(this.heading[i], this.heading[j], t);
    out.curvature = lerp(this.curvature[i], this.curvature[j], t);
    out.slope = lerp(this.slope[i], this.slope[j], t);
    out.crest = lerp(this.crest[i], this.crest[j], t);
    out.bank = lerp(this.bank[i], this.bank[j], t);
    out.half = lerp(this.half[i], this.half[j], t);
    out.rail = out.half + this.railGap;
    out.lineD = lerp(this.lineD[i], this.lineD[j], t);
    return out;
  }

  valueAt(array, s) {
    const f = mod(s, this.length) / this.ds;
    const i = Math.floor(f) % this.n;
    return lerp(array[i], array[(i + 1) % this.n], f - Math.floor(f));
  }

  /** World position of track coordinates (s, d); d is positive to the left. */
  toWorld(s, d, out = {}) {
    this.sample(s, out);
    out.x += Math.cos(out.heading) * d;
    out.z -= Math.sin(out.heading) * d;
    out.y -= Math.tan(out.bank) * d;
    return out;
  }

  /**
   * Projects a world point onto the centerline. With a hint only nearby samples are searched, which
   * is both fast and the reason stacked switchbacks can never steal a car from the leg it is on.
   */
  project(x, z, hint = -1, out = {}) {
    const { n } = this;
    const d2 = (i) => (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
    let best = hint;
    if (hint < 0) {
      best = 0;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        const d = d2(i);
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      let bestD = d2(best);
      for (let k = 0; k < 40; k++) {
        const next = d2((best + 1) % n);
        const prev = d2((best + n - 1) % n);
        if (next < bestD && next <= prev) { best = (best + 1) % n; bestD = next; }
        else if (prev < bestD) { best = (best + n - 1) % n; bestD = prev; }
        else break;
      }
    }
    // Refine on the two segments that share the best sample.
    let i = best;
    let t = this.#segmentT(i, x, z);
    if (t < 0) {
      i = (best + n - 1) % n;
      t = clamp(this.#segmentT(i, x, z), 0, 1);
    }
    t = clamp(t, 0, 1);
    const j = (i + 1) % n;
    const h = lerpAngle(this.heading[i], this.heading[j], t);
    const px = lerp(this.x[i], this.x[j], t);
    const pz = lerp(this.z[i], this.z[j], t);
    out.index = best;
    out.s = (i + t) * this.ds;
    if (out.s >= this.length) out.s -= this.length;
    out.d = (x - px) * Math.cos(h) - (z - pz) * Math.sin(h);
    out.heading = h;
    out.half = lerp(this.half[i], this.half[j], t);
    out.rail = out.half + this.railGap;
    out.slope = lerp(this.slope[i], this.slope[j], t);
    out.crest = lerp(this.crest[i], this.crest[j], t);
    out.bank = lerp(this.bank[i], this.bank[j], t);
    out.curvature = lerp(this.curvature[i], this.curvature[j], t);
    out.y = lerp(this.y[i], this.y[j], t) - Math.tan(out.bank) * out.d;
    return out;
  }

  #segmentT(i, x, z) {
    const j = (i + 1) % this.n;
    const ex = this.x[j] - this.x[i];
    const ez = this.z[j] - this.z[i];
    return ((x - this.x[i]) * ex + (z - this.z[i]) * ez) / (ex * ex + ez * ez);
  }

  /** Under a roof: the open-sided rock shed or the tunnel. */
  covered(s) {
    return !!(this.inZone(s, 'shed') || this.inZone(s, 'tunnel'));
  }

  /** True where nothing can grow right behind the guardrail: walls, cliffs, roofs, houses, and the bridge. */
  walled(s, side) {
    if (this.inZone(s, 'tunnel') || this.inZone(s, 'bridge') || (side < 0 && this.inZone(s, 'village'))) return true;
    if (this.zones.some((zone) => FRONTAGE.includes(zone.type) && (zone.side === 'left' ? 1 : -1) === side && this.#within(zone, s))) return true;
    return ['wall', 'cliff', 'shed'].some((type) => {
      const zone = this.inZone(s, type);
      return zone && (type === 'shed' ? -1 : zone.side === 'left' ? 1 : -1) === side;
    });
  }

  /** Corners sorted by position: contiguous stretches tighter than `maxRadius`. */
  corners(maxRadius = 60) {
    const limit = 1 / maxRadius;
    const list = [];
    let open = null;
    let start = 0;
    while (start < this.n && Math.abs(this.curvature[start]) > limit) start++;
    for (let k = 0; k <= this.n; k++) {
      const i = (start + k) % this.n;
      const curvature = this.curvature[i];
      const inside = Math.abs(curvature) > limit;
      if (inside && (!open || Math.sign(curvature) === open.side)) {
        open ??= { i0: i, peak: 0, apex: i, side: Math.sign(curvature), turn: 0 };
        open.i1 = i;
        open.turn += Math.abs(curvature) * this.ds;
        if (Math.abs(curvature) > open.peak) { open.peak = Math.abs(curvature); open.apex = i; }
      } else if (open) {
        list.push(open);
        open = null;
      }
    }
    return list.map((c) => ({
      ...c, s0: c.i0 * this.ds, s1: c.i1 * this.ds, apexS: c.apex * this.ds,
      radius: 1 / c.peak, hairpin: 1 / c.peak < 24 && c.turn > 1.9,
    }));
  }

  /** Tyre walls of the race circuits: the outside of every corner tighter than 60 m, from just before it
   *  to where a car that ran wide would end up. */
  tyreWalls() {
    if (this.def.scenery !== 'forest') return [];
    return this.corners().map((c) => ({ side: -c.side, s0: c.s0 - 4, length: this.deltaS(c.s0, c.s1) + 22 }));
  }

  /** True where one of these walls stands in place of the guardrail. */
  behindTyres(walls, s, side) {
    return walls.some((w) => w.side === side && mod(s - w.s0, this.length) <= w.length);
  }

  headingError(proj, yaw) {
    return wrapAngle(yaw - proj.heading);
  }
}
