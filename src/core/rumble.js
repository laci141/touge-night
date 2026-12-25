// Vibration. A controller shakes along with the road; a phone only ticks at things that happen, because its motor
// is coarse and costs battery. iPhones offer nothing of the kind to web pages.

const GAP = 140; // milliseconds between two hits: scraping along a rail reports one per step

/** What the road does to a controller: { strong, weak }, 0 to 1. */
export function roadFeel(car) {
  const pace = Math.min(1, car.speed / 40);
  const shoulder = car.onShoulder ? pace : 0;
  const drift = car.drifting ? 0.1 + 0.25 * Math.min(1, Math.abs(car.slip) / 0.6) : 0;
  return { strong: 0.22 * shoulder, weak: Math.max(0.45 * shoulder, drift, car.nitroActive ? 0.16 : 0) };
}

export class Rumble {
  constructor({ phone = false, vibrate = (ms) => navigator.vibrate?.(ms), clock = () => performance.now() } = {}) {
    Object.assign(this, { phone, vibrate, clock });
    this.on = true;
    this.pad = null; // the controller in use
    this.until = 0;
    this.last = -Infinity;
  }

  /** @param strength of a hit in metres per second, straight into the obstacle */
  hit(strength) {
    const now = this.clock();
    if (strength < 0.8 || now - this.last < GAP) return;
    this.last = now;
    const force = Math.min(1, strength / 9);
    this.#play(60 + 200 * force, 0.3 + 0.7 * force, 0.5 * force, 15 + 90 * force);
  }

  /** A short sign: the start, a nitro burst. */
  tick(ms = 20, force = 0.35) {
    this.#play(ms * 3, force * 0.5, force, ms);
  }

  /** Once per picture. */
  road(car) {
    const now = this.clock();
    if (car.onShoulder && !this.shoulder && car.speed > 8 && !this.pad) this.tick(15);
    if (car.nitroActive && !this.nitro) this.tick(25);
    this.shoulder = car.onShoulder;
    this.nitro = car.nitroActive;
    if (!this.pad || now < this.until) return;
    const { strong, weak } = roadFeel(car);
    if (weak < 0.05) return;
    this.#play(120, strong, weak);
    this.until = now + 100; // a little overlap, so that it does not stutter
  }

  #play(duration, strong, weak, phoneTime = 0) {
    if (!this.on) return;
    if (this.pad) {
      this.until = this.clock() + duration;
      const { vibrationActuator, hapticActuators } = this.pad;
      if (vibrationActuator?.playEffect) vibrationActuator.playEffect('dual-rumble', { startDelay: 0, duration, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
      else hapticActuators?.[0]?.pulse?.(Math.max(strong, weak), duration)?.catch?.(() => {}); // Firefox
    } else if (this.phone && phoneTime) this.vibrate(Math.round(phoneTime));
  }

  stop() {
    this.until = 0;
    if (this.pad) this.pad.vibrationActuator?.reset?.()?.catch?.(() => {});
    else if (this.phone) this.vibrate(0);
  }
}
