// Lightning over the rain. Decides when and where it strikes; the sky shader draws it, the lights follow,
// and the thunder arrives later the further away it was. Never more than two pulses within a second.

export class Storm {
  constructor() {
    this.wait = 5;
    this.age = 99;
    this.flash = 0;
    this.bolt = 0;
    this.azimuth = 0;
    this.seed = 0;
    this.onStrike = null;
  }

  /** @param heading strikes mostly fall where the driver is looking */
  update(dt, active, heading, gentle) {
    this.age += dt;
    this.flash = this.bolt = 0;
    if (!active) { this.wait = 4; this.age = 99; return; }
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 9 + Math.random() * 14;
      this.age = 0;
      this.azimuth = heading + (Math.random() - 0.5) * 2.4;
      this.seed = Math.random() * 90;
      this.onStrike?.(0.8 + Math.random() * 2.4);
    }
    if (this.age > 1.4) return;
    const pulse = (at, power, fade) => (this.age < at ? 0 : power * Math.exp(-(this.age - at) * fade));
    // With reduced motion the clouds only glow up softly.
    this.flash = gentle ? 0.25 * Math.sin(Math.min(1, this.age / 1.4) * Math.PI) : Math.max(pulse(0, 1, 9), pulse(0.55, 0.6, 5));
    this.bolt = gentle ? 0 : pulse(0, 1, 7);
  }
}
