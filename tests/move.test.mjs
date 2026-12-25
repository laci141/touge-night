import test from 'node:test';
import assert from 'node:assert/strict';
import { merge } from '../src/core/move.js';

const shop = (start = {}) => { const all = structuredClone(start); return { all, load: (k, d) => all[k] ?? d, save: (k, v) => { all[k] = structuredClone(v); } }; };
const table = (time, carId = 'kaze') => ({ overall: { lap: time, sectors: [30, 30, null] }, cars: { [carId]: { lap: time, sectors: [30, 30, null] } }, board: [{ time, carId, date: '2026-12-24' }] });

test('moving: the better lap stays, doing it twice changes nothing, settings only fill a gap', () => {
  const old = { records: { 'kurokami/dry': table(100), 'shiomi/wet': table(130) }, daily: { '2026-12-24': 99, '2026-12-23': 80 }, settings: { car: 'vanta' }, name: 'Laci' };
  const here = shop({ records: { 'kurokami/dry': table(95) }, daily: { '2026-12-24': 90 } });
  assert.equal(merge(old, here), true);
  assert.equal(here.all.records['kurokami/dry'].cars.kaze.lap, 95);
  assert.deepEqual(here.all.records['kurokami/dry'].board.map((r) => r.time), [95, 100]);
  assert.equal(here.all.records['shiomi/wet'].overall.lap, 130);
  assert.deepEqual(here.all.daily, { '2026-12-24': 90, '2026-12-23': 80 });
  assert.equal(here.all.settings.car, 'vanta');
  const once = structuredClone(here.all);
  merge({ ...old, settings: { car: 'kaze' } }, here);
  assert.deepEqual(here.all, once);
});

test('moving: nonsense is left behind', () => {
  const here = shop();
  for (const junk of [null, 5, [], { records: 7, daily: 'x', settings: [] }]) assert.equal(merge(junk, here), false);
  merge({ records: { 'moon/dry': table(100), 'kurokami/dry': { cars: { kaze: { lap: -4, sectors: 'x' }, tank: { lap: 50 } }, board: [{ time: 1, carId: 'kaze', date: 'x' }, null] } }, daily: { today: 50 }, 'ghost/kurokami/dry': 'TN1.broken' }, here);
  assert.deepEqual(Object.keys(here.all.records), ['kurokami/dry']);
  assert.equal(here.all.records['kurokami/dry'].cars.kaze.lap, null);
  assert.equal(here.all.records['kurokami/dry'].cars.tank, undefined);
  assert.deepEqual(here.all.records['kurokami/dry'].board, []);
  assert.deepEqual(here.all.daily, {});
  assert.equal(here.all['ghost/kurokami/dry'], undefined);
});
