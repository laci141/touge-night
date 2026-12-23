// Guardrail and car-to-car contact. Rails are analytic (track offset), so a car can never tunnel out.

import { clamp, saturate, wrapAngle } from '../core/math.js';

const RAIL_RESTITUTION = 0.16;
const CAR_RESTITUTION = 0.18;

export function resolveGuardrail(car, dt) {
  const { proj, track } = car;
  const relative = wrapAngle(car.yaw - proj.heading);
  const extent = Math.abs(Math.cos(relative)) * car.halfWidth + Math.abs(Math.sin(relative)) * car.halfLength;
  const limit = proj.rail - extent;
  const side = Math.sign(proj.d);
  const penetration = Math.abs(proj.d) - limit;
  car.scraping = Math.max(0, car.scraping - dt * 6);
  if (penetration <= 0) return false;

  const nx = Math.cos(proj.heading) * side;
  const nz = -Math.sin(proj.heading) * side;
  car.x -= nx * penetration;
  car.z -= nz * penetration;
  const outward = car.vx * nx + car.vz * nz;
  if (outward > 0) {
    car.vx -= nx * outward * (1 + RAIL_RESTITUTION);
    car.vz -= nz * outward * (1 + RAIL_RESTITUTION);
    const scrub = 1 - Math.min(0.3, 0.02 * outward) - 0.35 * dt;
    car.vx *= scrub;
    car.vz *= scrub;
    if (outward > car.impact) { car.impact = outward; car.impactSide = side; }
    if (outward > 2.5) { car.breakChain(); car.driftLevel *= 0.3; }
    if (outward > 0.05 && car.speed > 4) { car.scraping = 1; car.impactSide = side; }
  }
  // Glance: swing the nose along the rail instead of letting the car stick into it.
  const direction = Math.abs(relative) < Math.PI / 2 ? 0 : Math.PI;
  const error = wrapAngle(relative - direction);
  const noseIn = Math.sin(relative) * side > 0 === (car.forwardSpeed >= 0);
  if (noseIn) {
    car.yaw = wrapAngle(car.yaw - error * saturate((5 + Math.max(0, outward) * 1.6) * dt));
    if (car.yawRate * side > 0) car.yawRate *= 0.82;
  }
  car.updateSurface();
  if (track.def.railGap && Math.abs(car.proj.d) > car.proj.rail) {
    // Belt and braces for extreme overlaps, e.g. a pile-up pushing sideways into the rail.
    const back = Math.abs(car.proj.d) - car.proj.rail + car.halfWidth;
    car.x -= nx * back;
    car.z -= nz * back;
    car.updateSurface();
  }
  return true;
}

const CIRCLES = [-1, 0, 1];

/** Each car is three circles along its length: cheap, stable and enough for door-to-door contact. */
export function resolveCars(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const reach = a.halfLength + b.halfLength;
  if (dx * dx + dz * dz > reach * reach || Math.abs(a.y - b.y) > 2.5) return 0;
  let deepest = 0;
  let nx = 0;
  let nz = 0;
  let leverA = 0;
  let leverB = 0;
  const ra = a.halfWidth;
  const rb = b.halfWidth;
  for (const i of CIRCLES) {
    const oa = i * (a.halfLength - ra);
    const ax = a.x + Math.sin(a.yaw) * oa;
    const az = a.z + Math.cos(a.yaw) * oa;
    for (const j of CIRCLES) {
      const ob = j * (b.halfLength - rb);
      const cx = b.x + Math.sin(b.yaw) * ob - ax;
      const cz = b.z + Math.cos(b.yaw) * ob - az;
      const dist = Math.hypot(cx, cz) || 1e-4;
      const depth = ra + rb - dist;
      if (depth > deepest) {
        deepest = depth;
        nx = cx / dist;
        nz = cz / dist;
        leverA = oa;
        leverB = ob;
      }
    }
  }
  if (deepest <= 0) return 0;

  const ima = 1 / a.spec.mass;
  const imb = 1 / b.spec.mass;
  const total = ima + imb;
  a.x -= (nx * deepest * ima) / total;
  a.z -= (nz * deepest * ima) / total;
  b.x += (nx * deepest * imb) / total;
  b.z += (nz * deepest * imb) / total;
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing <= 0) return 0;
  const impulse = ((1 + CAR_RESTITUTION) * closing) / total;
  a.vx -= nx * impulse * ima;
  a.vz -= nz * impulse * ima;
  b.vx += nx * impulse * imb;
  b.vz += nz * impulse * imb;
  // A small share of the spin a real contact would cause, so taps unsettle but do not end races.
  const spin = 0.12;
  const crossA = nx * Math.cos(a.yaw) - nz * Math.sin(a.yaw);
  const crossB = nx * Math.cos(b.yaw) - nz * Math.sin(b.yaw);
  a.yawRate = clamp(a.yawRate - (leverA * crossA * impulse * spin) / a.spec.inertia, -2.5, 2.5);
  b.yawRate = clamp(b.yawRate + (leverB * crossB * impulse * spin) / b.spec.inertia, -2.5, 2.5);
  a.impact = Math.max(a.impact, closing * 0.7);
  b.impact = Math.max(b.impact, closing * 0.7);
  return closing;
}
