// Guided first lap. Watches the session and returns at most one short tip at a time. Pure logic:
// the HUD only prints the text, and nothing here changes the race.

import { keyFor } from '../core/input.js';
import { wrapAngle } from '../core/math.js';

const MIN_SHOW = 1.6;   // seconds a tip stays up, so it can be read
const STEP = 0.1;       // tips are re-evaluated ten times a second

const WORDS = {
  keyboard: {
    gas: 'Hold W or the up arrow to drive', brake: 'Brake now: S or the down arrow', steer: 'Steer with A and D. Short taps are enough',
    drift: 'Hairpin ahead. Turn in, tap Space, stay on the gas', nitro: `Clear road. Hold ${keyFor('Nitro')} for nitro`, reset: `Stuck? Press ${keyFor('Reset car')} to get back on the road`,
  },
  touch: {
    gas: 'Hold Gas to drive', brake: 'Brake now', steer: 'Steer with Left and Right. Short taps are enough',
    drift: 'Hairpin ahead. Turn in, tap Drift, stay on the gas', nitro: 'Clear road. Hold Nitro: it gives gas too, you steer', reset: 'Stuck? Tap Reset to get back on the road',
  },
};

/** The same for a controller, with the names on its buttons. */
const padWords = (names) => ({
  gas: `Hold ${names.gas} to drive`, brake: `Brake now: ${names.brake}`, steer: 'Steer with the left stick. A little is often enough',
  drift: `Hairpin ahead. Turn in, tap ${names.drift}, stay on the gas`, nitro: `Clear road. Hold ${names.nitro} for nitro`, reset: `Stuck? Press ${names.reset} to get back on the road`,
});

export class Coach {
  constructor(session, { touch = false } = {}) {
    this.session = session;
    this.touch = touch;
    this.pad = null; // names of the buttons while a controller is in use
    this.text = '';
    this.shown = 0;
    this.clock = 0;
    this.still = 0;
    this.moved = false; // since the start or the last reset: who has not driven yet is not stuck
    this.resets = session.resets;
    this.hits = 0;
    this.count = {};
    this.done = false;
    this.hairpins = session.track.corners().filter((c) => c.hairpin);
  }

  /** Feed guardrail hits here; three hard ones earn a suggestion. */
  hit(strength) {
    if (strength > 3) this.hits++;
  }

  update(dt) {
    const { session } = this;
    if (this.done || session.phase === 'finished') return (this.text = '');
    this.shown += dt;
    if (session.resets !== this.resets) {
      this.resets = session.resets;
      this.moved = false;
      this.still = 0;
      if (this.id === 'reset') { this.id = ''; this.text = ''; }
    }
    this.clock -= dt;
    if (this.clock > 0) return this.text;
    this.clock = STEP;
    const next = this.#pick();
    if (next.id !== this.id && (this.shown > MIN_SHOW || !this.text || next.urgent)) {
      this.id = next.id;
      this.text = next.text;
      this.shown = 0;
      if (next.id) this.count[next.id] = (this.count[next.id] ?? 0) + 1;
    }
    return this.text;
  }

  #pick() {
    const { session } = this;
    const words = this.pad ? padWords(this.pad) : this.touch ? WORDS.touch : WORDS.keyboard;
    const { car, lap } = session.player;
    const { track, profile } = session;
    const none = { id: '', text: '' };
    const tip = (id, limit, text = words[id], urgent = false) => ((this.count[id] ?? 0) < limit || this.id === id ? { id, text, urgent } : null);

    if (session.phase === 'countdown') return { id: 'lights', text: 'Wait for the lights to go out' };
    if (lap > 1) { this.done = true; return none; }
    const { speed } = car;
    const v = Math.max(speed, 4);
    const s = car.proj.s;

    if (speed > 4) this.moved = true;
    const lost = speed < 1.5 || Math.abs(wrapAngle(car.yaw - car.proj.heading)) > 1.9;
    this.still = lost ? this.still + STEP : 0;
    if (this.moved && this.still > 2.5) return tip('reset', 3) ?? none;
    if (speed < 6) return tip('gas', 2) ?? none;
    if (this.hits >= 3 && !session.assist) {
      const help = tip('assist', 1, 'Hitting the rail? Turn on Brake assist in the garage');
      if (help) return help;
    }

    // Compare with what the speed profile allows about one reaction time ahead.
    const allowed = track.valueAt(profile.speed, s + v * 0.7);
    if (speed > allowed * 1.02 && car.brake < 0.2 && !session.assist) {
      const brake = tip('brake', 6, words.brake, true);
      if (brake) return brake;
    }
    const hairpin = this.hairpins.find((c) => { const gap = track.deltaS(s, c.s0); return gap > -4 && gap < 26; });
    if (hairpin && speed > 9 && !car.drifting) {
      const drift = tip('drift', 3);
      if (drift) return drift;
    }
    if (!this.hasBoosted && car.nitroActive) this.hasBoosted = true;
    const clear = track.valueAt(profile.speed, s + v * 1.2) > speed + 6 && track.valueAt(profile.speed, s + v * 2.2) > speed + 6;
    if (clear && car.nitro > 0.3 && !this.hasBoosted && lap > 0) {
      const nitro = tip('nitro', 3);
      if (nitro) return nitro;
    }
    if (Math.abs(track.valueAt(track.curvature, s + v)) > 0.008) {
      const steer = tip('steer', 1);
      if (steer) return steer;
    }
    if (lap === 0 && session.mode === 'trial') return { id: 'line', text: 'Drive to the start line. The clock starts there' };
    return none;
  }
}
