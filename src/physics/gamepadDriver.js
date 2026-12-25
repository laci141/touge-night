// Turns a controller into the input the vehicle expects. Stick and triggers go through almost as they are; the limits
// of steering are those of the keyboard, so a lap time means the same with either.

import { approach, lerp, smoothstep } from '../core/math.js';
import { steeringAuthority } from './keyboardDriver.js';
import { createInput } from './vehicle.js';

export class GamepadDriver {
  constructor() {
    this.input = createInput();
    this.steer = 0;
  }

  reset() {
    Object.assign(this.input, createInput());
    this.steer = 0;
  }

  /** @param keys { left, right, handbrake, nitro, pad: { steer, gas, brake } } steer 1 is left, as in the vehicle */
  update(dt, keys, car) {
    const { input } = this;
    const { steer = 0, gas = 0, brake = 0 } = keys.pad ?? {};
    const digital = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const calm = smoothstep(12, 72, car.speed);
    // The wheels follow a stick quickly, but not in one step; the D-pad is a pair of keys and turns in gently.
    const rate = (digital ? lerp(6, 2.4, calm) : lerp(16, 7, calm)) * (car.drifting ? 1.35 : 1);
    this.steer = approach(this.steer, digital || steer, rate * dt);
    input.steer = this.steer * steeringAuthority(car.speed);
    input.throttle = approach(input.throttle, keys.nitro && brake < 0.1 ? 1 : gas, 10 * dt);
    input.brake = approach(input.brake, brake, 12 * dt);
    input.handbrake = !!keys.handbrake;
    input.nitro = !!keys.nitro;
    return input;
  }
}
