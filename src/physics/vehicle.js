// Sim-arcade vehicle: a dynamic bicycle model with slip-curve tires, load transfer, an automatic
// gearbox and three driver aids that make digital keys usable:
//
//  1. Slip-targeted steering. A steering command asks the front tires for a slip angle relative to
//     where they are already travelling. Releasing the key therefore unwinds the wheel, and in a
//     slide the wheels counter-steer by themselves. A held key can never exceed peak front grip.
//  2. Yaw governor. Outside a drift it damps yaw and pulls the body slip angle back to zero; inside
//     a drift it steers the slip angle toward a target chosen by the player's steering key.
//  3. Traction budget. Drive force only uses the grip the rear tires are not spending sideways.
//
// Runs at a fixed step and touches no global state, so identical inputs give identical results.

import { approach, clamp, GRAVITY, lerp, saturate, smoothstep, wrapAngle } from '../core/math.js';
import { driveForce } from './carSpecs.js';

const TIRE_SHAPE = 1.35;
const TIRE_PEAK = Math.tan(Math.PI / 2 / TIRE_SHAPE);
const REVERSE_SPEED = 9;
const CHAIN_WINDOW = 2.6;
const MAX_CHAIN = 5;

/** Normalised lateral force: ±1 at the peak slip angle, gently falling beyond it. */
const tireCurve = (slip, peak) => Math.sin(TIRE_SHAPE * Math.atan((slip / peak) * TIRE_PEAK));

export function createInput() {
  return { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false };
}

export class Vehicle {
  constructor(spec, track) {
    this.spec = spec;
    this.track = track;
    this.halfLength = spec.length / 2;
    this.halfWidth = spec.width / 2;
    this.cgToFront = spec.wheelbase * (1 - spec.frontShare);
    this.cgToRear = spec.wheelbase * spec.frontShare;
    this.proj = {};
    this.place(track.startS, 0);
  }

  place(s, d = 0, speed = 0) {
    const p = this.track.toWorld(s, d);
    Object.assign(this, {
      x: p.x, z: p.z, yaw: p.heading, vx: Math.sin(p.heading) * speed, vz: Math.cos(p.heading) * speed,
      yawRate: 0, steerAngle: 0, slip: 0, forwardSpeed: speed, lateralSpeed: 0, speed,
      ax: 0, ay: 0, gear: 0, rpm: 0.12, shiftTimer: 0, reversing: false, wheelSpin: 0,
      driftLevel: 0, driftSide: 0, drifting: false, driftScore: 0, driftTime: 0, chain: 0, chainTimer: 0,
      nitroActive: false, bodyRoll: 0, bodyPitch: 0, bodyRollRate: 0, bodyPitchRate: 0,
      throttle: 0, brake: 0, handbrake: false, onShoulder: false, rearUse: 0,
      impact: 0, impactSide: 0, scraping: 0, wheelSlip: 0,
    });
    this.nitro ??= 0.35;
    this.track.project(this.x, this.z, Math.floor(p.s ?? this.track.project(this.x, this.z).s / this.track.ds) % this.track.n, this.proj);
    this.y = this.proj.y;
    this.pitch = this.proj.slope;
    this.roll = this.proj.bank;
    this.progress ??= 0;
  }

  /** Moves the car to track position s without disturbing its accumulated race distance. */
  recover(s) {
    const before = this.proj.s;
    this.place(s, 0);
    this.progress += this.track.deltaS(before, this.proj.s);
  }

  step(dt, input, env) {
    const { spec, track, proj } = this;
    const sinYaw = Math.sin(this.yaw);
    const cosYaw = Math.cos(this.yaw);
    const vF = this.vx * sinYaw + this.vz * cosYaw;
    const vL = this.vx * cosYaw - this.vz * sinYaw;
    const speed = Math.hypot(vF, vL);
    const steer = clamp(input.steer, -1, 1);

    // Surface under the car.
    this.onShoulder = Math.abs(proj.d) + this.halfWidth * 0.6 > proj.half;
    const grip = env.grip * (this.onShoulder ? 0.86 : 1);
    const compression = clamp((proj.crest * speed * speed) / GRAVITY, -0.3, 0.35);
    const load = spec.mass * GRAVITY * (1 + compression + spec.downforce * speed * speed);
    // Half of the real transfer: enough for trail-braking rotation, not enough to swap ends on a key tap.
    const transfer = clamp((0.5 * this.ax * spec.cgHeight) / (spec.wheelbase * GRAVITY), -0.12, 0.12);
    const loadFront = load * (spec.frontShare - transfer);
    const loadRear = load * (1 - spec.frontShare + transfer);

    this.#updateDriftState(dt, input, steer, speed);
    const drift = this.driftLevel;

    // --- Longitudinal -------------------------------------------------------------------------
    if (input.throttle > 0.05) this.reversing = false;
    else if (input.brake > 0.05 && vF < 0.6) this.reversing = true;
    this.throttle = this.reversing ? 0 : input.throttle;
    this.brake = this.reversing ? 0 : input.brake;
    this.handbrake = input.handbrake;

    this.#updateGearbox(dt, Math.abs(vF), drift);
    const rearCapacity = spec.muRear * grip * loadRear;
    // Shared budget: tractionShare of total weight can be driven (AWD-style shares above rear load).
    const budget = spec.muRear * grip * load * spec.tractionShare
      * lerp(Math.sqrt(Math.max(0.06, 1 - this.rearUse * this.rearUse)), spec.drift.drive, drift);
    let drive = 0;
    if (this.shiftTimer <= 0) drive = driveForce(spec, this.gear, Math.max(0.35, this.rpm)) * this.throttle;
    this.nitroActive = input.nitro && this.nitro > 0 && this.throttle > 0.2 && vF > 3;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt / spec.nitroSeconds);
      drive += spec.nitroForce * (this.shiftTimer > 0 ? 0.6 : 1);
    }
    this.wheelSlip = saturate((drive - budget) / (budget + 1)) * (this.throttle > 0.5 ? 1 : 0);
    drive = Math.min(drive, budget + (this.nitroActive ? spec.nitroForce * 0.35 : 0));
    if (this.reversing) drive = vF > -REVERSE_SPEED ? -spec.mass * 4.2 * input.brake : 0;

    const engineBraking = this.throttle < 0.05 && !this.reversing ? spec.mass * 0.9 * saturate(vF / 6) : 0;
    const brakeForce = Math.min(spec.brake * spec.mass, spec.muFront * grip * load) * this.brake
      + (input.handbrake ? spec.mass * 2.6 * grip : 0);
    const rolling = spec.rolling * load * (this.onShoulder ? 2.6 : 1);
    const slipstream = 1 - 0.28 * (env.slipstream ?? 0);
    const resistance = (brakeForce + engineBraking + rolling) * clamp(vF / 0.6, -1, 1)
      + spec.drag * slipstream * vF * Math.abs(vF);
    let forceForward = drive - resistance;

    // --- Lateral ------------------------------------------------------------------------------
    const vFloor = Math.max(Math.abs(vF), 3);
    const frontTravel = Math.atan2(vL + this.cgToFront * this.yawRate, vFloor);
    const rearTravel = Math.atan2(vL - this.cgToRear * this.yawRate, vFloor);
    const wantedSlip = steer * spec.peakSlipFront * 1.02;
    const lowSpeed = 1 - smoothstep(3, 8, Math.abs(vF));
    const slipSteer = frontTravel * 0.94 + wantedSlip;
    const targetAngle = clamp(lerp(slipSteer, steer * spec.steerMax, lowSpeed), -spec.steerMax, spec.steerMax);
    this.steerAngle = approach(this.steerAngle, targetAngle, 7 * dt);

    const brakeUse = this.brake * 0.32;
    const rearGripScale = lerp(1, spec.drift.grip, drift) * (input.handbrake && drift > 0.2 ? 0.72 : 1);
    const forceFront = -spec.muFront * grip * loadFront * Math.sqrt(1 - brakeUse * brakeUse)
      * tireCurve(frontTravel - this.steerAngle, spec.peakSlipFront);
    const rearRaw = -tireCurve(rearTravel, spec.peakSlipRear);
    const forceRear = rearCapacity * rearGripScale * rearRaw;
    this.rearUse = lerp(this.rearUse, Math.min(1, Math.abs(rearRaw)), 1 - Math.exp(-20 * dt));

    const cosSteer = Math.cos(this.steerAngle);
    forceForward -= forceFront * Math.sin(this.steerAngle) * lerp(1, 0.35, drift);
    const forceLeft = forceFront * cosSteer + forceRear;

    // --- Yaw ----------------------------------------------------------------------------------
    const slip = Math.atan2(vL, Math.max(vF, 2));
    const pathRate = speed > 3
      ? ((forceLeft / spec.mass) * Math.cos(slip) - (forceForward / spec.mass) * Math.sin(slip)) / speed
      : 0;
    const recover = smoothstep(0.06, 0.2, Math.abs(slip)) * 0.9;
    const govern = vF > 3 ? Math.max(drift, recover) : 0;
    const slipTarget = -this.driftSide * drift * spec.drift.angle * clamp(0.42 + 0.58 * steer * this.driftSide, 0, 1);
    const governedRate = pathRate + 3.4 * (slip - slipTarget);
    let yawAccel = ((this.cgToFront * forceFront * cosSteer - this.cgToRear * forceRear) / spec.inertia) * (1 - 0.85 * drift);
    yawAccel += govern * 6.5 * (governedRate - this.yawRate);
    yawAccel -= (1.3 + 1.3 * smoothstep(30, 75, speed)) * (this.yawRate - pathRate) * (1 - drift);
    if (input.handbrake && drift > 0.05) {
      yawAccel += this.driftSide * spec.drift.kick * (1 - smoothstep(0.2, 0.55, Math.abs(slip)));
    }
    this.yawRate += yawAccel * dt;
    if (lowSpeed > 0) {
      const kinematic = (vF * Math.tan(this.steerAngle)) / spec.wheelbase;
      this.yawRate = lerp(this.yawRate, kinematic, lowSpeed * (1 - Math.exp(-18 * dt)));
    }
    this.yawRate = clamp(this.yawRate, -3.2, 3.2);

    // --- Integrate ----------------------------------------------------------------------------
    const accelForward = forceForward / spec.mass;
    const accelLeft = forceLeft / spec.mass;
    const th = proj.heading;
    const gravityAlong = -GRAVITY * proj.slope;
    const gravityLeft = GRAVITY * Math.tan(proj.bank);
    this.vx += (sinYaw * accelForward + cosYaw * accelLeft + Math.sin(th) * gravityAlong + Math.cos(th) * gravityLeft) * dt;
    this.vz += (cosYaw * accelForward - sinYaw * accelLeft + Math.cos(th) * gravityAlong - Math.sin(th) * gravityLeft) * dt;
    if (speed < 0.5 && this.throttle < 0.05 && !this.reversing) { this.vx *= 0.9; this.vz *= 0.9; }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);

    const alpha = 1 - Math.exp(-14 * dt);
    this.ax = lerp(this.ax, accelForward, alpha);
    this.ay = lerp(this.ay, accelLeft, alpha);
    this.#refreshMotion();
    this.updateSurface();
    this.#updateBody(dt);
    this.wheelSpin += (this.forwardSpeed / 0.34) * dt;
  }

  /** Re-derives body-frame speeds after the velocity was changed from outside (collisions). */
  #refreshMotion() {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.forwardSpeed = this.vx * s + this.vz * c;
    this.lateralSpeed = this.vx * c - this.vz * s;
    this.speed = Math.hypot(this.vx, this.vz);
    this.slip = this.speed > 2 ? Math.atan2(this.lateralSpeed, Math.max(this.forwardSpeed, 1)) : 0;
  }

  updateSurface() {
    const before = this.proj.s;
    this.track.project(this.x, this.z, this.proj.index, this.proj);
    this.progress += this.track.deltaS(before, this.proj.s);
    this.y = this.proj.y;
    // Road plane expressed in the car's own heading.
    const e = wrapAngle(this.yaw - this.proj.heading);
    const bankSlope = -Math.tan(this.proj.bank);
    this.pitch = Math.atan(this.proj.slope * Math.cos(e) + bankSlope * Math.sin(e));
    this.roll = Math.atan(this.proj.slope * Math.sin(e) - bankSlope * Math.cos(e));
  }

  #updateDriftState(dt, input, steer, speed) {
    const { spec } = this;
    const angle = Math.abs(this.slip);
    if (input.handbrake && speed > 8 && (Math.abs(steer) > 0.12 || angle > 0.12)) {
      if (this.driftLevel < 0.05 || Math.sign(steer) === -this.driftSide) {
        this.driftSide = angle > 0.2 && this.driftLevel > 0.4 ? this.driftSide : Math.sign(steer || -this.slip);
      }
      this.driftLevel = approach(this.driftLevel, 1, 5.5 * dt);
    } else {
      const steerInto = steer * this.driftSide;
      const held = angle > 0.15 && this.throttle > 0.3 && speed > 8 && steerInto > -0.25;
      this.driftLevel = approach(this.driftLevel, held && steerInto > 0.1 ? 0.92 : 0, (held ? 0.5 : 2) * dt);
    }
    const active = this.driftLevel > 0.35 && angle > 0.15 && speed > 8;
    if (active) {
      if (!this.drifting) this.chain = this.chainTimer > 0 ? Math.min(MAX_CHAIN, this.chain + 1) : 1;
      this.chainTimer = CHAIN_WINDOW;
      const quality = Math.min(1.25, angle / 0.45) * Math.min(1.4, speed / 20);
      const multiplier = 1 + (this.chain - 1) * 0.25;
      this.driftTime += dt;
      this.driftScore += quality * multiplier * 420 * dt;
      this.nitro = Math.min(1, this.nitro + spec.drift.charge * quality * multiplier * dt);
    } else if (this.chainTimer > 0) {
      this.chainTimer -= dt;
      if (this.chainTimer <= 0) { this.chain = 0; this.driftScore = 0; this.driftTime = 0; }
    }
    this.drifting = active;
  }

  #updateGearbox(dt, speed, drift) {
    const { spec } = this;
    const top = spec.gearTop;
    const target = speed / top[this.gear];
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    else if (target > 0.97 && this.gear < top.length - 1) { this.gear++; this.shiftTimer = spec.shiftTime; }
    else if (this.gear > 0 && speed / top[this.gear - 1] < 0.84) { this.gear--; this.shiftTimer = spec.shiftTime * 0.6; }
    const flare = (drift * 0.1 + this.wheelSlip * 0.12) * this.throttle;
    const freeRev = speed < 4 ? this.throttle * 0.42 : 0;
    const wanted = clamp(Math.max(speed / top[this.gear], 0.11, freeRev) + flare, 0.1, 1);
    this.rpm = approach(this.rpm, wanted, (this.shiftTimer > 0 ? 5 : 2.6) * dt);
  }

  #updateBody(dt) {
    // Critically-damped-ish body springs; purely visual but stepped here so replays look the same.
    const rollTarget = clamp(this.ay * 0.0052, -0.075, 0.075);
    const pitchTarget = clamp(this.ax * 0.0032, -0.05, 0.035);
    this.bodyRollRate += ((rollTarget - this.bodyRoll) * 150 - this.bodyRollRate * 15) * dt;
    this.bodyPitchRate += ((pitchTarget - this.bodyPitch) * 150 - this.bodyPitchRate * 15) * dt;
    this.bodyRoll += this.bodyRollRate * dt;
    this.bodyPitch += this.bodyPitchRate * dt;
  }

  breakChain() {
    this.chain = 0;
    this.chainTimer = 0;
    this.driftScore = 0;
    this.driftTime = 0;
  }
}
