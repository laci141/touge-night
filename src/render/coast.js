// What stands along the sea: the lighthouse on the cape, fishing boats, wave breakers and shore rocks.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';
import { barrelGeometry } from './models.js';

const plain = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

/** Bakes lamp light into geometry that is already in world space. */
function place(group, field, geometry, matrix, material) {
  geometry.applyMatrix4(matrix);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(field.bakeGeometry(geometry), material);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildLighthouse(group, at, lit, field, shared, switches) {
  const matrix = new THREE.Matrix4().makeRotationY(at.heading).setPosition(at.x, at.y, at.z);
  const white = lit({ color: '#aeaca4', roughness: 0.8 });
  const red = lit({ color: '#8c1c12', roughness: 0.55 });
  const tube = (r1, r0, h, y, sides = 28) => new THREE.CylinderGeometry(r1, r0, h, sides).translate(0, y, 0);
  place(group, field, plain([tube(4.6, 5, 7, -3), tube(1.75, 2.5, 13, 6.8), new THREE.BoxGeometry(6, 3, 4.4).translate(4.4, 1.7, 0)]), matrix, white);
  place(group, field, plain([tube(2.35, 2.1, 0.5, 13.5), new THREE.TorusGeometry(2.25, 0.05, 6, 30).rotateX(Math.PI / 2).translate(0, 14.6, 0), tube(0.12, 1.65, 1.3, 17),
    new THREE.CylinderGeometry(2.62, 2.62, 1.6, 28, 1, true).translate(0, 3.4, 0).scale(0.93, 1, 0.93), new THREE.BoxGeometry(6.4, 0.3, 4.8).translate(4.4, 3.3, 0)]), matrix, red);
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff0c8' });
  switches.push({ material: lamp, night: 5, day: 0.7 });
  const glass = new THREE.Mesh(tube(1.25, 1.25, 2.3, 15.1, 16), lamp);
  glass.applyMatrix4(matrix);
  group.add(glass);

  // Two beams sweep the bay. They turn in the shader, so the mesh itself can stay frozen.
  const cone = (turn) => new THREE.CylinderGeometry(0.5, 13, 190, 20, 1, true).rotateZ(Math.PI / 2).translate(95, 0, 0).rotateY(turn);
  const beam = new THREE.Mesh(mergeGeometries([cone(0), cone(Math.PI)]), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uGain: shared.uLampGain },
    vertexShader: `uniform float uTime; varying float vOut; varying vec3 vN, vV;
      void main(){ float a = uTime * .55, c = cos(a), s = sin(a); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        vec4 w = modelMatrix * vec4(turn * position, 1.); vOut = length(position.xz) / 190.; vN = turn * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uGain; varying float vOut; varying vec3 vN, vV;
      void main(){ float rim = abs(dot(normalize(vN), normalize(vV))); float a = rim * rim * (1. - vOut) * (1. - vOut) * smoothstep(4., 30., length(vV)) * uGain;
        gl_FragColor = vec4(vec3(1., .93, .74) * a * .16, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  beam.position.set(at.x, at.y + 15.1, at.z);
  beam.frustumCulled = false;
  beam.renderOrder = 4;
  group.add(beam);
}

/** Small fishing boat, about nine metres long, bow towards +Z. */
function hull() {
  const position = [];
  const stations = [[-4.4, 1.25, 1.05], [-2, 1.45, 1], [1, 1.4, 1.1], [3, 0.95, 1.4], [4.8, 0.06, 1.9]];
  const ring = ([z, w, h]) => [[-w, h, z], [-w * 0.72, -0.5, z * 0.96], [w * 0.72, -0.5, z * 0.96], [w, h, z]];
  const quad = (a, b, c, d) => position.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < stations.length - 1; i++) {
    const a = ring(stations[i]);
    const b = ring(stations[i + 1]);
    for (let k = 0; k < 3; k++) quad(a[k], b[k], b[k + 1], a[k + 1]);
    const deck = (r, j) => [r[j][0], r[j][1] - 0.28, r[j][2]];
    quad(deck(a, 3), deck(b, 3), deck(b, 0), deck(a, 0));
  }
  const stern = ring(stations[0]);
  quad(stern[0], stern[1], stern[2], stern[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

export function buildHarbour(group, track, zone, side, lit, field, concrete, switches) {
  const span = track.deltaS(zone.s0, zone.s1);
  const rng = createRng(515);
  const bare = (g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
  const box = (w, h, d, x, y, z) => bare(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const white = lit({ color: '#cfd3d2', roughness: 0.5, side: THREE.DoubleSide });
  const blue = lit({ color: '#1f4a78', roughness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3b0' });
  switches.push({ material: glow, night: 2.6, day: 0.5 });
  for (let i = 0; i < 6; i++) {
    const s = zone.s0 + span * (0.06 + i * 0.075);
    const p = track.toWorld(s, 0);
    const w = track.toWorld(s, side * (p.rail + 21 + rng() * 9));
    const matrix = new THREE.Matrix4().makeRotationY(w.heading + (rng() - 0.5) * 0.7 + (i % 2) * Math.PI).setPosition(w.x, 0.1, w.z);
    place(group, field, mergeGeometries([hull(), box(1.7, 1.5, 2.2, 0, 1.5, -1.6)]), matrix, white);
    place(group, field, mergeGeometries([box(2, 0.16, 2.6, 0, 2.32, -1.6), box(0.1, 3.6, 0.1, 0, 3.6, -0.3), box(0.08, 0.08, 4.4, 0, 4.4, 1.4), box(0.08, 3.4, 0.08, 0, 2.7, 3.5)]), matrix, blue);
    const bulbs = new THREE.Mesh(mergeGeometries([-0.6, 0.4, 1.4, 2.4, 3.4].map((z) => box(0.2, 0.26, 0.2, 0, 4.2, z))), glow);
    bulbs.applyMatrix4(matrix);
    group.add(bulbs);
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
