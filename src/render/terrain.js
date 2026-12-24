// The visible ground: a mesh over the heightfield.

import * as THREE from 'three';
import { Heightfield } from '../track/heightfield.js';
import { groundMaterial } from './ground.js';
import { tiled } from './tiles.js';

export class Terrain extends Heightfield {
  buildMesh(shared, field) {
    const { cols, rows, cell, minX, minZ, height } = this;
    const position = new Float32Array(cols * rows * 3);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) position.set([minX + c * cell, height[r * cols + c], minZ + r * cell], (r * cols + c) * 3);
    }
    const index = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let o = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        index.set([a, a + cols, a + 1, a + 1, a + cols, a + cols + 1], o);
        o += 6;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeVertexNormals();
    field.bakeGeometry(geometry);
    const mesh = new THREE.Mesh(geometry, groundMaterial(shared, this.track.def.scenery === 'coast'));
    mesh.receiveShadow = true;
    return tiled(mesh, 260);
  }
}
