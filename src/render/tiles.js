// Cuts long meshes into tiles, so that only the part in front of the camera is drawn. The tiles share the
// vertices of the original; every one has its own list of triangles and its own bounds.

import * as THREE from 'three';

/** @param size edge of a tile in metres */
export function tiled(mesh, size = 150) {
  const { geometry } = mesh;
  const { position } = geometry.attributes;
  const index = geometry.index.array;
  const lists = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const x = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
    const z = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    let list = lists.get(key);
    if (!list) lists.set(key, (list = []));
    list.push(a, b, c);
  }
  const group = new THREE.Group();
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const list of lists.values()) {
    const part = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    part.setIndex(list);
    box.makeEmpty();
    for (const i of list) box.expandByPoint(point.fromBufferAttribute(position, i));
    part.boundingBox = box.clone();
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const tile = new THREE.Mesh(part, mesh.material);
    tile.castShadow = mesh.castShadow;
    tile.receiveShadow = mesh.receiveShadow;
    tile.renderOrder = mesh.renderOrder;
    group.add(tile);
  }
  return group;
}

/** The same for things placed many times. Every piece keeps its place, colour and baked light. */
export function tiledInstances(mesh, size = 150) {
  const lists = new Map();
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const e = matrix.elements;
    if (e[0] === 0 && e[5] === 0 && e[10] === 0 && e[2] === 0) continue; // hidden ones have no size
    const key = `${Math.floor(e[12] / size)},${Math.floor(e[14] / size)}`;
    let list = lists.get(key);
    if (!list) lists.set(key, (list = []));
    list.push(i);
  }
  const group = new THREE.Group();
  const own = Object.entries(mesh.geometry.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
  for (const list of lists.values()) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(mesh.geometry.attributes)) if (!a.isInstancedBufferAttribute) geometry.setAttribute(name, a);
    if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index);
    for (const [name, a] of own) {
      const values = new Float32Array(list.length * a.itemSize);
      list.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) values[k * a.itemSize + c] = a.array[i * a.itemSize + c]; });
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(values, a.itemSize));
    }
    const tile = new THREE.InstancedMesh(geometry, mesh.material, list.length);
    const color = new THREE.Color();
    list.forEach((i, k) => {
      mesh.getMatrixAt(i, matrix);
      tile.setMatrixAt(k, matrix);
      if (mesh.instanceColor) { mesh.getColorAt(i, color); tile.setColorAt(k, color); }
    });
    tile.castShadow = mesh.castShadow;
    tile.receiveShadow = mesh.receiveShadow;
    tile.renderOrder = mesh.renderOrder;
    tile.computeBoundingSphere();
    group.add(tile);
  }
  return group;
}
