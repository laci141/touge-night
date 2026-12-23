import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS } from '../src/physics/carSpecs.js';
import { profileFor } from '../src/race/session.js';
import { Track } from '../src/track/track.js';
import { TRACKS } from '../src/track/trackData.js';
import { clearance } from '../tools/plot-tracks.mjs';

const tracks = TRACKS.map((def) => new Track(def));

for (const track of tracks) {
  test(`${track.id}: closed, smooth and never overlaps itself`, () => {
    const last = track.n - 1;
    const seam = Math.hypot(track.x[0] - track.x[last], track.z[0] - track.z[last]);
    assert.ok(Math.abs(seam - track.ds) < 0.05, `seam ${seam}`);
    const tightest = 1 / Math.max(...track.curvature.map(Math.abs));
    const rail = Math.max(...track.half) + track.railGap;
    assert.ok(tightest > rail + 3, `radius ${tightest} must clear the inner rail at ${rail}`);
    assert.ok(clearance(track).gap > 12, 'neighbouring legs need room for terrain');
    assert.ok(Math.max(...track.slope.map(Math.abs)) < 0.19);
  });

  test(`${track.id}: projection inverts toWorld everywhere on the asphalt`, () => {
    for (let s = 0; s < track.length; s += 7.3) {
      for (const d of [-track.def.half, -2, 0, 3, track.def.half]) {
        const p = track.toWorld(s, d);
        const hint = Math.floor(s / track.ds) % track.n;
        const q = track.project(p.x, p.z, hint);
        // Inside a 20 m hairpin the samples bunch up, so half a metre along the road is the honest bound.
        assert.ok(Math.abs(track.deltaS(q.s, s)) < 0.5, `s ${s} d ${d} -> ${q.s}`);
        assert.ok(Math.abs(q.d - d) < 0.1, `s ${s} d ${d} -> ${q.d}`);
        assert.ok(Math.abs(q.y - p.y) < 0.12);
      }
    }
  });

  test(`${track.id}: racing line stays on the asphalt`, () => {
    for (let i = 0; i < track.n; i++) assert.ok(Math.abs(track.lineD[i]) <= track.half[i] - 1.2);
  });
}

test('hero track has five hairpins and 1.5-2 minute laps for every car and surface', () => {
  const hero = tracks[0];
  assert.equal(hero.corners().filter((c) => c.hairpin).length, 5);
  for (const spec of CARS) {
    for (const grip of [1, 0.93, 0.82]) {
      // A tidy human lap is roughly 6-15 % slower than the theoretical profile.
      const ideal = profileFor(hero, spec, grip).lapTime;
      assert.ok(ideal * 1.06 > 90 && ideal * 1.15 < 122, `${spec.id} @${grip}: ideal ${ideal.toFixed(1)}`);
    }
  }
});
