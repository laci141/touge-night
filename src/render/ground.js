// Hillside surface: photos of autumn grass and of the forest floor in changing patches, so no tile ever
// shows, and rock on steep faces. Used by the terrain and by the bank beside the road.

import * as THREE from 'three';
import { getTexture } from './assets.js';
import { NOISE_GLSL } from './glsl.js';
import { withBakedLight } from './lighting.js';
import { SURFACE } from './surface.js';

export function groundMaterial(shared, coast = false) {
  const photo = getTexture('ground.webp');
  const grass = getTexture('slope.webp') ?? photo;
  const cliff = getTexture(coast ? 'basalt.webp' : 'cliff.webp') ?? photo;
  const base = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  if (SURFACE.plain) base.defines = { PLAIN: '' };
  return withBakedLight(base, shared, photo ? function photoGround(shader) {
    shader.uniforms.uGround = { value: photo };
    shader.uniforms.uCliff = { value: cliff };
    shader.uniforms.uGrass = { value: grass };
    shader.uniforms.uShore = shared.uShore;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround; varying vec3 vGroundN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position; vGroundN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nuniform sampler2D uGround, uCliff, uGrass; uniform float uShore; varying vec3 vGround; varying vec3 vGroundN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 g = vGround.xz;
        #ifdef PLAIN
        // Basic: grass, rock on steep faces, darker far away.
        float broad = vnoise(g * .05);
        vec3 n = normalize(vGroundN); float steep = 1. - smoothstep(.7, .84, n.y);
        vec3 rock = texture2D(uCliff, vec2(g.x + g.y, vGround.y) / 7.).rgb;
        diffuseColor.rgb = mix(mix(texture2D(uGrass, g / 3.7).rgb, texture2D(uGround, g / 4.4).rgb, smoothstep(.45, .7, broad)) * (.62 + .75 * broad), rock, steep);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .062, .024), smoothstep(38., 170., distance(vGround, cameraPosition)) * .8 * (1. - .75 * steep));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .1, .075), 1. - smoothstep(1.2, 3.4, vGround.y - uShore));
        #else
        float broad = vnoise(g * .035) * .6 + vnoise(g * .17) * .4;
        // The grass appears at two sizes and angles; leaves and soil of the forest lie between.
        vec3 a = mix(texture2D(uGrass, g / 3.1).rgb, texture2D(uGrass, mat2(.8, .6, -.6, .8) * g / 5.3 + .37).rgb, smoothstep(.35, .65, vnoise(g * .31)));
        vec3 b = texture2D(uGround, mat2(.6, -.8, .8, .6) * g / 4.4 + .11).rgb;
        vec3 floorColor = mix(a, b, smoothstep(.52, .7, vnoise(g * .13 + 3.) * .65 + vnoise(g * .7) * .35)) * (.62 + .75 * broad);
        float steep = 1. - smoothstep(.7, .84, normalize(vGroundN).y + (broad - .5) * .12);
        vec3 n = abs(normalize(vGroundN));
        vec3 rock = (texture2D(uCliff, vec2(g.x, vGround.y) / 7.).rgb * n.z + texture2D(uCliff, vec2(g.y, vGround.y) / 7.).rgb * n.x + texture2D(uCliff, g / 7.).rgb * n.y) / (n.x + n.y + n.z);
        // Far slopes carry more trees than the game can draw: they turn into mottled treetops.
        diffuseColor.rgb = mix(floorColor, rock, steep);
        float wooded = smoothstep(38., 170., distance(vGround, cameraPosition)) * .85 * (1. - .75 * steep);
        if (wooded > .002) {
          float crowns = vnoise(g * .19) * .55 + vnoise(g * .47 + 5.) * .45;
          vec3 woods = mix(vec3(.018, .03, .012), mix(vec3(.05, .07, .024), vec3(.13, .062, .022), smoothstep(.55, .75, vnoise(g * .06 + 9.))), crowns);
          diffuseColor.rgb = mix(diffuseColor.rgb, woods, wooded);
        }
        // Wet stone and pale sand along the water.
        float above = vGround.y - uShore + (broad - .5) * 2.4;
        vec3 beach = mix(vec3(.05, .046, .04), vec3(.21, .18, .135), smoothstep(.2, 1.6, above)) * (.55 + broad);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(beach, rock * .55, steep), 1. - smoothstep(1.6, 3.6, above));
        #endif`);
  } : function plainGround(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround; varying vec3 vGroundN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position; vGroundN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec3 vGround; varying vec3 vGroundN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float broad = vnoise(vGround.xz * .09) * .6 + vnoise(vGround.xz * .41) * .4;
        float steep = 1. - smoothstep(.62, .86, normalize(vGroundN).y);
        diffuseColor.rgb = mix(mix(vec3(.035, .055, .02), vec3(.07, .052, .026), smoothstep(.45, .7, broad)), vec3(.082, .078, .07), steep);`);
  });
}
