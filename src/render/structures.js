// Roads that leave the ground: a red arch bridge over an inlet and a tunnel through a headland.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tunnelMaterial } from './concrete.js';
import { extrudeAlong } from './trackMesh.js';

const flat = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; }));

export function buildBridge(group, track, zone, { from, to }, lit, field, concrete) {
  const add = (geometry, material) => {
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(field.bakeGeometry(geometry), material);
    mesh.castShadow = true;
    group.add(mesh);
  };
  const base = track.def.half + track.railGap;
  for (const side of [-1, 1]) add(extrudeAlong(track, side, [[-0.1, -0.03], [1.3, -0.03], [1.3, -1.2], [-2, -1.5], [-base, -1.5]], { from, to, step: 2 }), concrete);

  const span = track.deltaS(zone.s0, zone.s1);
  const rise = (u) => -4 + 19 * 4 * u * (1 - u);
  const at = (u, d, y) => { const p = track.toWorld(zone.s0 + u * span, d); return new THREE.Vector3(p.x, p.y + y, p.z); };
  const steel = [];
  const beam = (a, b, thick) => {
    const length = a.distanceTo(b);
    const g = new THREE.BoxGeometry(thick, thick, length);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().lerp(b, 0.5));
    steel.push(g.applyMatrix4(m));
  };
  const parts = 26;
  for (const side of [-1, 1]) {
    const d = side * (base + 0.95);
    for (let i = 0; i < parts; i++) {
      beam(at(i / parts, d, rise(i / parts)), at((i + 1) / parts, d, rise((i + 1) / parts)), 0.95);
      const u = i / parts;
      if (i && i % 2 === 0 && rise(u) > 1.5) beam(at(u, d, -0.6), at(u + 1e-4, d, rise(u)), 0.14);
    }
    for (let i = 0; i < 12; i++) beam(at(i / 12, side * (base + 1.32), -0.55), at((i + 1) / 12, side * (base + 1.32), -0.55), 0.5);
  }
  for (let i = 5; i <= parts - 5; i += 2) {
    const u = i / parts;
    beam(at(u, -base - 0.95, rise(u)), at(u, base + 0.95, rise(u)), 0.42);
    if (i < parts - 6) for (const k of [-1, 1]) beam(at(u, k * (base + 0.95), rise(u)), at(u + 2 / parts, -k * (base + 0.95), rise(u + 2 / parts)), 0.2);
  }
  add(flat(steel), lit({ color: '#931d10', roughness: 0.6, metalness: 0.1 }));
}

/** Cross-section of the tube: upright walls below, a half ellipse above. Runs from left to right. */
const arch = (half) => {
  const points = [[half, -0.4], [half, 3]];
  for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; points.push([Math.cos(a) * half, 3 + Math.sin(a) * 3.4]); }
  return [...points, [-half, 3], [-half, -0.4]];
};

/** `roofs` holds what the top-down camera has to look through. */
export function buildTunnel(roofs, track, { from, to }, field, shared, oldWall, earth, ivy) {
  const base = track.def.half + track.railGap;
  const profile = arch(base + 0.05);
  const tube = extrudeAlong(track, 1, profile.map(([x, y]) => [x - base, y]), { from, to, step: 2 });
  // The photo starts at the foot of both walls. Above its tiles it runs back and forth over plain concrete.
  const { uv: coords } = tube.attributes;
  const climb = [0];
  for (let i = 1; i < profile.length; i++) climb.push(climb[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  for (let i = 0; i < coords.count; i++) {
    const c = climb[i % profile.length];
    const v = Math.min(c, climb.at(-1) - c) / 4.7;
    const beyond = (v - 0.95) % 1.2;
    coords.setY(i, v < 0.95 ? v : beyond < 0.6 ? 0.95 - beyond : beyond - 0.25);
  }
  const lining = new THREE.Mesh(field.bakeGeometry(tube), tunnelMaterial(shared));
  const hill = new THREE.Mesh(field.bakeGeometry(extrudeAlong(track, 1, [[-2 * base - 9, 8.4], [-2 * base - 3, 9.6], [-base, 10.4], [3, 9.6], [9, 8.4]], { from, to, step: 2 })), earth);
  lining.castShadow = hill.castShadow = true;
  roofs.add(lining, hill);

  const wall = new THREE.Shape([[-base - 13, -3], [base + 13, -3], [base + 13, 6.5], [base + 6, 10.8], [-base - 6, 10.8], [-base - 13, 6.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  wall.holes.push(new THREE.Path(arch(base).map(([x, y]) => new THREE.Vector2(x, y))));
  for (const [s, turn] of [[from * track.ds, Math.PI], [to * track.ds, 0]]) {
    const p = track.toWorld(s, 0);
    const g = new THREE.ExtrudeGeometry(wall, { depth: 0.9, bevelEnabled: false });
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4.7, uv.getY(i) / 4.7);
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(p.heading + turn).setPosition(p.x, p.y, p.z));
    const portal = new THREE.Mesh(field.bakeGeometry(g), oldWall);
    portal.castShadow = true;
    roofs.add(portal);
    // The heading points into the tunnel at its near end, so the outer face looks the other way.
    const yaw = p.heading + turn;
    for (const [x, y, width] of [[-12.5, 8.7, 6.2], [-6, 10.8, 7], [0.8, 10.8, 6.4], [7, 10.6, 6.6], [13, 8.4, 6], [3.8, 10.8, 5]]) {
      ivy.push({ x: p.x + Math.cos(yaw) * x + Math.sin(yaw) * 0.98, y: p.y + y, z: p.z - Math.sin(yaw) * x + Math.cos(yaw) * 0.98, yaw, width });
    }
  }
}
