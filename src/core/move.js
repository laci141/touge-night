// The game moved from its first address (workers.dev) to pages.dev. Browsers keep saved laps per address, so the old
// page sends its players on and hands their laps, ghosts and settings over in the link. It works as long as the old page exists.

import { TRACKS } from '../track/trackData.js';
import { CARS } from '../physics/carSpecs.js';
import { WEATHER } from '../race/session.js';
import { decodeGhost } from '../race/ghost.js';
import { fromText, squeeze, toText } from '../race/lapLink.js';
import { load, PREFIX, save } from './storage.js';

export const HOME = 'https://touge-night.pages.dev/';
const OLD = /^touge-night\.[a-z0-9-]+\.workers\.dev$/;
const MOST = 4_000_000; // bytes of saved data; twelve ghosts take about a quarter of a million

const isOld = (address) => { try { const { protocol, hostname } = new URL(address); return protocol === 'https:' && OLD.test(hostname); } catch { return false; } };

function collect() {
  const all = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) all[key.slice(PREFIX.length)] = load(key.slice(PREFIX.length), null);
    }
  } catch { /* blocked storage: nothing to take along */ }
  return all;
}

const place = /^([a-z]+)\/([a-z]+)$/;
const isPlace = (key) => { const [, track, weather] = place.exec(key) ?? []; return TRACKS.some((t) => t.id === track) && Object.hasOwn(WEATHER, weather); };
const isLap = (t) => Number.isFinite(t) && t > 20 && t < 600;
const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const faster = (a, b, ok = isLap) => { const all = [a, b].filter(ok); return all.length ? Math.min(...all) : null; };
const best = (a, b) => ({ lap: faster(a?.lap, b?.lap), sectors: [0, 1, 2].map((i) => faster(a?.sectors?.[i], b?.sectors?.[i], (t) => Number.isFinite(t) && t > 1 && t < 600)) });

/** Adds what comes from the old address to what is here. The better lap stays, settings only fill a gap. Returns whether anything came along. */
export function merge(from, store = { load, save }) {
  if (!isObject(from)) return false;
  let some = false;
  if (isObject(from.records)) {
    const tables = store.load('records', {});
    for (const [key, theirs] of Object.entries(from.records)) {
      if (!isPlace(key) || !isObject(theirs)) continue;
      const mine = tables[key] ?? { overall: null, cars: {}, board: [] };
      for (const { id } of CARS) if (theirs.cars?.[id]) mine.cars[id] = best(mine.cars[id], theirs.cars[id]);
      if (theirs.overall) mine.overall = best(mine.overall, theirs.overall);
      const rows = [...mine.board, ...(Array.isArray(theirs.board) ? theirs.board : [])]
        .filter((r) => isLap(r?.time) && CARS.some((c) => c.id === r.carId) && /^\d{4}-\d\d-\d\d$/.test(r.date))
        .map(({ time, carId, date }) => ({ time, carId, date }));
      mine.board = rows.filter((r, i) => rows.findIndex((o) => o.time === r.time && o.carId === r.carId && o.date === r.date) === i).sort((a, b) => a.time - b.time).slice(0, 10);
      tables[key] = mine;
      some = true;
    }
    store.save('records', tables);
  }
  if (isObject(from.daily)) {
    const days = store.load('daily', {});
    for (const [date, lap] of Object.entries(from.daily)) if (/^\d{4}-\d\d-\d\d$/.test(date) && isLap(lap)) { days[date] = faster(days[date], lap); some = true; }
    store.save('daily', days);
  }
  const read = (code) => { try { return decodeGhost(code, TRACKS); } catch { return null; } };
  for (const [key, code] of Object.entries(from)) {
    if (!key.startsWith('ghost/') || !isPlace(key.slice(6))) continue;
    const ghost = read(code);
    if (!ghost || `${ghost.trackId}/${ghost.weather}` !== key.slice(6)) continue;
    const mine = read(store.load(key, ''));
    if (mine && mine.lapTime <= ghost.lapTime) continue;
    store.save(key, code);
    store.save(`ghost-imported/${key.slice(6)}`, from[`ghost-imported/${key.slice(6)}`] === true);
    some = true;
  }
  if (isObject(from.settings) && !store.load('settings', null)) { store.save('settings', from.settings); some = true; }
  if (typeof from.name === 'string' && !store.load('name', '')) store.save('name', from.name.slice(0, 12));
  for (const key of ['auto', 'device-test']) if (isObject(from[key]) && !store.load(key, null)) store.save(key, from[key]);
  return some;
}

/** At the old address: goes to the new one with everything and returns 'leaving'. At the new one: unpacks, returns 'moved' or ''. */
export async function moveHouse() {
  const { hash } = location;
  if (isOld(location.href)) {
    const all = collect();
    const parts = [];
    if (globalThis.CompressionStream && Object.keys(all).length) parts.push(`move=${toText(await squeeze(new TextEncoder().encode(JSON.stringify(all)), CompressionStream))}`);
    if (hash.startsWith('#lap=')) parts.push(hash.slice(1)); // a friend's challenge goes along
    location.replace(HOME + (parts.length ? `#${parts.join('&')}` : ''));
    return 'leaving';
  }
  const [, packed, lap = ''] = /^#move=([\w-]+)(?:&(lap=.*))?$/.exec(hash) ?? [];
  if (!packed) return '';
  history.replaceState(null, '', location.pathname + location.search + (lap && `#${lap}`));
  if (!isOld(document.referrer)) return ''; // only the old page may hand laps over, not any link
  try {
    return merge(JSON.parse(new TextDecoder().decode(await squeeze(fromText(packed), DecompressionStream, MOST)))) ? 'moved' : '';
  } catch (error) {
    console.warn('The saved laps could not be read.', error);
    return '';
  }
}
