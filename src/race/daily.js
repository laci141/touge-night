// Daily challenge: one circuit, car, time of day and surface for everyone, worked out from the date alone.
// No server is needed. The day changes at midnight UTC, at the same moment everywhere.

import { createRng, mod } from '../core/math.js';
import { load, save } from '../core/storage.js';
import { CARS } from '../physics/carSpecs.js';
import { TRACKS } from '../track/trackData.js';
import { WEATHER } from './session.js';

const DAY = 86_400_000;
const TIMES_OF_DAY = ['night', 'sunrise', 'sunset', 'day'];
const KEPT_DAYS = 400;

export const dayNumber = (now = Date.now()) => Math.floor(now / DAY);
export const dayName = (day) => new Date(day * DAY).toISOString().slice(0, 10);

/** Goes through all of `list` in a new order each round, never the same twice in a row. */
function pick(list, day, salt) {
  const shuffled = (round) => {
    const rng = createRng(round * 97 + salt);
    const order = [...list];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  };
  const round = Math.floor(day / list.length);
  const order = shuffled(round);
  if (order[0] === shuffled(round - 1).at(-1)) [order[0], order[1]] = [order[1], order[0]];
  return order[mod(day, list.length)];
}

export function dailyChallenge(day = dayNumber()) {
  return {
    day,
    date: dayName(day),
    track: pick(TRACKS.map((t) => t.id), day, 11),
    car: pick(CARS.map((c) => c.id), day, 23),
    time: pick(TIMES_OF_DAY, day, 37),
    weather: pick(Object.keys(WEATHER), day, 53),
  };
}

/** Best lap of every day the player took part. */
export class DailyLog {
  constructor() {
    this.days = load('daily', {});
  }

  best(date) {
    return this.days[date] ?? Infinity;
  }

  submit(date, lap) {
    this.days[date] = Math.min(this.best(date), lap);
    for (const old of Object.keys(this.days).sort().slice(0, -KEPT_DAYS)) delete this.days[old];
    save('daily', this.days);
  }

  /** Days in a row with a lap. A streak lives on until the end of a day without one. */
  streak(day = dayNumber()) {
    let last = Number.isFinite(this.best(dayName(day))) ? day : day - 1;
    let count = 0;
    while (Number.isFinite(this.best(dayName(last)))) { count++; last--; }
    return count;
  }
}
