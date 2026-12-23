// What stands along the sea: fishing boats, barrels, wave breakers and the radio telescope on the hill.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';
import { barrelGeometry, packedModel } from './models.js';

/** Bakes lamp light into geometry that is already in world space. */
function place(group, field, geometry, matrix, material) {
  geometry.applyMatrix4(matrix);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(field.bakeGeometry(geometry), material);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildHarbour(group, track, zone, side, lit, field, concrete, switches) {
  const span = track.deltaS(zone.s0, zone.s1);
  const rng = createRng(515);
  const bare = (g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
  const box = (w, h, d, x, y, z) => bare(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const picture = getTexture('boat.webp');
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3b0' });
  switches.push({ material: glow, night: 2.6, day: 0.5 });
  if (picture && packedModel('boat')) {
    const paint = lit({ map: picture, roughness: 0.5 });
    const second = getTexture('trawler.webp');
    const large = second && packedModel('trawler') ? lit({ map: second, roughness: 0.5 }) : null;
    const steel = lit({ color: '#b9bcbb', roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      const s = zone.s0 + span * (0.05 + i * 0.08);
      const p = track.toWorld(s, 0);
      const w = track.toWorld(s, side * (p.rail + 21 + rng() * 9));
      const matrix = new THREE.Matrix4().makeRotationY(w.heading + (rng() - 0.5) * 0.7 + (i % 2) * Math.PI).setPosition(w.x, -0.45, w.z);
      if (large && i % 2) {
        // The larger boat: mast, boom and a row of squid lamps over the working deck.
        place(group, field, packedModel('trawler').toNonIndexed(), matrix, large);
        place(group, field, mergeGeometries([box(0.11, 3.1, 0.13, 0, 3.6, -0.75), box(0.08, 1.7, 0.08, 0, 2.7, -5), box(0.05, 0.05, 4.4, 0, 3.5, -2.9)]), matrix, steel);
        const row = new THREE.Mesh(mergeGeometries([-1.4, -2.1, -2.8, -3.5, -4.2].map((z) => bare(new THREE.SphereGeometry(0.13, 10, 8).translate(0, 3.3, z)))), glow);
        row.applyMatrix4(matrix);
        group.add(row);
        continue;
      }
      place(group, field, packedModel('boat').toNonIndexed(), matrix, paint);
      // The mast with its squid lamps is too thin for the carved model.
      place(group, field, mergeGeometries([box(0.1, 1.15, 0.12, 0, 3.2, -1.35), box(1.6, 0.05, 0.05, 0, 3.42, -1.7), box(0.05, 0.05, 0.4, 0, 3.42, -1.5)]), matrix, steel);
      const bulbs = new THREE.Mesh(mergeGeometries([-0.66, -0.24, 0.24, 0.66].map((x) => bare(new THREE.SphereGeometry(0.15, 10, 8).translate(x, 3.6, -1.7)))), glow);
      bulbs.applyMatrix4(matrix);
      group.add(bulbs);
    }
  }

  // Fuel barrels on the quay.
  const paint = getTexture('barrel.webp');
  if (paint) {
    for (let i = 0; i < 9; i++) {
      const s = zone.s0 + span * (0.05 + 0.075 * Math.floor(i / 3) * 2) + rng() * 2.4;
      const p = track.toWorld(s, 0);
      const w = track.toWorld(s, side * (p.rail + 1.5 + rng() * 1.5));
      place(group, field, mergeGeometries(barrelGeometry()), new THREE.Matrix4().makeRotationY(rng() * 6).setPosition(w.x, w.y - 0.55, w.z), lit({ map: paint, roughness: 0.55 }));
    }
  }

  // Four-legged concrete wave breakers, heaped along the outer half.
  const legs = [[0, 1, 0], [0.943, -0.333, 0], [-0.471, -0.333, 0.816], [-0.471, -0.333, -0.816]].map(([x, y, z]) => {
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());
    return new THREE.CylinderGeometry(0.34, 0.56, 1.5, 9).translate(0, 0.75, 0).applyQuaternion(turn);
  });
  const items = [];
  for (let along = span * 0.5; along < span - 4; along += 2.1) for (const out of [9.5, 12, 14.5]) items.push([zone.s0 + along + rng() * 1.2, out + rng() * 1.3, (14.5 - out) * 0.24]);
  const mesh = new THREE.InstancedMesh(mergeGeometries(legs), concrete, items.length);
  const light = new Float32Array(items.length * 3);
  const object = new THREE.Object3D();
  items.forEach(([s, out, up], i) => {
    const p = track.toWorld(s, 0);
    const w = track.toWorld(s, side * (p.rail + out));
    object.position.set(w.x, 0.5 + up + rng() * 0.5, w.z);
    object.rotation.set(rng() * 6.3, rng() * 6.3, rng() * 6.3);
    object.scale.setScalar(1.15 + rng() * 0.35);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
    field.bake(w.x, 1.5, w.z, 0, 0.8, 0, light, i * 3);
  });
  mesh.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

/** A radio telescope on the highest ground inside the circuit: one photo that always turns to the viewer. */
export function buildObservatory(group, track, terrain, lit, field, switches) {
  const map = getTexture('dish.webp');
  if (!map) return;
  let best = { score: -Infinity };
  for (let z = terrain.minZ; z < terrain.minZ + terrain.rows * terrain.cell; z += 12) {
    for (let x = terrain.minX; x < terrain.minX + terrain.cols * terrain.cell; x += 12) {
      const away = terrain.distanceAt(x, z);
      const y = terrain.heightAt(x, z);
      if (away > 55 && y > best.score) best = { x, y, z, score: y };
    }
  }
  const tall = 34;
  const material = lit({ map, alphaTest: 0.5, roughness: 0.9, color: '#c9c7c0' });
  const bake = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    bake(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 eye = normalize(cameraPosition.xz - modelMatrix[3].xz); transformed = vec3(eye.y * position.x, position.y, -eye.x * position.x);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(.15, .75, .4));');
  };
  material.customProgramCacheKey = () => 'baked-observatory';
  const width = (tall * map.image.width) / map.image.height;
  const card = new THREE.PlaneGeometry(width, tall).translate(0, tall / 2, 0);
  card.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(12).fill(0.16), 3));
  const mesh = new THREE.Mesh(card, material);
  mesh.position.set(best.x, best.y - 1.5, best.z);
  mesh.frustumCulled = false;
  group.add(mesh);
  const warning = new THREE.MeshBasicMaterial({ color: '#ff2a1c' });
  switches.push({ set: (night) => warning.color.setRGB(0.4 + 5 * night, 0.05 + 0.2 * night, 0.04 + 0.12 * night) });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), warning);
  lamp.position.set(best.x, best.y + tall - 1.2, best.z);
  group.add(lamp);
}
