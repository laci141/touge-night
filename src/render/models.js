// Small ready-made objects: parked vehicles from packed model files, and fuel barrels.

import * as THREE from 'three';
import { getModel } from './assets.js';

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;

/** A fresh geometry from assets/<name>.json, standing on y = 0 around its own centre; null if missing. */
export function packedModel(name) {
  const data = getModel(`${name}.json`);
  if (!data) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytes(data.p)), (v) => v * data.scale), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(data.n)), (v) => v / 127), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(data.u)), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(data.i)), 1));
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  return g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
}

/** The photo shows the front half; it wraps round and is mirrored at the back. */
export function barrelGeometry() {
  const side = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 22, 1, true);
  const lid = new THREE.CircleGeometry(0.285, 22).rotateX(-Math.PI / 2).translate(0, 0.43, 0);
  const a = side.attributes.uv;
  for (let i = 0; i < a.count; i++) {
    const t = 1 - Math.abs(a.getX(i) * 2 - 1);
    a.setXY(i, 0.39 * (0.03 + 0.94 * (0.5 - 0.5 * Math.cos(Math.PI * t))), 0.01 + a.getY(i) * 0.98);
  }
  const b = lid.attributes.uv;
  for (let i = 0; i < b.count; i++) b.setXY(i, 0.89 + (b.getX(i) - 0.5) * 0.21, 0.78 + (b.getY(i) - 0.5) * 0.42);
  return [side.translate(0, 0.44, 0), lid.translate(0, 0.44, 0)].map((g) => g.toNonIndexed());
}
