import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Input, keyFor } from '../src/core/input.js';
import { Coach } from '../src/race/coach.js';
import { Records } from '../src/race/records.js';
import { RaceSession } from '../src/race/session.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { createKeyBot, DT } from './helpers.mjs';

const hero = new Track(TRACKS[0]);

/** Steers like a person but never lifts off the gas and never brakes. */
function flatOut(options) {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze', ...options });
  const keysAt = createKeyBot(session);
  let hits = 0;
  for (let t = 0; t < 150 && session.player.lap < 2; t += DT) {
    session.step(DT, session.phase === 'countdown' ? {} : { ...keysAt(DT), up: true, down: false });
    for (const e of session.drainEvents()) if (e.type === 'impact' && e.strength > 3) hits++;
  }
  return { session, hits };
}

for (const weather of ['wet', 'rain']) {
  test(`brake assist gets a player who never brakes around the hero track (${weather})`, () => {
    const helped = flatOut({ weather, assist: true });
    const alone = flatOut({ weather, assist: false });
    assert.equal(helped.session.lapLog.length, 1, 'finishes a lap');
    assert.equal(helped.hits, 0, 'no hard guardrail hits');
    assert.ok(alone.hits > 5, `control: without the assist the same driver crashes (${alone.hits} hits)`);
  });
}

test('coach: a guided lap teaches gas, start line, braking, drift and nitro, then goes quiet', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
  const coach = new Coach(session);
  const keysAt = createKeyBot(session, { skill: 0.88 });
  const seen = [];
  let last = '';
  let since = 9;
  let shortest = Infinity;
  for (let t = 0; t < 300 && session.lapLog.length < 1; t += DT) {
    session.step(DT, session.phase === 'countdown' ? {} : keysAt(DT));
    session.drainEvents();
    const text = coach.update(DT);
    since += DT;
    if (text !== last) {
      if (last && !/Brake now/.test(text)) shortest = Math.min(shortest, since);
      if (text) seen.push(coach.id);
      last = text;
      since = 0;
    }
  }
  for (const id of ['lights', 'gas', 'line', 'drift', 'nitro']) assert.ok(seen.includes(id), `${id} shown, got ${seen}`);
  assert.ok(shortest > 1.4, `tips stay readable, shortest ${shortest.toFixed(2)} s`);
  for (let t = 0; t < 1; t += DT) { session.step(DT, keysAt(DT)); coach.update(DT); }
  assert.equal(coach.done, true);
  assert.equal(coach.text, '');
});

test('coach: only a car that has driven can be stuck, and a reset takes the tip away', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
  const coach = new Coach(session);
  const drive = (seconds, keys) => { const seen = new Set(); for (let t = 0; t < seconds; t += DT) { session.step(DT, keys); seen.add(coach.update(DT)); } return [...seen].join('|'); };
  assert.doesNotMatch(drive(20, {}), /Stuck/, 'has not moved yet');
  drive(4, { up: true });
  assert.match(drive(12, { down: false, handbrake: true }), /Stuck\? Press R/);
  session.step(DT, { reset: true });
  assert.doesNotMatch(coach.update(DT), /Stuck/, 'gone at once');
  assert.doesNotMatch(drive(8, {}), /Stuck/, 'and stays away until the car has moved');
});

test('help texts name the real keys', () => {
  const pressed = (code) => { const target = new EventTarget(); const input = new Input(target); input.enabled = true; const hits = []; for (const a of ['camera', 'pause', 'line', 'mute', 'fullscreen']) input.on(a, () => hits.push(a)); target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code })); return hits[0] ?? Object.keys(input.keys)[0]; };
  globalThis.HTMLElement ??= class {};
  const codes = { E: 'KeyE', Enter: 'Enter', Space: 'Space', R: 'KeyR', C: 'KeyC', Esc: 'Escape', P: 'KeyP', L: 'KeyL', M: 'KeyM', F: 'KeyF' };
  const does = { 'Handbrake drift': 'handbrake', Nitro: 'nitro', 'Reset car': 'reset', Camera: 'camera', Pause: 'pause', 'Racing line': 'line', Mute: 'mute', 'Full screen': 'fullscreen' };
  for (const [what, action] of Object.entries(does)) for (const key of keyFor(what).split(' or ')) assert.equal(pressed(codes[key]), action, `${what}: ${key}`);
});

test('coach: a player who stands still is told how to move; touch wording differs', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'kaze' });
  const coach = new Coach(session, { touch: true });
  const seen = new Set();
  for (let t = 0; t < 14; t += DT) { session.step(DT, {}); seen.add(coach.update(DT)); }
  assert.ok(seen.has('Hold Gas to drive'));
  assert.ok(![...seen].some((text) => /Press R|Hold W/.test(text)));
});

test('time trial can be ended by the player once a lap is in', () => {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'meridian', records: new Records() });
  session.finishTrial();
  assert.notEqual(session.phase, 'finished', 'nothing to show before the first lap');
  const keysAt = createKeyBot(session, { skill: 0.87 });
  while (!session.lapLog.length) session.step(DT, session.phase === 'countdown' ? {} : keysAt(DT));
  session.drainEvents();
  session.finishTrial();
  const finish = session.drainEvents().find((e) => e.type === 'finish');
  assert.equal(finish.results.laps.length, 1);
  assert.equal(finish.results.bestLap, session.lapLog[0].time);
});
