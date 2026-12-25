// One place that decides how surfaces are lit. Normally by the full model (mirror, roughness, metal); on Basic
// by simple shading, which old phones can draw several times faster.

import * as THREE from 'three';

export const SURFACE = { plain: false };
const FULL_ONLY = ['roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'envMapIntensity', 'bumpMap', 'bumpScale', 'normalMap'];

/** Options as for MeshStandardMaterial. */
export function surface(options = {}, Type = THREE.MeshStandardMaterial) {
  if (!SURFACE.plain) return new Type(options);
  const simple = { ...options };
  for (const name of FULL_ONLY) delete simple[name];
  const material = new THREE.MeshLambertMaterial(simple);
  material.defines = { PLAIN: '' };
  return material;
}
