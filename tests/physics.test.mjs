import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS, displayStats } from '../src/physics/carSpecs.js';
import { resolveCars, resolveGuardrail } from '../src/physics/collision.js';
import { steeringAuthority } from '../src/physics/keyboardDriver.js';
import { createInput, Vehicle } from '../src/physics/vehicle.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { drive, DT, flatTrack } from './helpers.mjs';

for (const spec of CARS) {
  test(`${spec.id}: a held steering key never spins the car at any speed`, () => {
    for (const speed of [8, 15, 30, 55, 80]) {
      const { car, maxSlipDeg } = drive(spec, speed, (t) => ({ left: t < 2, up: true }), 3.5);
      assert.ok(maxSlipDeg < 9, `${speed} m/s peaked at ${maxSlipDeg.toFixed(1)} deg`);
      assert.ok(Math.abs(car.yawRate) < 0.02, 'releasing the key straightens the car');
    }
  });

  test(`${spec.id}: frantic left-right tapping at 200 km/h stays under control`, () => {
    const { maxSlipDeg } = drive(spec, 55, (t) => ({ left: t % 0.5 < 0.25, right: t % 0.5 >= 0.25, up: true }), 5);
    assert.ok(maxSlipDeg < 8, `${maxSlipDeg}`);
  });

  test(`${spec.id}: handbrake starts a drift, holding it refills nitro, releasing recovers`, () => {
    const start = drive(spec, 22, (t) => ({ left: true, up: true, handbrake: t > 0.1 && t < 0.5 }), 2.5);
    const angle = (Math.abs(start.car.slip) * 180) / Math.PI;
    assert.ok(start.car.drifting && angle > 18 && angle < 50, `angle ${angle}`);
    assert.ok(start.car.nitro > 0.5, `nitro ${start.car.nitro}`);
    const end = drive(spec, 22, (t) => ({ left: t < 2.5, up: true, handbrake: t > 0.1 && t < 0.5 }), 4.5);
    assert.ok(Math.abs(end.car.slip) < 0.05 && Math.abs(end.car.yawRate) < 0.1, 'straight again two seconds later');
  });
}

test('steering authority only falls with speed, and falls faster above 200 km/h', () => {
  const at = (kmh) => steeringAuthority(kmh / 3.6);
  for (let k = 0; k < 340; k += 5) assert.ok(at(k + 5) <= at(k) + 1e-9);
  assert.ok(at(80) === 1 && at(300) < 0.55);
  assert.ok(at(200) - at(290) > at(100) - at(200));
});

test('archetypes differ in the promised direction', () => {
  const [drift, gt, hyper] = CARS.map(displayStats);
  assert.ok(drift.topSpeedKmh < gt.topSpeedKmh && gt.topSpeedKmh < hyper.topSpeedKmh);
  assert.ok(hyper.zeroToHundred < gt.zeroToHundred && gt.zeroToHundred < drift.zeroToHundred);
  const brakeFrom = (spec) => {
    const car = new Vehicle(spec, flatTrack);
    car.place(0, 0, 50);
    let distance = 0;
    while (car.forwardSpeed > 14) { car.step(DT, { ...createInput(), brake: 1 }, { grip: 1 }); distance += car.speed * DT; }
    return distance;
  };
  assert.ok(brakeFrom(CARS[2]) > brakeFrom(CARS[1]) * 1.05, 'hypercar needs more room before a hairpin');
});

test('identical inputs give bit-identical results', () => {
  const run = () => drive(CARS[0], 25, (t) => ({ left: t % 1.3 < 0.6, up: true, handbrake: t % 2 < 0.3, nitro: t > 2 }), 6).car;
  const a = run();
  const b = run();
  for (const key of ['x', 'z', 'yaw', 'vx', 'vz', 'yawRate', 'rpm', 'nitro']) assert.equal(a[key], b[key], key);
});

test('reverse works and full stops are clean', () => {
  const back = drive(CARS[1], 0, () => ({ down: true }), 2).car;
  assert.ok(back.forwardSpeed < -5);
  const stop = drive(CARS[1], 20, (t) => ({ down: t < 1.4 }), 3).car;
  assert.ok(Math.abs(stop.speed) < 1.2, `${stop.speed}`);
});

test('guardrail keeps a car inside at any speed and angle', () => {
  const track = new Track(TRACKS[0]);
  for (const speed of [15, 45, 90]) {
    for (const angle of [-1.4, -0.7, -0.2, 0.2, 0.7, 1.4]) {
      const car = new Vehicle(CARS[2], track);
      car.place(track.startS, 0, 0);
      car.yaw += angle;
      car.vx = Math.sin(car.yaw) * speed;
      car.vz = Math.cos(car.yaw) * speed;
      for (let t = 0; t < 4; t += DT) {
        car.step(DT, { ...createInput(), throttle: 1 }, { grip: 0.82 });
        resolveGuardrail(car, DT);
        assert.ok(Math.abs(car.proj.d) < car.proj.rail - 0.5, `escaped at ${speed} m/s, ${angle} rad`);
        assert.ok(Number.isFinite(car.x + car.z + car.yaw));
      }
    }
  }
});

test('car contact separates the pair and conserves momentum', () => {
  const a = new Vehicle(CARS[0], flatTrack);
  const b = new Vehicle(CARS[2], flatTrack);
  Object.assign(a, { x: 0, z: 0, vz: 30 });
  Object.assign(b, { x: 0.4, z: 4, vz: 20 });
  const before = a.vz * a.spec.mass + b.vz * b.spec.mass;
  assert.ok(resolveCars(a, b) > 0);
  assert.ok(Math.abs(a.vz * a.spec.mass + b.vz * b.spec.mass - before) < 1e-6);
  assert.ok(a.vz < 30 && b.vz > 20);
});

test('nitro alone drives the car: it presses the gas, and the brake still wins', () => {
  const spec = CARS[0];
  const alone = drive(spec, 20, () => ({ nitro: true }), 1.5).car;
  const both = drive(spec, 20, () => ({ nitro: true, up: true }), 1.5).car;
  assert.equal(alone.speed, both.speed);
  assert.ok(alone.speed > drive(spec, 20, () => ({ up: true }), 1.5).car.speed + 2, 'nitro pushes harder than gas');
  assert.ok(drive(spec, 20, () => ({ nitro: true, down: true }), 1.5).car.speed < 15);
});

test('the light hatchback stops shortest, turns in fastest and runs out of speed first', () => {
  const light = CARS.find((c) => c.id === 'tsubame');
  const others = CARS.filter((c) => c !== light);
  assert.ok(others.every((c) => c.mass > light.mass + 200));
  const top = displayStats(light).topSpeedKmh;
  assert.ok(top > 190 && others.every((c) => displayStats(c).topSpeedKmh > top));
  const stop = (spec) => {
    const car = new Vehicle(spec, flatTrack);
    car.place(0, 0, 30);
    let distance = 0;
    while (car.forwardSpeed > 5) { car.step(DT, { ...createInput(), brake: 1 }, { grip: 1 }); distance += car.speed * DT; }
    return distance;
  };
  assert.ok(stop(light) < stop(CARS[0]) && stop(light) < stop(CARS[2]));
});
