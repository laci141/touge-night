import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Storm } from '../src/render/storm.js';

const run = (seconds, active, gentle = false) => {
  const storm = new Storm();
  const strikes = [];
  const flash = [];
  const bolt = [];
  storm.onStrike = (delay) => strikes.push({ at: flash.length / 60, delay });
  for (let i = 0; i < seconds * 60; i++) { storm.update(1 / 60, active, 0, gentle); flash.push(storm.flash); bolt.push(storm.bolt); }
  return { strikes, flash, bolt };
};

test('lightning strikes now and then in the rain, never without it', () => {
  const { strikes, flash } = run(600, true);
  assert.ok(strikes.length > 20 && strikes.length < 70, `${strikes.length} strikes in ten minutes`);
  for (let i = 1; i < strikes.length; i++) assert.ok(strikes[i].at - strikes[i - 1].at > 8);
  assert.ok(strikes.every((s) => s.delay > 0.5 && s.delay < 4), 'thunder follows the light');
  assert.ok(Math.max(...flash) <= 1);
  assert.equal(run(60, false).strikes.length, 0);
});

test('flashes stay below three per second, and reduced motion gets a soft glow only', () => {
  const { flash } = run(600, true);
  const rises = flash.flatMap((v, i) => (i && v - flash[i - 1] > 0.1 ? [i / 60] : []));
  for (const t of rises) assert.ok(rises.filter((q) => q >= t && q < t + 1).length <= 2);
  const soft = run(300, true, true);
  assert.ok(Math.max(...soft.bolt) === 0 && Math.max(...soft.flash) <= 0.25);
  for (let i = 1; i < soft.flash.length; i++) assert.ok(Math.abs(soft.flash[i] - soft.flash[i - 1]) < 0.02);
});
