// Writes an SVG plan view of every circuit plus geometry checks. Usage: node tools/plot-tracks.mjs [tracks.svg]
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { TRACKS } from '../src/track/trackData.js';
import { Track } from '../src/track/track.js';

export function clearance(track) {
  let best = { gap: Infinity };
  const skip = Math.round(60 / track.ds);
  for (let i = 0; i < track.n; i += 2) {
    for (let j = i + skip; j < track.n; j += 2) {
      if (i + track.n - j < skip) continue;
      const gap = Math.hypot(track.x[i] - track.x[j], track.z[i] - track.z[j]) - track.half[i] - track.half[j] - 2 * track.railGap;
      if (gap < best.gap) best = { gap, i, j, dy: Math.abs(track.y[i] - track.y[j]) };
    }
  }
  return best;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let body = '';
  let ox = 0;
  for (const def of TRACKS) {
    const t = new Track(def);
    const minX = Math.min(...t.x), maxX = Math.max(...t.x), minZ = Math.min(...t.z), maxZ = Math.max(...t.z);
    const scale = 700 / Math.max(maxX - minX, maxZ - minZ);
    const pt = (x, z) => `${(ox + 40 + (x - minX) * scale).toFixed(1)},${(40 + (z - minZ) * scale).toFixed(1)}`;
    const ids = [...t.x.keys()];
    body += `<polygon points="${ids.map((i) => pt(t.x[i], t.z[i])).join(' ')}" fill="none" stroke="#889" stroke-width="${2 * t.half[0] * scale}"/>`;
    body += `<polygon points="${ids.map((i) => pt(t.x[i] + Math.cos(t.heading[i]) * t.lineD[i], t.z[i] - Math.sin(t.heading[i]) * t.lineD[i])).join(' ')}" fill="none" stroke="#e33" stroke-width="1.5"/>`;
    t.vertexS.forEach((s, i) => { const p = t.sample(s); const [x, y] = pt(p.x, p.z).split(','); body += `<text x="${+x + 9}" y="${y}" font-size="13">${i}</text>`; });
    const st = t.sample(t.startS); const [sx, sy] = pt(st.x, st.z).split(','); body += `<circle cx="${sx}" cy="${sy}" r="6" fill="green"/>`;
    const c = clearance(t);
    console.log(def.id, 'length', t.length.toFixed(0), 'min radius', (1 / Math.max(...t.curvature.map(Math.abs))).toFixed(1),
      'max grade', (100 * Math.max(...t.slope.map(Math.abs))).toFixed(1) + '%', 'min gap', c.gap.toFixed(1), `(s ${(c.i * t.ds).toFixed(0)} / ${(c.j * t.ds).toFixed(0)}, dy ${c.dy.toFixed(1)})`,
      'height', Math.min(...t.y).toFixed(0), Math.max(...t.y).toFixed(0), 'hairpins', t.corners().filter((k) => k.hairpin).length);
    ox += (maxX - minX) * scale + 90;
  }
  writeFileSync(process.argv[2] ?? 'tracks.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${ox}" height="800" style="background:#fff">${body}</svg>`);
}
