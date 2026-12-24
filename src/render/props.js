// Everything beside the road: lamps, vending machines, LED chevrons, curve mirrors, the rock shed,
// retaining walls, utility poles, a drive-in, torii gates, trees and the start gantry.
// Repeated objects are instanced. Lamps must be planned before any geometry is baked.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '../core/math.js';
import { FRONTAGE } from '../track/track.js';
import { getTexture } from './assets.js';
import { buildHarbour, buildObservatory } from './coast.js';
import { concreteMaterial, hangIvy } from './concrete.js';
import { buildDriveIn } from './driveIn.js';
import { buildGrandstand, STAND } from './grandstand.js';
import { groundMaterial } from './ground.js';
import { buildLighthouse, LAMP_HEIGHT } from './lighthouse.js';
import { withBakedLight } from './lighting.js';
import { Nature } from './nature.js';
import { buildPetrol } from './petrol.js';
import { buildPits, PITS } from './pits.js';
import { buildPort, CRANES } from './port.js';
import { buildCliff, scatterRocks } from './rocks.js';
import { buildBridge, buildTunnel } from './structures.js';
import { buildTimbered, planTimbered } from './timbered.js';
import { chevronTexture, checkerTexture, signTexture, vendingTexture } from './textures.js';
import { extrudeAlong } from './trackMesh.js';
import { buildVillage } from './village.js';

const SODIUM = '#ffa347';
const COOL = '#cfe4ff';
const SHED = '#ffb35c';

const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
const boxAt = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const sideSign = (side) => (side === 'left' ? 1 : -1);

/** Decides where every light source goes; returns placement lists reused by buildProps. */
export function planLights(track, field) {
  const plan = { poles: [], vending: [], chevrons: [], mirrors: [], shedLamps: [], rows: new Map() };
  const touge = track.def.scenery !== 'forest'; // narrow, lit mountain roads
  const p = {};
  const corners = track.corners();
  const inside = (s) => track.covered(s) || track.inZone(s, 'wall') || track.inZone(s, 'cliff');

  const addPole = (s, side, color, power) => {
    if (track.covered(s)) return;
    track.toWorld(s, 0, p);
    const d = side * (p.rail + (inside(s) ? 0.35 : 0.9));
    track.toWorld(s, d, p);
    const reach = 2.6;
    const head = track.toWorld(s, side * (Math.abs(d) - reach), {});
    plan.poles.push({ x: p.x, y: head.y, z: p.z, heading: head.heading, side, color, s });
    field.add({ x: head.x, y: head.y + 6.6, z: head.z, color, power, range: 34, s, mirror: 1 });
  };

  for (const c of corners) {
    const outside = -c.side;
    if (c.hairpin) {
      addPole(c.apexS, outside, COOL, 7.5);
      addPole(c.s0 - 26, outside, SODIUM, 5.5);
    } else if (touge && c.radius < 46) {
      addPole(c.apexS, outside, SODIUM, 5.5);
    }
    if (c.radius < (touge ? 50 : 70)) {
      const span = track.deltaS(c.s0, c.s1);
      const count = clamp(Math.round(span / 9), 3, 7);
      for (let i = 0; i < count; i++) {
        const s = c.s0 + ((i + 0.6) / count) * span;
        if (track.covered(s)) continue;
        track.toWorld(s, 0, p);
        track.toWorld(s, outside * (p.rail + 0.45), p);
        plan.chevrons.push({ x: p.x, y: p.y + 1.35, z: p.z, heading: track.sample(s - 9).heading, turn: c.side, order: i, s });
        if (i % 2 === 0) field.add({ x: p.x, y: p.y + 1.35, z: p.z, color: '#ffb02e', power: 0.55, range: 7, s, mirror: 1.5 });
      }
    }
    if (touge && c.radius < 38 && !track.covered(c.apexS)) {
      track.toWorld(c.apexS, 0, p);
      track.toWorld(c.apexS, outside * (p.rail + 1.5), p);
      plan.mirrors.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, outside });
    }
  }
  // Regular lamps along the village section and the start straight.
  const runs = touge ? [[-330, 300, 46], [300, track.length - 330, 118]] : [[-150, 210, 52], [210, track.length - 150, 190]];
  for (const [from, to, gap] of runs) {
    let side = 1;
    for (let lap = from; lap < to; lap += gap) {
      const s = track.fromLapS(lap);
      side = -side;
      if (corners.some((c) => Math.abs(track.deltaS(c.apexS, s)) < 20)) continue;
      addPole(s, side, gap < 60 ? SODIUM : COOL, 5);
    }
  }
  for (const zone of track.zones) {
    if (zone.type === 'vending') {
      const side = sideSign(zone.side);
      for (let i = 0; i < 3; i++) {
        const s = zone.s0 + i * 1.25;
        track.toWorld(s, 0, p);
        track.toWorld(s, side * (p.rail + 1.1), p);
        plan.vending.push({ x: p.x, y: p.y, z: p.z, yaw: p.heading - side * Math.PI / 2 });
      }
      track.toWorld(zone.s0 + 1.25, 0, p);
      const front = track.toWorld(zone.s0 + 1.25, side * (p.rail + 0.3), {});
      field.add({ x: front.x, y: front.y + 1.2, z: front.z, color: '#d8f6ff', power: 6, range: 20, s: zone.s0, mirror: 2, halo: false });
    }
    if (zone.type === 'shed' || zone.type === 'tunnel') {
      const span = track.deltaS(zone.s0, zone.s1);
      for (let u = 5; u < span; u += 10) {
        const s = track.fromLapS(track.lapS(zone.s0) + u);
        track.toWorld(s, 0, p);
        const right = track.toWorld(s, -(p.half - 0.7), {});
        plan.shedLamps.push({ ...right });
        field.add({ x: right.x, y: right.y + 4.7, z: right.z, color: SHED, power: 3.4, range: 17, s, mirror: 1.5 });
      }
    }
    if (zone.type === 'drivein') {
      const s = (zone.s0 + track.deltaS(zone.s0, zone.s1) / 2);
      const side = sideSign(zone.side);
      track.toWorld(s, 0, p);
      for (const [ds, color] of [[-7, '#ff4f6d'], [0, '#fff1d6'], [7, '#58e0d0']]) {
        const w = track.toWorld(s + ds, side * (p.rail + 4), {});
        field.add({ x: w.x, y: w.y + (ds ? 4.4 : 1.8), z: w.z, color, power: ds ? 3.6 : 2.6, pool: ds ? 1 : 0.2, range: 24, s, mirror: ds ? 2 : 0.5, halo: false });
      }
      plan.drivein = { s, side };
    }
    if (zone.type === 'petrol') {
      const s = zone.s0 + track.deltaS(zone.s0, zone.s1) / 2;
      const side = sideSign(zone.side);
      track.toWorld(s, 0, p);
      for (const ds of [-3, 3]) {
        const w = track.toWorld(s + ds, side * (p.rail + 5.5), {});
        field.add({ x: w.x, y: w.y + 3.4, z: w.z, color: '#e8f4ff', power: 5, range: 22, s, mirror: 1.6, halo: false });
      }
      plan.petrol = { s, side };
    }
    if (zone.type === 'pits' || zone.type === 'grandstand') {
      // As many buildings as fit, side by side; stands leave a gap for the stairs.
      const side = sideSign(zone.side);
      const pits = zone.type === 'pits';
      const wide = pits ? PITS.width : STAND.width + 2.6;
      const span = track.deltaS(zone.s0, zone.s1);
      const count = Math.floor(span / wide);
      const spots = Array.from({ length: count }, (_, i) => zone.s0 + span / 2 + (i - (count - 1) / 2) * wide);
      plan.rows.set(zone, { side, spots });
      for (const s of spots) {
        for (const ds of pits ? [-13.5, 0, 13.5] : [-15, -5, 5, 15]) {
          track.toWorld(s + ds, 0, p);
          const w = track.toWorld(s + ds, side * (p.rail + (pits ? PITS.out - 2.5 : STAND.out - 1.6)), {});
          field.add({ x: w.x, y: p.y + (pits ? 3.4 : 11.2), z: w.z, color: pits ? '#fff0d6' : '#fff3dc', power: pits ? 2 : 9, range: pits ? 20 : 30, s: s + ds, mirror: pits ? 1.2 : 1, pool: pits ? 0.7 : 1, halo: !pits });
        }
      }
    }
    if (zone.type === 'timbered') {
      const side = sideSign(zone.side);
      const houses = planTimbered(track, zone, side);
      plan.rows.set(zone, { side, houses });
      for (const { s } of houses) {
        track.toWorld(s, 0, p);
        const w = track.toWorld(s, side * (p.rail + 2.4), {});
        field.add({ x: w.x, y: p.y + 2.5, z: w.z, color: '#ffb765', power: 2.6, range: 16, s, mirror: 1, pool: 0.5, halo: false });
      }
    }
    if (zone.type === 'lighthouse') {
      const side = sideSign(zone.side);
      track.toWorld(zone.s0, 0, p);
      const w = track.toWorld(zone.s0, side * (p.rail + 14), {});
      plan.lighthouse = { ...w, y: p.y, yaw: w.heading - side * Math.PI / 2 };
      field.add({ x: w.x, y: p.y + LAMP_HEIGHT, z: w.z, color: '#ffe9bd', power: 9, range: 30, s: zone.s0, mirror: 0.6 });
    }
    if (zone.type === 'seatorii') {
      const side = sideSign(zone.side);
      track.toWorld(zone.s0, 0, p);
      const w = track.toWorld(zone.s0, side * (p.rail + 52), {});
      plan.torii = { ...w, y: -1.4, heading: w.heading - Math.PI / 2 + side * 0.55, scale: 2.1, inSea: true };
      field.add({ x: w.x, y: 5, z: w.z, color: '#ff8a4a', power: 7, range: 32, s: zone.s0, mirror: 0.4, halo: false });
    }
    if (zone.type === 'torii') {
      const side = sideSign(zone.side);
      track.toWorld(zone.s0, 0, p);
      const w = track.toWorld(zone.s0, side * (p.rail + 7), {});
      plan.torii = { ...w, side };
      field.add({ x: w.x, y: w.y + 2.4, z: w.z, color: '#ff8a4a', power: 5, range: 18, s: zone.s0, mirror: 1.4 });
    }
  }
  // Floodlights on the cranes of the container port.
  if (track.def.port) for (const z of CRANES) field.add({ x: track.def.port[0], y: 30, z: track.def.port[1] + z, color: '#ffe2b0', power: 110, range: 80, mirror: 0.2, pool: 0 });
  return plan;
}

function instanced(group, geometry, material, items, place, field = null, sample = null) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const object = new THREE.Object3D();
  const light = field ? new Float32Array(items.length * 3) : null;
  items.forEach((item, i) => {
    object.position.set(item.x, item.y, item.z);
    object.rotation.set(0, 0, 0);
    object.scale.set(1, 1, 1);
    place(object, item, i);
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
    if (field) {
      const h = sample?.height ?? 1;
      field.bake(object.position.x, object.position.y + h, object.position.z, 0, sample?.up ?? 0.4, 0, light, i * 3);
    }
  });
  if (field) mesh.geometry = geometry.clone().setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 3));
  mesh.computeBoundingSphere();
  group.add(mesh);
  return mesh;
}

export function buildProps(track, terrain, shared, field, plan, { trees = 2400, grass = 2, rocks = 5, lights } = {}) {
  const group = new THREE.Group();
  const roofs = new THREE.Group();
  group.add(roofs);
  const lit = (options) => withBakedLight(new THREE.MeshStandardMaterial({ roughness: 0.8, ...options }), shared);
  const animated = [];

  // Street lamps.
  const pole = flat([
    new THREE.CylinderGeometry(0.07, 0.11, 6.9, 8).translate(0, 3.3, 0),
    boxAt(3.3, 0.08, 0.08, 1.55, 6.78, 0),
    boxAt(0.8, 0.1, 0.26, 2.9, 6.76, 0),
  ]);
  const placePole = (o, item) => { o.rotation.y = item.heading + (item.side > 0 ? Math.PI : 0); };
  const poleMesh = instanced(group, pole, lit({ color: '#565d62', metalness: 0.4, roughness: 0.55 }), plan.poles, placePole, field, { height: 3 });
  if (poleMesh) poleMesh.castShadow = false;
  const head = boxAt(0.66, 0.03, 0.2, 2.9, 6.7, 0);
  const heads = instanced(group, head, new THREE.MeshBasicMaterial({ color: '#fff' }), plan.poles, placePole);
  plan.poles.forEach((item, i) => heads?.setColorAt(i, new THREE.Color(item.color).multiplyScalar(7)));
  const lampSwitches = heads ? [heads] : [];

  // LED chevrons: a sweep runs through each corner in the direction of the turn.
  const board = new THREE.PlaneGeometry(0.78, 0.78);
  const led = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uMap: { value: chevronTexture() }, uTime: shared.uTime, uGain: { value: 1 } },
    vertexShader: `attribute float aOrder; attribute float aTurn; varying vec2 vUv; varying float vOrder;
      void main(){ vUv = vec2(aTurn > 0. ? 1. - uv.x : uv.x, uv.y); vOrder = aOrder; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uGain; varying vec2 vUv; varying float vOrder;
      void main(){ float m = texture2D(uMap, vUv).r; float dots = .7 + .3 * step(.3, fract(vUv.x * 18.)) * step(.3, fract(vUv.y * 18.));
        float sweep = .55 + 1.5 * pow(max(.0001, cos((uTime * 1.1 - vOrder * .16) * 6.2832)), 6.);
        gl_FragColor = vec4(vec3(1., .56, .08) * m * dots * sweep * uGain * 1.7 + vec3(.012), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const boards = instanced(group, board, led, plan.chevrons, (o, item) => { o.rotation.y = item.heading + Math.PI; });
  if (boards) {
    boards.geometry = board.clone();
    boards.geometry.setAttribute('aOrder', new THREE.InstancedBufferAttribute(new Float32Array(plan.chevrons.map((c) => c.order)), 1));
    boards.geometry.setAttribute('aTurn', new THREE.InstancedBufferAttribute(new Float32Array(plan.chevrons.map((c) => c.turn)), 1));
    animated.push(led);
    instanced(group, flat([boxAt(0.84, 0.84, 0.04, 0, 0, 0.03), boxAt(0.07, 1.6, 0.07, 0, -0.9, 0.05)]), lit({ color: '#1b1d1f' }), plan.chevrons,
      (o, item) => { o.rotation.y = item.heading + Math.PI; o.translateZ(-0.07); }, field, { height: 0 });
  }

  // Orange convex curve mirrors, a fixture of every Japanese mountain road.
  const mirrorPost = flat([new THREE.CylinderGeometry(0.05, 0.05, 3, 8).translate(0, 1.5, 0), new THREE.TorusGeometry(0.44, 0.05, 8, 28).translate(0, 2.7, 0.1)]);
  const face = (o, item) => { o.rotation.y = item.heading + (item.outside > 0 ? -Math.PI / 2 : Math.PI / 2); };
  instanced(group, mirrorPost, lit({ color: '#d9601a', roughness: 0.45 }), plan.mirrors, face, field, { height: 2 });
  const glass = new THREE.SphereGeometry(0.9, 24, 10, 0, Math.PI * 2, 0, 0.5).rotateX(Math.PI / 2).translate(0, 2.7, -0.68);
  instanced(group, glass, new THREE.MeshStandardMaterial({ color: '#dfe8ee', metalness: 1, roughness: 0.04 }), plan.mirrors, face);

  // Vending machines.
  if (plan.vending.length) {
    const photo = getTexture('vending.webp');
    const shine = getTexture('vending-glow.webp');
    const stand = (o, item) => { o.rotation.y = item.yaw; o.position.y -= 0.05; };
    const front = () => new THREE.PlaneGeometry(1.08, 1.9).translate(0, 0.98, 0.365);
    if (photo && shine) {
      // A red one and a white one take turns; both are on one picture. They light the road but not themselves:
      // the lamp stands so close that the white one would burn out.
      const face = lit({ map: photo, emissiveMap: shine, emissive: '#ffffff', roughness: 0.45 });
      lampSwitches.push({ set: (night) => { face.emissiveIntensity = lerp(0.25, 1.9, night); } });
      [['#a51f1c', 0], ['#cfc8bb', 0.5]].forEach(([color, u], kind) => {
        const list = plan.vending.filter((_, i) => i % 2 === kind);
        if (!list.length) return;
        const plane = front();
        const { uv } = plane.attributes;
        for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) / 2);
        instanced(group, boxAt(1.1, 1.9, 0.72, 0, 0.98, 0), lit({ color, roughness: 0.5 }), list, stand);
        instanced(group, plane, face, list, stand);
      });
    } else {
      instanced(group, boxAt(1.12, 1.9, 0.72, 0, 0.98, 0), lit({ color: '#d9dde0', roughness: 0.4 }), plan.vending, stand, field);
      const glow = new THREE.MeshBasicMaterial({ map: vendingTexture() });
      glow.color.setScalar(1.9);
      instanced(group, front(), glow, plan.vending, stand);
      lampSwitches.push({ material: glow, night: 1.9, day: 0.8 });
    }
  }

  const sectionRange = (zone) => {
    const from = Math.round(zone.s0 / track.ds);
    const to = from + Math.round(track.deltaS(zone.s0, zone.s1) / track.ds);
    return { from, to };
  };
  const concrete = concreteMaterial(shared);
  const oldWall = concreteMaterial(shared, { mossy: true });
  const ivy = [];

  for (const zone of track.zones) {
    if (zone.type === 'cliff') group.add(buildCliff(track, zone, shared, field));
    if (zone.type === 'wall') {
      const { from, to } = sectionRange(zone);
      const side = sideSign(zone.side);
      const wall = new THREE.Mesh(field.bakeGeometry(extrudeAlong(track, side, [[0.02, -0.4], [0.02, 0.8], [0.12, 0.84], [0.55, 4.2], [0.62, 4.35], [1.1, 4.4], [6, 5.4]], { from, to, step: 2 })), oldWall);
      wall.receiveShadow = true;
      group.add(wall);
      // Precast ribs give the wall scale and make speed readable in the headlights.
      const ribs = [];
      for (let i = from; i < to; i += concrete.map ? 8 : 4) {
        const p = track.toWorld(i * track.ds, 0);
        const w = track.toWorld(i * track.ds, side * (p.rail + 0.3));
        ribs.push({ x: w.x, y: w.y, z: w.z, heading: w.heading });
        const top = track.toWorld((i + 3) * track.ds, side * (p.rail + 0.5));
        if ((i - from) % 24 < 16) ivy.push({ x: top.x, y: p.y + 4.4, z: top.z, yaw: top.heading - side * Math.PI / 2, width: 5.2 });
      }
      instanced(group, new THREE.BoxGeometry(0.42, 3.5, 0.3).translate(0, 2.4, 0), lit({ color: '#77756e', roughness: 0.95 }), ribs,
        (o, item) => { o.rotation.order = 'YXZ'; o.rotation.y = item.heading; o.rotation.z = side * -0.13; }, field, { height: 1.5 });
    }
    if (zone.type === 'bridge') buildBridge(group, track, zone, sectionRange(zone), lit, field, concrete);
    if (zone.type === 'tunnel') buildTunnel(roofs, track, sectionRange(zone), field, shared, oldWall, groundMaterial(shared, true), ivy);
    if (zone.type === 'village') buildVillage(group, track, zone, sideSign(zone.side), lit, field, concrete, lampSwitches);
    if (zone.type === 'pits') buildPits(group, track, zone, plan.rows.get(zone), lit, field, lampSwitches);
    if (zone.type === 'grandstand') buildGrandstand(group, track, zone, plan.rows.get(zone), lit, field, lampSwitches);
    if (zone.type === 'timbered') buildTimbered(group, track, zone, plan.rows.get(zone), lit, field, lampSwitches);
    if (zone.type === 'harbour') buildHarbour(group, track, zone, sideSign(zone.side), lit, field, concrete, lampSwitches);
    if (zone.type === 'shed') {
      const { from, to } = sectionRange(zone);
      group.add(new THREE.Mesh(field.bakeGeometry(extrudeAlong(track, -1, [[0.02, -0.4], [0.02, 5.1]], { from, to, step: 2 })), oldWall));
      const roof = extrudeAlong(track, -1, [[0.4, 5.75], [0.02, 5.1], [-13.6, 5.1], [-13.9, 5.1], [-13.9, 5.75], [0.4, 5.75]], { from, to, step: 2 });
      roofs.add(new THREE.Mesh(field.bakeGeometry(roof), concrete));
      const pillars = [];
      for (let i = from + 1; i < to; i += 4) {
        const p = track.toWorld(i * track.ds, 0);
        const w = track.toWorld(i * track.ds, p.rail + 0.4);
        pillars.push({ x: w.x, y: w.y, z: w.z, heading: w.heading });
      }
      instanced(group, new THREE.BoxGeometry(0.5, 5.4, 0.55).translate(0, 2.5, 0), lit({ color: '#74736c', roughness: 0.95 }), pillars,
        (o, item) => { o.rotation.y = item.heading; }, field, { height: 2 });
      const tubes = instanced(group, new THREE.BoxGeometry(0.16, 0.07, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(SHED).multiplyScalar(5) }), plan.shedLamps,
        (o, item) => { o.position.y += 4.95; o.rotation.y = item.heading; });
      if (tubes) lampSwitches.push(tubes);
    }
    if (zone.type === 'poles') {
      const { from, to } = sectionRange(zone);
      const side = sideSign(zone.side);
      const items = [];
      for (let i = from; i < to; i += Math.round(34 / track.ds)) {
        const p = track.toWorld(i * track.ds, 0);
        const w = track.toWorld(i * track.ds, side * (p.rail + 2.6));
        items.push({ ...w });
      }
      const utility = flat([
        new THREE.CylinderGeometry(0.13, 0.2, 10.5, 8).translate(0, 4.6, 0), boxAt(2.2, 0.1, 0.12, 0, 9.3, 0), boxAt(1.7, 0.1, 0.12, 0, 8.5, 0),
        new THREE.CylinderGeometry(0.27, 0.27, 0.9, 10).translate(0.42, 7.4, 0),
      ]);
      instanced(group, utility, lit({ color: '#5d5a54' }), items, (o, item) => { o.rotation.y = item.heading; }, field, { height: 3 });
      const wires = [];
      for (let i = 0; i < items.length - 1; i++) {
        for (const [lateral, h] of [[-1, 9.4], [0.1, 9.4], [1, 9.4], [-0.7, 8.6], [0.7, 8.6]]) {
          const at = (q) => new THREE.Vector3(q.x + Math.cos(q.heading) * lateral, q.y + h, q.z - Math.sin(q.heading) * lateral);
          const a = at(items[i]);
          const b = at(items[i + 1]);
          for (let k = 0; k < 8; k++) {
            for (const u of [k / 8, (k + 1) / 8]) {
              const v = a.clone().lerp(b, u);
              wires.push(v.x, v.y - Math.sin(u * Math.PI) * 0.7, v.z);
            }
          }
        }
      }
      const wire = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
      group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#0b0c0e' })));
    }
  }

  const signs = plan.drivein ? buildDriveIn(group, track, plan.drivein, lit, field, lampSwitches) : null;
  if (plan.petrol) buildPetrol(group, track, plan.petrol, lit, field, lampSwitches);
  if (plan.lighthouse) buildLighthouse(group, plan.lighthouse, lit, field, shared, lampSwitches);
  if (plan.torii) buildTorii(group, plan.torii, lit, field, lampSwitches);
  hangIvy(group, ivy, shared, field);
  if (track.def.port) buildPort(group, track.def.port, lit, field, concrete, lampSwitches);
  if (track.def.scenery === 'coast') buildObservatory(group, track, terrain, lit, field, lampSwitches);
  const gantry = buildGantry(group, track, lit, field);
  lights?.buildLamps(group, field);
  const keepOut = track.zones.filter((z) => ['drivein', 'petrol', 'torii'].includes(z.type)).map((z) => track.toWorld(z.s0 + track.deltaS(z.s0, z.s1) / 2, sideSign(z.side) * 12));
  for (const zone of track.zones.filter((z) => FRONTAGE.includes(z.type))) {
    const span = track.deltaS(zone.s0, zone.s1);
    for (let u = 0; u <= span; u += 9) for (const out of [14, 28]) keepOut.push(track.toWorld(zone.s0 + Math.min(u, span), sideSign(zone.side) * (track.half[0] + track.railGap + out)));
  }
  scatterRocks(group, track, terrain, shared, field, keepOut, Math.round(trees / 14), rocks);
  const nature = new Nature(group, track, terrain, shared, field, { trees, grass }, keepOut);

  return {
    group, roofs, gantry, signs,
    /** @param foliage how dark the plants get; they still catch the light of the sky at sunset */
    setNight(amount, foliage = amount) {
      led.uniforms.uGain.value = lerp(0.8, 1, amount);
      nature.setNight(foliage);
      for (const s of lampSwitches) {
        if (s.set) s.set(amount);
        else if (s.isInstancedMesh) s.material.color.copy(s.userData.base ??= s.material.color.clone()).multiplyScalar(lerp(0.12, 1, amount));
        else s.material.color.setScalar(lerp(s.day, s.night, amount));
      }
    },
  };
}

// The picture in pixels: its middle, the ground, and metres per pixel. Every part takes its paint straight from the front.
const TORII = { x: 800, ground: 1405, scale: 0.0051, sheet: [80, 180, 1440, 1250] };

function toriiWood() {
  const { x: middle, ground, scale, sheet } = TORII;
  const X = (px) => (px - middle) * scale;
  const Y = (py) => (ground - py) * scale;
  const post = (top, foot) => {
    const g = new THREE.CylinderGeometry(48 * scale, 54 * scale, Y(345), 18, 4, true).translate(0, Y(345) / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + X(foot) + (X(top) - X(foot)) * (p.getY(i) / Y(345)));
    return g;
  };
  const collar = (px) => new THREE.CylinderGeometry(60 * scale, 60 * scale, 44 * scale, 18).translate(X(px), Y(360), 0);
  const sleeve = (px) => new THREE.CylinderGeometry(63 * scale, 65 * scale, 200 * scale, 18, 1, true).translate(X(px), Y(1304), 0);
  const bar = (x0, x1, y0, y1, deep, curve = 0, taper = 0) => {
    const g = new THREE.BoxGeometry(X(x1) - X(x0), Y(y0) - Y(y1), deep, 16, 1, 1);
    const p = g.attributes.position;
    const half = (X(x1) - X(x0)) / 2;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / half;
      p.setXY(i, p.getX(i) * (p.getY(i) < 0 ? 1 - taper : 1) + X((x0 + x1) / 2), p.getY(i) + (Y(y0) + Y(y1)) / 2 + t * t * curve);
    }
    return g;
  };
  const wood = flat([post(430, 398), post(1168, 1206), collar(434), collar(1166), sleeve(398), sleeve(1206),
    bar(192, 1408, 460, 535, 0.24), bar(763, 839, 352, 462, 0.2), bar(168, 1432, 288, 356, 0.42, 0.06, 0.012), bar(92, 1508, 240, 284, 0.56, 0.25, 0.03)]);
  const { position, uv } = wood.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) / scale + middle - sheet[0]) / sheet[2], 1 - (ground - position.getY(i) / scale - sheet[1]) / sheet[3]);
  return wood;
}

function buildTorii(group, at, lit, field, switches) {
  const root = new THREE.Group();
  root.position.set(at.x, at.y - 0.1, at.z);
  root.rotation.y = at.heading + Math.PI / 2;
  root.scale.setScalar(at.scale ?? 1);
  const bake = (g) => {
    root.updateMatrixWorld(true);
    const world = g.clone().applyMatrix4(root.matrixWorld);
    world.computeVertexNormals();
    field.bakeGeometry(world);
    return g.setAttribute('aLight', world.attributes.aLight);
  };
  const photo = getTexture('torii.webp');
  const rope = getTexture('torii-rope.webp');
  if (photo && rope) {
    const wood = toriiWood();
    wood.computeVertexNormals();
    root.add(new THREE.Mesh(bake(wood), lit({ map: photo, roughness: 0.7 })));
    const strand = new THREE.PlaneGeometry(883 * TORII.scale, 425 * TORII.scale).translate((803.5 - TORII.x) * TORII.scale, (TORII.ground - 637.5) * TORII.scale, 0.34).toNonIndexed();
    root.add(new THREE.Mesh(bake(strand), lit({ map: rope, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })));
  } else {
    const red = flat([
      new THREE.CylinderGeometry(0.2, 0.25, 5.2, 14).translate(-2.1, 2.6, 0), new THREE.CylinderGeometry(0.2, 0.25, 5.2, 14).translate(2.1, 2.6, 0),
      boxAt(5.6, 0.32, 0.3, 0, 4.1, 0), boxAt(0.3, 0.7, 0.2, 0, 4.6, 0),
    ]);
    const beam = new THREE.BoxGeometry(6.9, 0.42, 0.5, 12, 1, 1).translate(0, 5.25, 0);
    for (let i = 0; i < beam.attributes.position.count; i++) {
      const x = beam.attributes.position.getX(i);
      beam.attributes.position.setY(i, beam.attributes.position.getY(i) + (x / 3.45) ** 2 * 0.34);
    }
    red.computeVertexNormals();
    root.add(new THREE.Mesh(bake(red), lit({ color: '#b3261a', roughness: 0.55 })));
    root.add(new THREE.Mesh(bake(flat([beam])), lit({ color: '#8f1d14', roughness: 0.55 })));
  }
  if (at.inSea) { group.add(root); return; }
  const stone = flat([-3.6, 3.6].flatMap((x) => [boxAt(0.6, 0.3, 0.6, x, 0.15, 0.6), boxAt(0.22, 1, 0.22, x, 0.8, 0.6), boxAt(0.9, 0.16, 0.9, x, 1.86, 0.6)]));
  root.add(new THREE.Mesh(bake(stone), lit({ color: '#6d6c66' })));
  const lantern = new THREE.MeshBasicMaterial({ color: '#ffb066' });
  lantern.color.multiplyScalar(3);
  root.add(new THREE.Mesh(flat([-3.6, 3.6].map((x) => boxAt(0.42, 0.46, 0.42, x, 1.54, 0.6))), lantern));
  group.add(root);
}

function buildGantry(group, track, lit, field) {
  const p = track.toWorld(track.startS + 1.4, 0);
  const root = new THREE.Group();
  root.position.set(p.x, p.y, p.z);
  root.rotation.y = p.heading;
  const span = p.rail + 0.9;
  const frame = flat([
    boxAt(0.3, 6.3, 0.3, -span, 3, 0), boxAt(0.3, 6.3, 0.3, span, 3, 0),
    boxAt(span * 2 + 0.3, 0.16, 0.5, 0, 6.05, 0), boxAt(span * 2 + 0.3, 0.12, 0.5, 0, 4.95, 0),
  ]);
  root.updateMatrixWorld(true);
  const world = frame.clone().applyMatrix4(root.matrixWorld);
  world.computeVertexNormals();
  field.bakeGeometry(world);
  frame.setAttribute('aLight', world.attributes.aLight);
  root.add(new THREE.Mesh(frame, lit({ color: '#30353a', metalness: 0.4 })));
  const banner = signTexture(track.name.toUpperCase(), { width: 1024, height: 96, bg: '#0b0e11', fg: '#f3efe6', border: false });
  const bannerMaterial = new THREE.MeshBasicMaterial({ map: banner });
  bannerMaterial.color.setScalar(1.15);
  for (const turn of [0, Math.PI]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.96, 0.94), bannerMaterial);
    face.position.set(0, 5.5, turn ? -0.26 : 0.26);
    face.rotation.y = turn;
    root.add(face);
  }
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.96, 0.24), new THREE.MeshBasicMaterial({ map: checkerTexture() }));
  strip.position.set(0, 4.72, -0.05);
  strip.rotation.y = Math.PI;
  root.add(strip);
  // Five start lights hang below the banner, facing the grid.
  const lights = [];
  for (let i = 0; i < 5; i++) {
    const material = new THREE.MeshBasicMaterial({ color: '#160303' });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 24).rotateX(Math.PI / 2), material);
    lamp.position.set((2 - i) * 0.62, 4.3, -0.3);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.14), new THREE.MeshStandardMaterial({ color: '#0a0b0c', roughness: 0.7 }));
    hood.position.set(lamp.position.x, 4.3, -0.2);
    root.add(hood, lamp);
    lights.push(material);
  }
  group.add(root);
  return {
    setLights(count, go) {
      lights.forEach((m, i) => {
        if (go) m.color.setRGB(0.1, 3.4, 0.9);
        else if (i < count) m.color.setRGB(5.5, 0.15, 0.08);
        else m.color.setRGB(0.05, 0.01, 0.01);
      });
    },
  };
}

/** Glowing arches used only in Checkpoint mode; repositioned as the player advances. */
export class CheckpointArch {
  constructor(track) {
    this.track = track;
    this.root = new THREE.Group();
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.1, 2.6) });
    this.veil = new THREE.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.s = NaN;
  }

  moveTo(s) {
    if (s === this.s) return;
    this.s = s;
    this.root.children.forEach((mesh) => mesh.geometry.dispose());
    this.root.clear();
    const p = this.track.toWorld(s, 0);
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = p.heading;
    const w = p.rail + 0.1;
    this.root.add(new THREE.Mesh(flat([boxAt(0.14, 5.4, 0.14, -w, 2.7, 0), boxAt(0.14, 5.4, 0.14, w, 2.7, 0), boxAt(w * 2, 0.14, 0.14, 0, 5.4, 0)]), this.material));
    this.root.add(new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 5.4).translate(0, 2.7, 0), this.veil));
  }
}
