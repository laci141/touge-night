import test from 'node:test';
import assert from 'node:assert/strict';
import { Controller, PAD_NAMES, padFamily, padKeys, stick } from '../src/core/gamepad.js';
import { Rumble, roadFeel } from '../src/core/rumble.js';
import { GamepadDriver } from '../src/physics/gamepadDriver.js';
import { KeyboardDriver, steeringAuthority } from '../src/physics/keyboardDriver.js';
import { RaceSession } from '../src/race/session.js';
import { Coach } from '../src/race/coach.js';
import { getTrackDef } from '../src/track/trackData.js';
import { Track } from '../src/track/track.js';

const DT = 1 / 120;
const hero = new Track(getTrackDef('kurokami'));
const fake = (id = 'Xbox 360 Controller (STANDARD GAMEPAD)') => ({
  id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  hold(i, value = 1) { this.buttons[i] = { value, pressed: value > 0.1 }; return this; },
});

test('controller: buttons become keys, presses count once, triggers stay analog', () => {
  const pad = fake();
  const c = new Controller(() => [null, pad]);
  assert.deepEqual(c.poll(0).pressed, []);
  assert.equal(c.active, false, 'lying on the table it takes over nothing');
  pad.hold(0).hold(7, 0.4);
  assert.deepEqual(c.poll(16).pressed, ['a']);
  assert.equal(c.active, true);
  assert.deepEqual(c.poll(32).pressed, []);
  assert.equal(c.keys.handbrake, true);
  assert.equal(c.keys.pad.gas, 0.4);
  pad.axes[0] = 0.08;
  c.poll(48);
  assert.equal(Math.abs(c.keys.pad.steer), 0, 'a worn stick does not steer');
  pad.axes[0] = -1;
  c.poll(64);
  assert.equal(c.keys.pad.steer, 1, 'left is positive for the vehicle');
});

test('controller: what was held before the screen changed counts again only after it was let go', () => {
  const pad = fake().hold(0).hold(7);
  const c = new Controller(() => [pad]);
  c.poll(0);
  c.release();
  c.poll(16);
  assert.equal(c.keys.handbrake, false);
  assert.equal(c.keys.pad.gas, 0);
  pad.hold(0, 0).hold(7, 0);
  c.poll(32);
  pad.hold(0).hold(7);
  c.poll(48);
  assert.equal(c.keys.handbrake, true);
  assert.equal(c.keys.pad.gas, 1);
});

test('controller: menu directions repeat, pulling the plug is reported once, unknown layouts are left alone', () => {
  const pad = fake().hold(13);
  let list = [pad];
  const c = new Controller(() => list);
  const steps = [];
  for (let t = 0; t <= 900; t += 16) { const { direction } = c.poll(t); if (direction) steps.push(t); }
  assert.equal(steps[0], 0);
  assert.ok(steps[1] >= 420 && steps.length >= 4 && steps.length <= 6, String(steps));
  list = [];
  assert.equal(c.poll(1000).lost, true);
  assert.equal(c.poll(1016).lost, false);
  assert.equal(c.active, false);
  list = [{ ...fake().hold(0), mapping: '' }];
  assert.deepEqual(c.poll(1032).pressed, []);
  assert.doesNotThrow(() => new Controller(() => { throw new Error('blocked by the page'); }).poll(0));
});

test('names on the buttons follow the maker', () => {
  assert.equal(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  assert.equal(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
  for (const names of Object.values(PAD_NAMES)) assert.ok(padKeys(names).flat().every((text) => text && !/undefined/.test(text)));
});

test('stick: rest is rest, the end is the end, the middle is fine', () => {
  assert.equal(Math.abs(stick(0.1)), 0);
  assert.equal(stick(1), 1);
  assert.equal(stick(-1), -1);
  assert.ok(stick(0.5) > 0.2 && stick(0.5) < 0.4);
});

test('analog driving: half a trigger is half the gas, steering ends where the keyboard ends', () => {
  const car = { speed: 40, drifting: false };
  const pad = new GamepadDriver();
  const keyboard = new KeyboardDriver();
  let half;
  let full;
  for (let i = 0; i < 240; i++) { half = pad.update(DT, { pad: { steer: 0.5, gas: 0.5, brake: 0 } }, car); full = keyboard.update(DT, { left: true, up: true }, car); }
  assert.ok(Math.abs(half.throttle - 0.5) < 1e-9);
  assert.ok(Math.abs(half.steer - 0.5 * steeringAuthority(40)) < 1e-9);
  for (let i = 0; i < 240; i++) half = pad.update(DT, { pad: { steer: 1, gas: 1, brake: 0 } }, car);
  assert.ok(Math.abs(half.steer - full.steer) < 1e-9);
  assert.equal(pad.update(1, { nitro: true, pad: { steer: 0, gas: 0, brake: 0 } }, car).throttle, 1, 'nitro means go');
});

test('a lap with a controller: as fast as the ideal driver, not faster', () => {
  const lap = (asPad) => {
    const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
    for (let t = 0; t < 400 && !session.lapLog.length; t += DT) {
      if (!asPad) { session.keyboard.update = (dt) => session.autopilot.update(dt, session.cars); session.step(DT, {}); continue; }
      const { car } = session.player;
      const want = session.phase === 'racing' ? session.autopilot.update(DT, session.cars) : null;
      session.step(DT, { handbrake: !!want?.handbrake, nitro: !!want?.nitro, pad: want ? { steer: Math.max(-1, Math.min(1, want.steer / steeringAuthority(car.speed))), gas: want.throttle, brake: want.brake } : { steer: 0, gas: 0, brake: 0 } });
    }
    return session.lapLog[0]?.time;
  };
  const ideal = lap(false);
  const pad = lap(true);
  assert.ok(pad > ideal - 0.7 && pad < ideal + 3, `controller ${pad}, ideal ${ideal}`);
});

test('vibration: hits by force, not at every step of a scrape; phones only tick; off is off', () => {
  let now = 0;
  const phone = [];
  const r = new Rumble({ phone: true, vibrate: (ms) => phone.push(ms), clock: () => now });
  r.hit(0.5);
  assert.equal(phone.length, 0, 'a touch is no hit');
  for (; now < 500; now += 8) r.hit(4);
  assert.ok(phone.length >= 3 && phone.length <= 5, String(phone.length));
  now += 500;
  r.hit(30);
  assert.ok(phone.at(-1) > phone[0] && phone.at(-1) <= 105);
  const effects = [];
  r.pad = { vibrationActuator: { playEffect: async (kind, how) => { effects.push(how); } } };
  const before = phone.length;
  const car = { speed: 40, slip: 0, onShoulder: true, drifting: false, nitroActive: false };
  for (let i = 0; i < 60; i++) { now += 16; r.road(car); }
  assert.ok(effects.length > 5 && effects.length < 12, String(effects.length));
  assert.ok(effects.every((e) => e.strongMagnitude <= 1 && e.weakMagnitude <= 1));
  assert.equal(phone.length, before, 'the controller shakes, not the phone');
  r.on = false;
  now += 1000;
  const count = effects.length;
  r.hit(9);
  r.road(car);
  assert.equal(effects.length, count);
  assert.deepEqual(roadFeel({ ...car, onShoulder: false }), { strong: 0, weak: 0 }, 'a clean road is quiet');
});

test('coach: names the buttons of the controller', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
  const coach = new Coach(session);
  coach.pad = PAD_NAMES.playstation;
  const seen = new Set();
  for (let t = 0; t < 14; t += DT) { session.step(DT, {}); seen.add(coach.update(DT)); }
  assert.ok(seen.has('Hold R2 to drive'), [...seen].join('|'));
});
