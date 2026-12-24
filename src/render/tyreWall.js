// Red and white tyre stacks on the outside of the tight corners of the race circuits, in place of the guardrail.
// They stand exactly where the guardrail was, so what a car hits has not changed.

import * as THREE from 'three';
import { getTexture } from './assets.js';
import { tiled } from './tiles.js';

const SHEET = { width: 1152, height: 392, front: 256, disc: 128, top: 264 };
const RADIUS = 0.33;
const TALL = 0.94;
const TYRES = 4;
const SIDES = 9;

/** @param walls from Track.tyreWalls() */
export function buildTyreWalls(group, track, walls, lit, field) {
  const map = getTexture('tyrewall.webp');
  if (!map) return;
  const material = lit({ map, roughness: 0.85 });
  // Outline of a stack from the ground up: every tyre bulges between two grooves.
  const outline = Array.from({ length: TYRES * 2 + 1 }, (_, i) => [i % 2 ? 1 : 0.9, i / (TYRES * 2)]);
  for (const wall of walls) {
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    const count = Math.round(wall.length / (RADIUS * 2));
    const p = {};
    for (let n = 0; n < count; n++) {
      const s = wall.s0 + (n + 0.5) * (wall.length / count);
      track.toWorld(s, 0, p);
      const edge = p.y - Math.tan(p.bank) * wall.side * p.rail;
      const { x, z, heading } = track.toWorld(s, wall.side * (p.rail + RADIUS + 0.02), {});
      const face = heading - (wall.side * Math.PI) / 2; // towards the road
      const stack = n % 6;
      const first = position.length / 3;
      for (let i = 0; i <= SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        const [sin, cos] = [Math.sin(face + a), Math.cos(face + a)];
        for (const [wide, up] of outline) {
          position.push(x + sin * wide * RADIUS, edge + up * TALL - 0.03, z + cos * wide * RADIUS);
          normal.push(sin, 0.12, cos);
          uv.push(((stack + 0.5 + Math.sin(a) * wide * 0.485) * 192) / SHEET.width, 1 - ((1 - up) * (SHEET.front - 2) + 1) / SHEET.height);
        }
      }
      const rows = outline.length;
      for (let i = 0; i < SIDES; i++) for (let k = 0; k < rows - 1; k++) {
        const a = first + i * rows + k;
        index.push(a, a + rows, a + 1, a + 1, a + rows, a + rows + 1);
      }
      const cap = position.length / 3;
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        position.push(x + Math.sin(face + a) * 0.9 * RADIUS, edge + TALL - 0.03, z + Math.cos(face + a) * 0.9 * RADIUS);
        normal.push(0, 1, 0);
        uv.push(((stack % 2) + 0.5 + Math.sin(a) * 0.48) * SHEET.disc / SHEET.width, 1 - (SHEET.top + SHEET.disc * (0.5 + Math.cos(a) * 0.48)) / SHEET.height);
        if (i > 1) index.push(cap, cap + i - 1, cap + i);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(field.bakeGeometry(geometry), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(tiled(mesh, 120));
  }
}
