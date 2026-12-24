// Opponent driver. Uses the same Vehicle as the player and only ever produces an input object:
// pure-pursuit steering on the racing line, speed from the car's own profile, and lateral
// offsets for overtaking and defending that are clamped well inside the guardrails.

import { approach, clamp, createRng, lerp, saturate, wrapAngle } from '../core/math.js';
import { createInput } from '../physics/vehicle.js';

const SIDE_ROOM = 0.9; // metres kept free beside another car
const FOLLOW_GAP = 1.5; // metres kept free behind another car
const FOLLOW_BRAKING = 4; // m/s2 a driver plans with when closing in, well below what the brakes can do
const REACTION = 0.35; // seconds of sideways movement a driver sees coming

export class AiDriver {
  constructor(car, profile, { skill = 0.95, seed = 1 } = {}) {
    this.car = car;
    this.profile = profile;
    this.skill = skill;
    this.input = createInput();
    this.offset = 0;
    this.lo = -Infinity;
    this.hi = Infinity;
    this.stuckTime = 0;
    this.wantsReset = false;
    const rng = createRng(seed);
    this.bias = (rng() - 0.5) * 0.9;
    this.phase = rng() * 100;
    this.time = 0;
  }

  update(dt, cars, { racing = true, pace = 1 } = {}) {
    const { car, input } = this;
    const { track, proj } = car;
    this.time += dt;
    if (!racing) {
      Object.assign(input, { steer: 0, throttle: 0, brake: 1, handbrake: false, nitro: false });
      return input;
    }

    const speed = Math.max(car.forwardSpeed, 0);
    const traffic = this.#readTraffic(cars);
    this.offset = approach(this.offset, traffic.offset, 3.2 * dt);
    this.lo = traffic.lo;
    this.hi = traffic.hi;

    // Pure pursuit. Shorter lookahead in tight corners keeps the car off the inside rail.
    const bend = Math.abs(track.valueAt(track.lineK, proj.s + speed * 0.35));
    // A long minimum at walking pace makes the field pull off the grid in lanes instead of darting across.
    const shortest = lerp(14, 6, saturate((speed - 5) / 9));
    const lookahead = clamp(5 + speed * lerp(0.42, 0.24, saturate(bend * 18)), shortest, 34);
    const aim = this.#aimPoint(proj.s + lookahead);
    const dx = aim.x - car.x;
    const dz = aim.z - car.z;
    const travel = speed > 6 ? car.yaw + clamp(car.slip, -0.25, 0.25) : car.yaw;
    const bearing = wrapAngle(Math.atan2(dx, dz) - travel);
    const curvature = (2 * Math.sin(bearing)) / Math.max(4, Math.hypot(dx, dz));
    const lateralG = (curvature * speed * speed) / (car.spec.muFront * 9.81);
    const lowSpeedSteer = Math.atan(curvature * car.spec.wheelbase) / car.spec.steerMax;
    const steer = lerp(lowSpeedSteer * 1.3, lateralG * 1.05 + lowSpeedSteer * 0.25, saturate((speed - 4) / 6));
    input.steer = clamp(steer, -1, 1);

    // Speed control against the profile a moment ahead.
    const wave = 1 + 0.012 * Math.sin(this.time * 0.37 + this.phase);
    const factor = this.skill * pace * wave;
    let target = track.valueAt(this.profile.speed, proj.s + 1.5 + speed * 0.12) * factor;
    if (traffic.follow < Infinity) target = Math.min(target, traffic.follow);
    const offLine = Math.abs(proj.d - this.#lineOffset(proj.s));
    if (offLine > 2.2) target *= 0.96;
    const error = target - speed;
    input.throttle = clamp(error * 0.7 + 0.25, 0, 1);
    input.brake = error < -0.6 ? clamp(-error * 0.35, 0, 1) : 0;
    if (input.brake > 0) input.throttle = 0;
    if (Math.abs(car.slip) > 0.22) input.throttle *= 0.5;
    input.handbrake = false;
    car.nitro = Math.min(1, car.nitro + 0.018 * dt);
    input.nitro = car.nitro > 0.25 && error > 6 && bend < 0.006 && Math.abs(input.steer) < 0.25;

    const stuck = racing && car.speed < 2;
    this.stuckTime = stuck ? this.stuckTime + dt : 0;
    const backwards = Math.abs(wrapAngle(car.yaw - proj.heading)) > 1.7;
    this.wantsReset = this.stuckTime > 2.5 || (backwards && this.stuckTime > 0.8);
    return input;
  }

  #lineOffset(s) {
    const { track } = this.car;
    const half = track.valueAt(track.half, s);
    const margin = this.car.halfWidth + 0.35;
    const wanted = clamp(track.valueAt(track.lineD, s) + this.offset + this.bias * 0.4, this.lo, this.hi);
    return clamp(wanted, -(half - margin), half - margin);
  }

  #aimPoint(s) {
    return this.car.track.toWorld(s, this.#lineOffset(s));
  }

  /**
   * Reads the cars around: which side to pass the nearest one ahead, how fast we may close in on it,
   * and the strip of road (`lo`..`hi`, metres from the centreline) that cars beside us leave free.
   */
  #readTraffic(cars) {
    const { car } = this;
    const { track, proj } = car;
    const edge = proj.half - car.halfWidth - 0.35;
    const drift = lateralSpeed(car);
    let offset = 0;
    let follow = Infinity;
    let nearest = Infinity;
    let lo = -Infinity;
    let hi = Infinity;
    for (const other of cars) {
      if (other === car || other.ghosted) continue;
      const gap = track.deltaS(proj.s, other.proj.s);
      if (Math.abs(gap) > 90) continue;
      const side = other.proj.d - proj.d;
      const width = car.halfWidth + other.halfWidth;
      const free = Math.abs(gap) - car.halfLength - other.halfLength;
      const closing = car.speed - other.speed;
      // Where the other car will be across the road in a moment, so a car moving over is seen early.
      const soon = other.proj.d + clamp(lateralSpeed(other) * REACTION, -1.2, 1.2);

      // Beside us, or about to be: the strip it needs is not ours, whatever the racing line says.
      if (free < 1 + Math.abs(closing) * 0.3 && Math.abs(side) > width * 0.6) {
        if (side > 0) hi = Math.min(hi, Math.min(other.proj.d, soon) - width - SIDE_ROOM);
        else lo = Math.max(lo, Math.max(other.proj.d, soon) + width + SIDE_ROOM);
      }
      if (gap <= 0) continue;

      if (gap < 12 + Math.max(0, closing) * 2 && gap < nearest) {
        nearest = gap;
        const lineHere = track.valueAt(track.lineD, other.proj.s);
        const passLeft = soon + width + SIDE_ROOM;
        const passRight = soon - width - SIDE_ROOM;
        const leftOk = passLeft < edge;
        const rightOk = passRight > -edge;
        if (leftOk || rightOk) {
          const pickLeft = leftOk && (!rightOk || Math.abs(passLeft - proj.d) < Math.abs(passRight - proj.d));
          offset = (pickLeft ? passLeft : passRight) - lineHere;
        }
      }
      // In our way now or in a moment: arrive behind it at its own speed instead of braking at its bumper.
      const across = Math.min(Math.abs(side), Math.abs(soon - proj.d - drift * REACTION));
      if (across < width + 0.15 && free > -1) {
        const room = Math.max(0, free - FOLLOW_GAP);
        const allowed = Math.sqrt(other.speed ** 2 + 2 * FOLLOW_BRAKING * room) - (free < FOLLOW_GAP ? 1 : 0);
        follow = Math.min(follow, Math.max(3, allowed));
      }
    }
    // Squeezed from both sides: keep to the middle of what is left.
    if (lo > hi) lo = hi = (lo + hi) / 2;
    return { offset: clamp(offset, -7, 7), follow, lo, hi };
  }
}

/** Speed across the road in m/s, positive to the left like `proj.d`. */
function lateralSpeed(car) {
  return car.vx * Math.cos(car.proj.heading) - car.vz * Math.sin(car.proj.heading);
}
