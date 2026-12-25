// A whole lap inside a link: pack, unpack, share. No server and no libraries.
//
// The lap is the one the ghost recorder made (track space, so height and lean come back from the road).
// Links are untrusted input: a damaged or implausible one gives null, never an error.

import { lerpAngle } from '../core/math.js';
import { CARS } from '../physics/carSpecs.js';
import { Ghost, GHOST_HZ } from './ghost.js';

const VERSION = 1; // raise it when the format or a circuit changes
// Columns of a sample and their precision: metres along the lap and across the road, heading, front wheels, brake.
const COLUMNS = [['s', 20], ['d', 20], ['yaw', 50], ['steer', 10], ['flags', 1]];
const [SHORTEST, LONGEST] = [20, 600]; // seconds
const MOST = 12000; // characters in a link
const THIN = 2; // every second sample travels; the ones between are worked out, 1 to 2 cm off
const TIMES_OF_DAY = ['night', 'sunrise', 'sunset', 'day'];
const SURFACES = ['dry', 'wet', 'rain'];

/** One line, at most 12 characters. Show it with textContent, never with innerHTML. */
export const cleanName = (name) => [...String(name).replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 12).join('').trim() || 'Player';

const sum = (bytes) => bytes.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261) & 0xffff;

export async function squeeze(bytes, Stream, most = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')).getReader();
  const out = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { reader.cancel().catch(() => {}); throw new Error('too long'); }
    out.push(value);
  }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}

export const toText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromText = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Lap to text. `ghost` is a recorded lap, `time` the time of day. Null when the lap is too long for a link. */
export async function packLap({ name, time, ghost }) {
  const { lapTime } = ghost;
  const samples = ghost.samples.filter((_, i) => i % THIN === 0);
  if (!samples.length || lapTime > LONGEST) return null;
  const out = [VERSION];
  const put = (v) => { let u = v < 0 ? -2 * v - 1 : 2 * v; while (u > 127) { out.push((u % 128) + 128); u = Math.floor(u / 128); } out.push(u); };
  for (const word of [cleanName(name), ghost.trackId, ghost.carId, ghost.weather, time]) {
    const letters = new TextEncoder().encode(word);
    put(letters.length);
    out.push(...letters);
  }
  put(Math.round(lapTime * 1000));
  put(samples.length);
  // Only the change of the change is stored: small numbers, which compress well.
  for (const [key, step] of COLUMNS) {
    let last = 0;
    let change = 0;
    for (const p of samples) {
      const v = key === 'flags' ? p.flags & 1 : Math.round(p[key] * step);
      put(v - last - change);
      change = v - last;
      last = v;
    }
  }
  const check = sum(out);
  out.push(check & 255, check >> 8);
  const bytes = Uint8Array.from(out);
  // Older browsers cannot compress; their links are longer but work too.
  const text = globalThis.CompressionStream ? `z${toText(await squeeze(bytes, CompressionStream))}` : `r${toText(bytes)}`;
  return text.length > MOST ? null : text;
}

/**
 * Text back to a challenge: { name, track, car, weather, time, ghost }.
 * Null when it is damaged, cut off, from another version or for a circuit this version does not have.
 * @param getTrack (id) => Track, or undefined for an unknown id
 */
export async function unpackLap(text, getTrack) {
  try {
    if (!/^[zr][\w-]+$/.test(text) || text.length > MOST) return null;
    let bytes = fromText(text.slice(1));
    if (text[0] === 'z') bytes = await squeeze(bytes, DecompressionStream, 131072);
    const end = bytes.length - 2;
    if (bytes[0] !== VERSION || sum(bytes.subarray(0, end)) !== (bytes[end] | (bytes[end + 1] << 8))) return null;
    let at = 1;
    const get = () => {
      let u = 0;
      for (let f = 1; ; f *= 128) {
        if (at >= end || f > 2 ** 35) throw new Error('cut off');
        const b = bytes[at++];
        u += (b & 127) * f;
        if (b < 128) return u % 2 ? -(u + 1) / 2 : u / 2;
      }
    };
    const word = () => {
      const n = get();
      if (n < 0 || at + n > end) throw new Error('cut off');
      return new TextDecoder().decode(bytes.subarray(at, at += n));
    };
    const [name, trackId, carId, weather, time] = [cleanName(word()), word(), word(), word(), word()];
    const lapTime = get() / 1000;
    const count = get();
    const track = getTrack(trackId);
    const spec = CARS.find((c) => c.id === carId);
    if (!track || !spec || !SURFACES.includes(weather) || !TIMES_OF_DAY.includes(time)) return null;
    if (!(lapTime >= SHORTEST && lapTime <= LONGEST) || Math.abs(count - (lapTime * GHOST_HZ) / THIN) > 3) return null;
    const sent = Array.from({ length: count }, () => ({}));
    for (const [key, step] of COLUMNS) {
      let v = 0;
      let change = 0;
      for (const p of sent) { change += get(); v += change; p[key] = v / step; }
    }
    const samples = sent.flatMap((p, i) => {
      const next = sent[i + 1];
      return next ? [p, { s: (p.s + next.s) / 2, d: (p.d + next.d) / 2, yaw: lerpAngle(p.yaw, next.yaw, 0.5), steer: (p.steer + next.steer) / 2, flags: p.flags }] : [p];
    });
    // A lap starts at the line, ends there and has no jumps.
    const whole = Math.abs(samples[0].s) < 20 && Math.abs(samples.at(-1).s - track.length) < 30;
    const smooth = samples.every((p, i) => Math.abs(p.s - samples[Math.max(0, i - 1)].s) < 25 && Math.abs(p.d) < 20 && Math.abs(p.yaw) < 3.3 && Math.abs(p.steer) < 2);
    if (at !== end || !whole || !smooth) return null;
    const ghost = new Ghost({ trackId, weather, carId, color: spec.body.colors[0], finish: 'metallic', lapTime, sectors: [], label: name, samples });
    return { name, track: trackId, car: carId, weather, time, ghost };
  } catch {
    return null;
  }
}

/** Link of a packed lap. Behind the # it never reaches a server. */
export const lapLink = (text) => `${location.origin}${location.pathname}#lap=${text}`;

/** The challenge in the address: undefined = none, null = damaged. */
export async function lapFromAddress(getTrack) {
  const text = location.hash.match(/^#lap=(.*)$/)?.[1];
  return text === undefined ? undefined : unpackLap(text, getTrack);
}

/** Share menu on a phone, clipboard elsewhere. Returns 'shared', 'copied', 'cancelled' or 'failed'. */
export async function sendLink(url, message, phone) {
  if (phone && navigator.share) {
    try { await navigator.share({ text: message, url }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
