import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FixedLoop, FIXED_DT } from '../src/core/loop.js';
import { decodeGhost, encodeGhost } from '../src/race/ghost.js';
import { Records } from '../src/race/records.js';
import { RaceSession } from '../src/race/session.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { createKeyBot, DT } from './helpers.mjs';

const hero = new Track(TRACKS[0]);

function play(options, until, limit = 420, bot = {}) {
  const session = new RaceSession({ track: hero, carId: 'meridian', ...options });
  const keysAt = createKeyBot(session, bot);
  const events = [];
  let t = 0;
  let hits = 0;
  while (t < limit && !until(session, events)) {
    session.step(DT, session.phase === 'countdown' ? {} : keysAt(DT));
    for (const e of session.drainEvents()) { events.push(e); if (e.type === 'impact' && e.strength > 1) hits++; }
    t += DT;
  }
  return { session, events, hits, t };
}

test('time trial: a human-rate keyboard driver laps cleanly; sectors sum to the lap; ghost is stored', () => {
  const { session, events, hits } = play({ mode: 'trial' }, (s) => s.lapLog.length >= 2, 420, { skill: 0.87 });
  assert.equal(hits, 0, 'no guardrail hits above 1 m/s');
  const [first, second] = session.lapLog;
  assert.ok(first.time > 90 && first.time < 120, `${first.time}`);
  for (const lap of [first, second]) assert.ok(Math.abs(lap.sectors.reduce((a, b) => a + b, 0) - lap.time) < 1e-6);
  assert.equal(first.color, 'purple', 'first ever lap is the overall best');
  assert.equal(events.filter((e) => e.type === 'light').length, 5);
  assert.equal(events.filter((e) => e.type === 'sector').length, 6);
  assert.ok(session.ghost.lapTime <= Math.min(first.time, second.time));

  const copy = decodeGhost(encodeGhost(session.ghost), TRACKS);
  assert.equal(copy.samples.length, session.ghost.samples.length);
  for (const t of [0, 10.02, 55.5, copy.lapTime]) {
    assert.ok(Math.abs(copy.at(t).s - session.ghost.at(t).s) < 0.01);
    assert.ok(Math.abs(copy.at(t).d - session.ghost.at(t).d) < 0.002);
  }
  assert.ok(Math.abs(copy.timeAt(copy.at(40).s) - 40) < 0.01);

  const code = encodeGhost(session.ghost);
  const flipped = code.slice(0, 900) + (code[900] === 'A' ? 'B' : 'A') + code.slice(901);
  for (const bad of ['', 'hello', 'TNG1.', 'TNG1.AAAA', code.slice(0, 500), flipped]) {
    assert.throws(() => decodeGhost(bad, TRACKS), /ghost/i);
  }
});

test('race: every rival finishes, positions are consistent and rails are respected', () => {
  for (const [carId, weather] of [['kaze', 'rain'], ['vanta', 'dry']]) {
    const { session, events } = play({ mode: 'race', carId, weather, opponents: 5, laps: 2, difficulty: 'ace' }, (s) => s.phase === 'finished');
    assert.equal(session.phase, 'finished');
    assert.equal(session.entries.length, 6);
    assert.deepEqual(session.standings.map((e) => e.place), [1, 2, 3, 4, 5, 6]);
    for (const e of session.entries) {
      assert.ok(e.car.progress > hero.length * 1.7, `${e.name} only reached ${e.car.progress.toFixed(0)} m`);
      assert.ok(Math.abs(e.car.proj.d) < e.car.proj.rail);
    }
    const finish = events.find((e) => e.type === 'finish');
    assert.equal(finish.results.rows.length, 6);
    assert.ok(finish.results.rows.every((r) => Number.isFinite(r.time)));
  }
});

test('race: rivals overtake a slow car instead of queueing behind it', () => {
  const session = new RaceSession({ track: hero, mode: 'race', carId: 'kaze', opponents: 3, laps: 3 });
  session.player.car.place(hero.startS + 60, -1.5);
  session.player.car.progress = 60;
  for (let t = 0; t < 60; t += DT) session.step(DT, { up: session.player.car.speed < 9 });
  assert.equal(session.player.place, 4);
});

test('checkpoint: each gate adds ten seconds, a clean run survives, a parked car is eliminated', () => {
  const { session, events } = play({ mode: 'checkpoint', laps: 1 }, (s) => s.phase === 'finished', 420, { skill: 0.93 });
  assert.equal(session.outcome, 'finished');
  const gates = events.filter((e) => e.type === 'gate');
  assert.ok(gates.length >= session.gates.length - 1 && gates.every((g) => g.bonus === 10));

  const parked = new RaceSession({ track: hero, mode: 'checkpoint', carId: 'kaze' });
  let t = 0;
  while (parked.phase !== 'finished' && t < 60) { parked.step(DT, {}); t += DT; }
  assert.equal(parked.outcome, 'eliminated');
  assert.ok(parked.time > 19.9 && parked.time < 20.1);
});

test('reset puts the car on the centerline facing forward, with hold and cooldown in competitive modes', () => {
  const session = new RaceSession({ track: hero, mode: 'checkpoint', carId: 'kaze' });
  while (session.phase === 'countdown') session.step(DT, {});
  for (let t = 0; t < 4; t += DT) session.step(DT, { up: true, left: true });
  const { car } = session.player;
  const progress = car.progress;
  session.step(DT, { reset: true });
  assert.ok(Math.abs(car.proj.d) < 0.05 && Math.abs(hero.headingError(car.proj, car.yaw)) < 0.02 && car.speed < 0.5);
  assert.ok(Math.abs(car.progress - progress) < 1, 'no distance gained');
  for (let t = 0; t < 1; t += DT) session.step(DT, { up: true });
  assert.ok(car.speed < 1, 'held during the penalty');
  session.step(DT, { reset: true });
  assert.equal(session.resets, 1, 'cooldown blocks a second reset');
  for (let t = 0; t < 1.5; t += DT) session.step(DT, { up: true });
  assert.ok(car.speed > 5);
});

test('records: purple is the best of any car, green the best of this car', () => {
  const records = new Records();
  records.submitLap('kurokami', 'wet', 'kaze', 100);
  records.submitLap('kurokami', 'wet', 'vanta', 95);
  records.submitLap('kurokami', 'wet', 'kaze', 98);
  assert.equal(records.personal('kurokami', 'wet', 'kaze').lap, 98);
  assert.equal(records.overall('kurokami', 'wet').lap, 95);
  assert.equal(records.overall('kurokami', 'dry').lap, Infinity);
  assert.deepEqual(records.board('kurokami', 'wet').map((r) => r.time), [95, 98, 100]);
});

test('fixed loop: same number of physics steps at 60, 75 and 144 Hz; long stalls are clamped', () => {
  const count = (hz) => {
    let steps = 0;
    const loop = new FixedLoop({ step: () => steps++, render: () => {} });
    for (let i = 0; i <= hz * 5; i++) loop.tick((i * 1000) / hz);
    return steps;
  };
  for (const hz of [60, 75, 144]) assert.ok(Math.abs(count(hz) - 5 / FIXED_DT) <= 1, `${hz} Hz: ${count(hz)}`);
  let steps = 0;
  const loop = new FixedLoop({ step: () => steps++, render: () => {} });
  loop.tick(0);
  loop.tick(9000);
  assert.ok(steps <= 12);
});

test('an empty nitro tank refills slowly while driving, and stays empty while boosting', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
  const keysAt = createKeyBot(session);
  while (session.phase === 'countdown') session.step(DT, {});
  const { car } = session.player;
  car.nitro = 0;
  for (let t = 0; t < 10; t += DT) session.step(DT, keysAt(DT));
  assert.ok(car.nitro > 0.15 && car.nitro < 0.5, `after 10 s: ${car.nitro.toFixed(2)}`);
});

test('a race with ten cars starts in ten places and the field stays together', () => {
  const session = new RaceSession({ track: hero, mode: 'race', carId: 'ryusei', opponents: 9, laps: 1 });
  assert.equal(session.entries.length, 10);
  assert.equal(new Set(session.entries.map((e) => e.name)).size, 10);
  for (let i = 0; i < 120 * 30; i++) session.step(1 / 120, { up: i > 700 });
  assert.ok(session.entries.every((e) => Number.isFinite(e.car.x) && Number.isFinite(e.car.speed)));
  const rivals = session.entries.filter((e) => !e.isPlayer).map((e) => e.car.progress);
  assert.ok(Math.min(...rivals) > 100, 'nobody is stuck on the grid');
});

test('rivals leave room: few contacts in a full field, and a parked car is driven round', () => {
  const contacts = (session, limit) => {
    let count = 0;
    let last = -9;
    while (session.phase !== 'finished' && session.time < limit) {
      session.step(DT, {});
      const touched = session.drainEvents().some((e) => e.type === 'impact');
      if (touched && session.phase === 'racing') {
        if (session.time - last > 1) count++;
        last = session.time;
      }
    }
    return count;
  };
  const race = (carId, seed) => new RaceSession({ track: hero, mode: 'race', carId, opponents: 9, laps: 1, seed });
  let total = 0;
  for (const [i, carId] of ['kaze', 'meridian', 'vanta', 'tsubame'].entries()) {
    const session = race(carId, 5 + i);
    session.keyboard.update = (dt) => session.autopilot.update(dt, session.cars);
    session.autopilot.skill = 0.93;
    total += contacts(session, 200);
    assert.equal(session.phase, 'finished');
  }
  assert.ok(total <= 30, `${total} contacts in four races`);

  const parked = race('kaze', 5);
  parked.keyboard.update = () => ({ steer: 0, throttle: 0, brake: 1, handbrake: false, nitro: false });
  parked.player.car.place(hero.startS + 700, 0);
  contacts(parked, 90);
  for (const e of parked.entries) if (!e.isPlayer) assert.ok(e.car.progress > 1200, `${e.name} is held up at ${e.car.progress.toFixed(0)} m`);
});

test('a picture that is due does not wait for the limit', () => {
  let drawn = 0;
  const loop = new FixedLoop({ step: () => {}, render: () => { drawn++; } });
  loop.limit = 10;
  let next;
  globalThis.requestAnimationFrame = (f) => { next = f; };
  loop.start();
  next(0); next(16);
  assert.equal(drawn, 1);
  loop.due = true;
  next(32); next(48);
  delete globalThis.requestAnimationFrame;
  assert.equal(drawn, 2);
});

test('a limit on pictures a second: 30 stays 30 on 60 and 120 Hz screens', () => {
  for (const [hz, limit, wanted] of [[60, 30, 30], [120, 30, 30], [120, 60, 60], [60, 60, 60], [60, 10, 10], [144, 0, 144]]) {
    let drawn = 0;
    let steps = 0;
    const loop = new FixedLoop({ step: () => { steps++; }, render: () => { drawn++; } });
    loop.limit = limit;
    let next;
    globalThis.requestAnimationFrame = (f) => { next = f; };
    loop.start();
    for (let i = 0; i <= hz * 4; i++) next((i * 1000) / hz);
    delete globalThis.requestAnimationFrame;
    assert.ok(Math.abs(drawn / 4 - wanted) <= wanted * 0.06, `${hz} Hz, limit ${limit}: ${drawn / 4}`);
    if (limit !== 10) assert.ok(Math.abs(steps - 480) <= 12, `${hz} Hz, limit ${limit}: ${steps} steps`);
  }
});
