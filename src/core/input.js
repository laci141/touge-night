// Keyboard state. WASD and the arrow keys are bound in parallel, by physical position (event.code),
// so the layout works on any keyboard language. Nitro avoids Shift because five taps open the
// Windows Sticky Keys dialog, and avoids Ctrl because Ctrl+W closes the tab.

const HELD = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake', KeyE: 'nitro', Enter: 'nitro', NumpadEnter: 'nitro', KeyR: 'reset',
};
const PRESSED = { KeyC: 'camera', KeyP: 'pause', Escape: 'pause', KeyL: 'line', KeyM: 'mute', KeyF: 'fullscreen' };

/** What every help text calls the keys above. */
export const KEYS = [
  ['Steer, gas, brake', 'WASD or arrows'], ['Handbrake drift', 'Space'], ['Nitro', 'E or Enter'], ['Reset car', 'R'],
  ['Camera', 'C'], ['Pause', 'Esc or P'], ['Racing line', 'L'], ['Mute', 'M'], ['Full screen', 'F'],
];
/** The same for the buttons on a touch screen. */
export const TOUCH_KEYS = [
  ['Steer', 'Left and Right'], ['Drive', 'Gas'], ['Brake, reverse', 'Brake'], ['Handbrake drift', 'Drift'], ['Nitro, with gas', 'Nitro'],
  ['Back on the road', 'Reset'], ['Change the view', 'Camera'], ['Pause', 'II, at the top'], ['Fold a panel', '\u2013 or +'],
];
export const keyFor = (what) => KEYS.find(([name]) => name === what)[1];

export class Input {
  constructor(target = window) {
    this.counts = {};
    this.down = new Set();
    this.keys = {};
    this.enabled = false;
    this.handlers = {};
    target.addEventListener('keydown', (e) => this.#onDown(e));
    target.addEventListener('keyup', (e) => this.#onUp(e.code));
    target.addEventListener('blur', () => { this.release(); this.handlers.blur?.(); });
  }

  on(action, handler) {
    this.handlers[action] = handler;
  }

  #onDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.enabled && (HELD[event.code] || event.code === 'Tab')) event.preventDefault();
    // A nitro key still held at the finish must not press the button that just received focus.
    if (event.repeat && event.code === 'Enter') event.preventDefault();
    if (event.repeat || this.down.has(event.code)) return;
    if (PRESSED[event.code]) {
      const typing = event.target instanceof HTMLElement && event.target.matches('textarea, input[type=text]');
      if (typing && event.code !== 'Escape') return;
      this.handlers[PRESSED[event.code]]?.(event);
      return;
    }
    if (!this.enabled || !HELD[event.code]) return;
    this.handlers.keyboard?.();
    this.down.add(event.code);
    this.#change(HELD[event.code], 1);
  }

  #onUp(code) {
    if (!this.down.delete(code)) return;
    this.#change(HELD[code], -1);
  }

  /** Counts keys per action, so releasing D does not cancel a held right arrow. */
  #change(action, by) {
    this.counts[action] = Math.max(0, (this.counts[action] ?? 0) + by);
    this.keys[action] = this.counts[action] > 0;
  }

  /** On-screen buttons for touch devices feed the same actions. */
  virtual(action, active, source = action) {
    const id = `virtual-${source}-${action}`;
    if (active === this.down.has(id)) return;
    if (active) this.down.add(id); else this.down.delete(id);
    this.#change(action, active ? 1 : -1);
  }

  /** Fires a one-shot action such as pause or camera, as its key would. */
  press(action) {
    this.handlers[action]?.();
  }

  release() {
    this.down.clear();
    this.counts = {};
    this.keys = {};
  }
}
