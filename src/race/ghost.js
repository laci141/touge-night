// Ghost recording, playback and the portable share-code format.
//
// Samples are stored in track space (s, d, relative yaw) at 15 Hz, so height, banking and slope come
// back exactly from the spline. A share code is "TNG1." + base64(header JSON + packed samples).
// Imported codes are untrusted input: every field is validated before it reaches the simulation.

import { clamp, lerp, lerpAngle, wrapAngle } from '../core/math.js';
import { CARS, FINISHES } from '../physics/carSpecs.js';

export const GHOST_HZ = 15;
const PREFIX = 'TNG1.';
const BYTES_PER_SAMPLE = 10;
const MAX_SAMPLES = GHOST_HZ * 600;

export class GhostRecorder {
  constructor() {
    this.samples = [];
    this.nextTime = 0;
  }

  start() {
    this.samples = [];
    this.nextTime = 0;
  }

  /** @param lapTime seconds since the lap began @param lapS distance driven this lap */
  capture(lapTime, lapS, car) {
    if (lapTime < this.nextTime || this.samples.length >= MAX_SAMPLES) return;
    this.nextTime += 1 / GHOST_HZ;
    this.samples.push({
      s: lapS, d: car.proj.d, yaw: wrapAngle(car.yaw - car.proj.heading), steer: car.steerAngle,
      flags: (car.brake > 0.1 ? 1 : 0) | (car.nitroActive ? 2 : 0) | (car.drifting ? 4 : 0),
    });
  }

  finish(meta) {
    return new Ghost({ ...meta, samples: this.samples });
  }
}

export class Ghost {
  constructor({ trackId, weather, carId, color, finish, lapTime, sectors, label, samples }) {
    Object.assign(this, { trackId, weather, carId, color, finish, lapTime, sectors, label, samples });
  }

  /** State at a lap time; `time` beyond the lap parks the ghost at its last sample. */
  at(time, out = {}) {
    const { samples } = this;
    const f = clamp(time * GHOST_HZ, 0, samples.length - 1);
    const i = Math.min(Math.floor(f), samples.length - 2);
    const a = samples[i];
    const b = samples[i + 1];
    const t = f - i;
    out.s = lerp(a.s, b.s, t);
    out.d = lerp(a.d, b.d, t);
    out.yaw = lerpAngle(a.yaw, b.yaw, t);
    out.steer = lerp(a.steer, b.steer, t);
    out.flags = a.flags;
    out.speed = (b.s - a.s) * GHOST_HZ;
    return out;
  }

  /** Lap time at which the ghost passed distance s (binary search on its monotonic trace). */
  timeAt(s) {
    const { samples } = this;
    let lo = 0;
    let hi = samples.length - 1;
    if (s <= samples[0].s) return 0;
    if (s >= samples[hi].s) return this.lapTime;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].s <= s) lo = mid; else hi = mid;
    }
    const span = Math.max(1e-6, samples[hi].s - samples[lo].s);
    return (lo + (s - samples[lo].s) / span) / GHOST_HZ;
  }
}

function checksum(bytes) {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

export function encodeGhost(ghost) {
  const { samples } = ghost;
  const body = new DataView(new ArrayBuffer(samples.length * BYTES_PER_SAMPLE));
  samples.forEach((p, i) => {
    const o = i * BYTES_PER_SAMPLE;
    body.setFloat32(o, p.s, true);
    body.setInt16(o + 4, clamp(Math.round(p.d * 1000), -32767, 32767), true);
    body.setInt16(o + 6, Math.round(wrapAngle(p.yaw) * 10000), true);
    body.setInt8(o + 8, clamp(Math.round(p.steer * 100), -127, 127));
    body.setUint8(o + 9, p.flags);
  });
  const bodyBytes = new Uint8Array(body.buffer);
  const header = new TextEncoder().encode(JSON.stringify({
    v: 1, trackId: ghost.trackId, weather: ghost.weather, carId: ghost.carId, color: ghost.color, finish: ghost.finish,
    lapTime: +ghost.lapTime.toFixed(4), sectors: ghost.sectors.map((t) => +t.toFixed(4)), label: ghost.label,
    n: samples.length, sum: checksum(bodyBytes),
  }));
  const bytes = new Uint8Array(2 + header.length + bodyBytes.length);
  new DataView(bytes.buffer).setUint16(0, header.length, true);
  bytes.set(header, 2);
  bytes.set(bodyBytes, 2 + header.length);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return PREFIX + btoa(binary);
}

/** Throws an Error with a readable message when the code is damaged or implausible. */
export function decodeGhost(text, tracks) {
  const code = String(text).replace(/\s+/g, '');
  if (!code.startsWith(PREFIX)) throw new Error('This is not a Touge Night ghost code.');
  if (code.length > 200_000) throw new Error('This ghost code is too long.');
  let bytes;
  let head;
  let headerLength;
  try {
    bytes = Uint8Array.from(atob(code.slice(PREFIX.length)), (c) => c.charCodeAt(0));
    headerLength = new DataView(bytes.buffer).getUint16(0, true);
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(2, 2 + headerLength)));
  } catch {
    throw new Error('This ghost code is damaged. Copy it again in full.');
  }
  const body = bytes.slice(2 + headerLength);
  const track = tracks.find((t) => t.id === head?.trackId);
  if (head?.v !== 1 || !track) throw new Error('This ghost was made for a circuit this version does not have.');
  if (!Number.isInteger(head.n) || head.n < 30 || head.n > MAX_SAMPLES || body.length !== head.n * BYTES_PER_SAMPLE
    || checksum(body) !== head.sum) {
    throw new Error('This ghost code is damaged. Copy it again in full.');
  }
  const car = CARS.find((c) => c.id === head.carId);
  const lapOk = Number.isFinite(head.lapTime) && head.lapTime > 20 && head.lapTime < 600
    && Math.abs(head.lapTime - head.n / GHOST_HZ) < 1;
  const sectorsOk = Array.isArray(head.sectors) && head.sectors.length === 3 && head.sectors.every((t) => Number.isFinite(t) && t > 0)
    && Math.abs(head.sectors.reduce((a, b) => a + b, 0) - head.lapTime) < 0.05;
  if (!car || !lapOk || !sectorsOk) throw new Error('This ghost code has values that cannot be right.');

  const view = new DataView(body.buffer);
  const samples = [];
  let previous = -20;
  for (let i = 0; i < head.n; i++) {
    const o = i * BYTES_PER_SAMPLE;
    const p = {
      s: view.getFloat32(o, true), d: view.getInt16(o + 4, true) / 1000, yaw: view.getInt16(o + 6, true) / 10000,
      steer: view.getInt8(o + 8) / 100, flags: view.getUint8(o + 9),
    };
    if (!Number.isFinite(p.s) || Math.abs(p.s - previous) > 25 || Math.abs(p.d) > 20) {
      throw new Error('This ghost code has values that cannot be right.');
    }
    previous = p.s;
    samples.push(p);
  }
  return new Ghost({
    trackId: track.id,
    weather: ['dry', 'wet', 'rain'].includes(head.weather) ? head.weather : 'wet',
    carId: car.id,
    color: /^#[0-9a-f]{6}$/i.test(head.color) ? head.color : car.body.colors[0],
    finish: FINISHES.includes(head.finish) ? head.finish : 'metallic',
    lapTime: head.lapTime, sectors: head.sectors, label: String(head.label ?? 'Imported ghost').slice(0, 24), samples,
  });
}
