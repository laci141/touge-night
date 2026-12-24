// Fully synthesised sound. Engines are short loops of overlapping firing pulses whose playback rate
// follows rpm, crossfaded between on-throttle and coasting. Everything else is shaped noise.

import { clamp, createRng, lerp, smoothstep } from '../core/math.js';

const REFERENCE_RPM = 3600;
const TONES = {
  four: { bank: [1, 0.86, 0.94, 0.8], pitch: 118, decay: 95, rasp: 0.5, gain: 0.8 },
  light: { bank: [1, 0.8, 0.95, 0.76], pitch: 138, decay: 105, rasp: 0.6, gain: 0.76 },
  six: { bank: [1, 0.93, 0.97, 0.9, 1, 0.92], pitch: 165, decay: 130, rasp: 0.35, gain: 0.82 },
  eight: { bank: [1, 0.94, 0.98, 0.92, 1, 0.93, 0.97, 0.9], pitch: 205, decay: 165, rasp: 0.32, gain: 0.8 },
  muscle: { bank: [1, 0.62, 0.95, 0.8, 0.7, 1, 0.66, 0.88], pitch: 92, decay: 70, rasp: 0.55, gain: 0.88 },
  sixteen: { bank: Array.from({ length: 16 }, (_, i) => 1 - (i % 3) * 0.05), pitch: 150, decay: 120, rasp: 0.3, gain: 0.84 },
  electric: { bank: Array(12).fill(1), pitch: 640, decay: 60, rasp: 0.02, gain: 0.42 },
  ten: { bank: [1, 0.9, 0.98, 0.92, 1, 0.88, 0.96, 0.93, 1, 0.9], pitch: 235, decay: 190, rasp: 0.28, gain: 0.78 },
};

export class AudioEngine {
  constructor() {
    this.context = null;
    this.volume = 0.7;
    this.muted = false;
    this.active = false;
  }

  /** Must be called from a user gesture; Chrome keeps audio suspended until then. */
  unlock() {
    if (!this.context) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Context) return;
      try {
        this.context = new Context({ latencyHint: 'interactive' });
        this.#build();
      } catch {
        this.context = null;
        return;
      }
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  #build() {
    const ctx = this.context;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(ctx.destination);
    this.bus = ctx.createGain();       // world sounds, ducked when paused
    this.bus.connect(this.master);
    this.ui = ctx.createGain();
    this.ui.gain.value = 0.5;
    this.ui.connect(this.master);

    // Echo for the rock shed and the tunnel.
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0;
    const reverb = ctx.createConvolver();
    const length = Math.floor(ctx.sampleRate * 1.3);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    const rng = createRng(5);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = (rng() * 2 - 1) * (1 - i / length) ** 3.2;
    }
    reverb.buffer = impulse;
    this.bus.connect(this.reverbSend).connect(reverb).connect(this.master);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;
    this.noise = noise;

    this.loops = new Map();
    this.engine = this.#createEngine(true);
    this.rivals = [this.#createEngine(false), this.#createEngine(false)];
    this.tires = this.#noiseLayer([['bandpass', 1120, 5], ['peaking', 1750, 6, 14]]);
    this.hiss = this.#noiseLayer([['highpass', 2300, 0.7]]);
    this.wind = this.#noiseLayer([['bandpass', 420, 0.5]]);
    this.rumble = this.#noiseLayer([['lowpass', 130, 1.2]]);
    this.rain = this.#noiseLayer([['highpass', 3200, 0.5]]);
    this.boost = this.#noiseLayer([['bandpass', 1500, 0.9]]);
    this.scrape = this.#noiseLayer([['bandpass', 620, 2.2]]);
    this.squeal = [712, 957].map((frequency) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      gain.gain.value = 0;
      osc.connect(gain).connect(this.bus);
      osc.start();
      return { osc, gain, frequency };
    });
  }

  #noiseLayer(filters) {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    let node = source;
    const nodes = filters.map(([type, frequency, q, gain]) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      f.Q.value = q;
      if (gain) f.gain.value = gain;
      node = node.connect(f);
      return f;
    });
    const gain = ctx.createGain();
    gain.gain.value = 0;
    node.connect(gain).connect(this.bus);
    source.start(0, Math.random() * 2);
    return { source, filters: nodes, gain };
  }

  /** Eight engine cycles rendered at the reference rpm, wrapped so the loop is seamless. */
  #engineLoop(tone, load) {
    const key = `${tone}-${load}`;
    if (this.loops.has(key)) return this.loops.get(key);
    const { bank, pitch, decay, rasp } = TONES[tone];
    const rate = this.context.sampleRate;
    const cycles = 8;
    const cycleLength = Math.round((rate * 120) / REFERENCE_RPM);
    const total = cycleLength * cycles;
    const out = new Float32Array(total);
    const rng = createRng(tone.length * 31 + (load ? 1 : 2));
    const tail = Math.floor(rate * 0.05);
    for (let c = 0; c < cycles; c++) {
      bank.forEach((level, k) => {
        const start = Math.round((c + k / bank.length) * cycleLength + (rng() - 0.5) * cycleLength * (load ? 0.004 : 0.012));
        const amp = level * (0.92 + rng() * 0.16) * (load ? 1 : 0.7);
        const f = pitch * (0.97 + rng() * 0.06);
        for (let i = 0; i < tail; i++) {
          const t = i / rate;
          const env = Math.exp(-t * decay) * Math.min(1, i / 14);
          const body = Math.sin(2 * Math.PI * f * t) + 0.55 * Math.sin(2 * Math.PI * f * 2.02 * t + 0.6) + (load ? 0.4 : 0.12) * Math.sin(2 * Math.PI * f * 4.1 * t);
          const grit = (rng() * 2 - 1) * (load ? rasp : rasp * 0.4) * Math.exp(-t * decay * 2.2);
          out[(((start + i) % total) + total) % total] += amp * env * (body + grit);
        }
      });
    }
    let peak = 0;
    let mean = 0;
    for (const v of out) mean += v / total;
    for (let i = 0; i < total; i++) { out[i] -= mean; peak = Math.max(peak, Math.abs(out[i])); }
    const buffer = this.context.createBuffer(1, total, rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < total; i++) channel[i] = Math.tanh((out[i] / peak) * (load ? 2.1 : 1.3)) * 0.8;
    this.loops.set(key, buffer);
    return buffer;
  }

  #createEngine(isPlayer) {
    const ctx = this.context;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    filter.connect(gain).connect(pan).connect(this.bus);
    return { isPlayer, filter, gain, pan, tone: null, load: null, coast: null };
  }

  #tuneEngine(engine, tone) {
    if (engine.tone === tone) return;
    const ctx = this.context;
    for (const layer of [engine.load, engine.coast]) { layer?.source.stop(); layer?.gain.disconnect(); }
    const layer = (load) => {
      const source = ctx.createBufferSource();
      source.buffer = this.#engineLoop(tone, load);
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(engine.filter);
      source.start();
      return { source, gain };
    };
    engine.load = layer(true);
    engine.coast = layer(false);
    engine.tone = tone;
  }

  #driveEngine(engine, car, level, panning) {
    const now = this.context.currentTime;
    this.#tuneEngine(engine, car.spec.engine.tone);
    const { idleRpm, redlineRpm, tone } = car.spec.engine;
    const rpm = Math.max(idleRpm, car.rpm * redlineRpm);
    const throttle = car.shiftTimer > 0 ? 0.15 : car.throttle;
    const rate = rpm / REFERENCE_RPM;
    engine.load.source.playbackRate.setTargetAtTime(rate, now, 0.018);
    engine.coast.source.playbackRate.setTargetAtTime(rate, now, 0.018);
    engine.load.gain.gain.setTargetAtTime(0.18 + 0.82 * throttle, now, 0.04);
    engine.coast.gain.gain.setTargetAtTime(0.75 * (1 - throttle), now, 0.06);
    engine.filter.frequency.setTargetAtTime(520 + (rpm / redlineRpm) ** 1.4 * 5200 * (0.35 + 0.65 * throttle), now, 0.04);
    engine.gain.gain.setTargetAtTime(level * TONES[tone].gain * (0.55 + 0.45 * (rpm / redlineRpm)), now, 0.05);
    engine.pan.pan.setTargetAtTime(panning, now, 0.05);
  }

  setVolume(volume, muted) {
    this.volume = volume;
    this.muted = muted;
    if (this.context) this.master.gain.setTargetAtTime(muted ? 0 : volume, this.context.currentTime, 0.05);
  }

  setActive(active) {
    this.active = active;
    if (!this.context) return;
    this.bus.gain.setTargetAtTime(active ? 1 : 0, this.context.currentTime, active ? 0.08 : 0.12);
    this.setVolume(this.volume, this.muted);
  }

  update(session, rainAmount, wet) {
    if (!this.context || !this.active) return;
    const now = this.context.currentTime;
    const set = (param, value, time = 0.06) => param.setTargetAtTime(value, now, time);
    const { car } = session.player;
    this.#driveEngine(this.engine, car, 0.42, 0);

    const near = session.entries.filter((e) => !e.isPlayer)
      .map((e) => ({ car: e.car, d: Math.hypot(e.car.x - car.x, e.car.z - car.z) })).sort((a, b) => a.d - b.d);
    this.rivals.forEach((engine, i) => {
      const rival = near[i];
      if (!rival || rival.d > 90) { set(engine.gain.gain, 0); return; }
      const dx = rival.car.x - car.x;
      const dz = rival.car.z - car.z;
      const left = (dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)) / Math.max(4, rival.d);
      this.#driveEngine(engine, rival.car, 0.3 / (1 + (rival.d / 9) ** 1.6), clamp(-left * 0.8, -0.8, 0.8));
    });

    const speed = car.speed;
    const slide = clamp((Math.abs(car.slip) - 0.09) * 3.4, 0, 1) * smoothstep(4, 14, speed);
    const lock = car.brake > 0.8 && speed > 15 ? 0.16 : 0;
    const cornering = clamp((Math.abs(car.ay) - 10) / 8, 0, 0.4);
    const screech = Math.max(slide, lock, cornering, car.handbrake && speed > 5 ? 0.55 : 0);
    const dry = 1 - wet * 0.55;
    set(this.tires.gain.gain, screech * 0.34 * dry);
    set(this.tires.filters[0].frequency, 900 + speed * 8 + slide * 260);
    set(this.hiss.gain.gain, screech * 0.06 * wet + clamp(speed / 60, 0, 1) * (0.012 + 0.05 * wet));
    for (const s of this.squeal) {
      set(s.gain.gain, slide * slide * 0.035 * dry);
      set(s.osc.frequency, s.frequency * (0.94 + speed * 0.0035 + Math.sin(now * 17 + s.frequency) * 0.02), 0.03);
    }
    set(this.wind.gain.gain, (speed / 75) ** 2 * 0.3);
    set(this.wind.filters[0].frequency, 320 + speed * 9);
    set(this.rumble.gain.gain, (car.onShoulder ? 0.7 : 0.1) * clamp(speed / 30, 0, 1));
    set(this.rain.gain.gain, rainAmount * 0.045);
    set(this.boost.gain.gain, car.nitroActive ? 0.24 : 0, car.nitroActive ? 0.03 : 0.12);
    set(this.scrape.gain.gain, car.scraping > 0.2 ? clamp(speed / 40, 0.05, 0.3) : 0, 0.03);
    set(this.reverbSend.gain, session.track.covered(car.proj.s) ? 0.42 : 0.03, 0.12);
  }

  #tone(frequency, { type = 'sine', at = 0, length = 0.14, level = 0.4, to = null, bus = this.ui } = {}) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + at;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
    osc.connect(gain).connect(bus);
    osc.start(start);
    osc.stop(start + length + 0.03);
  }

  impact(strength) {
    if (!this.context || !this.active) return;
    const now = this.context.currentTime;
    if (now - (this.lastImpact ?? -1) < 0.09) return;
    this.lastImpact = now;
    const force = clamp(strength / 9, 0.08, 1);
    this.#tone(lerp(120, 82, force), { to: 38, length: 0.16 + force * 0.14, level: 0.65 * force, bus: this.bus });
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700 + force * 900, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.2);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.5 * force, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    source.connect(filter).connect(gain).connect(this.bus);
    source.start(now, Math.random());
    source.stop(now + 0.25);
    this.#tone(415, { length: 0.22, level: 0.07 * force, type: 'triangle', bus: this.bus });
  }

  /** Rolls in after the lightning; further strikes are later, longer and duller. */
  thunder(delay) {
    if (!this.context || !this.active) return;
    const start = this.context.currentTime + delay;
    const near = clamp(1.3 - delay * 0.35, 0.25, 1);
    const length = 2.6 + delay * 0.7;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140 + near * 520, start);
    filter.frequency.exponentialRampToValueAtTime(60, start + length);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.5 * near, start + 0.12);
    for (let t = 0.35; t < length - 0.6; t += 0.32) gain.gain.linearRampToValueAtTime(near * (0.12 + Math.random() * 0.34) * (1 - t / length), start + t);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(this.bus);
    source.start(start, Math.random());
    source.stop(start + length + 0.05);
  }

  cue(name) {
    switch (name) {
      case 'light': this.#tone(440, { type: 'triangle', length: 0.18, level: 0.4 }); break;
      case 'go': this.#tone(880, { type: 'triangle', length: 0.55, level: 0.5 }); break;
      case 'gate': [660, 990].forEach((f, i) => this.#tone(f, { at: i * 0.08, length: 0.2, level: 0.34 })); break;
      case 'purple': [784, 988, 1319].forEach((f, i) => this.#tone(f, { at: i * 0.07, length: 0.28, level: 0.3 })); break;
      case 'green': [784, 988].forEach((f, i) => this.#tone(f, { at: i * 0.07, length: 0.24, level: 0.28 })); break;
      case 'low': this.#tone(620, { type: 'square', length: 0.07, level: 0.12 }); break;
      case 'out': [440, 330, 220].forEach((f, i) => this.#tone(f, { at: i * 0.16, length: 0.3, level: 0.34, type: 'triangle' })); break;
      default: this.#tone(520, { length: 0.05, level: 0.14 });
    }
  }
}
