// Visible light: beams in front of the cars, cones and halos around street lamps, glare on tail lights.
// All of it is additive geometry without depth writes, brighter in rain, gone in daylight.

import * as THREE from 'three';
import { NOISE_GLSL } from './glsl.js';

const additive = (options) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...options });
const OUTPUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'; // directives need their own lines

/**
 * A headlight beam is a row of soft discs across its axis. Seen from behind, where the camera is, they
 * add up to a volume; a cone surface would vanish from exactly that angle.
 */
function beamGeometry(lamps) {
  const position = [];
  const data = [];
  const index = [];
  const slices = 13;
  for (const lamp of lamps) {
    for (let k = 0; k < slices; k++) {
      const z = 0.35 + 25 * ((k + 0.5) / slices) ** 1.5;
      const r = 0.12 + z * 0.15;
      const at = position.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        position.push(lamp.x * (1 + z * 0.02) + u * r * 1.25, lamp.y - z * 0.012 + v * r * 0.72, lamp.z + z);
        data.push(u, v, z);
      }
      index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aData', new THREE.Float32BufferAttribute(data, 3));
  g.setIndex(index);
  return g;
}

export class LightEffects {
  constructor(shared) {
    this.shared = shared;
    this.haze = { value: 0 };
    this.volumes = true; // beams and lamp cones; halos stay on every quality level
    this.beams = new Map();
    // Rivals get thinner beams that fade well before the lens, because several of them add up.
    [this.beamMaterial, this.rivalMaterial] = [[0.13, 0.6], [0.045, 5]].map(([gain, near]) => additive({
      side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uHaze: this.haze, uGain: { value: gain }, uNear: { value: near } },
      vertexShader: 'attribute vec3 aData; varying vec3 vData; varying vec3 vAt; varying float vUp; void main(){ vData = aData; vUp = position.y; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${NOISE_GLSL}
        uniform float uTime, uHaze, uGain, uNear; varying vec3 vData; varying vec3 vAt; varying float vUp;
        void main(){
          float r = dot(vData.xy, vData.xy); if (r > 1.) discard;
          float drift = .55 + .9 * vnoise(vAt.xz * .55 + vec2(uTime * .35, vAt.y * 1.3));
          float eye = smoothstep(uNear, uNear * 2. + 2.5, distance(cameraPosition, vAt));
          float a = pow(max(1. - r, .0001), 1.6) * exp(-vData.z * .115) * drift * eye * smoothstep(0., .5, vUp) * uHaze;
          gl_FragColor = vec4(vec3(1., .96, .86) * a * uGain, 1.);
          ${OUTPUT}
        }`,
    }));
    this.glareMaterial = additive({
      depthTest: true, uniforms: { uPower: { value: 1 }, uHaze: this.haze },
      vertexShader: `uniform float uPower; attribute float aSize; varying vec2 vUv; varying float vPower;
        void main(){ vUv = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.); float far = clamp(-c.z / 60., .35, 2.2);
          c.xy += vUv * aSize * far * uPower; c.z += .25; vPower = uPower; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform float uHaze; varying vec2 vUv; varying float vPower; void main(){ float r = length(vUv); float a = pow(max(.0001, 1. - r), 3.) * .5 + pow(max(.0001, 1. - abs(vUv.y) * 9.), 2.) * pow(max(.0001, 1. - abs(vUv.x)), 2.) * .35; gl_FragColor = vec4(vec3(1., .07, .04) * a * vPower * uHaze, 1.); ${OUTPUT} }`,
    });
    this.glareQuad = new THREE.PlaneGeometry(1, 1);
  }

  /** @param strength 0 by day, 1 at night; rain makes the air visible */
  setConditions(headlights, rain) {
    this.haze.value = headlights < 0.3 ? 0 : headlights * (0.62 + rain * 0.75);
    if (this.cones) this.cones.visible = this.volumes;
    if (this.lampUniforms) this.lampUniforms.uGain.value = this.shared.uLampGain.value * (0.75 + rain * 0.6);
  }

  /** Fits a car with beams and tail glare; they follow its root and need no further care. */
  attach(model, rival = false) {
    const { headlamps, taillamps } = model.geometry;
    const id = model.spec.id;
    if (!this.beams.has(id)) this.beams.set(id, beamGeometry(headlamps));
    const beam = new THREE.Mesh(this.beams.get(id), rival ? this.rivalMaterial : this.beamMaterial);
    beam.renderOrder = 6;
    beam.frustumCulled = false;
    const glare = new THREE.InstancedMesh(this.glareQuad.clone(), this.glareMaterial.clone(), taillamps.length);
    glare.material.uniforms.uHaze = this.haze;
    const matrix = new THREE.Matrix4();
    taillamps.forEach((p, i) => glare.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)));
    glare.geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(taillamps.length).fill(1.05), 1));
    glare.renderOrder = 7;
    glare.frustumCulled = false;
    model.sprung.add(beam, glare);
    model.ownGeometry.push(glare.geometry);
    model.materials.push(glare.material);
    model.glare = glare.material.uniforms.uPower;
    if (this.volumes) model.beam = beam;
    else beam.visible = false;
  }

  /** Halos on every strong lamp and cones under the street lamps. Rebuilt for each circuit. */
  buildLamps(group, field) {
    this.cones = null;
    this.lampUniforms = { uGain: { value: 1 }, uTime: this.shared.uTime };
    const lamps = field.lamps.filter((l) => l.power >= 2 && l.halo);
    if (!lamps.length) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), additive({
      uniforms: this.lampUniforms,
      vertexShader: `varying vec2 vUv; varying vec3 vC; varying float vFade; void main(){ vUv = uv * 2. - 1.; vC = instanceColor; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.); float d = -c.z;
        vFade = smoothstep(3., 12., d) * (1. - smoothstep(180., 320., d)); c.xy += vUv * instanceMatrix[0].x * (1. + d * .012); c.z += .5; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform float uGain; varying vec2 vUv; varying vec3 vC; varying float vFade; void main(){ float r = length(vUv); if (r > 1.) discard; float a = pow(max(1. - r, .0001), 3.4) * .55 + pow(max(1. - r, .0001), 14.) * 1.6; gl_FragColor = vec4(vC * a * uGain * vFade, 1.); ${OUTPUT} }`,
    }), lamps.length);
    lamps.forEach((l, i) => {
      const size = 0.9 + Math.sqrt(l.power) * 0.62;
      halo.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(l.x, l.y, l.z));
      halo.setColorAt(i, color.setRGB(l.r, l.g, l.b));
    });
    const heads = field.lamps.filter((l) => l.power >= 5 && l.range > 30);
    const cone = new THREE.CylinderGeometry(0.18, 3.5, 6.4, 28, 1, true).translate(0, -3.2, 0);
    const cones = new THREE.InstancedMesh(cone, additive({
      side: THREE.DoubleSide, uniforms: this.lampUniforms,
      vertexShader: `varying float vDown; varying vec3 vC, vN, vV; varying vec3 vAt; void main(){ vDown = -position.y / 6.4; vC = instanceColor; vec4 w = instanceMatrix * vec4(position, 1.); vAt = w.xyz; vN = normalize(normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${NOISE_GLSL}
        uniform float uGain, uTime; varying float vDown; varying vec3 vC, vN, vV; varying vec3 vAt;
        void main(){ float d = length(vV); float soft = pow(max(abs(dot(normalize(vN), vV / max(d, .01))), .0001), 2.2);
          float drift = .6 + .8 * vnoise(vAt.xy * .5 + vec2(uTime * .22, vAt.z * .5));
          float a = soft * pow(clamp(1. - vDown, .0001, 1.), 1.35) * drift * smoothstep(1.5, 7., d) * (1. - smoothstep(110., 190., d));
          gl_FragColor = vec4(vC * a * .2 * uGain, 1.); ${OUTPUT} }`,
    }), Math.max(1, heads.length));
    cones.count = heads.length;
    heads.forEach((l, i) => {
      cones.setMatrixAt(i, matrix.makeTranslation(l.x, l.y, l.z));
      cones.setColorAt(i, color.setRGB(l.r, l.g, l.b));
    });
    cones.visible = this.volumes;
    this.cones = cones;
    for (const mesh of [halo, cones]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      group.add(mesh);
    }
  }
}
