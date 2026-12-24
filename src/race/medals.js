// Lap medals. The targets follow from what the car can do on that circuit and surface, so a medal is as hard
// to win in a slow car as in a fast one. Nothing is stored: medals are read from the lap records.

import { CARS } from '../physics/carSpecs.js';
import { profileFor, WEATHER } from './session.js';

/** Hardest first. `factor` times the ideal lap; a careful keyboard driver without nitro reaches about 1.15. */
export const MEDALS = [
  { id: 'gold', label: 'Gold', factor: 1.08 },
  { id: 'silver', label: 'Silver', factor: 1.15 },
  { id: 'bronze', label: 'Bronze', factor: 1.25 },
];

const cache = new Map();

/** The three medals with their lap times, rounded to a tenth. */
export function medalTargets(track, spec, weather) {
  const key = `${track.id}/${weather}/${spec.id}`;
  if (!cache.has(key)) {
    const ideal = profileFor(track, spec, WEATHER[weather].grip).lapTime;
    cache.set(key, MEDALS.map((medal) => ({ ...medal, time: Math.round(ideal * medal.factor * 10) / 10 })));
  }
  return cache.get(key);
}

/** The best medal a lap earns, or null. */
export function medalFor(track, spec, weather, lap) {
  return medalTargets(track, spec, weather).find((medal) => lap <= medal.time) ?? null;
}

/** The best medal won on a circuit and surface with any car, or null. */
export function wonMedal(records, track, weather) {
  const ranks = CARS.map((spec) => {
    const { lap } = records.personal(track.id, weather, spec.id);
    const medal = Number.isFinite(lap) ? medalFor(track, spec, weather, lap) : null;
    return medal ? MEDALS.findIndex((m) => m.id === medal.id) : MEDALS.length;
  });
  return MEDALS[Math.min(...ranks)] ?? null;
}

/** The next medal to drive for with this car, or null once gold is won. */
export function nextMedal(track, spec, weather, won) {
  const rank = won ? MEDALS.findIndex((m) => m.id === won.id) : MEDALS.length;
  return medalTargets(track, spec, weather)[rank - 1] ?? null;
}
