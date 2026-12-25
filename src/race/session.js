// One race weekend in a box: grid, light sequence, timing, rules, standings and results.
// Advanced only by step(dt) at the fixed physics rate; talks to the outside through `events`.

import { clamp, createRng, wrapAngle } from '../core/math.js';
import { AiDriver } from '../ai/aiDriver.js';
import { CARS, forwardAccel, getCar } from '../physics/carSpecs.js';
import { resolveCars, resolveGuardrail } from '../physics/collision.js';
import { GamepadDriver } from '../physics/gamepadDriver.js';
import { KeyboardDriver } from '../physics/keyboardDriver.js';
import { Vehicle } from '../physics/vehicle.js';
import { computeSpeedProfile } from '../track/racingLine.js';
import { GhostRecorder } from './ghost.js';

export const WEATHER = {
  dry: { label: 'Dry', grip: 1, wet: 0, rain: 0 },
  wet: { label: 'Wet', grip: 0.93, wet: 0.85, rain: 0 },
  rain: { label: 'Rain', grip: 0.82, wet: 1, rain: 1 },
};
export const MODES = {
  trial: { label: 'Time trial', competitive: false },
  race: { label: 'Race', competitive: true },
  checkpoint: { label: 'Checkpoint', competitive: true },
};
/**
 * The rivals' cars against the same cars in the player's hands. `power` is for cars with a modest engine, `big` for those
 * above BIG_ENGINE. Power alone hardly shows on a winding road, so tyres and brakes follow a little. `wait`: how much a
 * rival in front slows down for the player; `chase`: how much one behind speeds up.
 */
export const STRENGTH = {
  weak: { label: 'Easy', power: 0.8, big: 0.7, grip: 0.89, wait: 1, chase: 0.2 },
  normal: { label: 'Normal', power: 1, big: 1, grip: 1, wait: 1, chase: 1 },
  strong: { label: 'Hard', power: 1.35, big: 1.45, grip: 1.12, wait: 0.4, chase: 1 },
};
const BIG_ENGINE = 441e3; // watts, 600 hp: Fiamma V8, Vanta X1, Colosse 16 and Raiden E4
/** Engine of a rival's car as a part of the original one. */
export const enginePart = (spec, strength) => STRENGTH[strength][spec.power > BIG_ENGINE ? 'big' : 'power'];
export const DIFFICULTY = {
  relaxed: { label: 'Relaxed', pace: 0.84, gateSeconds: 7.4 },
  street: { label: 'Street', pace: 0.9, gateSeconds: 8.1 },
  ace: { label: 'Ace', pace: 0.96, gateSeconds: 8.8 },
};

const RIVALS = ['Aoki', 'Brandt', 'Castell', 'Ishida', 'Novak', 'Moreau', 'Sato', 'Lindqvist', 'Ferro'];
const GATE_BONUS = 10;
const NITRO_TRICKLE = 0.022;
const START_CLOCK = 20;
const RESET_COOLDOWN = 5;
const RESET_HOLD = 1.2;
const GHOSTED_SECONDS = 2.5;
const LIGHTS = 5;
const RIVAL_LAPS = 3;

export function profileFor(track, spec, grip) {
  return computeSpeedProfile(track, {
    grip: spec.muFront * grip * 0.97, brake: spec.brake * grip * 0.92, vMax: 110,
    accelAt: (v) => forwardAccel(spec, v, grip), downforce: spec.downforce,
  });
}

const SNAPSHOT = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'bodyRoll', 'bodyPitch', 'wheelSpin', 'steerAngle', 'rpm'];

export class RaceSession {
  constructor({ track, mode = 'trial', carId, color, finish, weather = 'wet', difficulty = 'street', strength = 'normal', opponents = 4, laps, ghost = null, rival = null, records = null, seed = 7, assist = false, order = null }) {
    Object.assign(this, { track, mode, weather, difficulty, strength, ghost: rival?.ghost ?? ghost, rival, records, assist });
    this.rules = MODES[mode];
    this.grip = WEATHER[weather].grip;
    // A friend's lap may have had a flying start, so a challenge gives three tries.
    this.laps = rival ? RIVAL_LAPS : mode === 'trial' ? Infinity : laps ?? track.def.laps;
    this.phase = 'countdown';
    this.clock = 0;
    this.time = 0;
    this.events = [];
    this.rng = createRng(seed);
    this.lightInterval = mode === 'race' ? 0.8 : 0.5;
    this.lightsOn = 0;
    this.goTime = this.lightInterval * LIGHTS + 0.5 + this.rng() * (mode === 'race' ? 0.9 : 0.1);

    const spec = getCar(carId);
    this.profile = profileFor(track, spec, this.grip);
    this.keyboard = new KeyboardDriver();
    this.gamepad = new GamepadDriver();
    this.recorder = new GhostRecorder();
    this.entries = [];
    const count = mode === 'race' ? clamp(opponents, 3, RIVALS.length) : 0;
    this.#addRivals(count, spec, order);
    this.player = this.#addEntry({
      name: 'You', spec, color: color ?? spec.body.colors[0], finish: finish ?? 'metallic', isPlayer: true, slot: count,
    });
    this.autopilot = new AiDriver(this.player.car, this.profile, { skill: 0.8, seed: 99 });

    this.personal = records?.personal(track.id, weather, carId) ?? { lap: Infinity, sectors: [Infinity, Infinity, Infinity] };
    this.overall = records?.overall(track.id, weather) ?? { lap: Infinity, sectors: [Infinity, Infinity, Infinity] };
    this.sectorColors = [null, null, null];
    this.lapLog = [];
    this.delta = NaN;
    this.wrongWay = 0;
    this.resetCooldown = 0;
    this.hold = 0;
    this.resets = 0;
    this.impactLog = [];
    if (mode === 'checkpoint') this.#placeGates();
    this.updateStandings();
  }

  // --- Setup ------------------------------------------------------------------------------------

  /** @param order which rival stands in which place on the grid; places in front are quicker */
  #addRivals(count, playerSpec, order) {
    const base = DIFFICULTY[this.difficulty].pace;
    const target = this.profile.lapTime / base;
    for (let i = 0; i < count; i++) {
      const who = order?.[i] ?? i; // name, car and colours belong together
      const stock = CARS[(CARS.indexOf(playerSpec) + 1 + who) % CARS.length];
      const { grip } = STRENGTH[this.strength];
      const power = enginePart(stock, this.strength);
      const spec = power === 1 ? stock : { ...stock, power: stock.power * power, muFront: stock.muFront * grip, muRear: stock.muRear * grip, brake: stock.brake * grip };
      const profile = profileFor(this.track, spec, this.grip);
      const usual = power === 1 ? profile : profileFor(this.track, stock, this.grip);
      // Equalise machinery, then spread the field by a couple of percent from front to back.
      const skill = clamp(usual.lapTime / target, 0.72, 1) * (1.012 - i * Math.min(0.012, 0.06 / count));
      const entry = this.#addEntry({
        name: RIVALS[who], spec, color: spec.body.colors[(who + 2) % spec.body.colors.length],
        finish: ['metallic', 'stripes', 'matte'][who % 3], isPlayer: false, slot: i,
      });
      entry.who = who;
      entry.driver = new AiDriver(entry.car, profile, { skill: Math.min(1, skill), seed: 11 + i * 17 });
    }
  }

  #addEntry({ name, spec, color, finish, isPlayer, slot }) {
    const car = new Vehicle(spec, this.track);
    const back = this.mode === 'race' ? 9 + slot * 7.5 : 70;
    const side = this.mode === 'race' ? (slot % 2 ? -1 : 1) * Math.min(2.4, this.track.def.half * 0.42) : 0;
    car.nitro = 0.35;
    car.progress = 0;
    car.place(this.track.startS - back, side);
    car.progress = -back;
    const entry = {
      name, spec, color, finish, isPlayer, car, driver: null, lap: 0, sector: 0, lapStart: 0, sectorStart: 0,
      sectors: [NaN, NaN, NaN], lastLap: NaN, bestLap: NaN, finished: false, finishTime: NaN, place: slot + 1, gap: 0, prev: {},
    };
    this.#snapshot(entry);
    this.entries.push(entry);
    return entry;
  }

  #placeGates() {
    const { track, profile } = this;
    const count = Math.max(6, Math.round(profile.lapTime / DIFFICULTY[this.difficulty].gateSeconds));
    const startIndex = Math.floor(track.startS / track.ds);
    const offset = profile.time[startIndex];
    this.gates = [];
    for (let k = 1; k <= count; k++) {
      let wanted = offset + (k / count) * profile.lapTime;
      if (wanted > profile.lapTime) wanted -= profile.lapTime;
      let i = 0;
      while (i < track.n - 1 && profile.time[i + 1] < wanted) i++;
      this.gates.push(k === count ? track.length : track.lapS(i * track.ds));
    }
    this.gateIndex = 0;
    this.gatesPassed = 0;
    this.clock = START_CLOCK;
  }

  get nextGateS() {
    return this.gates ? this.track.fromLapS(this.gates[this.gateIndex]) : null;
  }

  get lapTime() {
    return this.player.lap > 0 ? this.time - this.player.lapStart : 0;
  }

  get cars() {
    return this.entries.map((e) => e.car);
  }

  #emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const list = this.events;
    this.events = [];
    return list;
  }

  // --- Stepping ---------------------------------------------------------------------------------

  step(dt, keys) {
    for (const entry of this.entries) this.#snapshot(entry);
    if (this.phase === 'countdown') {
      this.#stepCountdown(dt, keys);
      return;
    }
    this.time += dt;
    const { player } = this;
    const cars = this.cars;
    this.resetCooldown = Math.max(0, this.resetCooldown - dt);

    for (const entry of this.entries) {
      const { car } = entry;
      const before = car.progress;
      const env = { grip: this.grip, slipstream: this.#slipstream(car) };
      let input;
      if (entry.isPlayer) {
        input = this.phase === 'racing' ? (keys.pad ? this.gamepad : this.keyboard).update(dt, this.hold > 0 ? {} : keys, car) : this.autopilot.update(dt, cars);
        if (this.hold > 0) { this.hold -= dt; input.brake = 0; }
        else if (this.assist && this.phase === 'racing') input = this.#assistBraking(input, car);
      } else {
        const lead = car.progress - player.car.progress;
        const { wait, chase } = STRENGTH[this.strength];
        const pace = 1 - clamp(lead / 400, -0.045 * chase, 0.06 * wait);
        input = entry.driver.update(dt, cars, { pace });
        if (entry.driver.wantsReset) { car.recover(car.proj.s); entry.ghostTimer = GHOSTED_SECONDS; entry.driver.stuckTime = 0; }
      }
      car.step(dt, input, env);
      // A slow trickle for the player, so an empty tank is never the end of it. Drifting fills it ~7x faster.
      if (entry.isPlayer && this.phase === 'racing' && !car.nitroActive) car.nitro = Math.min(1, car.nitro + NITRO_TRICKLE * dt);
      resolveGuardrail(car, dt);
      entry.ghostTimer = Math.max(0, (entry.ghostTimer ?? 0) - dt);
      car.ghosted = entry.ghostTimer > 0;
      this.#updateTiming(entry, before, dt);
    }
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        if (cars[i].ghosted || cars[j].ghosted) continue;
        if (resolveCars(cars[i], cars[j]) >= 0 && this.#touching(cars[i], cars[j])) {
          for (const c of [cars[i], cars[j]]) { c.updateSurface(); resolveGuardrail(c, dt); }
        }
      }
    }
    this.#updatePlayerRules(dt, keys);
    this.updateStandings();
  }

  #touching(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z) < a.halfLength + b.halfLength;
  }

  #stepCountdown(dt, keys) {
    this.countdown = (this.countdown ?? 0) + dt;
    const { car } = this.player;
    const throttle = keys.pad ? keys.pad.gas : keys.up ? 1 : 0;
    car.rpm += clamp((0.12 + throttle * 0.5) - car.rpm, -1.2 * dt, 1.6 * dt);
    for (const e of this.entries) if (!e.isPlayer) e.car.rpm = 0.3 + 0.12 * Math.sin(this.countdown * 5 + e.place * 2);
    const lit = Math.min(LIGHTS, Math.floor(this.countdown / this.lightInterval));
    if (lit > this.lightsOn) {
      this.lightsOn = lit;
      this.#emit('light', { count: lit });
    }
    if (this.countdown >= this.goTime) {
      this.phase = 'racing';
      this.lightsOn = 0;
      this.#emit('go');
    }
  }

  /**
   * Beginner aid: lifts and brakes for corners from the speed profile. It never adds grip or speed, so
   * assisted laps are ordinary laps. It steps aside during a drift, where the player owns the speed.
   */
  #assistBraking(input, car) {
    const out = Object.assign((this.assisted ??= {}), input);
    if (input.handbrake || car.driftLevel > 0.3) return out;
    const v = Math.max(car.forwardSpeed, 0);
    const room = this.track.valueAt(this.profile.speed, car.proj.s + 2 + v * 0.2) * 0.9 - v;
    if (room < 1) { out.nitro = false; out.throttle = Math.min(out.throttle, clamp(room * 0.7 + 0.25, 0, 1)); }
    if (room < -0.6) { out.throttle = 0; out.brake = Math.max(out.brake, clamp(-room * 0.35, 0, 1)); }
    return out;
  }

  #slipstream(car) {
    let best = 0;
    for (const other of this.entries) {
      if (other.car === car || other.car.ghosted) continue;
      const gap = this.track.deltaS(car.proj.s, other.car.proj.s);
      if (gap > 3 && gap < 20 && Math.abs(other.car.proj.d - car.proj.d) < 1.3) best = Math.max(best, 1 - gap / 20);
    }
    return best;
  }

  /** Sector and lap crossings with sub-step interpolation, so times do not quantise to the step. */
  #updateTiming(entry, before, dt) {
    // After the finish the autopilot drives on; its laps are not the player's.
    if (entry.finished || (entry.isPlayer && this.phase === 'finished')) return;
    const { car } = entry;
    const { length, sectorCount } = this.track;
    const sectorLength = length / sectorCount;
    const boundary = entry.lap === 0 ? 0 : (entry.lap - 1) * length + (entry.sector + 1) * sectorLength;
    if (car.progress < boundary) {
      if (entry.isPlayer && entry.lap > 0 && this.phase === 'racing') {
        this.recorder.capture(this.time - entry.lapStart, car.progress - (entry.lap - 1) * length, car);
      }
      return;
    }
    const travelled = Math.max(1e-6, car.progress - before);
    const crossing = this.time - dt * clamp((car.progress - boundary) / travelled, 0, 1);
    if (entry.lap === 0) {
      entry.lap = 1;
      entry.lapStart = this.mode === 'race' ? 0 : crossing;
      entry.sectorStart = entry.lapStart;
      if (entry.isPlayer) { this.recorder.start(); this.#emit('lapStart', { lap: 1 }); }
      return;
    }
    const sectorTime = crossing - entry.sectorStart;
    const index = entry.sector;
    entry.sectors[index] = sectorTime;
    entry.sectorStart = crossing;
    entry.sector++;
    this.#scoreSector(entry, index, sectorTime);
    if (entry.sector < sectorCount) return;

    const lapTime = crossing - entry.lapStart;
    entry.sector = 0;
    entry.lapStart = crossing;
    entry.lastLap = lapTime;
    entry.bestLap = Number.isNaN(entry.bestLap) ? lapTime : Math.min(entry.bestLap, lapTime);
    entry.lap++;
    this.#scoreLap(entry, lapTime);
    if (entry.lap > this.laps || (entry.isPlayer && this.beats(lapTime))) {
      entry.finished = true;
      entry.finishTime = crossing;
      if (entry.isPlayer) this.#finish('finished');
    } else if (entry.isPlayer) {
      this.sectorColors = [null, null, null];
      entry.sectors = [NaN, NaN, NaN];
      this.#emit('lapStart', { lap: entry.lap, final: entry.lap === this.laps });
    }
  }

  /** True when a lap is faster than the friend's, to the thousandth that both players see. */
  beats(time) {
    return !!this.rival && Math.round(time * 1000) < Math.round(this.rival.ghost.lapTime * 1000);
  }

  #scoreSector(entry, index, time) {
    const { overall, personal } = this;
    const beatsOverall = time < overall.sectors[index];
    const reference = overall.sectors[index];
    if (entry.isPlayer) {
      const beatsPersonal = time < personal.sectors[index];
      const color = beatsOverall ? 'purple' : beatsPersonal ? 'green' : 'yellow';
      this.sectorColors[index] = color;
      this.#emit('sector', { index, time, color, delta: time - (Number.isFinite(personal.sectors[index]) ? personal.sectors[index] : reference) });
      if (beatsPersonal) personal.sectors[index] = time;
      this.records?.submitSector(this.track.id, this.weather, entry.spec.id, index, time);
    }
    if (beatsOverall) overall.sectors[index] = time;
  }

  #scoreLap(entry, time) {
    const beatsOverall = time < this.overall.lap;
    if (!entry.isPlayer) {
      if (beatsOverall) this.overall.lap = time;
      return;
    }
    const beatsPersonal = time < this.personal.lap;
    const color = beatsOverall ? 'purple' : beatsPersonal ? 'green' : 'yellow';
    const board = this.records?.submitLap(this.track.id, this.weather, entry.spec.id, time) ?? 0;
    this.lapLog.push({ lap: this.lapLog.length + 1, time, sectors: [...entry.sectors], color });
    this.#emit('lap', { time, color, board, delta: time - this.personal.lap });
    if (beatsPersonal) this.personal.lap = time;
    if (beatsOverall) this.overall.lap = time;

    const recorded = this.recorder.finish({
      trackId: this.track.id, weather: this.weather, carId: entry.spec.id, color: entry.color, finish: entry.finish,
      lapTime: time, sectors: [...entry.sectors], label: `${entry.spec.name}`,
    });
    this.lastTrace = recorded;
    if (!this.bestTrace || time < this.bestTrace.lapTime) this.bestTrace = recorded;
    if (this.rival) {
      // The friend's ghost stays on the road, and never takes the place of the player's own.
      const own = this.records?.loadGhost(this.track.id, this.weather);
      if (!own || time < own.lapTime) this.records?.saveGhost(recorded);
    } else if (this.mode === 'trial' && (!this.ghost || time < this.ghost.lapTime)) {
      this.previousGhost = this.ghost;
      this.ghost = recorded;
      const saved = this.records?.saveGhost(recorded) ?? false;
      this.#emit('ghost', { saved, time, first: !this.previousGhost });
    }
    this.recorder = new GhostRecorder();
  }

  // --- Player rules -------------------------------------------------------------------------------

  #updatePlayerRules(dt, keys) {
    const { player, track } = this;
    const { car } = player;
    if (car.impact > 0.4) this.#emit('impact', { strength: car.impact, side: car.impactSide });
    for (const e of this.entries) e.car.impact = 0;
    if (this.phase !== 'racing') return;

    if (keys.reset && this.resetCooldown <= 0) this.resetPlayer();

    const facing = Math.abs(wrapAngle(car.yaw - car.proj.heading));
    this.wrongWay = facing > 1.9 && car.speed > 3 ? this.wrongWay + dt : 0;

    if (this.ghost && player.lap > 0) {
      const lapS = car.progress - (player.lap - 1) * track.length;
      this.delta = lapS > 5 ? this.lapTime - this.ghost.timeAt(lapS) : NaN;
    }
    if (this.mode === 'checkpoint') this.#stepCheckpoints(dt);
  }

  resetPlayer() {
    const { player } = this;
    player.car.recover(player.car.proj.s);
    this.keyboard.reset();
    this.gamepad.reset();
    this.resets++;
    player.ghostTimer = GHOSTED_SECONDS;
    this.hold = this.rules.competitive ? RESET_HOLD : 0;
    this.resetCooldown = this.rules.competitive ? RESET_COOLDOWN : 1;
    this.#emit('reset', { hold: this.hold });
  }

  #stepCheckpoints(dt) {
    const { player, track } = this;
    const target = (Math.max(1, player.lap) - 1) * track.length + this.gates[this.gateIndex];
    // The last gate of a lap is the finish line, which advances `lap` first; accept either order.
    const passed = player.car.progress >= target || (this.gateIndex === this.gates.length - 1 && player.lap - 1 > this.gateLap());
    if (passed) {
      this.gatesPassed++;
      this.clock += GATE_BONUS;
      this.gateIndex = (this.gateIndex + 1) % this.gates.length;
      this.#emit('gate', { bonus: GATE_BONUS, passed: this.gatesPassed });
    }
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.#finish('eliminated');
    }
  }

  gateLap() {
    return Math.floor(this.gatesPassed / this.gates.length);
  }

  /** Time trials have no lap limit, so the player ends them. Laps are already saved by then. */
  finishTrial() {
    if (this.mode === 'trial' && this.lapLog.length) this.#finish('finished');
  }

  #finish(outcome) {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.outcome = outcome;
    this.updateStandings();
    this.#emit('finish', { outcome, results: this.results() });
  }

  // --- Standings --------------------------------------------------------------------------------

  updateStandings() {
    const order = [...this.entries].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.car.progress - a.car.progress;
    });
    const me = this.player;
    order.forEach((entry, i) => {
      entry.place = i + 1;
      const distance = entry.car.progress - me.car.progress;
      const chaser = distance > 0 ? me : entry;
      entry.gap = -distance / Math.max(14, chaser.car.speed);
    });
    this.standings = order;
    return order;
  }

  results() {
    const total = this.laps * this.track.length;
    const rows = this.standings.map((e) => {
      // Rivals still on track are classified on their average pace so far.
      const average = Math.max(8, e.car.progress / Math.max(1, this.time));
      const time = e.finished ? e.finishTime : this.time + (total - e.car.progress) / average;
      return { name: e.name, car: e.spec.name, isPlayer: e.isPlayer, time, bestLap: e.bestLap, finished: e.finished };
    });
    return {
      mode: this.mode, outcome: this.outcome, rows, place: this.player.place, laps: this.lapLog,
      bestLap: this.player.bestLap, resets: this.resets, gates: this.gatesPassed ?? 0, clock: this.clock,
    };
  }

  #snapshot(entry) {
    for (const key of SNAPSHOT) entry.prev[key] = entry.car[key];
  }
}
