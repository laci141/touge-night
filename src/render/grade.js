// Final look, then tone mapping and output, all in one draw: sun shafts and flare, speed blur that
// spares the car, a touch of colour fringing under nitro, colour balance and a vignette.

import * as THREE from 'three';

export const GRADES = {
  night: { shadows: [0.86, 0.97, 1.16], lights: [1.05, 1.0, 0.93], contrast: 1.07, saturation: 1.1, vignette: 0.42 },
  sunrise: { shadows: [0.95, 0.98, 1.1], lights: [1.09, 1.01, 0.9], contrast: 1.04, saturation: 1.12, vignette: 0.24 },
  sunset: { shadows: [0.92, 0.94, 1.12], lights: [1.09, 1.0, 0.88], contrast: 1.06, saturation: 1.1, vignette: 0.34 },
  day: { shadows: [0.95, 0.99, 1.07], lights: [1.05, 1.01, 0.95], contrast: 1.05, saturation: 1.1, vignette: 0.24 },
};

export function createGrade() {
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tDiffuse: { value: null }, uShadows: { value: new THREE.Vector3(1, 1, 1) }, uLights: { value: new THREE.Vector3(1, 1, 1) },
      uTone: { value: new THREE.Vector3(1, 1, 0) }, uBlur: { value: 0 }, uFringe: { value: 0 }, uAspect: { value: 1 },
      uSun: { value: new THREE.Vector3(0, 0, 0) }, uSunColor: { value: new THREE.Color() },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec3 uShadows, uLights, uTone, uSun, uSunColor; uniform float uBlur, uFringe, uAspect; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float spot(vec2 p, float size){ return smoothstep(size, size * .55, length(p * vec2(uAspect, 1.))); }
      void main(){
        // The car sits low in the middle; everything speeds away from a point just above it.
        vec2 away = vUv - vec2(.5, .56); float edge = smoothstep(.16, .62, length(away * vec2(min(uAspect, 1.9) * .62, 1.)));
        float jitter = hash(gl_FragCoord.xy);
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        if (uBlur > .001) {
          vec3 sum = c; float n = 1.;
          for (int i = 0; i < 7; i++) { float k = (float(i) + jitter) / 7. * uBlur * edge; sum += min(texture2D(tDiffuse, vUv - away * k).rgb, vec3(6.)); n += 1.; }
          c = sum / n;
        }
        if (uFringe > .001) { vec2 s = away * uFringe * edge; c.r = mix(c.r, texture2D(tDiffuse, vUv + s).r, .85); c.b = mix(c.b, texture2D(tDiffuse, vUv - s).b, .85); }
        if (uSun.z > .001) {
          vec2 to = uSun.xy - vUv; float shaft = 0.;
          for (int i = 0; i < 14; i++) { vec3 t = texture2D(tDiffuse, vUv + to * (float(i) + jitter) / 14. * .85).rgb; shaft += smoothstep(1.1, 3.2, dot(t, vec3(.33))) * (1. - float(i) / 16.); }
          float near = exp(-length(to * vec2(uAspect, 1.)) * 1.7);
          c += uSunColor * shaft / 14. * near * uSun.z * 1.5;
          // Flare ghosts only while the disc itself is visible.
          float seen = smoothstep(1.5, 5., dot(texture2D(tDiffuse, clamp(uSun.xy, .002, .998)).rgb, vec3(.33))) * uSun.z;
          vec2 axis = vec2(.5) - uSun.xy; vec3 ghost = vec3(0.);
          ghost += vec3(.9, .45, .2) * spot(vUv - (uSun.xy + axis * 1.35), .05) + vec3(.3, .55, .9) * spot(vUv - (uSun.xy + axis * 1.7), .09) + vec3(.8, .6, .3) * spot(vUv - (uSun.xy + axis * .55), .025) + vec3(.4, .8, .5) * spot(vUv - (uSun.xy + axis * 2.15), .035);
          c += ghost * .06 * seen;
        }
        float l = dot(c, vec3(.2126, .7152, .0722)); float bright = smoothstep(.02, .55, l);
        c *= mix(uShadows, uLights, bright);
        c = mix(vec3(l), c, uTone.y);
        c = max(vec3(0.), pow(max(c, 0.) / .18, vec3(uTone.x)) * .18);
        c *= 1. - uTone.z * smoothstep(.35, 1.15, length((vUv - .5) * vec2(1.25, 1.1)) * 1.35);
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Half a step of noise hides banding in the night sky.
        gl_FragColor.rgb += (jitter - .5) / 255.;
      }`,
  });
  material.setGrade = (id) => {
    const g = GRADES[id];
    material.uniforms.uShadows.value.fromArray(g.shadows);
    material.uniforms.uLights.value.fromArray(g.lights);
    material.uniforms.uTone.value.set(g.contrast, g.saturation, g.vignette);
  };
  return material;
}
