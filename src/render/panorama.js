// The far view: photographs on rings around the camera. Mountains stand at the back, a valley with a town
// lies in front of them, and a wooded ridge closes the view on one side. The rings travel with the camera,
// so they behave like something many kilometres away. One set of pictures, taken under a grey sky, serves
// every time of day: light, haze and the glow around the sun are added here.

import * as THREE from 'three';
import { smoothstep } from '../core/math.js';
import { getTexture } from './assets.js';
import { SEA_RADIUS } from './sea.js';

// eye     row of the picture that lies level with the viewer
// turns   how often the picture repeats around the circle
// haze    [at eye level, further down]
const LAYERS = [
  { file: 'range.webp', radius: 2700, turns: 4, eye: 122, offset: 0.1, haze: [0.42, 0.3] },
  { file: 'valley.webp', radius: 2400, turns: 4, eye: 28, offset: 0.55, haze: [0.62, 0.16] },
  { file: 'ridge.webp', radius: 2100, turns: 4, eye: 142, offset: 0.3, haze: [0.3, 0.2], partial: { centre: 2.2, stands: 0.7, gone: 2.5 } },
];
// Around a coastal circuit: open sea, with the mainland across the bay on one side.
const COAST = [
  { file: 'range.webp', radius: 2700, turns: 4, eye: 122, offset: 0.1, haze: [0.5, 0.4], partial: { centre: 1.35, stands: 0.5, gone: 1.5 } },
  { file: 'port.webp', radius: 2675, turns: 6, eye: 155, offset: 0.35, haze: [0.3, 0.3], partial: { centre: 0.95, stands: 0.5, gone: 1.1 }, lamps: true },
  { file: 'islands.webp', radius: 2650, turns: 4, eye: 84, offset: 0.2, haze: [0.34, 0.3], partial: { centre: 1.35 + Math.PI, stands: 1.8, gone: 2.5 } },
];

const VERTEX = `varying vec2 vUv; varying vec3 vDir;
  void main(){ vUv = uv; vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

const FRAGMENT = `
  uniform sampler2D uPhoto; uniform vec3 uLight, uAir, uHorizon, uGlow, uSunDir; uniform float uGlowPower, uRain, uMist, uSunk, uLamps; uniform vec2 uHaze;
  varying vec2 vUv; varying vec3 vDir;
  void main(){
    vec4 photo = texture2D(uPhoto, vUv);
    if (photo.a < .02) discard;
    vec3 d = normalize(vDir);
    // Above a sea of clouds only the peaks are left; the mist laps at their feet.
    if (uSunk > .5) photo.a *= smoothstep(-.05, -.012, d.y + .012 * sin(vUv.x * 61.) * sin(vUv.x * 23. + 1.));
    float toSun = dot(normalize(d.xz), normalize(uSunDir.xz));
    // Slopes across from the sun are lit from the front, those below it stand in their own shade.
    vec3 land = photo.rgb * uLight * (.95 - .4 * toSun);
    vec3 air = mix(uAir, uHorizon, .35) + uGlow * uGlowPower * .3 * pow(max(toSun, .0001), 4.);
    float haze = mix(uHaze.y, uHaze.x, exp(min(d.y, 0.) * 11.));
    haze = 1. - (1. - haze) * (1. - uMist);
    // A town photographed at dusk keeps its lights on after dark.
    vec3 glow = uLamps * max(photo.rgb - .16, 0.) * vec3(5., 4., 2.8);
    gl_FragColor = vec4(mix(land, air, mix(haze, .88, uRain * .75)) + glow, photo.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** How far a layer has sunk at an angle: 0 stands fully, 1 is out of sight. */
const sunk = (a, { centre, stands, gone }) => smoothstep(stands, gone, Math.abs(((a - centre + Math.PI * 3) % (Math.PI * 2)) - Math.PI));

function ring({ radius, turns, eye, offset, partial }, { width, height }) {
  const metres = (Math.PI * 2 * radius) / (turns * width);
  const columns = 192;
  const position = [];
  const uv = [];
  const index = [];
  for (let i = 0; i <= columns; i++) {
    const a = (i / columns) * Math.PI * 2;
    const drop = partial ? sunk(a, partial) * radius * 0.62 : 0;
    // The last row stretches the foot of the picture far down, below anything the terrain leaves open.
    for (const [row, extra] of [[0, 0], [height, 0], [height, radius * 2]]) {
      position.push(Math.cos(a) * radius, (eye - row) * metres - drop - extra, Math.sin(a) * radius);
      uv.push((i / columns) * turns + offset, 1 - Math.min(row, height - 1) / height);
    }
    if (i < columns) for (const k of [0, 1]) { const q = i * 3 + k; index.push(q, q + 1, q + 3, q + 3, q + 1, q + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export class Panorama {
  /** Returns null when a picture is missing; the environment then draws its plain silhouettes. */
  static create(sky) {
    return [...LAYERS, ...COAST].every(({ file }) => getTexture(file)) ? new Panorama(sky) : null;
  }

  constructor(sky) {
    this.group = new THREE.Group();
    this.shared = { uLight: { value: new THREE.Color() }, uRain: { value: 0 }, uMist: { value: 0 }, uSunk: { value: 0 } };
    const build = (layer, i) => {
      const photo = getTexture(layer.file);
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, depthWrite: false,
        uniforms: {
          uPhoto: { value: photo }, uHaze: { value: new THREE.Vector2(...layer.haze) }, uLamps: { value: 0 }, uAir: { value: new THREE.Color() }, ...this.shared,
          uHorizon: sky.uHorizon, uGlow: sky.uGlow, uGlowPower: sky.uGlowPower, uSunDir: sky.uSunDir,
        },
      });
      const mesh = new THREE.Mesh(ring(layer, photo.image), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = -9 + i; // back to front, before every other see-through thing
      this.group.add(mesh);
      return mesh;
    };
    this.land = LAYERS.map(build);
    this.coast = COAST.map(build);
  }

  setCloudSea(on) {
    this.shared.uSunk.value = on ? 1 : 0;
    if (this.land[0].visible) this.land[1].visible = this.land[2].visible = !on;
  }

  setCoast(coast) {
    for (const mesh of this.land) mesh.visible = !coast;
    for (const mesh of this.coast) mesh.visible = coast;
  }

  apply(preset, rain, fog) {
    this.shared.uLight.value.set(preset.land).multiplyScalar(preset.landPower * (1 - rain * 0.35));
    this.shared.uRain.value = rain;
    COAST.forEach((layer, i) => { this.coast[i].material.uniforms.uLamps.value = layer.lamps ? preset.lamps : 0; });
    this.shared.uMist.value = preset.mist;
    // Nearer layers sit in darker air.
    for (const layers of [this.land, this.coast]) layers.forEach((mesh, i) => mesh.material.uniforms.uAir.value.set(preset.ridges[Math.max(0, 2 - i)]).lerp(fog, rain * 0.6));
  }

  update(camera) {
    this.group.position.copy(camera.position);
    // The sea ends a little below eye level, the more the higher the road climbs. Its far shore has to meet it.
    this.coast.forEach((mesh, i) => { mesh.position.y = -Math.max(0, camera.position.y) * (COAST[i].radius / SEA_RADIUS); });
  }
}
