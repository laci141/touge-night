// Sky, sun, fog, distant ridges and the city in the valley, plus the time-of-day presets.

import * as THREE from 'three';
import { clamp, createRng, fbm2, lerp } from '../core/math.js';
import { getTexture } from './assets.js';
import { CAR_SKY } from './carMesh.js';
import { Panorama } from './panorama.js';
import { Storm } from './storm.js';

export const TIMES = {
  night: {
    label: 'Night', top: '#04060c', horizon: '#141c2c', glow: '#3a2a26', glowPower: 0.5, sun: '#a9bfe8', sunPower: 0.8, sunDir: [-0.5, 0.42, -0.62], disc: 0,
    ground: '#1c2229', ambient: 1.7, sky: '#647fba', fog: '#0a0f18', fogDensity: 0.0042, stars: 1, lamps: 1, exposure: 1.3, env: 0.6, rim: '#a4b8dc', rimPower: 0.42, paintGlow: 0.16, ridges: ['#0a0f18', '#0d1420', '#121b2a'], city: 1, headlights: 1, land: '#6f86bd', landPower: 0.34, mist: 0, storm: '#9db0d8', stormPower: 0.42,
  },
  sunrise: {
    label: 'Sunrise', top: '#3f74bd', horizon: '#ffd3a6', glow: '#ff9d5c', glowPower: 1.25, sun: '#ffc48c', sunPower: 3.1, sunDir: [0.84, 0.17, -0.38], disc: 2,
    ground: '#6b5b48', ambient: 1.7, sky: '#b4c6ea', fog: '#e3bfa4', fogDensity: 0.0024, stars: 0.1, lamps: 0.3, exposure: 0.92, env: 0.95, rim: '#ffd2a6', rimPower: 0.3, paintGlow: 0.02, ridges: ['#64708f', '#928fae', '#cbaeb4'], city: 0.2, headlights: 0.4, land: '#ffd2ac', landPower: 1.9, mist: 0.22, storm: '#ffe6d6', stormPower: 2.7,
  },
  sunset: {
    label: 'Sunset', top: '#3d5796', horizon: '#dfbba6', glow: '#ff8f62', glowPower: 0.7, sun: '#ffb98c', sunPower: 2.5, sunDir: [-0.86, 0.2, 0.3], disc: 2,
    ground: '#6e6058', ambient: 3.8, sky: '#b2bde4', fog: '#a48e98', fogDensity: 0.0022, stars: 0.05, lamps: 0.75, foliage: 0.12, exposure: 1.0, env: 0.9, rim: '#ffc4a0', rimPower: 0.25, paintGlow: 0.05, ridges: ['#4a4a66', '#6d6680', '#988796'], city: 0.7, headlights: 0.7, land: '#ffc0a0', landPower: 1.3, mist: 0.12, storm: '#ffc2a8', stormPower: 1.8, fade: 0.42,
  },
  day: {
    label: 'Day', top: '#3f86cf', horizon: '#c6d6e2', glow: '#ffe2b4', glowPower: 0.5, sun: '#ffe6bd', sunPower: 3.9, sunDir: [0.62, 0.52, 0.42], disc: 2,
    ground: '#5a5a48', ambient: 1.9, sky: '#b6cfe6', fog: '#b4cad8', fogDensity: 0.0016, stars: 0, lamps: 0, exposure: 0.86, env: 1, rim: '#ffffff', rimPower: 0, paintGlow: 0, ridges: ['#5d7a7c', '#7f9ba4', '#a3bac4'], city: 0, headlights: 0.15, land: '#fff2dc', landPower: 2.6, mist: 0, storm: '#f4f8ff', stormPower: 2.3,
  },
};

// Kurokami at sunrise stands above a sea of clouds. The photo goes round once, with its sun at 0.291 of the
// circle, and reaches from 0.502 rad below the horizon to 0.845 above.
const CLOUD_SEA = {
  ...TIMES.sunrise, top: '#1c4f9e', horizon: '#ffa552', glow: '#ff8a3c', glowPower: 0.5, sun: '#ffb978', sunPower: 3.3, sunSeen: [0.84, 0.03, -0.38], disc: 0,
  fog: '#d99a72', fogDensity: 0.0022, sky: '#a9bbe6', ambient: 1.8, ridges: ['#5a5478', '#6f6282', '#94707f'], land: '#ffb98a', landPower: 1.05, mist: 0.1, city: 0,
};

// The Milky Way photo on the sky, in radians: half its width and height, how high its middle stands and how far
// left of the start straight, so that the bright part is ahead; then the angle of the band and its place below the middle.
const MILKY = { wide: 1.05, tall: 0.591, high: 0.7, left: 0.42, tilt: 0.499, low: 0.057 };
const glsl = (...values) => values.map((v) => v.toFixed(4)).join(', ');

const SKY_VERTEX = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const SKY_FRAGMENT = `
  uniform vec3 uTop, uHorizon, uGlow, uSun, uSunDir; uniform float uGlowPower, uStars, uDisc, uCloud, uTime, uPhoto, uFlash, uBolt, uStrike, uSeed, uHaze, uFade; uniform vec4 uFrame; uniform sampler2D uClouds, uMilky; uniform float uMilkyOn; uniform mat3 uGalaxy; uniform vec3 uTint; varying vec3 vDir;
  float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ return vn(p)*.5 + vn(p*2.1+3.)*.27 + vn(p*4.3+7.)*.15 + vn(p*8.7)*.08; }
  // One layer of stars: a random few cells of a grid around the viewer hold a soft point with its own colour.
  vec3 stars(vec3 d, float scale, float amount, float size, float seed){
    vec3 p = d * scale, cell = floor(p); float r = h31(cell + seed); if (r > amount) return vec3(0.);
    float tint = h31(cell + seed + 7.), point = smoothstep(size, size * .15, length(p - cell - .5));
    float twinkle = .68 + .32 * sin(uTime * (1.5 + tint * 3.) + tint * 60.);
    return mix(vec3(.62, .76, 1.), vec3(1., .86, .66), tint * tint) * point * twinkle * (.35 + 1.1 * h31(cell + seed + 13.));
  }
  // The Milky Way: a band of haze, broken by dark dust, where the small stars crowd together. The photo holds its
  // bright middle; the drawn band carries on from there round the sky.
  vec3 galaxy(vec3 d, out float band, out float bare){
    vec3 g = uGalaxy * d; float off = dot(g, vec3(${glsl(Math.sin(MILKY.tilt), Math.cos(MILKY.tilt))}, 0.)) + ${glsl(MILKY.low)};
    band = exp(-off * off * 22.); vec2 q = vec2(atan(dot(g, vec3(${glsl(Math.cos(MILKY.tilt), -Math.sin(MILKY.tilt))}, 0.)), g.z), off) * 4.; // along and across the band; the seam lies below the ground
    vec3 photo = vec3(0.); bare = 1.;
    if (uMilkyOn > .5 && g.z > 0.) {
      vec2 at = g.xy / max(length(g.xy), 1e-4) * acos(clamp(g.z, -1., 1.)) / vec2(${glsl(MILKY.wide, MILKY.tall)});
      photo = texture2D(uMilky, clamp(at * .5 + .5, 0., 1.)).rgb * vec3(.34, .345, .37);
      bare = smoothstep(.55, 1.05, max(abs(at.x), abs(at.y)));
    }
    #ifdef PLAIN
    return photo + mix(vec3(.1, .13, .22), vec3(.23, .2, .2), .5) * band * .5 * bare;
    #endif
    float haze = fb(q * 1.6 + 4.), dust = smoothstep(.42, .68, fb(q * 2.7 + 11.)) * exp(-off * off * 90.);
    return photo + mix(vec3(.1, .13, .22), vec3(.23, .2, .2), haze) * band * haze * (1. - .75 * dust) * bare;
  }
  // Now and then one falls.
  float meteor(vec3 d){
    float turn = uTime / 7.; float id = floor(turn), f = fract(turn) * 9.; if (f > 1.4) return 0.;
    vec3 from = normalize(vec3(h21(vec2(id, 1.)) * 2. - 1., .45 + .4 * h21(vec2(id, 2.)), h21(vec2(id, 3.)) * 2. - 1.));
    vec3 way = normalize(vec3(h21(vec2(id, 4.)) - .5, -.35, h21(vec2(id, 5.)) - .5)) * .42;
    vec3 a = from + way * max(f - .28, 0.), b = from + way * min(f, 1.); vec3 ab = b - a; float k = clamp(dot(d - a, ab) / max(dot(ab, ab), 1e-5), 0., 1.);
    return smoothstep(.0035, .0006, length(d - a - ab * k)) * k * smoothstep(1.4, .9, f);
  }
  // A crooked line from the clouds to the ground with one side branch; a is the angle beside the strike.
  float bolt(float a, float e){
    if (abs(a) > .3 || e > .46) return 0.;
    float path = (vn(vec2(e * 8. + uSeed, uSeed)) - .5) * .2 + (vn(vec2(e * 34. + uSeed, 3.)) - .5) * .045 + (vn(vec2(e * 120., uSeed)) - .5) * .008;
    float side = path + max(0., .27 - e) * .55 * (fract(uSeed) > .5 ? 1. : -1.) + (vn(vec2(e * 46., uSeed + 9.)) - .5) * .03;
    float main = abs(a - path), twig = abs(a - side) + (e > .27 || e < .1 ? 9. : 0.);
    return (smoothstep(.0032, .0006, main) + .55 * smoothstep(.002, .0004, twig) + .16 * exp(-main * 60.)) * smoothstep(.46, .3, e); // it comes out of the clouds
  }
  void main(){
    vec3 d = normalize(vDir); float up = max(d.y, 0.);
    vec3 c = mix(uHorizon, uTop, pow(max(up, .0001), .48));
    float toSun = max(dot(d, uSunDir), 0.);
    c += uGlow * uGlowPower * (pow(max(toSun, .0001), 5.) * .45 + .4 * exp(-up * 9.) * (.35 + .65 * pow(max(dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz)), 0.), 2.)));
    vec2 cp = d.xz / (d.y + .12); float cloud = uPhoto > .5 ? 0. : smoothstep(.5 - uCloud * .32, .92 - uCloud * .3, fb(cp * 1.3 + uTime * .004)) * smoothstep(.02, .2, d.y);
    if (uStars > .02) {
      float band, bare; vec3 haze = galaxy(d, band, bare); cloud *= mix(1., mix(.3, 1., bare), uStars);
      vec3 sky = haze + stars(d, 260., .012 + .03 * band, .42, 0.) * .8 + stars(d, 150., .006, .4, 31.) * 1.7 + stars(d, 62., .0035, .2, 57.) * 3.2 + vec3(.9, .95, 1.) * meteor(d) * 2.5;
      c += sky * uStars * smoothstep(.0, .22, d.y) * (1. - cloud);
    }
    vec3 lit = vec3(0.);
    if (uPhoto > .5) {
      // uFrame: turns per radian, offset, lowest and highest angle of the picture.
      float high = (asin(clamp(d.y, -1., 1.)) - uFrame.z) / (uFrame.w - uFrame.z); float turn = atan(d.x, d.z);
      vec3 photo = texture2D(uClouds, vec2(turn * uFrame.x + uFrame.y + (uHaze > 0. ? uTime * .0012 : 0.), clamp(high, .004, .995))).rgb * uTint;
      photo = mix(photo, texture2D(uClouds, vec2(.3, .97)).rgb * uTint, smoothstep(.82, 1.02, high));
      photo *= .82 + .5 * toSun * toSun;
      // Softer colours, leaning to blue: strong orange tires the eyes and swallows the road.
      photo = mix(photo, vec3(dot(photo, vec3(.3, .55, .15))) * vec3(.74, 1.02, 1.42), uFade) * mix(vec3(1.), vec3(.86, 1.04, 1.12), step(.01, uFade));
      c = mix(photo, c, exp(-up * 26.) * uHaze); cloud = 0.;
      if (uFlash > .002) { float beside = mod(turn - uStrike + 3.14159, 6.28318) - 3.14159; lit = photo * uFlash * (1.2 + 9. * exp(-beside * beside * 5. - up * 1.5)) + vec3(.75, .85, 1.) * bolt(beside, d.y) * uBolt * 6.; }
    }
    float disc = smoothstep(.99935, .9996, dot(d, uSunDir)) * step(.5, uDisc);
    c += uSun * disc * (uDisc > 1.5 ? 9. : 1.7) * (1. - cloud * .8);
    c = mix(c, mix(uHorizon, uSun * .6 + uHorizon * .5, .3) * (.55 + .5 * toSun), cloud * .62);
    gl_FragColor = vec4(c + lit, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Environment {
  constructor(scene, renderer, shared) {
    this.scene = scene;
    this.renderer = renderer;
    this.shared = shared;
    this.storm = new Storm();
    this.flashGain = 1;
    this.sunDir = new THREE.Vector3(0, 1, 0); // where the light comes from; the sky may show the sun a little lower
    this.group = new THREE.Group();
    scene.add(this.group);

    this.skyUniforms = {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uGlowPower: { value: 0 }, uStars: { value: 1 }, uDisc: { value: 1 }, uCloud: { value: 0 }, uTime: shared.uTime,
      uPhoto: { value: 0 }, uClouds: { value: null }, uMilky: { value: null }, uMilkyOn: { value: 0 }, uGalaxy: { value: new THREE.Matrix3() }, uTint: { value: new THREE.Color() }, uHaze: { value: 0.55 }, uFade: { value: 0 }, uFrame: { value: new THREE.Vector4() }, uFlash: { value: 0 }, uBolt: { value: 0 }, uStrike: { value: 0 }, uSeed: { value: 0 },
    };
    const skyMaterial = new THREE.ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 2; // last of all solid things: only what is still open is drawn. Hills and lights follow, as see-through ones
    this.group.add(this.sky);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#000000', 1);
    this.sun = new THREE.DirectionalLight('#ffffff', 1);
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -46;
    cam.right = cam.top = 46;
    cam.near = 1;
    cam.far = 260;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2('#000000', 0.004);
    this.#buildDistance();
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  #buildDistance() {
    this.panorama = Panorama.create(this.skyUniforms);
    if (this.panorama) this.group.add(this.panorama.group);
    this.ridges = [];
    if (!this.panorama) this.#buildSilhouettes();
    this.#buildCity();
    this.#buildBayTowns();
  }

  /** Plain mountains for when the photographs are missing. */
  #buildSilhouettes() {
    [[1500, 90, 210, 3], [2100, 150, 330, 17], [2800, 230, 470, 31]].forEach(([radius, low, high, seed], layer) => {
      const segments = 220;
      const position = [];
      const color = [];
      const index = [];
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const wrap = Math.min(i, segments - i) / segments;
        const n = fbm2(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + seed * 2, 5);
        const y = lerp(low, high, Math.max(0, n * 1.7 - 0.45)) + Math.sin(wrap) * 0;
        position.push(Math.cos(a) * radius, -170, Math.sin(a) * radius, Math.cos(a) * radius, y, Math.sin(a) * radius);
        color.push(1.5, 1.5, 1.5, 1, 1, 1);
        if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
      mesh.renderOrder = -9 - layer * 0.1;
      this.ridges.push(mesh);
      this.group.add(mesh);
    });
    this.basin = new THREE.Mesh(new THREE.CircleGeometry(2900, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }));
    this.basin.position.y = -112;
    this.group.add(this.basin);
    this.ridges.push(this.basin);
  }

  /** City lights: districts of warm, white and a few coloured points on the valley floor. */
  #buildCity() {
    const rng = createRng(77);
    const position = [];
    const color = [];
    const size = [];
    const tones = ['#ffb266', '#ffb266', '#ffd9a8', '#fff3df', '#cfe6ff', '#ff6b5e', '#6fe0d2'].map((c) => new THREE.Color(c));
    for (let district = 0; district < 26; district++) {
      const a = rng() * Math.PI * 2;
      const r = 720 + rng() ** 0.8 * 1500;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const grid = rng() * 1.57;
      const spread = 90 + rng() * 210;
      for (let i = 0; i < 130; i++) {
        let u = (rng() + rng() - 1) * spread;
        let v = (rng() + rng() - 1) * spread;
        if (rng() < 0.7) { if (rng() < 0.5) u = Math.round(u / 34) * 34; else v = Math.round(v / 34) * 34; }
        position.push(cx + u * Math.cos(grid) - v * Math.sin(grid), -108 + rng() ** 5 * 34, cz + u * Math.sin(grid) + v * Math.cos(grid));
        const t = tones[Math.floor(rng() ** 1.4 * tones.length)];
        const power = 0.5 + rng() * 1.3;
        color.push(t.r * power, t.g * power, t.b * power);
        size.push(1.1 + rng() ** 3 * 2.3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    this.cityUniforms = { uGain: { value: 1 }, uTime: this.shared.uTime, uScale: { value: 1 } };
    this.city = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.cityUniforms, vertexColors: true,
      vertexShader: `attribute float aSize; uniform float uTime, uScale; varying vec3 vC; void main(){ float tw = .82 + .18 * sin(uTime * 3. + position.x); vC = color * tw; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale; }`,
      fragmentShader: `uniform float uGain; varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * uGain * smoothstep(.5, .15, r), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.city.frustumCulled = false;
    this.group.add(this.city);
  }

  /** Towns across the water, seen from a coastal circuit. */
  #buildBayTowns() {
    const rng = createRng(31);
    const position = [];
    const color = [];
    const size = [];
    const tones = ['#ffb266', '#ffd9a8', '#fff3df', '#cfe6ff'].map((c) => new THREE.Color(c));
    for (let town = 0; town < 7; town++) {
      const centre = 0.55 + town * 0.27 + rng() * 0.12;
      for (let i = 0; i < 90; i++) {
        const a = centre + (rng() + rng() - 1) * 0.13;
        position.push(Math.cos(a) * 2560, 4 + rng() ** 4 * 60, Math.sin(a) * 2560);
        const t = tones[Math.floor(rng() ** 1.5 * tones.length)];
        const power = 0.35 + rng();
        color.push(t.r * power, t.g * power, t.b * power);
        size.push(1 + rng() ** 3 * 1.6);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    this.bay = new THREE.Points(geometry, this.city.material);
    this.bay.frustumCulled = false;
    this.group.add(this.bay);
  }

  /** Small studio for reflections: sky gradient plus soft lamp strips, matched to the time of day.
   *  Cars get their own with a dark line of trees and the road in it: without them their sides mirror a bright sky and look milky. */
  #buildEnvMap(preset, wet, car = false) {
    const scene = new THREE.Scene();
    const geometry = car ? new THREE.SphereGeometry(20, 96, 96) : new THREE.SphereGeometry(20, 32, 16);
    const top = new THREE.Color(preset.top).multiplyScalar(2.2);
    const horizon = new THREE.Color(preset.horizon).multiplyScalar(2.4);
    const ground = new THREE.Color(preset.ground).multiplyScalar(wet ? 1.5 : 1.1);
    const woods = new THREE.Color(preset.ground).multiplyScalar(0.5);
    const road = new THREE.Color(preset.ground).multiplyScalar(wet ? 0.75 : 0.6);
    const color = [];
    const c = new THREE.Color();
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      const y = geometry.attributes.position.getY(i) / 20;
      if (y >= 0) c.lerpColors(horizon, top, Math.sqrt(y)); else c.lerpColors(horizon, ground, Math.min(1, -y * 5));
      if (car) {
        const { position } = geometry.attributes;
        const trees = 0.1 + 0.2 * fbm2((position.getX(i) / 20) * 3.1 + 5, (position.getZ(i) / 20) * 3.1 + 9, 3);
        c.multiplyScalar(0.8);
        c.lerp(woods, clamp((trees - y) / 0.03, 0, 1) * 0.92);
        if (y < -0.03) c.lerp(road, clamp((-0.03 - y) / 0.04, 0, 1));
      }
      color.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const strip = (x, y, z, w, h, tint, power) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      scene.add(mesh);
    };
    if (preset.lamps > 0.3) {
      strip(-9, 9, 3, 1.4, 14, '#ffb468', 9 * preset.lamps);
      strip(9, 10, -2, 1.2, 14, '#dbe9ff', 8 * preset.lamps);
      strip(0, 12, 9, 10, 1, '#ffe4c2', 5 * preset.lamps);
      strip(-14, 1.5, -6, 6, 0.8, '#ff6b7f', 3 * preset.lamps);
      strip(14, 1.5, 7, 6, 0.8, '#63e0d4', 3 * preset.lamps);
    }
    // Long soft light on both sides and behind draws a line along the flanks, so dark cars keep their shape at night.
    if (car && preset.lamps > 0.3) {
      strip(-17, 5.2, 0, 26, 1, '#c9d8ff', 2.6 * preset.lamps);
      strip(17, 5.2, 0, 26, 1, '#ffe6cc', 2.6 * preset.lamps);
      strip(0, 5.2, -17, 22, 1, '#d6e0ff', 2.2 * preset.lamps);
    }
    const [sx, sy, sz] = preset.sunDir;
    // Cars have the sun's own light for that already; its mirror image on top turned whole bonnets cream.
    strip(sx * 17, sy * 17, sz * 17, 3, 3, preset.sun, preset.sunPower * (car ? 2 : 9));
    if (car) {
      this.carTarget?.dispose();
      this.carTarget = this.pmrem.fromScene(scene, 0.012);
      CAR_SKY.texture = this.carTarget.texture;
      CAR_SKY.power = preset.env * 1.1;
    } else {
      this.envTarget?.dispose();
      this.envTarget = this.pmrem.fromScene(scene, 0.03);
      this.scene.environment = this.envTarget.texture;
      this.scene.environmentIntensity = preset.env;
    }
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  /** A shorter sky for Basic. */
  setPlain(plain) {
    this.sky.material.defines = plain ? { PLAIN: '' } : {};
    this.sky.material.needsUpdate = true;
  }

  apply(timeId, weather, { shadows = false } = {}) {
    const { rain, wet } = weather;
    const cloudSea = this.mountain && timeId === 'sunrise' && !rain && getTexture('sky-cloudsea.webp');
    const preset = cloudSea ? CLOUD_SEA : TIMES[timeId];
    this.panorama?.setCloudSea(!!cloudSea);
    this.preset = preset;
    const u = this.skyUniforms;
    const grey = new THREE.Color(preset.horizon).lerp(new THREE.Color(preset.top), 0.5);
    u.uTop.value.set(preset.top).lerp(grey, rain * 0.6);
    u.uHorizon.value.set(preset.horizon).lerp(grey, rain * 0.45);
    u.uGlow.value.set(preset.glow);
    u.uGlowPower.value = preset.glowPower * (1 - rain * 0.6);
    u.uSun.value.set(preset.sun);
    u.uSunDir.value.set(...(preset.sunSeen ?? preset.sunDir)).normalize();
    this.sunDir.set(...preset.sunDir).normalize();
    u.uStars.value = preset.stars * (1 - rain);
    u.uDisc.value = rain ? 0 : preset.disc;
    u.uCloud.value = rain ? 1 : { night: 0.02, sunrise: 0.34, day: 0.2 }[timeId] ?? 0.42;

    // Rain at sunrise and sunset has clouds of its own, already in the colours of the evening.
    const evening = rain && ['sunrise', 'sunset'].includes(timeId) && getTexture('sky-rain.webp');
    this.flashGain = evening ? 0.35 : timeId === 'day' ? 0.3 : 0.6; // bright clouds would turn white
    const clouds = cloudSea || evening || getTexture(rain ? 'sky-storm.webp' : { day: 'sky-day.webp', sunset: 'sky-sunset.webp' }[timeId] ?? '');
    u.uPhoto.value = clouds ? 1 : 0;
    u.uClouds.value = clouds;
    u.uMilky.value = getTexture('sky-milkyway.webp');
    u.uMilkyOn.value = u.uMilky.value ? 1 : 0;
    u.uFade.value = rain ? 0 : preset.fade ?? 0;
    u.uHaze.value = cloudSea ? 0 : 0.55;
    if (cloudSea) u.uFrame.value.set(0.5 / Math.PI, 0.291 - Math.atan2(u.uSunDir.value.x, u.uSunDir.value.z) / (Math.PI * 2), -0.502, 0.845);
    else u.uFrame.value.set(1 / Math.PI, 0, 0, timeId === 'day' && !rain ? 1.02 : 1.344); // summer clouds stay low
    if (rain && !evening) u.uFrame.value.x = 0.5 / Math.PI; // the storm goes round once, the other pictures twice
    if (rain) {
      if (evening) u.uTint.value.setRGB(...(timeId === 'sunrise' ? [1.6, 1.5, 1.45] : [1.25, 1.18, 1.22]));
      else u.uTint.value.set(preset.storm).multiplyScalar(preset.stormPower);
      // Sea, wet road and haze take the colours of the storm picture.
      u.uHorizon.value.setRGB(...(evening ? [0.2, 0.15, 0.19] : [0.137, 0.155, 0.175])).multiply(u.uTint.value);
      u.uTop.value.setRGB(...(evening ? [0.12, 0.125, 0.23] : [0.087, 0.108, 0.13])).multiply(u.uTint.value);
    }
    if (!rain) u.uTint.value.setRGB(...(timeId === 'day' ? [1.62, 1.72, 1.86] : [1.12, 1.08, 1]));

    this.hemi.color.set(preset.sky);
    this.hemi.groundColor.set(preset.ground);
    this.hemi.intensity = preset.ambient * (1 - rain * 0.12);
    this.hemiBase = this.hemi.intensity;
    this.sun.color.set(preset.sun);
    this.sun.intensity = preset.sunPower * (1 - rain * 0.65);
    this.sun.castShadow = shadows;

    this.scene.fog.color.set(preset.fog).lerp(u.uHorizon.value, rain * 0.6);
    this.scene.fog.density = preset.fogDensity * (1 + rain * 0.75);
    this.renderer.toneMappingExposure = preset.exposure;
    this.panorama?.apply(preset, rain, this.scene.fog.color);
    this.ridges.slice(0, 3).forEach((mesh, i) => mesh.material.color.set(preset.ridges[i]).lerp(this.scene.fog.color, rain * 0.6));
    this.basin?.material.color.set(preset.fog).lerp(new THREE.Color(preset.ridges[0]), 0.6);
    this.cityUniforms.uGain.value = preset.city * (1 - rain * 0.55);
    this.city.visible = preset.city > 0 && !this.coast;
    this.bay.visible = preset.city > 0 && this.coast;

    this.shared.uSkyTop.value.copy(u.uTop.value);
    this.shared.uSkyHorizon.value.copy(u.uHorizon.value);
    CAR_SKY.color.value.set(preset.horizon).lerp(new THREE.Color(preset.top), 0.4).multiplyScalar(preset.env * (rain ? 0.6 : 1));
    this.shared.uWet.value = wet;
    this.shared.uRain.value = rain;
    this.shared.uLampGain.value = preset.lamps;
    this.shared.uPaintGlow.value = preset.paintGlow;
    // By day in the rain, road and cars mirror grey clouds, not the blue sky and the sun behind them.
    const mirrored = rain && timeId === 'day' ? { ...preset, top: '#7d8791', horizon: '#c3cad0', sunPower: preset.sunPower * 0.3 } : preset;
    this.#buildEnvMap(mirrored, wet > 0.5);
    this.#buildEnvMap(mirrored, wet > 0.5, true);
  }

  centerOn(track) {
    // The Milky Way stands ahead of the start line: to the right, up, and towards its middle.
    const heading = track.sample(track.startS).heading + MILKY.left;
    const [sin, cos, rise, flat] = [Math.sin(heading), Math.cos(heading), Math.sin(MILKY.high), Math.cos(MILKY.high)];
    this.skyUniforms.uGalaxy.value.set(-cos, 0, sin, -sin * rise, flat, -cos * rise, sin * flat, rise, cos * flat);
    this.coast = track.def.scenery === 'coast';
    this.mountain = track.def.scenery === 'touge';
    this.panorama?.setCoast(this.coast);
    for (const mesh of this.ridges) mesh.visible = !this.coast;
    const cx = (Math.min(...track.x) + Math.max(...track.x)) / 2;
    const cz = (Math.min(...track.z) + Math.max(...track.z)) / 2;
    for (const mesh of [...this.ridges, this.city]) { mesh.position.x = cx; mesh.position.z = cz; }
  }

  update(camera, focus, dt, gentle) {
    const { storm, skyUniforms: u } = this;
    storm.update(dt, this.shared.uRain.value > 0.5, focus.yaw ?? 0, gentle);
    u.uFlash.value = storm.flash * this.flashGain;
    u.uBolt.value = storm.bolt;
    u.uStrike.value = storm.azimuth;
    u.uSeed.value = storm.seed;
    this.hemi.intensity = this.hemiBase + storm.flash * 2.6;
    this.sky.position.copy(camera.position);
    this.panorama?.update(camera);
    this.bay.position.set(camera.position.x, 0, camera.position.z);
    if (this.sun.castShadow || this.sun.intensity > 0) {
      // Snap the shadow frustum to whole texels so shadow edges do not crawl.
      const texel = 92 / this.sun.shadow.mapSize.x;
      const x = Math.round(focus.x / texel) * texel;
      const z = Math.round(focus.z / texel) * texel;
      this.sun.target.position.set(x, focus.y, z);
      this.sun.position.set(x, focus.y, z).addScaledVector(this.sunDir, 120);
    }
  }
}
