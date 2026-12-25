// Road surface, guardrails and the optional racing line, all extruded from the same samples the
// physics uses. Lane paint, kerbs and wetness are computed in the shader from metric coordinates,
// so markings stay crisp at any distance; only the stone in the asphalt comes from a photo.

import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { getTexture } from './assets.js';
import { NOISE_GLSL } from './glsl.js';
import { groundMaterial } from './ground.js';
import { MAX_REFLECTIONS, withBakedLight } from './lighting.js';
import { tiled, tiledInstances } from './tiles.js';
import { buildTyreWalls } from './tyreWall.js';
import { surface } from './surface.js';

/** @param lite for Low: fewer kinds of noise in the wet road, which fills half the picture */
function createRoadMaterial(track, shared, lite) {
  const material = surface({ color: '#ffffff', roughness: 0.9, metalness: 0 });
  const { def } = track;
  const centre = def.scenery === 'forest' ? 0 : 1;
  const photo = getTexture('asphalt.webp');
  material.defines = { ...material.defines, N_REFL: MAX_REFLECTIONS, ...(photo && { ASPHALT: '' }), ...(lite && { LITE: '' }) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, {
      uStartS: { value: track.startS }, uCentre: { value: centre }, uAsphalt: { value: photo },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aRoad; attribute vec2 aMark; attribute vec3 aLight;
        varying vec4 vRoad; varying vec2 vMark; varying vec3 vBaked; varying vec3 vWorld; varying vec3 vWorldN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoad = aRoad; vMark = aMark; vBaked = aLight; vWorld = position; vWorldN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE_GLSL}
        uniform float uTime, uWet, uRain, uLampGain, uPaintGlow, uStartS, uCentre;
        uniform vec3 uSkyTop, uSkyHorizon;
        uniform vec4 uReflPos[N_REFL]; uniform vec3 uReflCol[N_REFL]; uniform int uReflCount;
        varying vec4 vRoad; varying vec2 vMark; varying vec3 vBaked; varying vec3 vWorld; varying vec3 vWorldN;
        float gWet; float gPuddle; float gPaint;
        #ifdef ASPHALT
        uniform sampler2D uAsphalt; uniform float uRelief;
        float gSwap, gHeight;
        // Two layers at different sizes and angles, swapped by noise, so the tile never shows.
        vec3 stone(vec2 p){
          gSwap = smoothstep(.35, .65, vnoise(p * .37));
          #ifdef PLAIN
          gHeight = 0.; return texture2D(uAsphalt, p / 2.3).rgb / .098;
          #endif
          vec3 a = texture2D(uAsphalt, p / 1.9).rgb, b = texture2D(uAsphalt, mat2(.8, .6, -.6, .8) * p / 2.7 + .41).rgb;
          gHeight = dot(gSwap < .5 ? a : b, vec3(3.4));
          return mix(a, b, gSwap) / .098;
        }
        // Height of the stronger layer alone: one look-up instead of two.
        float stoneHeight(vec2 p){ return dot(texture2D(uAsphalt, gSwap < .5 ? p / 1.9 : mat2(.8, .6, -.6, .8) * p / 2.7 + .41).rgb, vec3(3.4)); }
        #endif
        vec2 gSlope = vec2(0.);
        // x^5 for Fresnel. pow() of a value rounded just below zero is NaN on real graphics cards.
        float fifth(float x){ x = clamp(x, 0., 1.); float x2 = x * x; return x2 * x2 * x; }
        // Antialiased stripe that fades instead of shimmering once it is thinner than a pixel.
        float stripe(float x, float w){ float f = max(fwidth(x), 1e-4); return (1. - smoothstep(w - f*.5, w + f*.5, abs(x))) * min(1., 2.*w/f + .15); }
        float pulse(float x, float duty){ float f = fwidth(x); float t = fract(x); return smoothstep(0., f, t) * (1. - smoothstep(duty, duty + f, t)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float d = vRoad.x, s = vRoad.y, halfW = vRoad.z, ad = abs(d);
        vec2 wp = vWorld.xz;
        float px = max(fwidth(wp.x), fwidth(wp.y));
        #ifdef ASPHALT
        vec3 rubble = stone(wp); float grain = clamp(dot(rubble, vec3(.333)) - 1., -.6, 1.2) * .5;
        #else
        vec3 rubble = vec3(1.); float grain = (hash12(floor(wp * 38.)) - .5) * (1. - smoothstep(.006, .03, px));
        #endif
        float patchy = vnoise(wp * .23) * .6 + vnoise(wp * .9) * .4;
        float asphalt = .052 + .022 * (patchy - .5);
        #ifndef ASPHALT
        asphalt += grain * .028;
        #endif
        // Rubbered-in driving line and repair seams.
        float offLine = (d - vRoad.w) / 1.5; asphalt *= 1. - .22 * exp(-offLine * offLine);
        asphalt *= 1. - .3 * stripe(vnoise(vec2(s * .11, 3.)) * 5. + d - 2.4, .035);
        vec3 tone = asphalt * rubble;
        #ifndef ASPHALT
        tone *= vec3(.96, .99, 1.05);
        #endif
        // Red anti-skid surfacing with transverse bars in hairpin braking zones.
        float zone = vMark.x * (1. - step(halfW - .35, ad));
        tone = mix(tone, vec3(.17, .042, .028) * (.75 + patchy * .5 + grain), zone * .72);
        float bars = zone * pulse(s / 5., .1);
        #ifdef LITE
        float wear = .85 + grain * .5;
        #else
        float wear = .62 + .38 * smoothstep(.25, .62, vnoise(wp * 2.6));
        #endif
        float paint = stripe(ad - (halfW - .22), .07);
        vec3 paintColor = vec3(.78);
        float lane = stripe(d, .065) * uCentre;
        paintColor = mix(paintColor, vec3(.86, .5, .06), step(.01, lane));
        paint = max(max(paint, lane), bars * .8) * wear;
        // Start line checker.
        float ds = s - uStartS;
        float inLine = step(abs(ds), .9) * step(ad, halfW - .3);
        float checker = mod(floor(ds / .6) + floor(d / .6), 2.);
        paint = max(paint, inLine * checker); paintColor = mix(paintColor, vec3(.85), inLine);
        tone = mix(tone, paintColor, paint);
        // Shoulder: kerb where marked, otherwise a pale concrete gutter.
        float edge = smoothstep(halfW - .02, halfW + .02, ad);
        vec3 shoulder = mix(vec3(.085, .084, .078), vec3(.03, .034, .024), smoothstep(halfW + .4, halfW + .75, ad)) * (.7 + patchy * .6 + grain);
        float kerb = vMark.y * (1. - step(halfW + .85, ad));
        float block = pulse(s / 2.4, .5);
        shoulder = mix(shoulder, mix(vec3(.55, .045, .035), vec3(.72), block), kerb);
        tone = mix(tone, shoulder, edge);
        gPaint = max(paint, kerb * edge);
        float basin = vnoise(wp * .16 + 7.) * .62 + vnoise(wp * .55) * .38;
        gPuddle = smoothstep(.56, .72, basin + .16 * smoothstep(halfW - 1.6, halfW, ad) - .1 * gPaint) * smoothstep(.2, .9, uWet) * (1. - edge * .7);
        gWet = uWet * (1. - .35 * edge);
        diffuseColor.rgb = tone * mix(1., .52, gWet) * mix(1., .55, gPuddle);`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = mix(.93 - .25 * gPaint, mix(.42, .1, gPuddle), gWet);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if defined(ASPHALT) && !defined(PLAIN)
        // Low headlights catch every stone: brightness of the photo doubles as height, close to the camera.
        float relief = uRelief * (1. - smoothstep(.004, .02, px)) * (1. - .8 * gPaint) * (1. - .7 * edge);
        if (relief > .01) {
          gSlope = (vec2(stoneHeight(wp + vec2(.004, 0.)), stoneHeight(wp + vec2(0., .004))) - gHeight) * relief;
          normal = normalize(normal - (viewMatrix * vec4(gSlope.x, 0., gSlope.y, 0.)).xyz * .28 * (1. - .6 * gWet));
        }
        #endif`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += diffuseColor.rgb * vBaked * uLampGain;
        #ifdef PLAIN
        outgoingLight += mix(uSkyHorizon, uSkyTop, .5) * (.7 + 5. * tone) * .13 * (1. - .6 * gWet); // the sky's share, without a mirror
        #endif
        // There is no moon in the sky, so its light may not leave a white patch on the wet road.
        outgoingLight = max(outgoingLight - reflectedLight.directSpecular * .85 * gWet * uLampGain, 0.);
        // Road markings hold glass beads that send headlight back to the driver.
        outgoingLight += tone * gPaint * uPaintGlow * exp(-length(cameraPosition - vWorld) / 90.);
        if (gWet > .02) {
          vec3 V = cameraPosition - vWorld; float viewDist = length(V); V /= viewDist;
          // Fine normal noise breaks reflections into asphalt-like streaks; it fades out with distance.
          float nearFade = 1. - smoothstep(18., 70., viewDist);
          #ifdef LITE
          vec2 jitter = vec2(vnoise(wp * 21.) - .5, grain * 1.4);
          vec2 swell = vec2(patchy, basin) - .5;
          #else
          #ifdef ASPHALT
          vec2 jitter = clamp(gSlope * .5, -.5, .5) + (vec2(vnoise(wp * 21.), vnoise(wp * 21. + 41.)) - .5) * .5;
          #else
          vec2 jitter = vec2(vnoise(wp * 21.), vnoise(wp * 21. + 41.)) - .5;
          #endif
          vec2 swell = vec2(vnoise(wp * 2.1), vnoise(wp * 2.1 + 19.)) - .5;
          #endif
          vec2 tilt = jitter * mix(.085, .012, gPuddle) * nearFade + swell * .02;
          if (uRain > .01) {
            vec2 cell = floor(wp * 3.2); vec2 off = vec2(hash12(cell), hash12(cell + 9.)) * .6 + .2;
            vec2 rel = fract(wp * 3.2) - off; float age = fract(uTime * 1.6 + hash12(cell + 3.));
            float ring = sin((length(rel) - age * .5) * 42.) * exp(-abs(length(rel) - age * .5) * 22.) * (1. - age);
            tilt += normalize(rel + 1e-4) * ring * .22 * uRain * (1. - smoothstep(6., 24., viewDist));
          }
          vec3 N = normalize(vWorldN + vec3(tilt.x, 0., tilt.y));
          float nv = max(dot(N, V), .02);
          float rough = mix(.3, .13, gPuddle) + .08 * smoothstep(20., 120., viewDist);
          float a2 = rough * rough; a2 *= a2;
          vec3 mirror = vec3(0.);
          for (int i = 0; i < N_REFL; i++) {
            if (i >= uReflCount) break;
            vec3 toL = uReflPos[i].xyz - vWorld; float d2 = dot(toL, toL); vec3 L = toL * inversesqrt(max(d2, 1e-4));
            float nl = dot(N, L); if (nl <= 0.) continue;
            vec3 H = normalize(L + V + 1e-5); float nh = max(dot(N, H), 0.); float vh = max(dot(V, H), 0.);
            float wide = a2 + uReflPos[i].w * uReflPos[i].w / max(d2, 1.);   // area-light widening
            float den = nh * nh * (wide - 1.) + 1.;
            float D = wide / (3.14159 * den * den);
            float F = .03 + .97 * fifth(1. - vh);
            mirror += uReflCol[i] * min(D * F * nl * .25 / max(nl * nv, .03) * 9. / (d2 + 6.), 3.5);
          }
          vec3 R = reflect(-V, N);
          float F0 = .025 + .6 * fifth(1. - nv);
          vec3 sky = mix(uSkyHorizon, uSkyTop, sqrt(clamp(R.y, 0., 1.)));
          outgoingLight += (mirror * 1.5 + sky * F0 * (.35 + .65 * gPuddle)) * gWet * (1. - .5 * gPaint);
        }
        #include <opaque_fragment>`);
  };
  return material;
}

function buildRoadGeometry(track, corners) {
  const { n, def } = track;
  const fractions = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
  const columns = fractions.length + 4;
  const rows = n + 1;
  const position = new Float32Array(rows * columns * 3);
  const normal = new Float32Array(rows * columns * 3);
  const road = new Float32Array(rows * columns * 4);
  const mark = new Float32Array(rows * columns * 2);

  const warn = new Float32Array(n);
  const kerb = new Float32Array(n);
  for (const c of corners) {
    if (def.scenery !== 'forest' && c.radius < 24) {
      for (let k = Math.round(38 / track.ds); k > Math.round(2 / track.ds); k--) warn[(c.i0 - k + n) % n] = 1;
    }
    if (def.kerbs) {
      const count = (c.i1 - c.i0 + n) % n;
      for (let k = -6; k <= count + 6; k++) kerb[(c.i0 + k + n) % n] = 1;
    }
  }
  for (let r = 0; r < rows; r++) {
    const i = r % n;
    const h = track.heading[i];
    const half = track.half[i];
    const rail = half + track.railGap;
    const offsets = [-rail - 0.25, -half - 0.45, -half, ...fractions.slice(1, -1).map((f) => f * half), half, half + 0.45, rail + 0.25];
    const lx = Math.cos(h);
    const lz = -Math.sin(h);
    const tanBank = Math.tan(track.bank[i]);
    const ny = 1 / Math.hypot(1, tanBank, track.slope[i]);
    // Surface normal = up tilted by bank (along left) and slope (along travel).
    const nx = (tanBank * lx - track.slope[i] * Math.sin(h)) * ny;
    const nz = (tanBank * lz - track.slope[i] * Math.cos(h)) * ny;
    offsets.forEach((d, c) => {
      const k = r * columns + c;
      const dip = Math.abs(d) > half + 0.1 ? -0.035 : 0;
      position.set([track.x[i] + lx * d, track.y[i] - tanBank * d + dip, track.z[i] + lz * d], k * 3);
      normal.set([nx, ny, nz], k * 3);
      road.set([d, r * track.ds, half, track.lineD[i]], k * 4);
      mark.set([warn[i], kerb[i]], k * 2);
    });
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      const b = a + columns;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('aRoad', new THREE.BufferAttribute(road, 4));
  geometry.setAttribute('aMark', new THREE.BufferAttribute(mark, 2));
  geometry.setIndex(index);
  return geometry;
}

const WALL_TILE = 4.7; // metres covered by one repeat of the concrete photo

/** Extrudes a (lateral, height) profile along one side of the track. */
export function extrudeAlong(track, side, profile, { from = 0, to = track.n, step = 2, outer = 0 } = {}) {
  const position = [];
  const uv = [];
  const index = [];
  const cols = profile.length;
  let rows = 0;
  const push = (i) => {
    const k = ((i % track.n) + track.n) % track.n;
    const h = track.heading[k];
    const base = track.half[k] + track.railGap + outer;
    const tanBank = Math.tan(track.bank[k]);
    let climb = 0;
    for (let c = 0; c < cols; c++) {
      const [out, up] = profile[c];
      if (c) climb += Math.hypot(out - profile[c - 1][0], up - profile[c - 1][1]);
      uv.push((i * track.ds * side) / WALL_TILE, climb / WALL_TILE);
      const d = side * (base + out);
      const edge = side * (track.half[k] + track.railGap);
      position.push(track.x[k] + Math.cos(h) * d, track.y[k] - tanBank * edge + up, track.z[k] - Math.sin(h) * d);
    }
    rows++;
  };
  for (let i = from; i < to; i += step) push(i);
  push(to);
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + cols;
      if (side > 0) index.push(a, a + 1, b, b, a + 1, b + 1);
      else index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const W_BEAM = [[0.16, 0.78], [0.04, 0.77], [0, 0.73], [0.055, 0.67], [0.09, 0.62], [0.055, 0.57], [0, 0.51], [0.04, 0.46], [0.16, 0.45]];
/** Lays the photographed beam on the rail: three fields of 4 m side by side, with the bolts at the posts. */
function railPicture(geometry) {
  const uv = geometry.attributes.uv;
  const last = W_BEAM.length - 1;
  const climb = W_BEAM.map(([out, up], c) => (c ? Math.hypot(out - W_BEAM[c - 1][0], up - W_BEAM[c - 1][1]) : 0)).map(((sum) => (v) => (sum += v))(0));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * WALL_TILE) / 12 + 0.281, 1 - climb[i % W_BEAM.length] / climb[last]);
  return geometry;
}
const SKIRT = [[0.1, -0.02], [0.5, -0.12], [1.5, -0.9], [3.6, -2.6]];

function buildRacingLine(track, profile) {
  const { n } = track;
  const position = [];
  const data = [];
  const index = [];
  for (let r = 0; r <= n; r++) {
    const i = r % n;
    const h = track.heading[i];
    // Braking demand looked up a car length early, so the colour changes before the pedal has to.
    const brake = clamp(-Math.min(profile.accel[i], profile.accel[(i + 3) % n]) / 9, 0, 1);
    for (const side of [-1, 1]) {
      const d = track.lineD[i] + side * 0.24;
      position.push(track.x[i] + Math.cos(h) * d, track.y[i] - Math.tan(track.bank[i]) * d + 0.03, track.z[i] - Math.sin(h) * d);
      data.push(profile.speed[i], brake, r * track.ds, side);
    }
    if (r < n) index.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 2, r * 2 + 1, r * 2 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aData', new THREE.Float32BufferAttribute(data, 4));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide,
    uniforms: { uSpeed: { value: 0 }, uCarS: { value: 0 }, uLength: { value: track.length }, uGain: { value: 1 } },
    vertexShader: `attribute vec4 aData; varying vec4 vData; void main(){ vData = aData; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uSpeed, uCarS, uLength, uGain; varying vec4 vData;
      void main(){
        float ahead = mod(vData.z - uCarS + uLength, uLength);
        float fade = smoothstep(2., 9., ahead) * (1. - smoothstep(110., 170., ahead));
        if (fade < .01) discard;
        float over = uSpeed / max(vData.x, 1.);
        float danger = max(smoothstep(.12, .6, vData.y) * smoothstep(.62, .9, over), smoothstep(.97, 1.12, over));
        vec3 green = vec3(.06, .8, .3), yellow = vec3(1., .72, .05), red = vec3(1., .09, .05);
        vec3 color = danger < .5 ? mix(green, yellow, danger * 2.) : mix(yellow, red, danger * 2. - 1.);
        float f = fwidth(vData.z / 3.); float t = fract(vData.z / 3. + abs(vData.w) * .12);
        float dash = smoothstep(0., f, t) * (1. - smoothstep(.62, .62 + f, t)); dash = mix(dash, .62, smoothstep(.3, .8, f));
        gl_FragColor = vec4(color * uGain, dash * fade * .8 * (1. - smoothstep(.75, 1., abs(vData.w))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function buildTrackMeshes(track, shared, field, lite) {
  const group = new THREE.Group();
  const corners = track.corners();
  const road = new THREE.Mesh(field.bakeGeometry(buildRoadGeometry(track, corners)), createRoadMaterial(track, shared, lite));
  road.receiveShadow = true;
  road.renderOrder = -2; // near and large: drawn early it hides what lies behind
  group.add(tiled(road, 200));

  const beam = getTexture('guardrail.webp');
  const rail = withBakedLight(surface(beam
    ? { map: beam, color: '#b4b8b9', metalness: 0.15, roughness: 0.55, side: THREE.DoubleSide }
    : { color: '#7f8486', metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide }), shared);
  const earth = groundMaterial(shared, track.def.scenery === 'coast');
  const tyres = getTexture('tyrewall.webp') ? track.tyreWalls() : [];
  const blocked = (i, side) => track.behindTyres(tyres, i * track.ds, side) || !!track.inZone(i * track.ds, 'tunnel') || track.zones.some((z) => (z.type === 'wall' && (z.side === 'left' ? 1 : -1) === side && track.inZone(i * track.ds, 'wall') === z));
  const bridge = track.zones.find((z) => z.type === 'bridge');
  const banks = bridge ? [[Math.round(bridge.s1 / track.ds), Math.round(bridge.s0 / track.ds) + track.n]] : [[0, track.n]];
  for (const side of [-1, 1]) {
    // Split the rail wherever a retaining wall or a tyre wall replaces it.
    let from = 0;
    for (let i = 0; i < track.n + 2; i += 2) {
      const stop = i >= track.n || blocked(i, side);
      if (stop && i - from > 4) {
        const mesh = new THREE.Mesh(field.bakeGeometry(railPicture(extrudeAlong(track, side, W_BEAM, { from, to: Math.min(i, track.n), step: 2 }))), rail);
        mesh.castShadow = true;
        group.add(tiled(mesh, 250));
      }
      if (stop) from = i + 2;
    }
    for (const [a, b] of banks) group.add(new THREE.Mesh(field.bakeGeometry(extrudeAlong(track, side, SKIRT, { from: a, to: b, step: 3 })), earth));
  }
  buildTyreWalls(group, track, tyres, (options) => withBakedLight(surface(options), shared), field);

  // Posts and reflectors.
  const spacing = 4;
  const count = Math.floor(track.length / spacing);
  const post = new THREE.BoxGeometry(0.11, 0.95, 0.09).translate(0, 0.3, 0);
  const posts = new THREE.InstancedMesh(post, withBakedLight(surface({ color: '#888e90', roughness: 0.6, metalness: 0.3 }), shared), count * 2);
  const studs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.17, 0.11), new THREE.MeshBasicMaterial({ color: '#ffffff' }), count * 2);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const none = new THREE.Vector3(0, 0, 0);
  const p = {};
  const light = new Float32Array(count * 2 * 3);
  const amber = new THREE.Color(1.7, 0.62, 0.1);
  const white = new THREE.Color(1.15, 1.2, 1.25);
  let k = 0;
  for (let i = 0; i < count; i++) {
    for (const side of [-1, 1]) {
      track.toWorld(i * spacing, 0, p);
      const d = side * (p.rail + 0.14);
      track.toWorld(i * spacing, d, p);
      quat.setFromAxisAngle(up, p.heading);
      const hidden = blocked(Math.round((i * spacing) / track.ds) % track.n, side);
      matrix.compose(new THREE.Vector3(p.x, p.y, p.z), quat, hidden ? none : one);
      posts.setMatrixAt(k, matrix);
      field.bake(p.x, p.y + 0.6, p.z, 0, 0.6, 0, light, k * 3);
      track.toWorld(i * spacing, side * (p.rail - 0.03), p);
      matrix.compose(new THREE.Vector3(p.x, p.y + 0.86, p.z), quat, hidden || i % 3 ? none : one);
      studs.setMatrixAt(k, matrix);
      studs.setColorAt(k, side > 0 ? white : amber);
      k++;
    }
  }
  posts.geometry.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
  group.add(tiledInstances(posts, 250), tiledInstances(studs, 250));
  return { group, corners };
}

export { buildRacingLine };
