// Composition root: owns the screen state machine and wires input → session → world, audio and HUD.

import * as THREE from 'three';
import { AudioEngine } from './audio/audio.js';
import { describeDevice, inspectDevice, LEVELS, measure, nextLevel, recommend, shortGpu, SMOOTH } from './core/device.js';
import { FixedLoop } from './core/loop.js';
import { Controller, padKeys } from './core/gamepad.js';
import { Input, TOUCH_KEYS } from './core/input.js';
import { Rumble } from './core/rumble.js';
import { load, save } from './core/storage.js';
import { CARS, getCar } from './physics/carSpecs.js';
import { decodeGhost, encodeGhost } from './race/ghost.js';
import { Coach } from './race/coach.js';
import { DailyLog, dailyChallenge } from './race/daily.js';
import { lapFromAddress } from './race/lapLink.js';
import { medalFor, nextMedal, wonMedal } from './race/medals.js';
import { Records } from './race/records.js';
import { Cup } from './race/cup.js';
import { DIFFICULTY, MODES, RaceSession, STRENGTH, WEATHER } from './race/session.js';
import { TIMES } from './render/environment.js';
import { loadAssets } from './render/assets.js';
import { CAMERA_LABELS } from './render/cameraRig.js';
import { PLANTS } from './render/plants.js';
import { cleanTune } from './render/tuning.js';
import { QUALITY, World } from './render/world.js';
import { Track } from './track/track.js';
import { getTrackDef, TRACKS } from './track/trackData.js';
import { Hud } from './ui/hud.js';
import { Menu, RIVAL_COUNTS, TONES } from './ui/menu.js';
import { moveFocus, pickFocus } from './ui/padMenu.js';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const DEFAULTS = {
  mode: 'trial', track: 'kurokami', time: 'night', weather: 'wet', car: 'kaze', finish: 'metallic', colors: {}, difficulty: 'street', strength: 'normal',
  opponents: 5, line: true, ghost: true, volume: 70, quality: 'auto', camera: 'chase', muted: false,
  assist: false, tips: true, fps: false, folded: {}, tone: 'white', seen: 100, tune: {}, saver: false, rumble: true,
};

function loadSettings() {
  const settings = { ...DEFAULTS, ...load('settings', {}) };
  const allowed = { mode: MODES, time: TIMES, weather: WEATHER, difficulty: DIFFICULTY, strength: STRENGTH, quality: { auto: 1, ...QUALITY }, camera: CAMERA_LABELS, tone: TONES };
  for (const [key, map] of Object.entries(allowed)) if (!Object.hasOwn(map, settings[key])) settings[key] = DEFAULTS[key];
  if (!TRACKS.some((t) => t.id === settings.track)) settings.track = DEFAULTS.track;
  if (!CARS.some((c) => c.id === settings.car)) settings.car = DEFAULTS.car;
  if (!RIVAL_COUNTS.includes(settings.opponents)) settings.opponents = DEFAULTS.opponents;
  settings.seen = Math.min(100, Math.max(25, Number(settings.seen) || DEFAULTS.seen));
  settings.colors = { ...settings.colors };
  settings.tune = Object.fromEntries(CARS.filter((c) => settings.tune?.[c.id]).map((c) => [c.id, cleanTune(settings.tune[c.id])]));
  // Stripes used to be a finish; now they are part of the tuning.
  if (settings.finish === 'stripes') {
    settings.finish = 'metallic';
    for (const c of CARS) settings.tune[c.id] = { ...cleanTune(settings.tune[c.id]), stripe: 'twin' };
  }
  settings.folded = { ...settings.folded };
  return settings;
}

class Game {
  constructor() {
    this.settings = loadSettings();
    this.device = inspectDevice();
    this.phone = matchMedia('(pointer: coarse)').matches;
    this.auto = this.#firstAuto();
    $('quality-note').hidden = !this.device.software;
    $('quality-chip').textContent = shortGpu(this.device.gpu);
    this.records = new Records();
    this.dailyLog = new DailyLog();
    this.cup = new Cup();
    this.cupRace = null; // the championship race being driven
    this.rival = null; // the friend's lap from a link, while that challenge lasts
    this.daily = null; // the challenge being driven; the garage settings stay as they are
    this.tracks = new Map();
    this.screen = 'loading';
    this.audio = new AudioEngine();
    this.input = new Input();
    this.pad = new Controller();
    this.rumble = new Rumble({ phone: this.phone });
    this.rumble.on = this.settings.rumble;
    this.session = null;
    this.frameTimes = [];
  }

  /** The level of graphics in use: the chosen one, or what Auto has settled on. */
  get level() { return this.settings.quality === 'auto' ? this.auto.level : this.settings.quality; }

  /** Where Auto begins: what it learned before, else what the device test found, else a guess from the graphics chip. */
  #firstAuto() {
    const known = (state) => QUALITY[state?.level] && QUALITY[state.ceiling] && state;
    const tested = load('device-test', null)?.advice?.quality;
    return known(load('auto', null)) || known({ level: tested, ceiling: tested }) || { level: this.device.quality, ceiling: 'high' };
  }

  #setAuto(state) {
    this.auto = state;
    save('auto', { level: state.level, ceiling: state.ceiling });
  }

  /** Between two races: Auto goes a level down when the last one was too slow, or up when there is room. */
  #learn() {
    const { pace, auto, world } = this;
    this.pace = null;
    if (this.settings.quality !== 'auto' || !pace || pace.time < 8) return;
    const next = nextLevel(auto, { ...pace, scale: world.scales[1] }, { phone: this.phone || this.settings.saver });
    if (next.level === auto.level) return;
    const down = LEVELS.indexOf(next.level) < LEVELS.indexOf(auto.level);
    this.#setAuto({ ...next, why: down ? `: ${QUALITY[auto.level].label} was too slow` : `: ${QUALITY[auto.level].label} left room` });
    this.#applyLevel();
  }

  #applyLevel() {
    document.body.dataset.quality = this.level;
    this.world.scales = [1, 1];
    this.world.setQuality(this.level);
    this.applySize();
    this.frameTimes = [];
    this.settle = 1.5;
  }

  getTrack = (id) => {
    if (!this.tracks.has(id)) this.tracks.set(id, new Track(getTrackDef(id)));
    return this.tracks.get(id);
  };

  async boot() {
    const progress = async (text, percent) => {
      $('load-status').textContent = text;
      $('load-bar').style.width = `${percent}%`;
      await nextFrame();
    };
    const assets = loadAssets(PLANTS); // downloads while the circuits are computed
    await progress('Surveying the circuits', 25);
    for (const def of TRACKS) this.getTrack(def.id);
    await progress('Unloading the cars', 40);
    if (await assets && reloadOnce()) { await progress('A new version is out. Reloading', 60); return; }
    await Promise.race([document.fonts?.load('700 20px "Barlow Condensed"') ?? null, new Promise((r) => { setTimeout(r, 1500); })]).catch(() => {});
    await progress('Planting the forest', 55);
    document.body.dataset.quality = this.level;
    this.world = new World($('view'), this.level);
    this.world.rig.mode = this.settings.camera;
    this.world.environment.storm.onStrike = (delay) => this.audio.thunder(delay);
    this.world.setConditions(this.settings.time, WEATHER[this.settings.weather]);
    this.world.setTrack(this.getTrack(this.settings.track));
    this.hud = new Hud();
    this.menu = new Menu(this.settings, this.getTrack, this.records, this.dailyLog, this.cup, {
      change: (key) => this.onSetting(key),
      start: () => this.startRace(), daily: () => { this.daily = this.menu.today; this.startRace(); }, mute: () => this.input.press('mute'), resume: () => this.resume(), restart: () => this.startRace(), again: () => { if (this.cupRace) this.showCup(); else this.startRace(); }, cup: () => this.startCup(), quit: () => this.showMenu(),
      race: () => { if (!this.rival) { this.settings.mode = 'trial'; this.onSetting('mode'); this.menu.syncRadios(); } this.startRace(); },
      finish: () => { this.session.finishTrial(); this.resume(); },
      exportGhost: () => {
        const ghost = this.records.loadGhost(this.settings.track, this.settings.weather);
        return ghost && encodeGhost(ghost);
      },
      autoNote: () => `Auto picks ${QUALITY[this.auto.level].label} here${this.auto.why ?? ''}.`,
      device: () => describeDevice(this.device),
      testDevice: (progress) => this.testDevice(progress),
      stopTest: () => { this.testing = null; },
      turn: () => this.world.rig.turn(Math.PI / 3),
      face: (part) => this.showSide(part),
      tuning: (open) => { this.tuning = open; document.body.classList.toggle('tn-tuning', open); },
      importGhost: (code) => this.importGhost(code),
    });
    this.#dressButtons();
    this.#bindInput();
    this.#bindTurning();
    this.#watchSize();
    await progress('Warming up the engine', 80);
    this.#showCar();
    await this.world.warmUp();
    this.world.render(1, 0, { showroomShift: { x: 0, y: 0.1 } });
    if (!await this.openLink()) this.showMenu();
    addEventListener('hashchange', () => this.openLink());
    this.loop = new FixedLoop({ step: (dt) => this.step(dt), render: (alpha, dt) => this.render(alpha, dt) });
    this.loop.before = (now) => this.#pollPad(now);
    this.loop.start();
  }

  #bindInput() {
    const { input } = this;
    input.on('pause', (event) => {
      // Esc belongs to full screen first. Some browsers also send the key to the page, before or after leaving.
      const leaving = event?.code === 'Escape' && (document.fullscreenElement || performance.now() - (this.leftFull ?? -Infinity) < 400);
      if (leaving && this.screen === 'paused') { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return; }
      if (!$('ghosts').hidden) $('ghost-close').click();
      else if (!$('device').hidden) $('device-close').click();
      else if (!$('cup').hidden) $('cup-close').click();
      else if (this.screen === 'menu' && !$('tuning').hidden) $('tune-close').click();
      else if (this.screen === 'race') this.pause();
      else if (this.screen === 'paused') this.resume();
    });
    input.on('blur', () => { if (this.screen === 'race') this.pause(); });
    input.on('camera', () => {
      if (this.screen !== 'race') return;
      this.settings.camera = this.world.rig.cycle();
      this.menu.syncRadios();
      this.saveSettings();
      this.hud.camera(this.settings.camera);
    });
    input.on('line', () => {
      if (this.screen !== 'race') return;
      this.settings.line = !this.settings.line;
      this.menu.syncRadios();
      this.saveSettings();
      this.hud.message(this.settings.line ? 'Racing line on' : 'Racing line off', 'Stays so in the garage too', '', 1.5);
    });
    input.on('mute', () => {
      this.settings.muted = !this.settings.muted;
      this.audio.setVolume(this.settings.volume / 100, this.settings.muted);
      this.menu.syncRadios();
      this.saveSettings();
      if (this.screen === 'race') this.hud.message(this.settings.muted ? 'Sound off' : 'Sound on', '', '', 1.5);
    });
    this.#bindTouch();
    this.#bindPad();
    this.#bindFullscreen();
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.screen === 'race') this.pause(); });
    // Safari only accepts the end of a touch as permission to play sound, and pauses it after a call.
    for (const type of ['pointerdown', 'touchend', 'keydown']) addEventListener(type, () => { if (this.audio.context && this.audio.context.state !== 'running') this.audio.unlock(); }, { passive: true });
  }

  /** A key, the mouse or a finger takes over from the controller. */
  #bindPad() {
    const other = () => { if (this.pad.active) { this.pad.active = false; this.#showPad(); } };
    for (const type of ['keydown', 'pointerdown']) addEventListener(type, (e) => { if (e.isTrusted) other(); }, { capture: true });
    $('rumble-row').hidden = !(this.phone && navigator.vibrate);
  }

  /** Help texts, touch buttons and focus rings follow the device in use. */
  #showPad() {
    const { pad } = this;
    const names = pad.active ? pad.names : null;
    this.padShown = names;
    document.body.classList.toggle('tn-pad', pad.active);
    if (pad.active && !this.phone) document.body.classList.remove('touch');
    this.rumble.pad = pad.active ? pad.pad : null;
    this.#showKeys();
    this.hud.resetHint = names && `Press ${names.reset} to reset`;
    if (this.coach) this.coach.pad = names;
    $('pad-note').hidden = !names;
    if (!names) return;
    $('pad-note').textContent = `Controller: ${names.pick} picks, ${names.back} goes back, ${names.cars} change the car.`;
    $('rumble-row').hidden = !(pad.pad.vibrationActuator || pad.pad.hapticActuators?.length) && !(this.phone && navigator.vibrate);
  }

  /** Help for what is in use: controller, touch screen or keyboard. */
  #showKeys() {
    this.menu.showKeys(this.padShown ? padKeys(this.padShown) : document.body.classList.contains('touch') ? TOUCH_KEYS : undefined);
  }

  /** Once per refresh of the screen, before the physics. */
  #pollPad(now) {
    const { pad, input, screen } = this;
    const { pressed, lost, direction } = pad.poll(now);
    if (pad.active) this.rumble.pad = pad.pad; // Chrome hands out a new object every time
    if ((pad.active ? pad.names : null) !== this.padShown) this.#showPad();
    if (lost && screen === 'race') { this.pause(); return; }
    if (!pad.active || screen === 'test') return;
    if (screen === 'race') {
      if (pressed.includes('y')) input.press('camera');
      if (pressed.includes('menu')) this.pause();
      return;
    }
    if (screen === 'menu') {
      if (pad.turn) { this.world.rig.turn(pad.turn * 0.045); this.lively = now + 1500; }
      if ($('ghosts').hidden && $('device').hidden && $('cup').hidden) {
        if (pressed.includes('lb')) $('car-prev').click();
        if (pressed.includes('rb')) $('car-next').click();
        if (pressed.includes('menu')) { this.startRace(); return; }
      }
    }
    if (direction) moveFocus(direction);
    if (pressed.includes('a')) pickFocus();
    else if (pressed.includes('b')) this.#padBack();
    else if (pressed.includes('menu') && screen === 'paused') this.resume();
  }

  #padBack() {
    const way = [['ghosts', 'ghost-close'], ['device', 'device-close'], ['cup', 'cup-close'], ['pause', 'resume'], ['results', 'result-quit'], ['invite', 'invite-quit'], ['tuning', 'tune-close']].find(([id]) => !$(id).hidden && $(id).getClientRects().length);
    if (way) $(way[1]).click();
  }

  /** Buttons appear on phones at once, and on touch laptops after the first tap until a key is used. */
  #bindTouch() {
    const { classList } = document.body;
    const coarse = matchMedia('(pointer: coarse)');
    classList.toggle('touch', coarse.matches);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') classList.add('touch'); }, { capture: true });
    this.input.on('keyboard', () => { if (!coarse.matches) classList.remove('touch'); });
    this.#bindButtons($('touch'));
    this.#bindFolds();
  }

  /**
   * Driving buttons. Each finger is followed on its own, so a thumb can slide from Left to Right, and a
   * finger that lifts anywhere always releases its button. Nitro and Drift also hold the gas: on a phone
   * the same thumb cannot press two buttons.
   */
  #bindButtons(pad) {
    const fingers = new Map();
    const hold = (button, active) => {
      if (!button) return;
      const { key } = button.dataset;
      button.classList.toggle('held', active);
      this.input.virtual(key, active);
      if (key === 'handbrake' || key === 'nitro') this.input.virtual('up', active, key);
    };
    const move = (id, button) => {
      const before = fingers.get(id);
      if (before === button) return;
      // Two fingers on one button count once: let go only when the last one leaves.
      if (button) fingers.set(id, button); else fingers.delete(id);
      const used = [...fingers.values()];
      if (before && !used.includes(before)) hold(before, false);
      if (button) hold(button, true);
    };
    const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#touch [data-key]') ?? null;
    pad.addEventListener('pointerdown', (e) => {
      const button = e.target.closest('[data-key]');
      if (!button) return;
      e.preventDefault();
      // Without this a touch stays tied to the first button on some browsers.
      if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
      move(e.pointerId, button);
    });
    addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) move(e.pointerId, under(e) ?? fingers.get(e.pointerId)); });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => move(e.pointerId, null));
    // Long presses must not open menus, select text or zoom (Safari, Samsung Internet, Firefox).
    for (const type of ['touchstart', 'contextmenu', 'dblclick', 'gesturestart']) {
      $('hud').addEventListener(type, (e) => { if (e.target.closest('[data-key]')) e.preventDefault(); }, { passive: false });
    }
    for (const button of pad.querySelectorAll('[data-press]')) button.addEventListener('click', () => this.input.press(button.dataset.press));
    this.releaseButtons = () => { for (const id of [...fingers.keys()]) move(id, null); };
  }

  /** Minus folds a panel, plus opens it. Phones start with the standings folded, until the player decides. */
  #bindFolds() {
    const { folded } = this.settings;
    const small = () => document.body.classList.contains('touch') && Math.min(innerWidth, innerHeight) < 600;
    const show = () => {
      for (const button of document.querySelectorAll('[data-fold]')) {
        const id = button.dataset.fold;
        const shut = folded[id] ?? (id === 'status' && small());
        $(`hud-${id}`).classList.toggle('folded', shut);
        button.textContent = shut ? '+' : '\u2013';
        button.setAttribute('aria-label', `${shut ? 'Open' : 'Fold'} ${id === 'status' ? 'standings' : 'map and sectors'}`);
      }
    };
    for (const button of document.querySelectorAll('[data-fold]')) {
      button.addEventListener('click', () => {
        folded[button.dataset.fold] = !$(`hud-${button.dataset.fold}`).classList.contains('folded');
        button.blur(); // or Enter and Space, which drive, would fold it again
        show();
        this.saveSettings();
      });
    }
    this.showFolds = show;
    addEventListener('resize', show);
    show();
  }

  #bindFullscreen() {
    const buttons = document.querySelectorAll('[data-fullscreen]');
    const name = () => (document.fullscreenElement ? 'Leave full screen' : 'Full screen');
    const refused = () => {
      const keys = !document.body.classList.contains('touch');
      if (this.screen === 'race') { this.hud.message('Full screen is blocked', keys ? 'Try F11' : '', '', 2.5); return; }
      for (const button of buttons) button.textContent = keys ? 'Blocked. Try F11' : 'Blocked by the browser';
      clearTimeout(this.blocked);
      this.blocked = setTimeout(() => { for (const button of buttons) button.textContent = name(); }, 4000);
    };
    const toggle = async () => {
      try {
        await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      } catch {
        refused();
      }
    };
    for (const button of buttons) {
      button.hidden = !document.fullscreenEnabled;
      button.setAttribute('aria-live', 'polite');
      button.addEventListener('click', toggle);
    }
    this.input.on('fullscreen', () => toggle());
    document.addEventListener('fullscreenchange', () => {
      for (const button of buttons) button.textContent = name();
      if (!document.fullscreenElement) this.leftFull = performance.now();
      // The browser keeps Esc for itself in full screen, so leaving it has to pause as Esc would.
      if (!document.fullscreenElement && this.screen === 'race') this.pause();
    });
  }

  #watchSize() {
    const apply = () => {
      const { clientWidth, clientHeight } = $('view');
      if (clientWidth && clientHeight) this.world.resize(clientWidth, clientHeight);
    };
    // A new size empties the picture, so the next one may not wait.
    this.applySize = () => { apply(); if (this.loop) this.loop.due = true; };
    new ResizeObserver(() => { this.resized = true; if (this.loop) this.loop.due = true; }).observe($('view'));
    apply();
  }

  setScreen(screen) {
    this.screen = screen;
    this.frameTimes = [];
    this.settle = 1.5; // seconds after a change of screen that do not count as slow frames
    document.body.dataset.screen = screen;
    $('loading').hidden = true;
    $('menu').hidden = screen !== 'menu';
    $('hud').hidden = ['menu', 'invite', 'test'].includes(screen);
    document.body.classList.toggle('tn-testing', screen === 'test');
    $('invite').hidden = screen !== 'invite';
    $('pause').hidden = screen !== 'paused';
    $('results').hidden = screen !== 'results';
    if (screen === 'results') $('results').scrollTop = 0;
    this.input.enabled = screen === 'race';
    if (screen !== 'race') { this.releaseButtons?.(); this.input.release(); } else this.showFolds?.();
    this.pad.release();
    if (screen !== 'race') this.rumble.stop();
    this.audio.setActive(screen === 'race');
  }

  saveSettings() {
    save('settings', this.settings);
  }

  /** Dragging sideways turns the car in the garage; a mouse also moves the view up and down. */
  #bindTurning() {
    const view = $('view');
    let from = null;
    view.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'menu') return;
      from = [e.clientX, e.clientY];
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove', (e) => {
      if (!from || this.screen !== 'menu') return;
      this.lively = performance.now() + 1500; // smooth while the car is being turned
      this.world.rig.turn((from[0] - e.clientX) * 0.011, e.pointerType === 'mouse' ? (e.clientY - from[1]) * 0.01 : 0);
      from = [e.clientX, e.clientY];
    });
    for (const type of ['pointerup', 'pointercancel']) view.addEventListener(type, () => { from = null; });
  }

  /** Where the car stands in the picture of the garage, so that no panel covers it. */
  #carPlace() {
    const { width, height, rig } = this.world;
    if (width > 1180) return { x: 0, y: 0.1 + 0.55 * (rig.far - 1 || 0) };
    if (this.tuning && width > height) return { x: 0.22, y: 0 }; // panel on the right
    return { x: 0, y: this.tuning ? 0.23 : 0.26 };
  }

  /** Turns the car so that the part being tuned is in view; null lets it sway again. */
  showSide(part) {
    const { rig } = this.world;
    if (part === 'aero') rig.face(2.55, 1.7);
    else if (part?.startsWith('rim')) rig.face(1.15, 0.9);
    else if (part?.startsWith('stripe')) rig.face(['side', 'slash'].includes(this.settings.tune[this.settings.car]?.stripe) ? 1.5 : 0.6, part && 1.9);
    else rig.face(null);
  }

  /** Pictures a second worth drawing now. Phones get hot: no more than 60 there, half of it in the garage, hardly any while paused. */
  #pace() {
    if (this.screen === 'test') return 0;
    if (this.screen === 'paused') return this.phone ? 10 : 30;
    if (this.settings.saver) return 30;
    if (!this.phone) return 0;
    return this.screen === 'race' || this.screen === 'results' || performance.now() < (this.lively ?? 0) ? 60 : 30;
  }

  /** Colour of the words and outlines of the touch buttons, and how strongly the buttons show. */
  #dressButtons() {
    const { tone, seen } = this.settings;
    document.documentElement.style.setProperty('--tone', TONES[tone][1]);
    document.documentElement.style.setProperty('--seen', seen / 100);
    $('seen-value').textContent = `${seen}%`;
  }

  onSetting(key) {
    const { settings, world } = this;
    this.saveSettings();
    if (key === 'track') world.setTrack(this.getTrack(settings.track));
    if (key === 'time' || key === 'weather') world.setConditions(settings.time, WEATHER[settings.weather]);
    if (key === 'quality') {
      if (settings.quality === 'auto') { save('auto', null); this.auto = this.#firstAuto(); } // chosen again: learns anew
      this.pace = null;
      this.#applyLevel();
      // Changed during a race: its cars are built again for the new level, everything else goes on.
      if (this.session) { world.setSession(this.session); world.warmUp(); }
    }
    if (key === 'tone' || key === 'seen') this.#dressButtons();
    if (key === 'rumble') { this.rumble.on = settings.rumble; this.rumble.tick(60, 0.6); }
    if (key === 'camera') world.rig.mode = settings.camera;
    if (key === 'volume') this.audio.setVolume(settings.volume / 100, settings.muted);
    if (!this.session && ['track', 'car', 'color', 'finish', 'quality', 'tune'].includes(key)) this.#showCar();
  }

  #showCar(place = this.settings) {
    const { settings } = this;
    const track = this.getTrack(place.track);
    const spec = getCar(place.car);
    // Parked by the drive-in on the hero circuit, near the line elsewhere.
    const zone = track.zones.find((z) => z.type === 'drivein' || z.type === 'vending');
    const s = zone ? zone.s0 + track.deltaS(zone.s0, zone.s1) / 2 : track.startS;
    const p = track.toWorld(s, -1.6);
    this.world.setShowcase(spec, settings.colors[spec.id] ?? spec.body.colors[0], settings.finish, {
      x: p.x, y: p.y, z: p.z, yaw: p.heading + 0.12, pitch: Math.atan(p.slope), roll: p.bank, bodyRoll: 0, bodyPitch: 0, wheelSpin: 0.4, steerAngle: 0.3,
    }, cleanTune(settings.tune[spec.id]));
  }

  showMenu() {
    this.#learn();
    this.session = null;
    // The link stays in the address until here, so a reload does not lose the challenge.
    if (location.hash.startsWith('#lap=')) history.replaceState(null, '', location.pathname + location.search);
    if (this.daily || this.rival || this.cupRace) {
      this.cupRace = null;
      this.daily = null;
      this.rival = null;
      this.world.setTrack(this.getTrack(this.settings.track));
      this.world.setConditions(this.settings.time, WEATHER[this.settings.weather]);
    }
    this.setScreen('menu');
    this.menu.refresh();
    this.#showCar();
    scrollTo({ top: 0 });
    $('start').focus({ preventScroll: true });
  }

  /** Shows the friend's challenge in the address. False when there is none. */
  async openLink() {
    const rival = await lapFromAddress((id) => TRACKS.some((t) => t.id === id) && this.getTrack(id));
    if (rival === undefined) return false;
    this.rival = rival;
    this.cupRace = null;
    $('cup').hidden = true;
    this.daily = null;
    this.session = null;
    const place = rival ?? this.settings;
    this.world.setTrack(this.getTrack(place.track));
    this.world.setConditions(place.time, WEATHER[place.weather]);
    this.#showCar(place);
    this.setScreen('invite');
    this.menu.invite(rival);
    $('invite-start').focus({ preventScroll: true });
    return true;
  }

  importGhost(code) {
    const ghost = decodeGhost(code, TRACKS);
    const { settings } = this;
    this.records.saveGhost(ghost, true);
    Object.assign(settings, { track: ghost.trackId, weather: ghost.weather, mode: 'trial', ghost: true });
    this.imported = ghost;
    this.onSetting('track');
    this.onSetting('weather');
    return ghost;
  }

  /**
   * Drives a few seconds of a real race at each level of graphics, from Low upwards, and stops where it gets slow.
   * Returns { runs, advice, when }, or null when it was stopped or the page went to the background.
   */
  async testDevice(progress) {
    const { settings, world } = this;
    const phone = matchMedia('(pointer: coarse)').matches;
    const test = (this.testing = { times: [] });
    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
    const going = () => this.testing === test && !document.hidden;
    const runs = {};
    this.setScreen('test');
    const drive = async (ms) => {
      test.times = [];
      test.last = 0;
      this.busy = 0;
      await wait(ms);
      return going() && test.times.length > 2 ? { ...measure(test.times), code: this.busy } : null;
    };
    for (const level of LEVELS) {
      progress(level, runs);
      await wait(60); // lets the page show it
      if (!going()) break;
      world.scales = [1, 1];
      world.setQuality(level);
      document.body.dataset.quality = level;
      // The same stretch of the same race for every level.
      const session = new RaceSession({ track: this.getTrack(settings.track), mode: 'race', carId: settings.car, weather: settings.weather, opponents: 5, laps: 1, seed: 5 });
      session.keyboard.update = (dt) => session.autopilot.update(dt, session.cars);
      while (session.phase === 'countdown' || session.time < 5) session.step(1 / 120, {});
      session.drainEvents();
      this.session = session;
      world.setSession(session);
      this.applySize();
      await world.warmUp();
      await wait(900); // the first pictures of a level still load things
      const run = await drive(3000);
      if (!run) break;
      runs[level] = run;
      if (run.fps < SMOOTH - 6) break;
    }
    const details = going() && Object.values(runs).at(-1)?.fps < 45 ? await this.#findBrake(drive, progress, runs) : {};
    const done = going();
    this.testing = null;
    let result = null;
    if (done) {
      result = { runs, details, advice: recommend(runs, { phone }), when: new Date().toISOString().slice(0, 10) };
      save('device-test', result);
      this.#setAuto({ level: result.advice.quality, ceiling: result.advice.quality });
    }
    this.#applyLevel();
    this.showMenu();
    return result;
  }

  /** On a slow device: the last level again without this or that, to learn what costs the time. For the text to copy. */
  async #findBrake(drive, progress, runs) {
    const { world } = this;
    const found = {};
    const plain = new THREE.MeshBasicMaterial({ color: '#7d8791' });
    const tries = {
      'a quarter of the pixels': [() => { world.scales = [0.5, 0.5]; this.applySize(); }, () => { world.scales = [1, 1]; this.applySize(); }],
      'no light or pictures on anything': [() => { world.scene.overrideMaterial = plain; }, () => { world.scene.overrideMaterial = null; }],
      'no plants': [() => world.showPlants(false), () => world.showPlants(true)],
    };
    for (const [name, [change, back]] of Object.entries(tries)) {
      progress('brake', runs);
      change();
      await new Promise((resolve) => { setTimeout(resolve, 350); });
      const run = await drive(1300);
      back();
      if (!run) break;
      found[name] = Math.round(run.fps);
    }
    plain.dispose();
    return found;
  }

  /** The next race of the championship; begins a new one when none is running. */
  startCup() {
    const { cup, settings } = this;
    if (cup.done) { cup.clear(); this.menu.showCup(); return; } // choose pace and rivals again
    if (!cup.round) cup.begin(settings);
    this.cupRace = cup.next();
    $('cup').hidden = true;
    this.startRace();
  }

  showCup() {
    this.showMenu();
    this.menu.showCup();
  }

  startRace() {
    this.#learn();
    const { daily, rival, cupRace } = this;
    const fixed = rival ?? daily ?? cupRace; // all bring their own circuit, car and weather
    const settings = cupRace ? { ...this.settings, ...cupRace } : fixed ? { ...this.settings, mode: 'trial', track: fixed.track, car: fixed.car, time: fixed.time, weather: fixed.weather } : this.settings;
    this.audio.unlock();
    const track = this.getTrack(settings.track);
    this.world.setTrack(track);
    if (fixed) this.world.setConditions(settings.time, WEATHER[settings.weather]);
    const spec = getCar(settings.car);
    let ghost = settings.mode === 'trial' ? this.records.loadGhost(settings.track, settings.weather) : null;
    // Storage can be unavailable; an imported ghost still works for this visit.
    if (!ghost && settings.mode === 'trial' && this.imported?.trackId === settings.track && this.imported.weather === settings.weather) ghost = this.imported;
    this.session = new RaceSession({
      track, mode: settings.mode, carId: spec.id, color: settings.colors[spec.id], finish: settings.finish, weather: settings.weather,
      difficulty: settings.difficulty, strength: settings.strength, opponents: settings.opponents, ghost, rival, records: this.records, seed: (Date.now() & 0xffff) + 1,
      assist: settings.assist, order: cupRace?.order,
    });
    this.session.cup = cupRace;
    this.session.daily = daily;
    this.session.player.tune = cleanTune(settings.tune[spec.id]);
    this.session.timeOfDay = settings.time;
    this.#setTarget();
    this.world.setSession(this.session);
    this.hud.start(this.session, this.records);
    this.lastClock = Infinity;
    this.coach = settings.tips ? new Coach(this.session, { touch: document.body.classList.contains('touch') }) : null;
    if (this.coach) this.coach.pad = this.padShown;
    this.hud.guided = !!this.coach;
    this.setScreen('race');
    document.activeElement?.blur?.();
  }

  /** The next medal on this circuit and surface, shown while there is no ghost to compare with. */
  #setTarget() {
    const { track, weather, player } = this.session;
    this.session.target = nextMedal(track, player.spec, weather, wonMedal(this.records, track, weather));
  }

  pause() {
    this.#showKeys();
    this.menu.showPlace(this.session);
    this.setScreen('paused');
    $('finish').hidden = !(this.session.mode === 'trial' && this.session.lapLog.length);
    $('resume').focus();
  }

  resume() {
    this.setScreen('race');
    document.activeElement?.blur?.();
  }

  step(dt) {
    if (!this.session || !['race', 'results', 'test'].includes(this.screen)) return;
    const begun = performance.now();
    this.session.step(dt, this.pad.active ? this.pad.keys : this.input.keys);
    this.stepping = (this.stepping ?? 0) + performance.now() - begun;
  }

  render(alpha, dt) {
    const begun = performance.now();
    this.loop.limit = this.#pace();
    if (this.resized) { this.resized = false; this.applySize(); this.loop.due = false; } // right before drawing: no black picture in between
    const { session, settings, world, screen } = this;
    const running = screen === 'race' || screen === 'results';
    if (session) for (const event of session.drainEvents()) if (screen !== 'test') this.#onEvent(event);
    world.render(running || screen === 'test' ? alpha : 1, dt, {
      showLine: settings.line, showGhost: settings.ghost || !!session?.rival, alpha, paused: screen === 'paused', reducedMotion: reducedMotion.matches,
      showroomShift: this.#carPlace(),
    });
    if (session && running) {
      this.hud.update(dt, { ghostOn: settings.ghost || !!session.rival });
      this.hud.tag(screen === 'race' ? world.rivalTag : null);
      this.#updateCoach(dt);
      if (screen === 'race') this.rumble.road(session.player.car);
      this.audio.update(session, WEATHER[session.weather].rain, WEATHER[session.weather].wet);
      if (session.mode === 'checkpoint' && session.phase === 'racing') {
        const second = Math.ceil(session.clock);
        if (second <= 5 && second < this.lastClock) this.audio.cue('low');
        this.lastClock = second;
      }
    }
    this.busy = (this.busy ?? 0) * 0.95 + (performance.now() - begun + (this.stepping ?? 0)) * 0.05; // milliseconds of code per picture
    this.stepping = 0;
    if (screen === 'test') {
      // The clock itself: `dt` is cut off at a tenth of a second.
      if (this.testing?.last) this.testing.times.push(begun - this.testing.last);
      if (this.testing) this.testing.last = begun;
      return;
    }
    if (settings.fps && session) this.hud.countFrame(dt, world.renderScale, this.busy);
    $('hud-fps').hidden = !settings.fps;
    this.#adaptResolution(dt);
  }

  /** Tips switch themselves off after one full lap; the garage can turn them back on. */
  #updateCoach(dt) {
    if (!this.coach) return;
    this.coach.touch = document.body.classList.contains('touch');
    this.hud.tip(this.coach.update(dt));
    if (!this.coach.done) return;
    this.coach = null;
    this.settings.tips = false;
    this.menu.syncRadios();
    this.saveSettings();
  }

  #onEvent(event) {
    const { audio, hud, world } = this;
    if (event.type === 'lap') {
      const { session } = this;
      event.medal = medalFor(session.track, session.player.spec, session.weather, event.time);
      if (session.daily) this.dailyLog.submit(session.daily.date, event.time);
      this.#setTarget();
    }
    hud.handle(event);
    switch (event.type) {
      case 'light': audio.cue('light'); break;
      case 'go': audio.cue('go'); this.rumble.tick(40, 0.6); break;
      case 'gate': audio.cue('gate'); break;
      case 'sector': if (event.color !== 'yellow') audio.cue(event.color); break;
      case 'impact': {
        audio.impact(event.strength);
        if (this.screen === 'race') this.rumble.hit(event.strength);
        this.coach?.hit(event.strength);
        world.rig.kick(event.strength);
        world.effects.impact(this.session.player.car, event.strength, event.side || 1);
        break;
      }
      case 'finish':
        audio.cue(event.outcome === 'eliminated' ? 'out' : 'purple');
        if (this.session.cup) this.cup.submit(event.results.rows.map((row) => row.name));
        this.setScreen('results');
        this.audio.setActive(true);
        this.menu.results(this.session, event.results);
        // Enter is also nitro: focus late, so a tap at the finish line does not restart the race.
        setTimeout(() => { if (this.screen === 'results' && document.activeElement === document.body) $('again').focus({ preventScroll: true }); }, 1200);
        break;
      default:
    }
  }

  /** Lowers the internal resolution when the GPU cannot hold ~55 fps. Never raises it mid-race. */
  #adaptResolution(dt) {
    if (document.hidden || dt <= 0) return;
    if (this.settle > 0) { this.settle -= dt; return; }
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const sorted = this.frameTimes.sort((a, b) => a - b);
    const median = sorted[45];
    this.frameTimes = [];
    const wanted = Math.min(60, this.loop.limit || 60);
    if (this.screen === 'race') this.pace = { fps: 1 / median, wanted, time: (this.pace?.time ?? 0) + sorted.reduce((sum, t) => sum + t, 0) };
    if (median > 1.15 / wanted && this.world.renderScale > 0.55) {
      this.world.renderScale = Math.max(0.55, this.world.renderScale * (median > 1.7 / wanted ? 0.78 : 0.88));
      this.resized = true;
    }
  }
}

/** Fetches the page again when its pictures have been replaced by a newer release; at most once in two minutes. */
function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem('touge-night:reloaded'));
    if (!navigator.onLine || Date.now() - last < 120_000) return false;
    sessionStorage.setItem('touge-night:reloaded', String(Date.now()));
  } catch {
    return false; // without storage it could reload forever
  }
  setTimeout(() => location.reload(), 400);
  return true;
}

const game = new Game();
globalThis.tougeNight = game; // handy in the console and used by the browser smoke test
game.boot().catch((error) => {
  console.error(error);
  $('load-status').textContent = 'WebGL 2 could not start. Turn on hardware acceleration in the settings of your browser, then reload.';
});
