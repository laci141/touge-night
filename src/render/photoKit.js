// Tools for buildings made from one straight front photograph: shapes take their paint straight from the
// front, or from a named part of the picture. Used by the pit building, the grandstand and the timbered houses.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTexture } from './assets.js';
import { extrudeAlong } from './trackMesh.js';

const BAY = 4; // metres between two columns of vertices, so that lamps shade long walls smoothly

export const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

/** One picture. All `px`, `py` and boxes [x0, y0, x1, y1] are pixels of the raw file; +Z faces the road. */
export class Sheet {
  /** @param cut part [x, y, width, height] of the raw file that is in the texture
   *  @param middle column that stands at x = 0   @param ground row that stands at y = 0 */
  constructor({ cut, scale, middle, ground }) {
    Object.assign(this, { cut, scale, middle, ground });
  }

  X(px) { return (px - this.middle) * this.scale; }

  Y(py) { return (this.ground - py) * this.scale; }

  /** Lays a part of the picture over a shape whose own coordinates run from 0 to 1. */
  dress(geometry, [x0, y0, x1, y1]) {
    const [x, y, w, h] = this.cut;
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i) - x) / w, 1 - (y1 - (y1 - y0) * uv.getY(i) - y) / h);
    return geometry;
  }

  /** Free corners [px, py, z], painted straight from the front; three or four, counter-clockwise from the front. */
  shape(corners) {
    const [x, y, w, h] = this.cut;
    const order = corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [this.X(corners[i][0]), this.Y(corners[i][1]), corners[i][2]]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [(corners[i][0] - x) / w, 1 - (corners[i][1] - y) / h]), 2));
    return g;
  }

  /** Any shape in metres with one corner of `source` for each of its corners. */
  patch(corners, source) {
    const [x, y, w, h] = this.cut;
    const order = corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => corners[i]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [(source[i][0] - x) / w, 1 - (source[i][1] - y) / h]), 2));
    return g;
  }

  /** Upright panel facing the road. */
  face([x0, y0, x1, y1], z, source = [x0, y0, x1, y1]) {
    const width = this.X(x1) - this.X(x0);
    return this.dress(new THREE.PlaneGeometry(width, this.Y(y0) - this.Y(y1), Math.max(1, Math.round(width / BAY)), 1), source)
      .translate((this.X(x0) + this.X(x1)) / 2, (this.Y(y0) + this.Y(y1)) / 2, z).toNonIndexed();
  }

  /** Side wall at column px, seen from the right (side 1) or the left (-1), with the picture repeated `tiles` times. */
  side(side, px, [y0, y1], [front, back], source, tiles = 1) {
    const deep = (front - back) / tiles;
    return flat(Array.from({ length: tiles }, (_, i) => this.dress(new THREE.PlaneGeometry(deep, this.Y(y0) - this.Y(y1)), source)
      .rotateY((side * Math.PI) / 2).translate(this.X(px), (this.Y(y0) + this.Y(y1)) / 2, front - deep * (i + 0.5))));
  }

  /** Level panel at row py, seen from above (1) or below (-1). */
  deck(up, [x0, x1], py, [front, back], source) {
    const width = this.X(x1) - this.X(x0);
    return this.dress(new THREE.PlaneGeometry(width, front - back, Math.max(1, Math.round(width / BAY)), 1), source)
      .rotateX((-up * Math.PI) / 2).translate((this.X(x0) + this.X(x1)) / 2, this.Y(py), (front + back) / 2).toNonIndexed();
  }

  /** The wall behind, plain. */
  back([x0, y0, x1, y1], z, source) {
    return this.dress(new THREE.PlaneGeometry(this.X(x1) - this.X(x0), this.Y(y0) - this.Y(y1)), source)
      .rotateY(Math.PI).translate((this.X(x0) + this.X(x1)) / 2, (this.Y(y0) + this.Y(y1)) / 2, z).toNonIndexed();
  }
}

/** Where something beside the road stands: `out` metres behind the guardrail, looking at the road.
 *  With `follow` it leans with the slope of the road, for long buildings on a gentle straight. */
export function standing(track, s, side, out, follow = false) {
  const p = track.toWorld(s, 0);
  const at = track.toWorld(s, side * (p.rail + out));
  const turn = new THREE.Euler(0, p.heading - (side * Math.PI) / 2, follow ? side * Math.atan(p.slope) : 0, 'YXZ');
  return new THREE.Matrix4().makeRotationFromEuler(turn).setPosition(at.x, p.y - Math.tan(p.bank) * side * p.rail, at.z);
}

/** A box whose picture repeats every `tile` metres and runs on from one box to the next, for the concrete photo. */
export function tiledBox(w, h, d, x, y, z, tile = 4.7) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const { uv } = g.attributes;
  const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 8); // pairs of sides: across, level, along
    uv.setXY(i, (face ? p.getX(i) : p.getZ(i)) / tile, (face === 1 ? p.getZ(i) : p.getY(i)) / tile);
  }
  return g;
}

/** Joins finished shapes into one mesh and stores the light of the lamps in it. */
export function addBaked(group, shapes, material, field, shadow = true) {
  for (const g of shapes) g.deleteAttribute('normal');
  const geometry = flat(shapes);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(field.bakeGeometry(geometry), material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** A paved strip from the guardrail outwards that follows the road, closed at both ends. */
export function pavement(track, zone, side, width, height = 0.02) {
  const from = Math.round(zone.s0 / track.ds);
  const to = from + Math.round(track.deltaS(zone.s0, zone.s1) / track.ds);
  const profile = [[0.2, -0.7], [0.2, height], ...[0.25, 0.5, 0.75].map((k) => [0.2 + (width - 0.2) * k, height]), [width, height], [width, -1.2]];
  const strip = extrudeAlong(track, side, profile, { from, to, step: 2 });
  strip.setIndex([...strip.index.array].reverse()); // seen from above
  const ends = [from, to].map((i, end) => {
    const place = standing(track, i * track.ds, side, 0);
    const g = new THREE.PlaneGeometry(width - 0.2, height + 1.2).rotateY((end ? 1 : -1) * side * (Math.PI / 2)).translate(0, (height - 1.2) / 2, -(width + 0.2) / 2);
    return g.applyMatrix4(place).toNonIndexed();
  });
  return [strip, ...ends];
}

/** Fine asphalt in any tint, for forecourts and pavements. */
export function paving(lit, color, plain) {
  const map = getTexture('asphalt.webp');
  return lit({ map, color: map ? color : plain, roughness: 0.93 });
}
