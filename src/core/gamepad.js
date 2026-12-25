// Controllers with the standard layout (Xbox, PlayStation and most others, by cable or Bluetooth). Browsers send
// no events for buttons, so the state is read once per screen refresh and turned into held keys, presses and directions.

const BUTTONS = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'view', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const DEAD = 0.12;            // sticks never rest exactly in the middle
const FIRST_REPEAT = 420;     // milliseconds a direction is held in a menu before it repeats
const NEXT_REPEAT = 130;

/** Names printed on the buttons, by maker. */
export const PAD_NAMES = {
  xbox: { drift: 'A', nitro: 'B or RB', reset: 'View', camera: 'Y', pause: 'Menu', gas: 'RT', brake: 'LT', pick: 'A', back: 'B', cars: 'LB and RB' },
  playstation: { drift: 'Cross', nitro: 'Circle or R1', reset: 'Share', camera: 'Triangle', pause: 'Options', gas: 'R2', brake: 'L2', pick: 'Cross', back: 'Circle', cars: 'L1 and R1' },
};
export const padFamily = (id = '') => (/054c|dualsense|dualshock|playstation|^wireless controller/i.test(id) ? 'playstation' : 'xbox');

/** The table of keys for a controller, in the order of KEYS in input.js. */
export const padKeys = (names) => [
  ['Steer', 'Left stick'], ['Gas and brake', `${names.gas} and ${names.brake}`], ['Handbrake drift', names.drift], ['Nitro', names.nitro],
  ['Reset car', names.reset], ['Camera', names.camera], ['Pause', names.pause],
];

/** Takes the rest position out and makes the middle of the stick finer than its end. -1 to 1. */
export function stick(value) {
  const size = Math.min(1, Math.max(0, (Math.abs(value) - DEAD) / (0.96 - DEAD)));
  return Math.sign(value) * size ** 1.4;
}

export class Controller {
  constructor(read = () => navigator.getGamepads?.() ?? []) {
    this.read = read;
    this.pad = null;
    this.active = false;   // the last thing the player touched
    this.down = new Set();
    this.stale = new Set(); // held since before the screen changed: they count again after they were let go
    this.keys = {};
    this.turn = 0;
  }

  get names() { return PAD_NAMES[padFamily(this.pad?.id)]; }

  /** Returns { pressed: [names], lost, direction } for this refresh. */
  poll(now) {
    // Some browsers refuse the whole list, for example inside a frame.
    let pads = [];
    try { pads = [...this.read()].filter((p) => p?.connected && p.mapping === 'standard'); } catch { /* none then */ }
    const busy = pads.find((p) => p.buttons.some((b) => b.value > 0.5) || Math.hypot(p.axes[0], p.axes[1]) > 0.4);
    const pad = busy ?? pads.find((p) => p.index === this.pad?.index) ?? pads[0] ?? null;
    const lost = !!this.pad && !pad;
    this.pad = pad;
    if (!pad) {
      if (lost) { this.active = false; this.down.clear(); this.stale.clear(); this.keys = {}; this.heading = ''; }
      return { pressed: [], lost, direction: '' };
    }
    if (busy) this.active = true;
    const down = new Set();
    for (const [i, name] of Object.entries(BUTTONS)) if ((pad.buttons[i]?.value ?? 0) > 0.5) down.add(name);
    const pressed = [...down].filter((name) => !this.down.has(name));
    this.down = down;
    for (const name of this.stale) if (!down.has(name)) this.stale.delete(name);
    const held = (name) => down.has(name) && !this.stale.has(name);
    this.keys = {
      left: held('left'), right: held('right'), handbrake: held('a'), nitro: held('b') || held('rb'), reset: held('view'),
      pad: { steer: -stick(pad.axes[0] ?? 0), gas: this.stale.has('rt') ? 0 : pad.buttons[7]?.value ?? 0, brake: this.stale.has('lt') ? 0 : pad.buttons[6]?.value ?? 0 },
    };
    this.turn = stick(pad.axes[2] ?? 0);
    return { pressed, lost, direction: this.#direction(pad, down, now) };
  }

  /** Up, down, left or right for menus: at once, then again and again while it is held. */
  #direction(pad, down, now) {
    const [x = 0, y = 0] = pad.axes;
    const pushed = Math.max(Math.abs(x), Math.abs(y)) > 0.6;
    const heading = ['up', 'down', 'left', 'right'].find((d) => down.has(d)) ?? (pushed ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up')) : '');
    if (heading !== this.heading) {
      this.heading = heading;
      this.again = now + FIRST_REPEAT;
      return heading;
    }
    if (!heading || now < this.again) return '';
    this.again = now + NEXT_REPEAT;
    return heading;
  }

  /** For a change of screen: what is held now belongs to the old one. */
  release() {
    this.stale = new Set(this.down);
    this.keys = {};
  }
}
