// Rock faces beside the road and loose boulders on the slopes. Shapes come from noise, the surface from
// two photographs; brightness doubles as relief, so headlights catch the cracks.

import * as THREE from 'three';
import { createRng, fbm2, lerp, smoothstep } from '../core/math.js';
import { SEA_LEVEL } from '../track/heightfield.js';
import { getTexture } from './assets.js';
import { withBakedLight } from './lighting.js';
import { surface } from './surface.js';

const TILE = 5.2; // metres covered by one repeat of the cliff photo

function rockMaterial(shared, name, bump) {
  const photo = getTexture(name);
  return withBakedLight(surface({
    color: photo ? '#b9b6b0' : '#5b5751', map: photo, bumpMap: photo, bumpScale: bump, roughness: 0.82, metalness: 0,
  }), shared);
}

/** A natural face for a 'cliff' zone: leans back, bulges, tapers at both ends and runs into the hill. */
export function buildCliff(track, zone, shared, field) {
  const side = zone.side === 'left' ? 1 : -1;
  const span = track.deltaS(zone.s0, zone.s1);
  const columns = Math.ceil(span / 1.1);
  const rows = 14;
  const position = [];
  const uv = [];
  const index = [];
  const p = {};
  for (let i = 0; i <= columns; i++) {
    const along = (i / columns) * span;
    const s = zone.s0 + along;
    const ends = smoothstep(0, 12, along) * (1 - smoothstep(span - 12, span, along));
    const tall = (5.4 + 4.6 * fbm2(s * 0.055, side * 3 + 11, 3)) * (0.12 + 0.88 * ends);
    track.toWorld(s, 0, p);
    const { rail } = p;
    const foot = track.toWorld(s, side * rail, {}).y - 0.5;
    for (let r = 0; r <= rows; r++) {
      const v = Math.min(1, r / (rows - 1));
      const y = v * (tall + 0.5);
      // Ledges: the noise is stretched along the road, so strata read as layers.
      const bulge = (fbm2(s * 0.16 + 5, y * 0.34 + 2, 4) - 0.5) * 2.6 + (fbm2(s * 0.6, y * 0.9 + 9, 2) - 0.5) * 0.7;
      let d = rail + 0.95 + y * 0.2 + Math.max(-0.6, bulge) * smoothstep(0, 1.4, y);
      if (r === rows) d += 6;
      const w = track.toWorld(s, side * d, {});
      position.push(w.x, foot + y + (r === rows ? 0.4 : 0), w.z);
      uv.push((along * side) / TILE, (y + (r === rows ? 5 : 0)) / TILE);
    }
  }
  const stride = rows + 1;
  for (let i = 0; i < columns; i++) {
    for (let r = 0; r < rows; r++) {
      const a = i * stride + r;
      const b = a + stride;
      if (side > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(field.bakeGeometry(g), rockMaterial(shared, track.def.scenery === 'coast' ? 'basalt.webp' : 'cliff.webp', 5));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function boulderGeometry(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const broad = fbm2(v.x * 1.1 + seed, v.y * 1.1 + v.z * 0.9 + seed * 2, 3);
    const chips = Math.abs(fbm2(v.x * 2.6 + v.y * 1.7 + seed, v.z * 2.6 - v.y * 1.3, 2) - 0.5);
    const r = 0.72 + broad * 0.62 - chips * 0.45;
    // Wrapped sideways, flattened on top: good enough for a photo of rough stone.
    uv.set([(Math.atan2(v.x, v.z) / Math.PI) * 1.0, v.y * 0.55 + 0.5], i * 2);
    p.setXYZ(i, v.x * r * 1.25, v.y * r * 0.82, v.z * r);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function scatterRocks(group, track, terrain, shared, field, keepOut, total, detail = 5) {
  const rng = createRng(808);
  const coast = track.def.scenery === 'coast';
  const material = rockMaterial(shared, 'boulder.webp', 3);
  const object = new THREE.Object3D();
  for (let kind = 0; kind < 3; kind++) {
    const items = [];
    for (let tries = 0; tries < total * 8 && items.length < total / 3; tries++) {
      const s = rng() * track.length;
      const side = rng() < 0.5 ? -1 : 1;
      const edge = track.valueAt(track.half, s) + track.railGap;
      const p = track.toWorld(s, side * (edge + 2.6 + rng() ** 2 * 45));
      if (terrain.distanceAt(p.x, p.z) < edge + 2.2 || track.walled(s, side) || keepOut.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 17)) continue;
      items.push({ x: p.x, z: p.z, size: lerp(0.35, 1.7, rng() ** 2.4) });
    }
    // Big ones stand in the surf.
    for (let tries = 0, placed = 0; coast && tries < 4000 && placed < 46; tries++) {
      const s = rng() * track.length;
      const p = track.toWorld(s, 14 + rng() * 75);
      const y = terrain.heightAt(p.x, p.z);
      if (y > SEA_LEVEL + 1.5 || y < SEA_LEVEL - 7 || track.inZone(s, 'harbour') || track.inZone(s, 'bridge') || terrain.distanceAt(p.x, p.z) < 16) continue;
      items.push({ x: p.x, z: p.z, size: lerp(1.6, 6.5, rng() ** 1.8) });
      placed++;
    }
    if (!items.length) continue;
    const mesh = new THREE.InstancedMesh(boulderGeometry(kind * 7.3 + 1, detail), material, items.length);
    const light = new Float32Array(items.length * 3);
    items.forEach(({ x, z, size }, i) => {
      const y = terrain.heightAt(x, z) - size * 0.18;
      object.position.set(x, y, z);
      object.rotation.set((rng() - 0.5) * 0.5, rng() * 6.3, (rng() - 0.5) * 0.5);
      object.scale.setScalar(size);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      field.bake(x, y + size, z, 0, 0.4, 0, light, i * 3);
    });
    mesh.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}
