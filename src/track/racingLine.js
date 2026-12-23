// Minimum-curvature racing line and the per-car speed profile that rides on it.
// The profile drives the AI, the painted braking zones, checkpoint spacing and lap-time estimates.

import { clamp, GRAVITY, lerp, mod, wrapAngle } from '../core/math.js';

const EDGE_MARGIN = 1.35;

/** Coarse-to-fine Gauss-Seidel on the squared second difference, constrained to the asphalt. */
export function solveRacingLine(track) {
  const { n, ds, length } = track;
  let offsets = null;
  let count = 0;
  for (const spacing of [28, 14, 7]) {
    const m = Math.round(length / spacing);
    const nodes = [];
    for (let k = 0; k < m; k++) {
      const f = (k / m) * n;
      const i = Math.floor(f) % n;
      const j = (i + 1) % n;
      const t = f - Math.floor(f);
      const h = track.heading[i] + wrapAngle(track.heading[j] - track.heading[i]) * t;
      const limit = lerp(track.half[i], track.half[j], t) - EDGE_MARGIN;
      const seed = offsets ? sampleClosed(offsets, (k / m) * count) : 0;
      nodes.push({
        cx: lerp(track.x[i], track.x[j], t), cz: lerp(track.z[i], track.z[j], t),
        nx: Math.cos(h), nz: -Math.sin(h), limit, d: clamp(seed, -limit, limit),
      });
    }
    const px = new Float64Array(m);
    const pz = new Float64Array(m);
    nodes.forEach((node, k) => { px[k] = node.cx + node.nx * node.d; pz[k] = node.cz + node.nz * node.d; });
    for (let pass = 0; pass < 500; pass++) {
      for (let k = 0; k < m; k++) {
        const a = (k + m - 2) % m;
        const b = (k + m - 1) % m;
        const c = (k + 1) % m;
        const e = (k + 2) % m;
        const tx = (4 * (px[b] + px[c]) - px[a] - px[e]) / 6;
        const tz = (4 * (pz[b] + pz[c]) - pz[a] - pz[e]) / 6;
        const node = nodes[k];
        node.d = clamp((tx - node.cx) * node.nx + (tz - node.cz) * node.nz, -node.limit, node.limit);
        px[k] = node.cx + node.nx * node.d;
        pz[k] = node.cz + node.nz * node.d;
      }
    }
    offsets = nodes.map((node) => node.d);
    count = m;
  }

  const lineD = new Float64Array(n);
  const lx = new Float64Array(n);
  const lz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    lineD[i] = sampleClosed(offsets, (i / n) * count);
    lx[i] = track.x[i] + Math.cos(track.heading[i]) * lineD[i];
    lz[i] = track.z[i] - Math.sin(track.heading[i]) * lineD[i];
  }
  // Curvature over a ~9 m baseline; length ratio converts centerline metres to driven metres.
  const span = Math.max(1, Math.round(4.5 / ds));
  const lineK = new Float64Array(n);
  const lineScale = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - span) % n;
    const c = (i + span) % n;
    const h0 = Math.atan2(lx[i] - lx[a], lz[i] - lz[a]);
    const h1 = Math.atan2(lx[c] - lx[i], lz[c] - lz[i]);
    const len = (Math.hypot(lx[i] - lx[a], lz[i] - lz[a]) + Math.hypot(lx[c] - lx[i], lz[c] - lz[i])) / 2;
    lineK[i] = wrapAngle(h1 - h0) / len;
    lineScale[i] = len / (span * ds);
  }
  return { lineD, lineK, lineScale };
}

/** Closed Catmull-Rom sampling of an array at a fractional index. */
function sampleClosed(values, f) {
  const m = values.length;
  const i = Math.floor(f);
  const t = f - i;
  const p0 = values[mod(i - 1, m)];
  const p1 = values[mod(i, m)];
  const p2 = values[mod(i + 1, m)];
  const p3 = values[mod(i + 2, m)];
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

/**
 * Highest speed the car can carry at every sample.
 * @param accelAt (speed) => forward acceleration in m/s²
 */
export function computeSpeedProfile(track, { grip, brake, vMax, accelAt, downforce = 0 }) {
  const { n, ds, lineK, lineScale, slope, bank } = track;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(lineK[i]);
    // Grip grows with downforce: v² k = g (mu (1 + df v²) + bank)  →  solve for v².
    const helpful = Math.sign(lineK[i]) * Math.tan(bank[i]);
    const lateral = GRAVITY * Math.max(0.3, grip + helpful);
    const denom = k - GRAVITY * grip * downforce;
    v[i] = denom > 1e-5 ? Math.min(vMax, Math.sqrt(lateral / denom)) : vMax;
  }
  for (let k = 2 * n - 1; k >= 0; k--) {
    const i = k % n;
    const j = (i + 1) % n;
    const usage = clamp((v[j] * v[j] * Math.abs(lineK[i])) / (GRAVITY * grip), 0, 0.96);
    const decel = brake * Math.sqrt(1 - usage * usage) + GRAVITY * slope[i];
    v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * Math.max(1, decel) * ds * lineScale[i]));
  }
  for (let k = 0; k < 2 * n; k++) {
    const i = k % n;
    const j = (i + 1) % n;
    const usage = clamp((v[i] * v[i] * Math.abs(lineK[i])) / (GRAVITY * grip), 0, 0.96);
    const accel = accelAt(v[i]) * Math.sqrt(1 - usage * usage) - GRAVITY * slope[i];
    v[j] = Math.min(v[j], Math.sqrt(Math.max(9, v[i] * v[i] + 2 * accel * ds * lineScale[i])));
  }
  let lapTime = 0;
  const time = new Float64Array(n + 1);
  const accel = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const stepLen = ds * lineScale[i];
    lapTime += stepLen / ((v[i] + v[j]) / 2);
    time[i + 1] = lapTime;
    accel[i] = (v[j] * v[j] - v[i] * v[i]) / (2 * stepLen);
  }
  return { speed: v, accel, time, lapTime };
}
