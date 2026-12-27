// Garage, pause, results and ghost screens. Pure DOM: reports choices through callbacks and never
// touches the simulation. All dynamic text goes through textContent.

import { KEYS } from '../core/input.js';
import { formatDelta, formatTime } from '../core/math.js';
import { load, save } from '../core/storage.js';
import { CARS, displayStats, FINISHES, getCar } from '../physics/carSpecs.js';
import { bestKey, POINTS, ROUNDS } from '../race/cup.js';
import { dailyChallenge } from '../race/daily.js';
import { cleanName, lapLink, packLap, sendLink } from '../race/lapLink.js';
import { MEDALS, medalFor, medalTargets, nextMedal, wonMedal } from '../race/medals.js';
import { DIFFICULTY, MODES, STRENGTH, WEATHER } from '../race/session.js';
import { CAMERA_LABELS } from '../render/cameraRig.js';
import { TIMES } from '../render/environment.js';
import { AERO, cleanTune, RIM_COLORS, RIM_DESIGNS, STOCK, STRIPE_COLORS, STRIPES } from '../render/tuning.js';
import { QUALITY } from '../render/world.js';
import { TRACKS } from '../track/trackData.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const MODE_NOTES = {
  trial: 'Beat your own ghost, lap after lap',
  race: 'Start last, finish first',
  checkpoint: 'Ten more seconds at every gate',
};
export const RIVAL_COUNTS = [3, 5, 7, 9];
/** Colours for the words and outlines of the touch buttons. */
export const TONES = { white: ['White', '244, 240, 231'], ice: ['Ice blue', '127, 220, 255'], green: ['Green', '67, 224, 139'], yellow: ['Yellow', '255, 214, 74'], orange: ['Orange', '255, 150, 60'], red: ['Red', '255, 92, 72'], pink: ['Pink', '255, 140, 205'] };
const TOGGLES = [['opt-line', 'line'], ['opt-ghost', 'ghost'], ['opt-assist', 'assist'], ['opt-tips', 'tips'], ['opt-fps', 'fps'], ['opt-saver', 'saver'], ['opt-rumble', 'rumble']];

const HOURS = { night: 'at night', sunrise: 'at sunrise', sunset: 'at sunset', day: 'by day' };
const ROADS = { dry: 'dry', wet: 'wet', rain: 'in the rain' };
const disc = (medal) => el('i', { className: `tn-medal ${medal?.id ?? ''}`.trim(), ariaHidden: 'true' });
const goalTime = (seconds) => formatTime(seconds).slice(0, -2); // targets are whole tenths
/** What a lap won, and what the next medal takes. */
function verdict(track, spec, weather, lap) {
  const medal = Number.isFinite(lap) ? medalFor(track, spec, weather, lap) : null;
  const next = nextMedal(track, spec, weather, medal);
  return { medal, next, text: `${medal ? `${medal.label} medal.` : 'No medal yet.'}${next ? ` ${next.label} takes ${goalTime(next.time)}.` : ''}` };
}

const levelName = (difficulty, strength) => `${DIFFICULTY[difficulty].label}${strength === 'normal' ? '' : `, ${STRENGTH[strength].label}`}`;
const ordinal = (place) => ['', '1st', '2nd', '3rd'][place] ?? `${place}th`;

function radios(fieldset, name, options, current, onChange) {
  fieldset.querySelectorAll('label').forEach((n) => n.remove());
  for (const { value, content, style, label } of options) {
    const input = el('input', { type: 'radio', name, value: String(value), id: `${name}-${value}`.replace('#', ''), checked: value === current });
    if (label) input.setAttribute('aria-label', label);
    const span = el('span', {}, ...content);
    if (style) span.style.setProperty(...style);
    input.addEventListener('change', () => onChange(value));
    fieldset.append(el('label', {}, input, span));
  }
}

function outline(track) {
  const minX = Math.min(...track.x);
  const minZ = Math.min(...track.z);
  const w = Math.max(...track.x) - minX;
  const h = Math.max(...track.z) - minZ;
  const k = 50 / Math.max(w, h);
  let d = '';
  for (let i = 0; i < track.n; i += 6) d += `${d ? 'L' : 'M'}${((track.x[i] - minX - w / 2) * k + 27).toFixed(1)} ${((track.z[i] - minZ - h / 2) * k + 27).toFixed(1)}`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 54 54');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `${d}Z`);
  svg.append(path);
  return svg;
}

export class Menu {
  /** @param on { change(key), start, resume, restart, quit, exportGhost, importGhost } */
  constructor(settings, getTrack, records, dailyLog, cup, on) {
    Object.assign(this, { settings, getTrack, records, dailyLog, cup, on });
    const set = (key) => (value) => { settings[key] = value; on.change(key); this.refresh(); };
    const simple = (map) => Object.entries(map).map(([value, o]) => ({ value, content: [o.label] }));

    radios($('opt-mode'), 'mode', Object.entries(MODES).map(([value, m]) => ({ value, content: [m.label, el('small', { textContent: MODE_NOTES[value] })] })), settings.mode, set('mode'));
    radios($('opt-difficulty'), 'difficulty', simple(DIFFICULTY), settings.difficulty, set('difficulty'));
    radios($('opt-opponents'), 'opponents', RIVAL_COUNTS.map((value) => ({ value, content: [String(value)] })), settings.opponents, set('opponents'));
    radios($('opt-strength'), 'strength', simple(STRENGTH), settings.strength, set('strength'));
    radios($('opt-track'), 'track', TRACKS.map((def) => {
      const track = getTrack(def.id);
      const text = el('div', {}, def.name, el('small', {}, `${(track.length / 1000).toFixed(1)} km`, el('i', { textContent: `. ${def.tagline}` })), el('span', { className: 'tn-won', id: `won-${def.id}` }));
      return { value: def.id, content: [outline(track), text] };
    }), settings.track, set('track'));
    radios($('opt-time'), 'time', simple(TIMES), settings.time, set('time'));
    radios($('opt-weather'), 'weather', simple(WEATHER), settings.weather, set('weather'));
    radios($('opt-camera'), 'camera', simple(Object.fromEntries(Object.entries(CAMERA_LABELS).map(([k, label]) => [k, { label }]))), settings.camera, set('camera'));
    // Graphics and volume are here and on the pause page; both always show the same.
    const levels = simple({ auto: { label: 'Auto' }, ...QUALITY });
    for (const [id, name] of [['opt-quality', 'quality'], ['pause-quality', 'pausequality']]) radios($(id), name, levels, settings.quality, (value) => { set('quality')(value); this.syncRadios(); });
    radios($('opt-finish'), 'finish', FINISHES.filter((value) => value !== 'stripes').map((value) => ({ value, content: [{ metallic: 'Metallic', matte: 'Matte' }[value]] })), settings.finish, set('finish'));

    for (const [id, key] of TOGGLES) {
      $(id).checked = settings[key];
      $(id).addEventListener('change', (e) => set(key)(e.target.checked));
    }
    for (const id of ['opt-volume', 'pause-volume']) {
      $(id).value = settings.volume;
      $(id).addEventListener('input', (e) => {
        settings.volume = Number(e.target.value);
        settings.muted = false; // who moves it wants to hear something
        on.change('volume');
        this.syncRadios();
      });
    }
    this.#wireMore();
    this.#wireStartBar();
    radios($('opt-tone'), 'tone', Object.entries(TONES).map(([value, [label, rgb]]) => ({ value, content: [], style: ['--c', `rgb(${rgb})`], label })), settings.tone, set('tone'));
    $('opt-seen').value = settings.seen;
    $('opt-seen').addEventListener('input', (e) => { settings.seen = Number(e.target.value); on.change('seen'); });
    const step = (by) => () => {
      const i = CARS.findIndex((c) => c.id === settings.car);
      settings.car = CARS[(i + by + CARS.length) % CARS.length].id;
      on.change('car');
      this.refresh();
    };
    $('car-turn').addEventListener('click', () => on.turn());
    const open = (yes) => () => { $('panel-car').classList.toggle('tuned', yes); $('tuning').hidden = !yes; on.tuning(yes); $('tuning').dataset.part = 'rim'; on.face(yes ? 'rim' : null); if (yes) scrollTo({ top: 0 }); $(yes ? 'tune-close' : 'tune-open').focus({ preventScroll: true }); };
    // Narrow screens show one part at a time, so that the car stays in view.
    for (const tab of document.querySelectorAll('.tn-tabs button')) tab.addEventListener('click', () => { $('tuning').dataset.part = tab.dataset.part; on.face(tab.dataset.part); });
    $('tune-open').addEventListener('click', open(true));
    $('tune-close').addEventListener('click', open(false));
    $('tune-reset').addEventListener('click', () => { settings.tune[settings.car] = { ...STOCK }; on.change('tune'); this.refresh(); });
    $('car-prev').addEventListener('click', step(-1));
    $('car-next').addEventListener('click', step(1));
    for (const [id, action] of [['start', 'start'], ['start-now', 'start'], ['pause-mute', 'mute'], ['daily', 'daily'], ['resume', 'resume'], ['restart', 'restart'], ['quit', 'quit'], ['finish', 'finish'], ['again', 'again'], ['cup-start', 'cup'], ['result-quit', 'quit'], ['invite-start', 'race'], ['invite-quit', 'quit']]) {
      $(id).addEventListener('click', () => on[action]());
    }
    this.#wireGhosts();
    this.#wireSend();
    this.#wireDevice();
    this.#wireCup(set);
    this.showKeys();
    this.syncRadios();
    this.refresh();
  }

  /** The help for the keyboard, or for the controller in use. @param keys as KEYS */
  showKeys(keys = KEYS) {
    $('key-list').replaceChildren(...keys.flatMap(([what, key]) => [el('dt', { textContent: what }), el('dd', {}, el('kbd', { textContent: key }))]));
    $('hud-keys').replaceChildren(...keys.map(([what, key]) => el('span', {}, el('kbd', { textContent: key }), ` ${what}`)));
  }

  refresh() {
    const { settings } = this;
    const spec = getCar(settings.car);
    const stats = displayStats(spec);
    $('car-name').textContent = spec.name;
    $('car-type').textContent = `${spec.archetype}, ${CARS.indexOf(spec) + 1} of ${CARS.length}`;
    $('car-blurb').textContent = spec.blurb;
    const values = { 'Top speed': `${stats.topSpeedKmh} km/h`, Acceleration: `${stats.zeroToHundred.toFixed(1)} s`, Grip: `${spec.muFront.toFixed(2)} g`, Rotation: `${Math.round(spec.drift.angle * 57.3)}°`, Downforce: `+${stats.downforce}%` };
    $('car-stats').title = 'Downforce: extra weight on the tyres at 200 km/h';
    this.#tuning(spec);
    $('car-stats').replaceChildren(...Object.entries(stats.bars).map(([name, v]) => {
      const bar = el('i');
      bar.style.setProperty('--v', `${Math.round(Math.min(100, Math.max(6, v)))}%`);
      return el('div', {}, name, bar, el('b', { textContent: values[name] }));
    }));
    const colors = spec.body.colors;
    if (!colors.includes(settings.colors[spec.id])) settings.colors[spec.id] = colors[0];
    radios($('opt-color'), 'color', colors.map((value, i) => ({ value, content: [], style: ['--c', value], label: `Colour ${i + 1}` })), settings.colors[spec.id], (value) => {
      settings.colors[spec.id] = value;
      this.on.change('color');
    });
    $('auto-note').hidden = settings.quality !== 'auto';
    $('auto-note').textContent = this.on.autoNote();
    $('mode-extra').hidden = settings.mode === 'trial';
    $('opt-opponents').hidden = $('opt-strength').hidden = settings.mode !== 'race';

    const mine = this.records.personal(settings.track, settings.weather, settings.car).lap;
    const best = this.records.board(settings.track, settings.weather)[0];
    const ghost = this.records.loadGhost(settings.track, settings.weather);
    const facts = [
      [`Best in ${spec.name}`, Number.isFinite(mine) ? formatTime(mine) : 'No lap yet'],
      ['Best in any car', best ? `${formatTime(best.time)}` : 'No lap yet'],
      [ghost?.imported ? 'Imported ghost' : 'Your ghost', ghost ? formatTime(ghost.lapTime) : 'None yet'],
    ];
    $('best').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
    this.#medals(spec);
    this.#daily();
    this.#cupCard();
  }

  /** Rims, stripes and aero parts of the chosen car. Every choice turns the car to the side it changes. */
  #tuning(spec) {
    const { settings, on } = this;
    const tune = (settings.tune[spec.id] = cleanTune(settings.tune[spec.id]));
    const hide = () => { $('opt-rimcolor').hidden = tune.rim === 'stock'; $('opt-stripecolor').hidden = tune.stripe === 'none'; };
    const set = (key) => (value) => { tune[key] = value; hide(); on.change('tune'); on.face(key); };
    const names = (map) => Object.entries(map).map(([value, label]) => ({ value, content: [label] }));
    const chips = (map) => Object.entries(map).map(([value, [label, color]]) => ({ value, content: [], style: ['--c', color ?? 'linear-gradient(135deg, #e8e6df 50%, #101114 50%)'], label }));
    radios($('opt-rim'), 'rim', names(RIM_DESIGNS), tune.rim, set('rim'));
    radios($('opt-rimcolor'), 'rimcolor', chips(RIM_COLORS), tune.rimColor, set('rimColor'));
    radios($('opt-aero'), 'aero', names(AERO), tune.aero, set('aero'));
    radios($('opt-stripe'), 'stripe', names(STRIPES), tune.stripe, set('stripe'));
    radios($('opt-stripecolor'), 'stripecolor', chips(STRIPE_COLORS), tune.stripeColor, set('stripeColor'));
    hide();
  }

  /** Targets for the chosen car, and what has been won on every circuit: dry, wet, rain. */
  #medals(spec) {
    const { settings, records } = this;
    let count = 0;
    for (const def of TRACKS) {
      const track = this.getTrack(def.id);
      const won = Object.keys(WEATHER).map((weather) => wonMedal(records, track, weather));
      count += won.filter(Boolean).length;
      $(`won-${def.id}`).replaceChildren(...won.map((medal, i) => Object.assign(disc(medal), { title: `${Object.values(WEATHER)[i].label}: ${medal ? medal.label : 'no medal yet'}` })));
    }
    const track = this.getTrack(settings.track);
    const won = wonMedal(records, track, settings.weather);
    const rank = won ? MEDALS.findIndex((m) => m.id === won.id) : MEDALS.length;
    const goals = medalTargets(track, spec, settings.weather).map((medal, i) => el('span', { className: i >= rank ? 'won' : '', title: `${medal.label}${i >= rank ? ', won' : ''}` }, disc(medal), goalTime(medal.time)));
    $('medals').replaceChildren(el('small', { textContent: `Medals ${count}/${TRACKS.length * Object.keys(WEATHER).length}` }), ...goals.reverse());
  }

  #cupCard() {
    const { cup } = this;
    $('cup-short').textContent = cup.running ? `Race ${cup.round + 1} of ${ROUNDS.length}` : '';
    // The hardest one that was finished: power counts more than pace.
    const best = Object.keys(STRENGTH).flatMap((s) => Object.keys(DIFFICULTY).map((d) => [d, s])).filter(([d, s]) => cup.best[bestKey(d, s)]).at(-1);
    const place = best && cup.best[bestKey(...best)];
    $('cup-line').textContent = cup.running ? `You are ${ordinal(cup.place())}. Go on where you stopped`
      : best ? `Best on ${levelName(...best)}: ${place === 1 ? 'champion' : ordinal(place)}` : 'Four circuits, one car, points for every race';
  }

  #wireCup(set) {
    const { settings, cup } = this;
    for (const [id, name, options] of [['cup-difficulty', 'difficulty', Object.entries(DIFFICULTY).map(([value, d]) => ({ value, content: [d.label] }))], ['cup-opponents', 'opponents', RIVAL_COUNTS.map((value) => ({ value, content: [String(value)] }))], ['cup-strength', 'strength', Object.entries(STRENGTH).map(([value, s]) => ({ value, content: [s.label] }))]]) {
      this[`draw-${id}`] = () => radios($(id), `cup${name}`, options, settings[name], (value) => { set(name)(value); this.syncRadios(); });
    }
    $('cup-open').addEventListener('click', () => this.showCup());
    $('cup-close').addEventListener('click', () => { $('cup').hidden = true; this.refresh(); $('cup-open').focus({ preventScroll: true }); });
    let sure = false;
    $('cup-clear').addEventListener('click', () => {
      if (!sure) { sure = true; $('cup-clear').textContent = 'Lose all points?'; setTimeout(() => { sure = false; $('cup-clear').textContent = 'Start over'; }, 3000); return; }
      cup.clear();
      this.showCup();
    });
  }

  /** The page of the championship: before the start, between two races and at the end. */
  showCup() {
    const { cup, settings } = this;
    const { state, round, done } = cup;
    const fresh = !round;
    const rows = cup.standings();
    const place = done ? cup.place() : 0;
    const car = getCar(state && !done ? state.car : settings.car);
    $('cup-title').replaceChildren(...(place && place <= 3 ? [disc(MEDALS.find((m) => m.id === ['gold', 'silver', 'bronze'][place - 1]))] : []), !done ? 'Championship' : place === 1 ? 'You are the champion' : `${ordinal(place)} in the championship`);
    $('cup-note').textContent = fresh ? `Four races in the ${car.name}, about 20 minutes. It is saved after every race, so you can go on another day.`
      : done ? `${levelName(state.difficulty, state.strength)}, ${state.opponents} rivals, ${getCar(state.car).name}.`
        : `You are ${ordinal(cup.place())} after ${round} of ${ROUNDS.length} races. You drive the ${car.name}.`;
    $('cup-rounds').replaceChildren(...ROUNDS.map((r, i) => el('li', { className: i === round ? 'next' : '' }, el('i', { textContent: i + 1 }),
      el('span', {}, this.getTrack(r.track).name, el('small', { textContent: `${HOURS[r.time]}, ${ROADS[r.weather]}` })), el('span', { textContent: i < round ? ordinal(state.races[i].indexOf('You') + 1) : i === round ? 'Next' : '' }))));
    $('cup-choice').hidden = !fresh;
    if (fresh) { this['draw-cup-difficulty'](); this['draw-cup-opponents'](); this['draw-cup-strength'](); }
    $('cup-table').hidden = fresh;
    $('cup-table').replaceChildren(el('thead', {}, el('tr', {}, ...['Place', 'Driver', 'Points'].map((c) => el('th', { textContent: c })))),
      el('tbody', {}, ...rows.map((r, i) => el('tr', { className: r.name === 'You' ? 'me' : '' }, el('td', { textContent: i + 1 }), el('td', { textContent: r.name }), el('td', { textContent: r.points })))));
    $('cup-start').textContent = done ? 'New championship' : `Start race ${round + 1}`;
    $('cup-clear').hidden = !cup.running;
    $('cup-clear').textContent = 'Start over';
    $('cup').hidden = false;
    $('cup').scrollTop = 0;
    $('cup-start').focus({ preventScroll: true });
  }

  #daily() {
    const today = (this.today = dailyChallenge());
    const track = this.getTrack(today.track);
    const spec = getCar(today.car);
    const best = this.dailyLog.best(today.date);
    const streak = this.dailyLog.streak(today.day);
    const { medal, text } = verdict(track, spec, today.weather, best);
    $('daily-what').textContent = `${track.name} ${HOURS[today.time]}, ${ROADS[today.weather]}. ${spec.name}`;
    $('daily-goal').replaceChildren(...(Number.isFinite(best) ? [disc(medal), `${formatTime(best)}. ${text}`] : [text.replace('No medal yet. ', '')]));
    $('daily-streak').textContent = streak ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row` : 'New every day';
  }

  /** In a low window the panel on the right scrolls. A button at its lower edge says so until the end is in view. */
  #wireMore() {
    const panel = $('panel-world');
    const more = $('world-more');
    const check = () => more.classList.toggle('on', panel.scrollHeight - panel.clientHeight - panel.scrollTop > 12);
    more.addEventListener('click', () => panel.scrollBy({ top: panel.clientHeight * 0.7, behavior: 'smooth' }));
    panel.addEventListener('scroll', check, { passive: true });
    const watch = new ResizeObserver(check);
    for (const node of [panel, ...panel.children]) watch.observe(node);
  }

  /** Phones and small windows: the way to start stays in view while its own button is scrolled away. */
  #wireStartBar() {
    const bar = $('start-bar');
    const check = () => {
      const { top, bottom, height } = $('start').getBoundingClientRect();
      bar.hidden = height > 0 && top > -height * 0.4 && bottom < innerHeight + height * 0.4;
      $('start-more').hidden = top < 0; // already past it
    };
    for (const type of ['scroll', 'resize']) addEventListener(type, check, { passive: true });
    new ResizeObserver(check).observe($('menu'));
    $('start-more').addEventListener('click', () => $('panel-mode').scrollIntoView({ behavior: 'smooth' }));
  }

  /** What is being driven, for the pause page: at sunrise and sunset the sky alone does not tell which. */
  showPlace({ track, timeOfDay, weather, player }) {
    $('pause-where').textContent = `${track.name} ${HOURS[timeOfDay]}, ${ROADS[weather]}. ${player.spec.name}`;
  }

  #wireGhosts() {
    const status = (text) => { $('ghost-status').textContent = text; };
    $('ghost-open').addEventListener('click', () => {
      const code = this.on.exportGhost();
      $('ghost-export').value = code ?? '';
      $('ghost-export').placeholder = 'Finish a time trial lap here first.';
      $('ghost-copy').disabled = !code;
      $('ghost-import').value = '';
      status('');
      $('ghosts').hidden = false;
      $('ghost-import').focus();
    });
    $('ghost-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('ghost-export').value);
        status('Copied. Send the code to a friend.');
      } catch {
        $('ghost-export').select();
        status('Copying was blocked. The code is selected: press Ctrl+C.');
      }
    });
    $('ghost-load').addEventListener('click', () => {
      if (!$('ghost-import').value.trim()) { status('Paste a ghost code first.'); return; }
      try {
        const ghost = this.on.importGhost($('ghost-import').value);
        status(`Ghost loaded: ${ghost.label}, ${formatTime(ghost.lapTime)}.`);
        this.syncRadios();
        this.refresh();
      } catch (error) {
        status(error.message);
      }
    });
    $('ghost-close').addEventListener('click', () => { $('ghosts').hidden = true; $('ghost-open').focus(); });
  }

  /** The screen a friend's link opens. @param rival null when the link is damaged */
  invite(rival) {
    $('invite-title').textContent = rival ? `${rival.name} challenges you` : 'This link is damaged';
    $('invite-time').textContent = rival ? formatTime(rival.ghost.lapTime) : '';
    $('invite-time').hidden = !rival;
    $('invite-note').textContent = rival
      ? `The lap to beat on ${this.getTrack(rival.track).name} ${HOURS[rival.time]}, ${ROADS[rival.weather]}. You both drive the ${getCar(rival.car).name}. You have three laps, the best one counts.`
      : 'Part of it is missing, or it was made with another version of the game. Ask for it again, or set a lap of your own to send.';
    $('invite-start').textContent = rival ? `Race ${rival.name}'s ghost` : 'Drive my own lap';
  }

  #wireSend() {
    const input = $('send-name');
    input.value = load('name', '');
    input.addEventListener('input', () => { save('name', input.value); this.#prepareLink(); });
    $('send-lap').addEventListener('click', async () => {
      const { sending } = this;
      const url = await sending.link;
      if (!url) { $('send-status').textContent = 'This lap is too long for a link.'; return; }
      const result = await sendLink(url, `${cleanName(input.value)} challenges you! ${sending.text}`, document.body.classList.contains('touch'));
      if (result === 'failed') { $('challenge-text').textContent = url; getSelection().selectAllChildren($('challenge-text')); }
      $('send-status').textContent = { shared: 'Sent.', copied: 'Link copied. Paste it to a friend.', cancelled: '', failed: 'Copying was blocked. The link is selected: press Ctrl+C.' }[result];
    });
  }

  /** Made before the click: a phone opens its share menu only right after the touch. */
  #prepareLink() {
    const { session, text } = this.sending;
    const link = packLap({ name: $('send-name').value, time: session.timeOfDay, ghost: session.bestTrace }).then((packed) => packed && lapLink(packed)).catch(() => null);
    this.sending = { session, text, link };
    $('send-status').textContent = '';
  }

  /** The page about the device: what it can do, a test drive, and settings that suit it. */
  #wireDevice() {
    const { settings, on } = this;
    let facts = [];
    let result = null;
    let busy = false;
    let ended = -Infinity; // a tap on Stop that comes just too late must not close the result
    const label = (level) => QUALITY[level].label;
    const pace = (run) => `${Math.round(run.fps)}, slowest ${Math.round(run.slow)}`;
    const table = (runs) => {
      $('device-runs').hidden = !Object.keys(runs).length;
      $('device-runs').replaceChildren(el('thead', {}, el('tr', {}, ...['Graphics', 'FPS', 'Code'].map((c) => el('th', { textContent: c })))),
        el('tbody', {}, ...Object.entries(runs).map(([level, run]) => el('tr', {}, el('td', { textContent: label(level) }), el('td', { textContent: pace(run) }), el('td', { textContent: `${run.code.toFixed(1)} ms` })))));
    };
    const show = (note = '') => {
      $('device-status').textContent = note || (result ? `Tested on ${result.when}.` : 'A short drive at each level of graphics, about 25 seconds. Switch battery saver off first. Then the game suggests settings.');
      table(result?.runs ?? {});
      $('device-advice').hidden = $('device-use').hidden = !result;
      $('device-test').textContent = result ? 'Test again' : 'Start test';
      $('device-close').textContent = 'Close';
      if (!result) return;
      const { quality, opponents, saver, reasons } = result.advice;
      $('device-title').textContent = `Best for you: ${label(quality)}, ${opponents} rivals${saver ? ', Save battery' : ''}`;
      $('device-why').textContent = reasons.join(' ');
    };
    $('device-open').addEventListener('click', async () => {
      const saved = load('device-test', null);
      result = saved?.runs?.basic && QUALITY[saved.advice?.quality] ? saved : null;
      show();
      $('device').hidden = false;
      $('device-test').focus();
      facts = await on.device();
      $('device-facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
    });
    $('device-test').addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      $('device-close').textContent = 'Stop';
      const measured = await on.testDevice((level, runs) => { $('device-status').textContent = level === 'brake' ? 'Finding out what slows it down.' : `Testing ${label(level)}. Please do not touch the screen.`; table(runs); }).catch((error) => { console.error(error); return null; });
      busy = false;
      ended = performance.now();
      result = measured ?? result;
      show(measured ? '' : 'The test was stopped.');
      $(result ? 'device-use' : 'device-test').focus({ preventScroll: true });
    });
    $('device-use').addEventListener('click', () => {
      const { quality, opponents, saver = false } = result.advice;
      Object.assign(settings, { quality, opponents, saver });
      on.change('quality');
      this.syncRadios();
      $('device').hidden = true;
      $('start').focus({ preventScroll: true });
    });
    $('device-close').addEventListener('click', () => { if (busy) { on.stopTest(); return; } if (performance.now() - ended < 700) return; $('device').hidden = true; $('device-open').focus({ preventScroll: true }); });
    $('device-copy').addEventListener('click', async () => {
      const lines = [...facts.map(([k, v]) => `${k}: ${v}`), ...Object.entries(result?.runs ?? {}).map(([level, run]) => `${label(level)}: ${pace(run)} FPS, code ${run.code.toFixed(1)} ms`), ...Object.entries(result?.details ?? {}).map(([name, fps]) => `With ${name}: ${fps} FPS`), ...(result ? [$('device-title').textContent] : [])];
      try { await navigator.clipboard.writeText(lines.join('\n')); $('device-copy').textContent = 'Copied'; } catch { $('device-copy').textContent = 'Copying was blocked'; }
    });
  }

  /** Re-checks the radios after settings changed from outside (ghost import, quality fallback). */
  syncRadios() {
    for (const key of ['mode', 'track', 'weather', 'time', 'quality', 'camera', 'opponents', 'difficulty', 'strength']) {
      const input = document.getElementById(`${key}-${this.settings[key]}`);
      if (input) input.checked = true;
    }
    for (const [id, key] of TOGGLES) $(id).checked = this.settings[key];
    document.getElementById(`pausequality-${this.settings.quality}`).checked = true;
    $('opt-volume').value = $('pause-volume').value = this.settings.volume;
    $('pause-mute').textContent = this.settings.muted ? 'Sound on' : 'Mute';
  }

  results(session, results) {
    const { mode, outcome, rows, place } = results;
    $('result-title').textContent = mode === 'race' ? (place === 1 ? 'You won' : `${ordinal(place)} place`)
      : outcome === 'eliminated' ? 'Out of time' : mode === 'checkpoint' ? 'You made it' : 'Time trial results';
    $('result-note').textContent = mode === 'race' ? `${session.track.name}, ${session.laps} laps. Best lap ${formatTime(results.bestLap)}.`
      : mode === 'checkpoint' ? `${results.gates} gates passed${outcome === 'finished' ? `, ${results.clock.toFixed(1)} s left` : ''}.`
        : `${session.track.name}. Best lap ${formatTime(results.bestLap)}${results.bestLap <= this.records.personal(session.track.id, session.weather, session.player.spec.id).lap + 1e-9 ? ', your record in this car' : ''}.`;
    if (session.daily) {
      const streak = this.dailyLog.streak(session.daily.day);
      $('result-title').textContent = 'Daily challenge';
      $('result-note').textContent = `${session.daily.date}. ${session.track.name}, ${ROADS[session.weather]}, ${session.player.spec.name}. Best lap ${formatTime(results.bestLap)}${streak > 1 ? `. ${streak} days in a row` : ''}.`;
    }
    const { medal, text } = verdict(session.track, session.player.spec, session.weather, results.bestLap);
    $('result-medal').hidden = !Number.isFinite(results.bestLap);
    $('result-medal').replaceChildren(disc(medal), text);
    this.#challenge(session, results.bestLap, medal);

    const { rival } = session;
    $('again').textContent = rival ? 'Try again' : session.cup ? (this.cup.done ? 'Final standings' : 'Standings') : 'Race again';
    if (session.cup) {
      $('result-note').textContent = `Championship, race ${session.cup.round + 1} of ${ROUNDS.length}: ${session.track.name}. ${POINTS[place - 1]} points for you.`;
      $('challenge').hidden = true;
    }
    if (rival) {
      const theirs = Math.round(rival.ghost.lapTime * 1000);
      const mine = Math.round(results.bestLap * 1000);
      $('result-title').textContent = mine < theirs ? `You beat ${rival.name}` : mine === theirs ? `You matched ${rival.name}` : `${rival.name} was faster`;
      $('result-note').textContent = `${session.track.name}, ${ROADS[session.weather]}, ${session.player.spec.name}.`;
    }

    const table = $('result-table');
    table.replaceChildren();
    const head = (...cells) => table.append(el('thead', {}, el('tr', {}, ...cells.map((c) => el('th', { textContent: c })))));
    const body = el('tbody');
    if (rival) {
      head('Driver', 'Best lap', 'Gap');
      const both = [{ name: 'You', time: results.bestLap, me: true }, { name: rival.name, time: rival.ghost.lapTime }].sort((a, b) => a.time - b.time);
      both.forEach((r, i) => body.append(el('tr', { className: r.me ? 'me' : '' }, el('td', { textContent: r.name }), el('td', { textContent: formatTime(r.time) }), el('td', { textContent: i ? formatDelta(r.time - both[0].time) : '' }))));
    } else if (mode === 'race') {
      head('Place', 'Driver', 'Car', 'Time', session.cup ? 'Points' : 'Best lap');
      const lead = rows[0].time;
      rows.forEach((r, i) => body.append(el('tr', { className: r.isPlayer ? 'me' : '' },
        el('td', { textContent: i + 1 }), el('td', { textContent: r.name }), el('td', { textContent: r.car }),
        el('td', { textContent: i ? formatDelta(r.time - lead) : formatTime(r.time) }), el('td', { textContent: session.cup ? POINTS[i] : formatTime(r.bestLap) }))));
    } else if (results.laps.length) {
      head('Lap', 'Time', 'Sector 1', 'Sector 2', 'Sector 3');
      for (const lap of results.laps) {
        body.append(el('tr', {}, el('td', { textContent: lap.lap }), el('td', { textContent: formatTime(lap.time), className: lap.color }),
          ...lap.sectors.map((t) => el('td', { textContent: t.toFixed(3) }))));
      }
    }
    table.append(body);
    const trace = session.lastTrace;
    $('trace').hidden = !trace;
    if (trace) requestAnimationFrame(() => this.#drawTrace(session, trace));
  }

  /** One line to paste to a friend. The link is the page's canonical address, not this frame's. */
  #challenge(session, time, medal) {
    $('challenge').hidden = !Number.isFinite(time);
    if (!Number.isFinite(time)) return;
    const link = document.querySelector('link[rel=canonical]')?.href ?? '';
    const road = ROADS[session.weather];
    const text = `${session.daily ? `Daily challenge ${session.daily.date}. ` : ''}${session.track.name}, ${road}, ${session.player.spec.name}: ${formatTime(time)}${medal ? `, ${medal.label.toLowerCase()} medal` : ''}. Can you beat it?${session.mode === 'trial' ? '' : ` ${link}`}`.trim();
    // A time trial sends the lap itself; the other modes only the words.
    const whole = session.mode === 'trial' && !!session.bestTrace;
    $('send').hidden = !whole;
    $('challenge-copy').hidden = whole;
    if (whole) {
      this.sending = { session, text };
      $('send-lap').textContent = session.rival ? 'Send my lap back' : 'Challenge a friend';
      this.#prepareLink();
    }
    $('challenge-text').textContent = text;
    $('challenge-copy').textContent = 'Copy challenge';
    $('challenge-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        $('challenge-copy').textContent = 'Copied';
      } catch {
        getSelection().selectAllChildren($('challenge-text'));
        $('challenge-copy').textContent = 'Press Ctrl+C';
      }
    };
  }

  /** Speed over distance for the last lap, against the stored ghost when there is a different one. */
  #drawTrace(session, trace) {
    const rival = [session.previousGhost, session.ghost, this.records.loadGhost(session.track.id, session.weather)].find((g) => g && g !== trace && Math.abs(g.lapTime - trace.lapTime) > 0.002);
    $('trace-label').textContent = rival ? `Speed on your last lap, ${formatTime(trace.lapTime)}. Blue: ghost, ${formatTime(rival.lapTime)}` : `Speed on your last lap, ${formatTime(trace.lapTime)}`;
    const canvas = $('trace-canvas');
    const ratio = Math.min(2, devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    const speeds = (t) => {
      const out = [];
      for (let i = 2; i < t.samples.length - 2; i++) out.push([t.samples[i].s, ((t.samples[i + 2].s - t.samples[i - 2].s) / 4) * 15 * 3.6]);
      return out;
    };
    const lines = [rival && [speeds(rival), '#7fdcff'], [speeds(trace), '#f4f0e7']].filter(Boolean);
    const top = Math.ceil(Math.max(...lines.flatMap(([l]) => l.map((p) => p[1]))) / 50) * 50;
    const y = (v) => h - 6 - (v / top) * (h - 14);
    g.font = '500 13px "Barlow Condensed", sans-serif';
    g.fillStyle = '#b3babd';
    for (let v = 50; v <= top; v += 50) {
      g.strokeStyle = 'rgba(255,255,255,.08)';
      g.beginPath();
      g.moveTo(30, y(v));
      g.lineTo(w, y(v));
      g.stroke();
      g.fillText(String(v), 0, y(v) + 4);
    }
    for (const [line, color] of lines) {
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      line.forEach(([s, v], i) => g[i ? 'lineTo' : 'moveTo'](30 + (s / session.track.length) * (w - 30), y(v)));
      g.stroke();
    }
  }
}
