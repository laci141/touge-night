// The lighthouse on the cape: one photo wrapped round a turned shape. The outline was measured on the
// photo by tools/assets/cut-lighthouse.py.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTexture } from './assets.js';

const PHOTO = { width: 268, height: 1028, axis: 134, ground: 1016, scale: 1 / 52 };
// [picture row, half width], from the ground up
const TOWER = [[1016, 128], [1000, 127], [990, 122], [960, 120], [880, 116], [800, 112], [720, 108], [640, 103], [560, 98], [480, 94], [392, 90], [372, 92], [350, 94], [336, 102], [316, 121], [300, 120], [289, 114], [286, 76], [216, 76], [204, 74], [194, 61]];
const LANTERN = [[194, 61], [132, 61]];
const DOME = [[132, 66], [120, 62], [108, 56], [96, 50], [84, 40], [72, 20], [60, 14], [48, 12], [36, 10], [22, 3], [6, 1]];
const RAILING = [[289, 113], [212, 113]];
export const LAMP_HEIGHT = (PHOTO.ground - 160) * PHOTO.scale;

/** Turns an outline round the vertical axis. Front and back show the same half of the photo. */
function turned(outline, sides = 36) {
  const position = [];
  const uv = [];
  const index = [];
  outline.forEach(([row, half], r) => {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      position.push(Math.sin(a) * half * PHOTO.scale, (PHOTO.ground - row) * PHOTO.scale, Math.cos(a) * half * PHOTO.scale);
      uv.push((PHOTO.axis + Math.sin(a) * (half - 3)) / PHOTO.width, 1 - row / PHOTO.height);
      if (r && i) { const q = r * (sides + 1) + i; const p = q - sides - 1; index.push(p - 1, p, q, p - 1, q, q - 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function buildLighthouse(group, at, lit, field, shared, switches) {
  const map = getTexture('lighthouse.webp');
  const matrix = new THREE.Matrix4().makeRotationY(at.yaw).setPosition(at.x, at.y, at.z);
  const add = (geometry, material, bake = true) => {
    geometry.applyMatrix4(matrix);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(bake ? field.bakeGeometry(geometry) : geometry, material);
    mesh.castShadow = bake;
    group.add(mesh);
  };
  add(new THREE.CylinderGeometry(3.4, 4, 7, 24).translate(0, -3.5, 0), lit({ color: '#8d8a82', roughness: 0.9 }));
  add(mergeGeometries([turned(TOWER), turned(DOME)]), lit({ map, color: map ? '#c4c2bc' : '#aeaca4', roughness: 0.8 }));
  if (map) add(turned(RAILING), lit({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }));
  const lamp = new THREE.MeshBasicMaterial({ map, color: '#fff0c8' });
  switches.push({ set: (night) => lamp.color.set('#fff0c8').multiplyScalar(0.8 + 5 * night) });
  add(turned(LANTERN), lamp, false);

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
  beam.position.set(at.x, at.y + LAMP_HEIGHT, at.z);
  beam.frustumCulled = false;
  beam.renderOrder = 4;
  group.add(beam);
}
