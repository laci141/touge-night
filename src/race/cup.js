// Championship: one race on every circuit against the same rivals, with points. Saved after each race, so it can go on another day.

import { createRng } from '../core/math.js';
import { load, save } from '../core/storage.js';
import { CARS } from '../physics/carSpecs.js';
import { DIFFICULTY, STRENGTH } from './session.js';

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const ROUNDS = [
  { track: 'kurokami', time: 'night', weather: 'wet' },
  { track: 'shiomi', time: 'sunset', weather: 'dry' },
  { track: 'nordwald', time: 'day', weather: 'dry' },
  { track: 'ardenne', time: 'sunrise', weather: 'rain' },
];
const FORM = 3.5; // how far a rival may move on the grid from one race to the next

export const bestKey = (difficulty, strength) => (strength === 'normal' ? difficulty : `${difficulty}/${strength}`);

const isRace = (race) => Array.isArray(race) && race.length >= 4 && race.length <= POINTS.length && race.every((name) => typeof name === 'string') && race.includes('You');

export class Cup {
  constructor() {
    const s = load('cup', null);
    if (s) s.strength ??= 'normal'; // begun before there was a choice
    const ok = s && Object.hasOwn(STRENGTH, s.strength) && CARS.some((c) => c.id === s.car) && Object.hasOwn(DIFFICULTY, s.difficulty) && [3, 5, 7, 9].includes(s.opponents) && Number.isInteger(s.seed)
      && Array.isArray(s.races) && s.races.length <= ROUNDS.length && s.races.every((r) => isRace(r) && r.length === s.opponents + 1);
    this.state = ok ? s : null;
    this.best = load('cup-best', {});
  }

  /** Races driven so far. */
  get round() { return this.state?.races.length ?? 0; }

  get running() { return this.round > 0 && !this.done; }

  get done() { return this.round === ROUNDS.length; }

  begin({ car, difficulty, strength = 'normal', opponents }, seed = Date.now() & 0xffff) {
    this.state = { car, difficulty, strength, opponents, seed, races: [] };
    save('cup', this.state);
  }

  clear() {
    this.state = null;
    save('cup', null);
  }

  /** What the next race needs. `order`: which rival stands where; the quick ones are usually in front, but not always. */
  next() {
    const { car, difficulty, strength, opponents, seed } = this.state;
    const rng = createRng(seed * 7 + this.round * 101 + 1);
    const order = Array.from({ length: opponents }, (_, i) => [i + rng() * FORM, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    return { ...ROUNDS[this.round], mode: 'race', car, difficulty, strength, opponents, order, round: this.round };
  }

  /** @param names of the drivers from first to last */
  submit(names) {
    if (!this.state || this.done) return;
    this.state.races.push([...names]);
    save('cup', this.state);
    if (!this.done) return;
    const key = bestKey(this.state.difficulty, this.state.strength);
    this.best[key] = Math.min(this.best[key] ?? Infinity, this.place());
    save('cup-best', this.best);
  }

  /** [{ name, points, places }] from first to last. Equal points: more wins, more second places and so on, then the later race. */
  standings() {
    const races = this.state?.races ?? [];
    const rows = (races[0] ?? []).map((name) => {
      const places = races.map((race) => race.indexOf(name));
      return { name, places: places.map((p) => p + 1), points: places.reduce((sum, p) => sum + POINTS[p], 0) };
    });
    const count = (row, place) => row.places.filter((p) => p === place).length;
    return rows.sort((a, b) => {
      if (a.points !== b.points) return b.points - a.points;
      for (let p = 1; p <= POINTS.length; p++) if (count(a, p) !== count(b, p)) return count(b, p) - count(a, p);
      return a.places.at(-1) - b.places.at(-1);
    });
  }

  place() { return this.standings().findIndex((row) => row.name === 'You') + 1; }
}
