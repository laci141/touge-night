import { wrapAngle } from '../src/core/math.js';
import { FIXED_DT } from '../src/core/loop.js';
import { KeyboardDriver } from '../src/physics/keyboardDriver.js';
import { Vehicle } from '../src/physics/vehicle.js';

export const DT = FIXED_DT;

/** Infinite flat plane that satisfies the parts of the Track interface a Vehicle uses. */
export const flatTrack = {
  startS: 0, ds: 1, n: 1000, length: 1000, def: {},
  toWorld: (s, d, out = {}) => Object.assign(out, { x: 0, y: 0, z: 0, heading: 0 }),
  deltaS: () => 0,
  project: (x, z, hint, out = {}) => Object.assign(out, {
    index: 0, s: 0, d: 0, heading: 0, half: 1e9, rail: 1e9, slope: 0, crest: 0, bank: 0, curvature: 0, y: 0,
  }),
};

export function drive(spec, startSpeed, script, seconds, grip = 1) {
  const car = new Vehicle(spec, flatTrack);
  car.place(0, 0, startSpeed);
  const keyboard = new KeyboardDriver();
  let maxSlip = 0;
  for (let t = 0; t < seconds; t += DT) {
    car.step(DT, keyboard.update(DT, script(t, car), car), { grip });
    maxSlip = Math.max(maxSlip, Math.abs(car.slip));
  }
  return { car, maxSlipDeg: (maxSlip * 180) / Math.PI };
}

/**
 * Digital-key driver with human limits: decides 10 times a second and acts 100 ms late.
 * It can only press or release keys, exactly like a person on a keyboard.
 */
export function createKeyBot(session, { skill = 0.9, hz = 10, delay = 0.1 } = {}) {
  let keys = {};
  let next = 0;
  let t = 0;
  const queue = [];
  return (dt) => {
    const { track, profile, player, grip, keyboard } = session;
    const { car } = player;
    t += dt;
    if (t >= next) {
      next = t + 1 / hz;
      const v = Math.max(car.forwardSpeed, 1);
      const s = car.proj.s + 5 + v * 0.62;
      const p = track.toWorld(s, track.valueAt(track.lineD, s));
      const dx = p.x - car.x;
      const dz = p.z - car.z;
      const bearing = wrapAngle(Math.atan2(dx, dz) - car.yaw - car.slip);
      const need = ((2 * Math.sin(bearing)) / Math.hypot(dx, dz)) * v * v / (car.spec.muFront * 9.81 * grip);
      const target = track.valueAt(profile.speed, car.proj.s + 3 + v * 0.32) * skill;
      queue.push([t + delay, {
        left: need > keyboard.steerKey + 0.22 || need > 0.75, right: need < keyboard.steerKey - 0.22 || need < -0.75,
        up: v < target, down: v > target + 1.5,
      }]);
    }
    while (queue.length && queue[0][0] <= t) keys = queue.shift()[1];
    return keys;
  };
}
