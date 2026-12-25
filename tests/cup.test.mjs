import test from 'node:test';
import assert from 'node:assert/strict';
import { Cup, POINTS, ROUNDS } from '../src/race/cup.js';
import { enginePart, RaceSession } from '../src/race/session.js';
import { CARS } from '../src/physics/carSpecs.js';
import { TRACKS, getTrackDef } from '../src/track/trackData.js';
import { Track } from '../src/track/track.js';

const setup = { car: 'kaze', difficulty: 'street', opponents: 3 };

test('championship: every circuit once, the same rivals with the same cars every time', () => {
  assert.deepEqual(ROUNDS.map((r) => r.track).sort(), TRACKS.map((t) => t.id).sort());
  const cup = new Cup();
  cup.begin({ ...setup, opponents: 9 }, 5);
  const seen = {};
  const grids = new Set();
  for (let i = 0; i < ROUNDS.length; i++) {
    const race = cup.next();
    assert.deepEqual([...race.order].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(cup.next(), race, 'a restart brings the same grid');
    const s = new RaceSession({ track: new Track(getTrackDef(race.track)), mode: 'race', carId: race.car, opponents: race.opponents, order: race.order, weather: race.weather });
    for (const e of s.entries) assert.equal(seen[e.name] ??= `${e.spec.id} ${e.color}`, `${e.spec.id} ${e.color}`, e.name);
    grids.add(race.order.join());
    cup.submit(s.entries.map((e) => e.name));
  }
  assert.ok(grids.size > 1, 'not always the same in front');
  assert.equal(cup.done, true);
});

test('championship: points, ties and the end', () => {
  const cup = new Cup();
  cup.begin(setup, 1);
  cup.submit(['Aoki', 'You', 'Brandt', 'Castell']);
  assert.equal(cup.running, true);
  cup.submit(['You', 'Aoki', 'Castell', 'Brandt']);
  let [first, second] = cup.standings();
  assert.deepEqual([first.points, second.points], [43, 43]);
  assert.equal(first.name, 'You', 'equal: the later race decides');
  cup.submit(['Brandt', 'Aoki', 'You', 'Castell']);
  cup.submit(['Aoki', 'Brandt', 'You', 'Castell']);
  [first] = cup.standings();
  assert.equal(first.name, 'Aoki');
  assert.equal(first.points, POINTS[0] * 2 + POINTS[1] * 2);
  assert.equal(cup.done && !cup.running, true);
  assert.equal(cup.best.street, cup.place());
  const before = JSON.stringify(cup.state);
  cup.submit(['You', 'Aoki', 'Castell', 'Brandt']);
  assert.equal(JSON.stringify(cup.state), before, 'over is over');
});

test('rival power: weaker, normal and stronger rivals finish in that order; the player\'s car stays as it is', () => {
  const track = new Track(getTrackDef('kurokami'));
  const finish = (strength) => {
    const s = new RaceSession({ track, mode: 'race', carId: 'meridian', opponents: 3, laps: 1, weather: 'dry', strength, seed: 5 });
    assert.equal(s.player.spec, s.autopilot.car.spec);
    s.keyboard.update = (dt) => s.autopilot.update(dt, s.cars);
    for (let n = 0; n < 120 * 300 && !s.entries.every((e) => e.finished); n++) s.step(1 / 120, {});
    const times = s.entries.filter((e) => !e.isPlayer).map((e) => e.finishTime);
    return { mean: times.reduce((a, b) => a + b) / times.length, power: s.player.spec.power };
  };
  const [weak, normal, strong] = ['weak', 'normal', 'strong'].map(finish);
  assert.ok(weak.mean > normal.mean && strong.mean < normal.mean * 0.95, [weak.mean, normal.mean, strong.mean].join(' '));
  assert.equal(weak.power, strong.power);
  const big = CARS.filter((c) => enginePart(c, 'weak') === 0.7).map((c) => c.id).sort();
  assert.deepEqual(big, ['colosse', 'fiamma', 'raiden', 'vanta']);
  for (const c of CARS) assert.deepEqual([enginePart(c, 'normal'), enginePart(c, 'strong')], [1, big.includes(c.id) ? 1.45 : 1.35]);
});
