// Converts on/off keys into the analog input the vehicle expects.
// Steering authority and slew rate both fall with speed: sharp in hairpins, calm above 200 km/h.

import { approach, lerp, smoothstep } from '../core/math.js';
import { createInput } from './vehicle.js';

export function steeringAuthority(speed) {
  const kmh = speed * 3.6;
  return lerp(1, 0.86, smoothstep(90, 200, kmh)) * lerp(1, 0.58, smoothstep(200, 320, kmh));
}

export class KeyboardDriver {
  constructor() {
    this.input = createInput();
    this.steerKey = 0;
  }

  reset() {
    Object.assign(this.input, createInput());
    this.steerKey = 0;
  }

  /** @param keys { left, right, up, down, handbrake, nitro } booleans */
  update(dt, keys, car) {
    const { input } = this;
    const want = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const calm = smoothstep(12, 72, car.speed);
    let rate;
    if (want === 0) rate = lerp(8, 5.5, calm);
    else if (want * this.steerKey < 0) rate = lerp(12, 6.5, calm);
    else rate = lerp(6, 2.4, calm);
    if (car.drifting) rate *= 1.35;
    this.steerKey = approach(this.steerKey, want, rate * dt);
    input.steer = this.steerKey * steeringAuthority(car.speed);
    // Nitro means go: it presses the gas too, so one thumb or finger is enough.
    const gas = keys.up || (keys.nitro && !keys.down);
    input.throttle = approach(input.throttle, gas ? 1 : 0, (gas ? 5 : 9) * dt);
    input.brake = approach(input.brake, keys.down ? 1 : 0, (keys.down ? 6 : 12) * dt);
    input.handbrake = !!keys.handbrake;
    input.nitro = !!keys.nitro;
    return input;
  }
}
