// Old concrete, and what grows on it: moss in patches over walls, ivy hanging from their edges.

import * as THREE from 'three';
import { createRng } from '../core/math.js';
import { getTexture } from './assets.js';
import { NOISE_GLSL } from './glsl.js';
import { withBakedLight } from './lighting.js';

export function concreteMaterial(shared, { mossy = false } = {}) {
  const cast = getTexture('concrete.webp');
  const moss = mossy && cast ? getTexture('moss.webp') : null;
  return withBakedLight(new THREE.MeshStandardMaterial({
    color: cast ? '#a9a69d' : '#6b6a64', map: cast, bumpMap: cast, bumpScale: 3, roughness: 0.92, side: THREE.DoubleSide,
  }), shared, moss ? function mossyConcrete(shader) {
    shader.uniforms.uMoss = { value: moss };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nuniform sampler2D uMoss; varying vec3 vWall;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 w = vec2(vWall.x + vWall.z * .7, vWall.y);
        float grown = vnoise(w * vec2(.09, .3)) * .6 + vnoise(w * .75) * .28 + vnoise(w * 3.1) * .12;
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uMoss, vMapUv * 1.3).rgb * .8, smoothstep(.5, .6, grown));`);
  } : null);
}

/** The inside of a tunnel: tiles at the bottom, sooty concrete above. */
export function tunnelMaterial(shared) {
  const map = getTexture('tunnel.webp');
  if (!map) return concreteMaterial(shared);
  return withBakedLight(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, color: '#a8a49a', roughness: 0.75, side: THREE.DoubleSide }), shared);
}

/** Ivy cards. Each spot is { x, y, z, yaw, width }: the middle of the top edge and the direction it faces. */
export function hangIvy(group, spots, shared, field) {
  const map = getTexture('ivy.webp');
  if (!map || !spots.length) return;
  const rng = createRng(4242);
  const card = new THREE.PlaneGeometry(1, 0.477).translate(0, -0.238, 0);
  const mesh = new THREE.InstancedMesh(card, withBakedLight(new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide }), shared), spots.length);
  const light = new Float32Array(spots.length * 3);
  const object = new THREE.Object3D();
  spots.forEach(({ x, y, z, yaw, width }, i) => {
    object.position.set(x, y + 0.12, z);
    object.rotation.set(-0.06, yaw, 0, 'YXZ');
    object.scale.set(width * (rng() < 0.5 ? -1 : 1), width * (0.8 + rng() * 0.4), 1);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
    const shade = 0.55 + rng() * 0.25;
    mesh.setColorAt(i, new THREE.Color(shade, shade, shade * 0.92));
    field.bake(x, y - 0.6, z, Math.sin(yaw) * 0.8, 0.2, Math.cos(yaw) * 0.8, light, i * 3);
  });
  mesh.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
  mesh.computeBoundingSphere();
  group.add(mesh);
}
