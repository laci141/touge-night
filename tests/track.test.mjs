import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS } from '../src/physics/carSpecs.js';
import { profileFor } from '../src/race/session.js';
import { Heightfield, SEA_LEVEL } from '../src/track/heightfield.js';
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

test('the coast road stays dry, with water under its bridge and rock over its tunnel', () => {
  const track = tracks.find((t) => t.id === 'shiomi');
  const terrain = new Heightfield(track);
  assert.ok(Math.min(...track.y) > 5, 'every wave stays below the road');
  const middle = (type) => { const z = track.zones.find((q) => q.type === type); return z.s0 + track.deltaS(z.s0, z.s1) / 2; };
  const under = track.toWorld(middle('bridge'), 0);
  assert.ok(terrain.heightAt(under.x, under.z) < SEA_LEVEL - 3);
  assert.ok(under.y - SEA_LEVEL > 20);
  for (const side of [-1, 1]) {
    const beside = track.toWorld(middle('tunnel'), side * 17);
    assert.ok(terrain.heightAt(beside.x, beside.z) > beside.y + 6);
  }
  // Out at sea the ground is below the surface, so no terrain edge can show.
  const { height, cols, rows } = terrain;
  for (let c = 0; c < cols; c++) assert.ok(height[c] < SEA_LEVEL - 3 && height[(rows - 1) * cols + c] < SEA_LEVEL - 3);
  for (let r = 0; r < rows; r++) assert.ok(height[r * cols] < SEA_LEVEL - 3 && height[r * cols + cols - 1] < SEA_LEVEL - 3);
});

test('nothing blocks the road: terrain stays below the asphalt on every circuit', () => {
  for (const track of tracks) {
    const terrain = new Heightfield(track);
    for (let s = 0; s < track.length; s += 5) {
      for (const d of [-track.def.half, 0, track.def.half]) {
        const p = track.toWorld(s, d);
        assert.ok(terrain.heightAt(p.x, p.z) < p.y, `${track.id} s ${s.toFixed(0)} d ${d}`);
      }
    }
  }
});
