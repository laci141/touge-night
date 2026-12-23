// Turns a list of corner vertices into a smooth, uniformly sampled closed centerline.
//
// Each vertex is [x, z, height, cornerRadius, options?]. Straights are joined by true arcs, so the
// radius of every hairpin is authored exactly. A small circular Gaussian then turns the hard
// straight/arc joints into clothoid-like transitions.
//
// Frame convention, used everywhere: heading h gives tangent (sin h, cos h) in (x, z) and
// left normal (cos h, -sin h). Positive curvature, steering and yaw rate all mean "left".

import { clamp, lerp, wrapAngle } from '../core/math.js';

const FINE_STEP = 0.5;

function gaussianSmoothClosed(values, sigmaSamples) {
  const n = values.length;
  const radius = Math.max(1, Math.ceil(sigmaSamples * 3));
  const kernel = [];
  let total = 0;
  for (let k = -radius; k <= radius; k++) {
    const w = Math.exp(-(k * k) / (2 * sigmaSamples * sigmaSamples));
    kernel.push(w);
    total += w;
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += kernel[k + radius] * values[(((i + k) % n) + n) % n];
    out[i] = sum / total;
  }
  return out;
}

/** Straight + arc polyline at ~0.5 m spacing. Also returns the arc length of each vertex's apex. */
function roundPolyline(vertices) {
  const count = vertices.length;
  const corners = vertices.map((v, i) => {
    const p = vertices[(i + count - 1) % count];
    const q = vertices[(i + 1) % count];
    const inLen = Math.hypot(v[0] - p[0], v[1] - p[1]);
    const outLen = Math.hypot(q[0] - v[0], q[1] - v[1]);
    const din = [(v[0] - p[0]) / inLen, (v[1] - p[1]) / inLen];
    const dout = [(q[0] - v[0]) / outLen, (q[1] - v[1]) / outLen];
    const turn = wrapAngle(Math.atan2(dout[0], dout[1]) - Math.atan2(din[0], din[1]));
    return { v, din, dout, turn, radius: v[3], tangent: v[3] * Math.tan(Math.abs(turn) / 2), outLen };
  });
  const overlaps = corners.flatMap((c, i) => {
    const need = c.tangent + corners[(i + 1) % count].tangent;
    return need > c.outLen + 0.01 ? [`${i}-${(i + 1) % count} (need ${need.toFixed(1)} m, have ${c.outLen.toFixed(1)} m)`] : [];
  });
  if (overlaps.length) throw new Error(`Track corners overlap: ${overlaps.join(', ')}`);

  const xs = [];
  const zs = [];
  const apexIndex = [];
  const pushLine = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.round(len / FINE_STEP));
    for (let k = 0; k < steps; k++) {
      xs.push(lerp(x0, x1, k / steps));
      zs.push(lerp(z0, z1, k / steps));
    }
  };
  corners.forEach((c, i) => {
    const h0 = Math.atan2(c.din[0], c.din[1]);
    const side = Math.sign(c.turn) || 1;
    const sx = c.v[0] - c.din[0] * c.tangent;
    const sz = c.v[1] - c.din[1] * c.tangent;
    const cx = sx + Math.cos(h0) * side * c.radius;
    const cz = sz - Math.sin(h0) * side * c.radius;
    const steps = Math.max(2, Math.round((Math.abs(c.turn) * c.radius) / FINE_STEP));
    const base = xs.length;
    for (let k = 0; k < steps; k++) {
      const h = h0 + (c.turn * k) / steps;
      xs.push(cx - Math.cos(h) * side * c.radius);
      zs.push(cz + Math.sin(h) * side * c.radius);
    }
    apexIndex.push(base + Math.floor(steps / 2));
    const next = corners[(i + 1) % count];
    pushLine(
      c.v[0] + c.dout[0] * c.tangent, c.v[1] + c.dout[1] * c.tangent,
      next.v[0] - next.din[0] * next.tangent, next.v[1] - next.din[1] * next.tangent,
    );
  });
  return { xs, zs, apexIndex };
}

/** Linear interpolation of a per-vertex value over fine sample indices. */
function spreadVertexValue(values, apexIndex, n) {
  const out = new Float64Array(n);
  const count = values.length;
  for (let i = 0; i < count; i++) {
    const a = apexIndex[i];
    let b = apexIndex[(i + 1) % count];
    if (b <= a) b += n;
    for (let k = a; k < b; k++) out[k % n] = lerp(values[i], values[(i + 1) % count], (k - a) / (b - a));
  }
  return out;
}

export function buildCenterline(def, step = 1.5) {
  const { xs, zs, apexIndex } = roundPolyline(def.vertices);
  const fineN = xs.length;
  const sigma = (def.transition ?? 4) / FINE_STEP;
  const fx = gaussianSmoothClosed(xs, sigma);
  const fz = gaussianSmoothClosed(zs, sigma);
  const heights = spreadVertexValue(def.vertices.map((v) => v[2]), apexIndex, fineN);
  const fy = gaussianSmoothClosed(heights, 22 / FINE_STEP);
  const widths = spreadVertexValue(def.vertices.map((v) => v[4]?.half ?? def.half), apexIndex, fineN);
  const fw = gaussianSmoothClosed(widths, 12 / FINE_STEP);
  const banks = spreadVertexValue(def.vertices.map((v) => v[4]?.bank ?? 0), apexIndex, fineN);
  const fb = gaussianSmoothClosed(banks, 10 / FINE_STEP);

  // Horizontal arc length of the fine samples.
  const dist = new Float64Array(fineN + 1);
  for (let i = 0; i < fineN; i++) {
    const j = (i + 1) % fineN;
    dist[i + 1] = dist[i] + Math.hypot(fx[j] - fx[i], fz[j] - fz[i]);
  }
  const length = dist[fineN];
  const n = Math.round(length / step);
  const ds = length / n;

  const line = {
    n, ds, length,
    x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n),
    heading: new Float64Array(n), curvature: new Float64Array(n), slope: new Float64Array(n),
    bank: new Float64Array(n), half: new Float64Array(n), crest: new Float64Array(n),
    vertexS: apexIndex.map((i) => dist[i]),
  };
  const bankExtra = new Float64Array(n);
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds;
    while (dist[cursor + 1] < s) cursor++;
    const t = (s - dist[cursor]) / (dist[cursor + 1] - dist[cursor]);
    const j = (cursor + 1) % fineN;
    line.x[i] = lerp(fx[cursor], fx[j], t);
    line.y[i] = lerp(fy[cursor], fy[j], t);
    line.z[i] = lerp(fz[cursor], fz[j], t);
    line.half[i] = lerp(fw[cursor], fw[j], t);
    bankExtra[i] = lerp(fb[cursor], fb[j], t);
  }
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n;
    const q = (i + 1) % n;
    line.heading[i] = Math.atan2(line.x[q] - line.x[p], line.z[q] - line.z[p]);
    line.slope[i] = (line.y[q] - line.y[p]) / (2 * ds);
  }
  const rawCurvature = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    rawCurvature[i] = wrapAngle(line.heading[(i + 1) % n] - line.heading[(i + n - 1) % n]) / (2 * ds);
    line.crest[i] = (line.slope[(i + 1) % n] - line.slope[(i + n - 1) % n]) / (2 * ds);
  }
  line.curvature = gaussianSmoothClosed(rawCurvature, 2 / ds);
  const autoBank = def.bankMax ?? 0.06;
  const bankTarget = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    bankTarget[i] = clamp(line.curvature[i] * (def.bankGain ?? 2), -autoBank, autoBank)
      + Math.sign(line.curvature[i]) * bankExtra[i];
  }
  line.bank = gaussianSmoothClosed(bankTarget, 8 / ds);
  return line;
}
