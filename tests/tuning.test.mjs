import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS, displayStats } from '../src/physics/carSpecs.js';
import { AERO, cleanTune, RIM_COLORS, RIM_DESIGNS, rivalTune, STOCK, STRIPE_COLORS, STRIPES } from '../src/render/tuning.js';

test('tuning: unknown or missing choices become stock, known ones are kept', () => {
  assert.deepEqual(cleanTune(undefined), STOCK);
  assert.deepEqual(cleanTune({ rim: 'square', stripe: 'toString', aero: 'race', extra: 1 }), { ...STOCK, aero: 'race' });
});

test('tuning: rivals get valid looks, no two alike', () => {
  const looks = Array.from({ length: 9 }, (_, i) => rivalTune(i));
  for (const look of looks) assert.deepEqual(cleanTune(look), look);
  assert.equal(new Set(looks.map((l) => JSON.stringify(l))).size, 9);
  for (const map of [RIM_DESIGNS, RIM_COLORS, STRIPES, STRIPE_COLORS, AERO]) assert.ok(Object.keys(map).length >= 3);
});

test('garage shows the downforce of every car within its bar', () => {
  for (const spec of CARS) {
    const { downforce, bars } = displayStats(spec);
    assert.ok(downforce > 0 && bars.Downforce > 0 && bars.Downforce <= 100, `${spec.name} ${bars.Downforce}`);
  }
});
