import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CARS, getCar } from '../src/physics/carSpecs.js';
import { DailyLog, dailyChallenge, dayName, dayNumber } from '../src/race/daily.js';
import { MEDALS, medalFor, medalTargets, nextMedal, wonMedal } from '../src/race/medals.js';
import { Records } from '../src/race/records.js';
import { RaceSession, WEATHER } from '../src/race/session.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { DT } from './helpers.mjs';

// environment.js needs three.js, which only the browser loads: read the names of the presets instead.
const TIMES = [...readFileSync(new URL('../src/render/environment.js', import.meta.url), 'utf8').split('const CLOUD_SEA')[0].matchAll(/^  (\w+): \{$/gm)].map((m) => m[1]);
const hero = new Track(TRACKS[0]);

test('daily challenge: the date alone decides, nothing repeats on the next day and everything gets its turn', () => {
  const noon = Date.UTC(2026, 11, 25, 12);
  assert.equal(dayName(dayNumber(noon)), '2026-12-25');
  assert.equal(dayNumber(Date.UTC(2026, 11, 25)), dayNumber(Date.UTC(2026, 11, 25, 23, 59, 59)));
  const from = dayNumber(noon);
  assert.deepEqual(dailyChallenge(from), dailyChallenge(from));
  const seen = { track: new Set(), car: new Set(), time: new Set(), weather: new Set() };
  for (let day = from; day < from + 400; day++) {
    const [a, b] = [dailyChallenge(day), dailyChallenge(day + 1)];
    for (const key of Object.keys(seen)) {
      assert.notEqual(a[key], b[key], `${key} on ${a.date} and the day after`);
      if (day < from + 20) seen[key].add(a[key]);
    }
  }
  assert.deepEqual([seen.track.size, seen.car.size, seen.time.size, seen.weather.size], [TRACKS.length, CARS.length, TIMES.length, Object.keys(WEATHER).length]);
  for (const time of seen.time) assert.ok(TIMES.includes(time), time);
});

test('daily log: keeps the best lap and counts days in a row', () => {
  const log = new DailyLog();
  const today = 20812;
  assert.equal(log.streak(today), 0);
  log.submit(dayName(today - 4), 99);
  log.submit(dayName(today - 2), 99);
  log.submit(dayName(today - 1), 99);
  assert.equal(log.streak(today), 2, 'today is still open');
  log.submit(dayName(today), 95);
  log.submit(dayName(today), 97);
  assert.equal(log.best(dayName(today)), 95);
  assert.equal(log.streak(today), 3);
  assert.equal(log.streak(today + 2), 0, 'a missed day ends it');
});

test('medals: harder ones take a faster lap, and the best one of any car counts', () => {
  for (const spec of CARS) {
    const [gold, silver, bronze] = medalTargets(hero, spec, 'wet');
    assert.ok(gold.time < silver.time && silver.time < bronze.time);
  }
  const [slow, fast] = [getCar('kaze'), getCar('colosse')];
  const [gold, silver, bronze] = medalTargets(hero, slow, 'dry');
  assert.equal(medalFor(hero, slow, 'dry', gold.time).id, 'gold');
  assert.equal(medalFor(hero, slow, 'dry', gold.time + 0.01).id, 'silver');
  assert.equal(medalFor(hero, slow, 'dry', bronze.time + 0.01), null);

  const records = new Records();
  assert.equal(wonMedal(records, hero, 'dry'), null);
  assert.equal(nextMedal(hero, slow, 'dry', null).id, 'bronze');
  records.submitLap(hero.id, 'dry', slow.id, silver.time);
  records.submitLap(hero.id, 'dry', fast.id, silver.time + 30);
  assert.equal(wonMedal(records, hero, 'dry').id, 'silver');
  assert.equal(wonMedal(records, hero, 'rain'), null, 'every surface has its own medal');
  assert.equal(nextMedal(hero, slow, 'dry', MEDALS[1]).id, 'gold');
  assert.equal(nextMedal(hero, slow, 'dry', MEDALS[0]), null);
});

test('the autopilot sets no records after the player has finished a time trial', () => {
  const records = new Records();
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze', records });
  session.keyboard.update = (dt) => session.autopilot.update(dt, session.cars);
  while (session.lapLog.length < 1) session.step(DT, {});
  session.finishTrial();
  const { time } = session;
  while (session.time < time + 200) session.step(DT, {});
  assert.equal(session.lapLog.length, 1);
  assert.equal(records.board(hero.id, 'wet').length, 1);
});
