// The sea around a coastal circuit: one flat disc whose shader makes waves, sky reflections, a glitter
// path under the sun and foam where the terrain rises through it.

import * as THREE from 'three';
import { SEA_LEVEL } from '../track/heightfield.js';
import { NOISE_GLSL } from './glsl.js';

export const SEA_RADIUS = 2600;

export function buildSea(terrain, sky, shared) {
  // Ground heights as a picture, so the shader knows how deep the water is.
  const { cols, rows, cell, minX, minZ, height } = terrain;
  const data = new Uint16Array(cols * rows);
  for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(height[i]);
  const depth = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.HalfFloatType);
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  depth.needsUpdate = true;

  const centre = [minX + (cols * cell) / 2, minZ + (rows * cell) / 2];
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uDepth: { value: depth }, uGrid: { value: new THREE.Vector4(minX - cell / 2, minZ - cell / 2, cols * cell, rows * cell) },
      uTime: shared.uTime, uRain: shared.uRain, uTop: sky.uTop, uHorizon: sky.uHorizon, uGlow: sky.uGlow, uGlowPower: sky.uGlowPower, uSun: sky.uSun, uSunDir: sky.uSunDir, uDisc: sky.uDisc,
    },
    vertexShader: 'varying vec3 vAt; void main(){ vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: `${NOISE_GLSL}
      uniform sampler2D uDepth; uniform vec4 uGrid; uniform float uTime, uRain, uGlowPower, uDisc; uniform vec3 uTop, uHorizon, uGlow, uSun, uSunDir; varying vec3 vAt;
      float swell(vec2 p){
        float t = uTime;
        return sin(dot(p, vec2(.11, .07)) + t * .9) * .5 + sin(dot(p, vec2(-.05, .16)) + t * 1.1) * .35
          + (vnoise(p * .35 + vec2(t * .35, t * .2)) + .5 * vnoise(p * .9 - vec2(t * .5, t * .3))) * .9;
      }
      float ripple(vec2 p){ return vnoise(p * 2.3 + uTime * vec2(.8, .5)) + .5 * vnoise(p * 5.1 - uTime * vec2(.6, .9)); }
      void main(){
        vec2 p = vAt.xz; vec3 V = cameraPosition - vAt; float far = length(V); V /= far;
        // Waves thinner than a pixel would shimmer, so detail fades with distance.
        float fine = 1. - smoothstep(25., 160., far), broad = 1. - smoothstep(250., 1100., far);
        float e = .35, h = swell(p);
        vec2 slope = vec2(swell(p + vec2(e, 0.)) - h, swell(p + vec2(0., e)) - h) / e * .32 * (.25 + .75 * broad);
        if (fine > .01) { float r = ripple(p); slope += vec2(ripple(p + vec2(.12, 0.)) - r, ripple(p + vec2(0., .12)) - r) * .55 * fine; }
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        float nv = clamp(dot(N, V), .02, 1.), f = 1. - nv, f2 = f * f, fresnel = .02 + .85 * f2 * f2 * f;
        vec3 R = reflect(-V, N); R.y = abs(R.y) + .02; R = normalize(R);
        float toSun = max(dot(R, uSunDir), .0001);
        vec3 sky = mix(uHorizon, uTop, pow(R.y, .48)) + uGlow * uGlowPower * pow(toSun, 5.) * .45;
        vec3 light = mix(uTop, uHorizon, .5) + uGlow * uGlowPower * .12;
        vec2 cell = (p - uGrid.xy) / uGrid.zw; vec2 edge = step(vec2(0.), cell) * step(cell, vec2(1.));
        float deep = edge.x * edge.y > .5 ? max(-texture2D(uDepth, cell).r, 0.) : 14.;
        vec3 water = mix(vec3(.05, .30, .29), vec3(.008, .055, .085), smoothstep(.3, 9., deep)) * light * 1.5;
        vec3 color = mix(water, sky, fresnel);
        color += uSun * step(.5, uDisc) * (pow(toSun, 380.) * 5. + pow(toSun, 60.) * .22) * (.3 + .7 * broad);
        // Foam runs up the shore and back; a few crests break further out.
        float lace = vnoise(p * .8 + uTime * .12) * .6 + vnoise(p * 2.6 - uTime * .2) * .4;
        float run = .9 + .7 * sin(uTime * .7 + vnoise(p * .06) * 9.);
        float foam = smoothstep(1.7 + run, .15, deep) * smoothstep(.36, .62, lace) + smoothstep(.5, .05, deep) * .6;
        foam += smoothstep(1.62, 1.95, h) * smoothstep(.52, .7, lace) * .5 * broad;
        color = mix(color, light * 1.05 + uSun * .05, clamp(foam, 0., 1.) * .85);
        vec3 toward = normalize(vec3(-V.x, 0., -V.z));
        vec3 air = uHorizon + uGlow * uGlowPower * .4 * (.35 + .65 * pow(max(dot(toward, normalize(vec3(uSunDir.x, 0., uSunDir.z))), .0001), 2.));
        gl_FragColor = vec4(mix(color, air, 1. - exp(-far * mix(.00075, .003, uRain))), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(SEA_RADIUS, 96).rotateX(-Math.PI / 2), material);
  mesh.position.set(centre[0], SEA_LEVEL, centre[1]);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return mesh;
}
