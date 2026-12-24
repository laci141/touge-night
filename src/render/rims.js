// Rims drawn in 3D for the tuning page. Local axes of a wheel: +X outwards, the circle lies in Y and Z.
// `R` is the radius of the whole wheel, `half` half its width.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LIP = 0.715; // edge of the rim as a share of the wheel

/** Spokes as outlines in shares of R: [distance from the hub, sideways]. `sink` metres the middle lies deeper than the lip. */
const bar = (r0, r1, w0, w1, shift0 = 0, shift1 = 0) => [[r0, shift0 - w0], [r1, shift1 - w1], [r1, shift1 + w1], [r0, shift0 + w0]];
const DESIGNS = {
  five: { count: 5, sink: 0.022, spokes: [bar(0.08, LIP, 0.095, 0.05)] },
  six: { count: 6, sink: 0.012, spokes: [bar(0.08, LIP, 0.075, 0.085)] },
  mesh: { count: 10, sink: 0.016, spokes: [bar(0.08, 0.38, 0.03, 0.026), bar(0.34, LIP, 0.02, 0.018, 0, 0.125), bar(0.34, LIP, 0.02, 0.018, 0, -0.125)] },
  turbine: { count: 14, sink: 0.02, spokes: [bar(0.1, LIP, 0.03, 0.045, -0.06, 0.13)] },
  dish: { count: 5, sink: 0.012, deep: 0.045, edge: 0.61, spokes: [bar(0.08, 0.63, 0.075, 0.075)] },
};

const plain = (g) => { const flat = g.index ? g.toNonIndexed() : g; flat.deleteAttribute('uv'); return flat; };
const merge = (list) => mergeGeometries(list.map(plain));
/** A ring turned round the axle from [radius, x] points. */
const lathe = (points) => new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), 48).rotateZ(-Math.PI / 2);

export function drawnRim(design, R, half) {
  const { count, sink, deep = 0, edge = LIP, spokes } = DESIGNS[design];
  const face = half - 0.012 - deep;
  const parts = [];
  for (const points of spokes) {
    const shape = new THREE.Shape(points.map(([r, side]) => new THREE.Vector2(r * R, side * R)));
    const one = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 1 });
    one.rotateY(Math.PI / 2).translate(face - 0.024, 0, 0);
    const p = one.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getY(i), p.getZ(i)) / R;
      p.setX(i, p.getX(i) - sink * (1 - (r / edge) ** 2));
    }
    one.computeVertexNormals();
    for (let k = 0; k < count; k++) parts.push(one.clone().rotateX((k / count) * Math.PI * 2));
  }
  const hub = face - sink;
  parts.push(lathe([[0.001, hub + 0.012], [0.05 * R, hub + 0.012], [0.06 * R, hub + 0.004], [0.13 * R, hub], [0.14 * R, hub - 0.03]]));
  // The lip: rounded at the tyre, then in to where the spokes end.
  parts.push(lathe([[0.725 * R, half - 0.012], [0.735 * R, half - 0.002], [0.715 * R, half + 0.002], [0.695 * R, half - 0.006], [(edge - 0.02) * R, face - 0.004], [(edge - 0.02) * R, face - 0.03]]));
  return {
    rim: merge(parts),
    rimDark: merge([lathe([[0.7 * R, half - 0.02], [0.68 * R, -half * 0.8], [0.001, -half * 0.8]])]),
  };
}
