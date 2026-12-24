import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ghost } from '../src/race/ghost.js';
import { cleanName, packLap, unpackLap } from '../src/race/lapLink.js';
import { Records } from '../src/race/records.js';
import { RaceSession } from '../src/race/session.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { DT } from './helpers.mjs';

const hero = new Track(TRACKS[0]);
const getTrack = (id) => (id === hero.id ? hero : undefined);

function drive(options, skill, until) {
  const session = new RaceSession({ track: hero, mode: 'trial', carId: 'meridian', weather: 'wet', ...options });
  session.keyboard.update = (dt) => session.autopilot.update(dt, session.cars);
  session.autopilot.skill = skill;
  while (!until(session)) session.step(DT, {});
  return session;
}
const lap = drive({}, 0.85, (s) => s.lapLog.length === 1).bestTrace;

test('a lap survives the trip through a link', async () => {
  const text = await packLap({ name: '  Anna\n<b> ', time: 'sunset', ghost: lap });
  assert.match(text, /^z[\w-]+$/);
  assert.ok(text.length < 3000, `${text.length} characters`);
  const friend = await unpackLap(text, getTrack);
  assert.deepEqual([friend.name, friend.track, friend.car, friend.weather, friend.time], ['Anna <b>', hero.id, 'meridian', 'wet', 'sunset']);
  assert.equal(friend.ghost.lapTime, Math.round(lap.lapTime * 1000) / 1000);
  let worst = 0;
  for (let t = 0; t < lap.lapTime; t += 2 / 15) { // the samples that travel
    const [a, b] = [lap.at(t), friend.ghost.at(t)];
    worst = Math.max(worst, Math.abs(a.s - b.s), Math.abs(a.d - b.d));
  }
  assert.ok(worst < 0.05, `${worst.toFixed(3)} m off`);
});

test('works without compression, and a link that is damaged, cut off or foreign gives null', async () => {
  const text = await packLap({ name: 'Anna', time: 'day', ghost: lap });
  const { CompressionStream } = globalThis;
  delete globalThis.CompressionStream;
  const raw = await packLap({ name: 'Anna', time: 'day', ghost: lap });
  globalThis.CompressionStream = CompressionStream;
  assert.equal(raw[0], 'r');
  assert.equal((await unpackLap(raw, getTrack)).name, 'Anna');

  const flip = (s, i) => s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1);
  for (const bad of ['', 'z', 'hello', text.slice(0, -1), text.slice(0, 700), text.slice(1), flip(text, 400), flip(raw, 900), `${text}%20`]) {
    assert.equal(await unpackLap(bad, getTrack), null, bad.slice(0, 20));
  }
  assert.equal(await unpackLap(text, () => undefined), null, 'unknown circuit');
  for (const change of [{ carId: 'nobody' }, { weather: 'snow' }, { lapTime: 5 }, { samples: lap.samples.slice(0, 300) }, { samples: lap.samples.map((p, i) => (i === 600 ? { ...p, d: 90 } : p)) }]) {
    const wrong = await packLap({ name: 'Anna', time: 'day', ghost: new Ghost({ ...lap, ...change }) });
    assert.equal(await unpackLap(wrong, getTrack), null, Object.keys(change)[0]);
  }
  assert.equal(await packLap({ name: 'Anna', time: 'day', ghost: new Ghost({ ...lap, lapTime: 601 }) }), null, 'too long for a link');
});

test('names are one short line', () => {
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName('\u202e \u0000'), 'Player');
  assert.equal([...cleanName('🏎️ Maximilian the Great')].length <= 12, true);
});

test('a challenge ends with the lap that beats the friend, or after three, and keeps both best laps apart', () => {
  const rival = { name: 'Anna', ghost: lap };
  const done = (s) => s.phase === 'finished';
  const records = new Records();
  const saved = [];
  records.saveGhost = (ghost) => { saved.push(ghost.lapTime); return true; };
  const best = lap.lapTime - 20;
  records.loadGhost = () => ({ lapTime: best });

  const won = drive({ rival, records }, 0.95, done);
  assert.equal(won.lapLog.length, 1);
  assert.ok(won.player.bestLap < lap.lapTime && won.bestTrace.lapTime === won.player.bestLap);
  assert.equal(won.ghost, lap, "the friend's ghost stays");
  assert.deepEqual(saved, [], "a better lap of the player's own is kept");

  const lost = drive({ rival }, 0.7, done);
  assert.equal(lost.lapLog.length, 3);
  assert.ok(lost.player.bestLap > lap.lapTime);
  assert.equal(lost.bestTrace.lapTime, Math.min(...lost.lapLog.map((l) => l.time)));
});
