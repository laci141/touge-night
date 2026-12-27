// In-race display. Text nodes are written only when their content changes, canvases are redrawn at the
// rate the eye needs (tachometer every frame, on phones every other one, map and standings at 15 and 5 Hz).

import { getCar } from '../physics/carSpecs.js';
import { clamp, formatDelta, formatTime } from '../core/math.js';
import { CAMERA_LABELS } from '../render/cameraRig.js';

const $ = (id) => document.getElementById(id);
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

const DEBUG = new URLSearchParams(location.search).has('debug');

const sizes = new Map();

function fitCanvas(canvas) {
  const ratio = Math.min(2, devicePixelRatio || 1);
  // Asking for the size makes the browser lay out the page, so it is asked only when it may have changed.
  if (!sizes.has(canvas)) {
    new ResizeObserver(() => sizes.set(canvas, [canvas.clientWidth, canvas.clientHeight])).observe(canvas);
    sizes.set(canvas, [canvas.clientWidth, canvas.clientHeight]);
  }
  const [clientWidth, clientHeight] = sizes.get(canvas);
  if (canvas.width !== Math.round(clientWidth * ratio) || canvas.height !== Math.round(clientHeight * ratio)) {
    canvas.width = Math.round(clientWidth * ratio);
    canvas.height = Math.round(clientHeight * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, clientWidth, clientHeight);
  return { g, width: clientWidth, height: clientHeight };
}

export class Hud {
  constructor() {
    this.cache = new Map();
    this.lights = [...$('hud-lights').children];
    this.nitroButton = document.querySelector('#touch [data-key=nitro]');
    this.resetHint = null; // for a controller
    this.messageEnd = 0; // by the clock: a slow computer must not keep a message longer
    this.queued = null;
    this.fps = { frames: 0, time: 0 };
  }

  #text(id, value) {
    if (this.cache.get(id) === value) return;
    this.cache.set(id, value);
    $(id).textContent = value;
  }

  #className(id, value) {
    if (this.cache.get(`${id}.class`) === value) return;
    this.cache.set(`${id}.class`, value);
    $(id).className = value;
  }

  start(session, records) {
    this.session = session;
    this.records = records;
    this.slow = 0;
    this.mapClock = 0;
    this.tachoClock = 0;
    this.keyClock = 14;
    this.cache.clear();
    $('hud-keys').classList.remove('gone');
    $('hud-lights').style.opacity = 1;
    this.queued = null;
    this.message('', '');
    this.tip('');
    this.tag(null);
    $('hud-rival').textContent = session.rival?.name ?? '';
    const sectors = $('hud-sectors');
    sectors.replaceChildren(...[0, 1, 2].map((i) => {
      const cell = document.createElement('div');
      cell.append(document.createTextNode('--.---'), Object.assign(document.createElement('small'), { textContent: `Sector ${i + 1}` }));
      return cell;
    }));
    this.sectorCells = [...sectors.children];
    this.#prepareMap(session.track);
    this.#board();
  }

  message(title, note = '', tone = '', seconds = 2.2) {
    const el = $('hud-message');
    el.replaceChildren(title, Object.assign(document.createElement('small'), { textContent: note }));
    el.className = title ? `show ${tone}` : '';
    this.messageEnd = title ? performance.now() + seconds * 1000 : 0;
  }

  tip(text) {
    this.#text('hud-tip', text);
    $('hud-tip').hidden = !text;
  }

  /** The friend's name above their ghost. @param at { x, y } as parts of the picture, or null */
  tag(at) {
    const el = $('hud-rival');
    el.hidden = !at;
    if (at) el.style.transform = `translate(${(at.x * innerWidth).toFixed(1)}px, ${(at.y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
  }

  camera(mode) {
    this.message(`${CAMERA_LABELS[mode]} camera`, '', '', 1.5);
  }

  /** Frames per second over the last half second. With ?debug in the address also the resolution the game settled on and the milliseconds its code takes per picture. */
  countFrame(dt, scale, busy) {
    const { fps } = this;
    fps.frames++;
    fps.time += dt;
    if (fps.time < 0.5) return;
    this.#text('hud-fps', `${Math.round(fps.frames / fps.time)} FPS${DEBUG ? `, ${Math.round(scale * 100)}%, code ${busy.toFixed(1)} ms` : ''}`);
    fps.frames = 0;
    fps.time = 0;
  }

  handle(event) {
    const { session } = this;
    switch (event.type) {
      case 'go': this.message('Go!', session.rival ? `${session.laps} laps to beat ${session.rival.name}. The clock starts at the line` : session.mode === 'trial' && !this.guided ? 'Drive to the start line. The clock starts there' : '', '', 1.8); break;
      case 'lapStart': if (event.final) this.message('Final lap'); break;
      case 'sector':
        this.sectorFlash = { index: event.index, until: 3 };
        break;
      case 'lap': {
        const title = event.color === 'purple' ? 'Overall best lap' : event.color === 'green' ? 'Personal best lap' : 'Lap complete';
        const delta = Number.isFinite(event.delta) ? `  ${formatDelta(event.delta)}` : '';
        if (session.phase !== 'finished') this.message(title, formatTime(event.time) + delta + (event.medal ? `, ${event.medal.label.toLowerCase()} medal` : ''), event.color, 3.2);
        break;
      }
      case 'ghost': if (event.first) this.queued = ['Ghost saved', 'The blue car now drives your best lap', '', 2.6]; break;
      case 'gate': this.message(`+${event.bonus} s`, '', 'green', 1); break;
      case 'reset': this.message('Back on track', event.hold ? `Held for ${event.hold.toFixed(1)} s` : '', '', 1.4); break;
      default:
    }
  }

  update(dt, { ghostOn }) {
    const { session } = this;
    const { player } = session;
    const { car } = player;
    if (this.messageEnd && performance.now() >= this.messageEnd) {
      this.messageEnd = 0;
      $('hud-message').classList.remove('show');
      if (this.queued) { this.message(...this.queued); this.queued = null; }
    }
    // The coach may already be saying the same thing.
    if (session.wrongWay > 0.8 && !this.messageEnd && $('hud-tip').hidden) this.message('Wrong way', this.resetHint ?? (document.body.classList.contains('touch') ? 'Tap Reset' : 'Press R to reset'), 'warn', 0.6);

    const { phase, mode } = session;
    this.lights.forEach((el, i) => {
      const state = phase === 'countdown' ? (i < session.lightsOn ? 'on' : '') : 'go';
      if (el.className !== state) el.className = state;
    });
    if (phase !== 'countdown') $('hud-lights').style.opacity = 0;
    document.body.toggleAttribute('data-lights', phase === 'countdown');

    // Until the start line there is no lap yet; in a time trial the line below the clock explains it.
    const waiting = player.lap === 0 && mode === 'trial';
    const lapLabel = player.lap === 0 ? (mode === 'race' ? 'Grid' : '')
      : Number.isFinite(session.laps) ? `Lap ${Math.min(player.lap, session.laps)}/${session.laps}` : `Lap ${player.lap}`;
    this.#text('hud-lap', lapLabel);
    this.#text('hud-place', mode === 'race' ? `P${player.place}` : mode === 'checkpoint' ? `Gate ${session.gatesPassed}` : session.rival ? 'Duel' : session.daily ? 'Daily' : 'Time trial');
    if (mode === 'checkpoint') {
      this.#text('hud-time', session.clock.toFixed(1));
      this.#className('hud-time', session.clock < 5 ? 'low' : '');
      this.#text('hud-delta', `Lap ${formatTime(session.lapTime).slice(0, -1)}`);
    } else {
      this.#text('hud-time', formatTime(session.lapTime));
      const trial = ghostOn && mode === 'trial';
      const show = trial && Number.isFinite(session.delta);
      const whose = session.ghost?.imported ? 'imported ghost' : 'your ghost';
      const hint = !trial ? '' : session.target ? `${session.target.label} ${formatTime(session.target.time).slice(0, -2)}` : session.ghost ? `Racing ${whose}` : 'First full lap sets your ghost';
      if (waiting) {
        this.#text('hud-delta', 'Clock starts at the line');
        this.#className('hud-delta', 'wait');
      } else if (session.rival) {
        const goal = `Beat ${formatTime(session.ghost.lapTime)}`;
        this.#text('hud-delta', show ? `${goal}  ${formatDelta(session.delta, 2)}` : goal);
        this.#className('hud-delta', show ? (session.delta > 0 ? 'goal up' : 'goal down') : 'goal');
      } else {
        this.#text('hud-delta', show ? `${formatDelta(session.delta, 2)} to ghost` : hint);
        this.#className('hud-delta', show ? (session.delta > 0 ? 'up' : 'down') : 'hint');
      }
    }

    this.sectorCells.forEach((cell, i) => {
      const done = Number.isFinite(player.sectors[i]);
      const running = player.lap > 0 && player.sector === i && phase === 'racing';
      const text = done && !running ? player.sectors[i].toFixed(2) : running ? (session.time - player.sectorStart).toFixed(1) : '--.---';
      const cls = running ? 'now' : done ? session.sectorColors[i] ?? '' : '';
      if (cell.firstChild.data !== text) cell.firstChild.data = text;
      if (cell.className !== cls) cell.className = cls;
    });

    const boost = $('hud-boost');
    boost.firstElementChild.style.transform = `scaleX(${car.nitro.toFixed(3)})`;
    const full = car.nitro > 0.98;
    if (boost.classList.contains('full') !== full) boost.classList.toggle('full', full);
    this.nitroButton.style.setProperty('--nitro', car.nitro.toFixed(2));
    this.nitroButton.classList.toggle('empty', car.nitro < 0.03);
    const showDrift = car.chainTimer > 0 && car.driftScore > 60 && phase === 'racing';
    $('hud-drift').classList.toggle('show', showDrift);
    if (showDrift) {
      const label = `Drift ${Math.round(car.driftScore / 10) * 10}`;
      if (this.cache.get('drift') !== label + car.chain) {
        this.cache.set('drift', label + car.chain);
        $('hud-drift').replaceChildren(label, Object.assign(document.createElement('small'), { textContent: car.chain > 1 ? `  chain x${car.chain}` : '' }));
      }
    }

    // Phones show a small one with a number, and 30 times a second is enough for that.
    if ((this.tachoClock -= dt) <= 0 || !document.body.classList.contains('touch')) { this.tachoClock = 1 / 31; this.#drawTacho(car); }
    if ((this.mapClock -= dt) <= 0) { this.mapClock = 1 / 15; this.#drawMap(ghostOn); }
    if ((this.slow -= dt) <= 0) { this.slow = 0.2; this.#board(); }
    if (phase === 'racing' && this.keyClock > 0 && (this.keyClock -= dt) <= 0) $('hud-keys').classList.add('gone');
  }

  #board() {
    const { session } = this;
    let rows;
    if (session.mode === 'race') {
      rows = session.standings.map((e) => ({
        key: e.place, name: e.isPlayer ? 'You' : e.name, me: e.isPlayer, color: e.color,
        value: e.isPlayer ? '' : formatDelta(e.gap, 1),
      }));
      // A long field would cover the picture: show the leader and the cars around the player.
      if (rows.length > 6) {
        const from = clamp(rows.findIndex((r) => r.me) - 2, 1, rows.length - 5);
        rows = [rows[0], ...rows.slice(from, from + 5)];
      }
    } else if (session.mode === 'trial') {
      const board = this.records.board(session.track.id, session.weather).slice(0, 5);
      const last = session.lapLog.at(-1)?.time;
      rows = board.map((r, i) => ({ key: i + 1, name: getCar(r.carId).name, me: r.time === last, value: formatTime(r.time) }));
    } else {
      rows = [];
    }
    const signature = JSON.stringify(rows);
    if (this.cache.get('board') === signature) return;
    this.cache.set('board', signature);
    $('hud-board').replaceChildren(...rows.map((r) => {
      const li = document.createElement('li');
      if (r.me) li.className = 'me';
      const name = document.createElement('span');
      if (r.color) {
        const chip = document.createElement('i');
        chip.style.setProperty('--c', r.color);
        name.append(chip);
      }
      name.append(r.name);
      li.append(String(r.key), name, r.value);
      return li;
    }));
  }

  /** Phones get the number, the gear and a thin rev bar. */
  #drawSmallTacho(g, car, width, height, revs, hot) {
    g.fillStyle = 'rgba(255,255,255,.14)';
    g.fillRect(0, height - 4, width, 3);
    g.fillStyle = hot ? '#ff4d36' : '#f4f0e7';
    g.fillRect(0, height - 4, width * revs, 3);
    g.textBaseline = 'alphabetic';
    if (width < 60) { // upright phone: speed above, gear below
      g.textAlign = 'center';
      g.font = `700 25px ${FONT}`;
      g.fillText(String(Math.round(Math.abs(car.forwardSpeed) * 3.6)), width / 2, 20);
      g.font = `italic 800 19px ${FONT}`;
      g.fillText(car.reversing ? 'R' : String(car.gear + 1), width / 2, height - 11);
      return;
    }
    g.textAlign = 'right';
    g.font = `700 29px ${FONT}`;
    g.fillText(String(Math.round(Math.abs(car.forwardSpeed) * 3.6)), width * 0.56, height - 11);
    g.textAlign = 'left';
    g.font = `italic 800 17px ${FONT}`;
    g.fillText(car.reversing ? 'R' : String(car.gear + 1), width * 0.64, height - 22);
    g.fillStyle = '#b3babd';
    g.font = `500 11px ${FONT}`;
    g.fillText('km/h', width * 0.62, height - 11);
  }

  #drawTacho(car) {
    const { g, width, height } = fitCanvas($('tacho'));
    const cx = width / 2;
    const r = Math.min(width / 2, height * 0.58) - 3;
    const cy = r + 4;
    const from = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    const max = Math.ceil(car.spec.engine.redlineRpm / 1000) + 0.6;
    const red = car.spec.engine.redlineRpm / 1000;
    const rpm = clamp((car.rpm * car.spec.engine.redlineRpm) / 1000, 0, max);
    const angle = (v) => from + (v / max) * sweep;
    const u = r / 100;
    if (height < 60) { this.#drawSmallTacho(g, car, width, height, rpm / max, rpm > red * 0.92); return; }
    g.lineCap = 'butt';
    g.lineWidth = 9 * u;
    g.strokeStyle = 'rgba(255,255,255,.1)';
    g.beginPath();
    g.arc(cx, cy, r - 5 * u, from, from + sweep);
    g.stroke();
    const hot = rpm > red * 0.92;
    g.strokeStyle = hot ? '#ff4d36' : '#f4f0e7';
    g.beginPath();
    g.arc(cx, cy, r - 5 * u, from, angle(rpm));
    g.stroke();
    g.strokeStyle = 'rgba(255,77,54,.85)';
    g.lineWidth = 3 * u;
    g.beginPath();
    g.arc(cx, cy, r - 13 * u, angle(red * 0.93), from + sweep);
    g.stroke();
    g.fillStyle = '#b3babd';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.max(11, 15 * u)}px ${FONT}`;
    for (let k = 0; k < max; k++) {
      const a = angle(k);
      g.strokeStyle = k >= red * 0.93 ? '#ff4d36' : 'rgba(255,255,255,.55)';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r - 11 * u), cy + Math.sin(a) * (r - 11 * u));
      g.lineTo(cx + Math.cos(a) * (r - 18 * u), cy + Math.sin(a) * (r - 18 * u));
      g.stroke();
      g.fillText(String(k), cx + Math.cos(a) * (r - 28 * u), cy + Math.sin(a) * (r - 28 * u));
    }
    const a = angle(rpm);
    g.strokeStyle = '#ff4d36';
    g.lineWidth = 3.4 * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 42 * u, cy + Math.sin(a) * 42 * u);
    g.lineTo(cx + Math.cos(a) * (r - 3 * u), cy + Math.sin(a) * (r - 3 * u));
    g.stroke();
    g.fillStyle = '#f4f0e7';
    g.font = `700 ${58 * u}px ${FONT}`;
    g.fillText(String(Math.round(Math.abs(car.forwardSpeed) * 3.6)), cx, cy - 4 * u);
    g.fillStyle = '#b3babd';
    g.font = `500 ${Math.max(12, 17 * u)}px ${FONT}`;
    g.fillText('km/h', cx, cy + 27 * u);
    g.fillStyle = hot ? '#ff4d36' : '#f4f0e7';
    g.font = `italic 800 ${40 * u}px ${FONT}`;
    const gear = car.reversing ? 'R' : String(car.gear + 1);
    g.fillText(gear, cx, cy + 58 * u);
  }

  #prepareMap(track) {
    const minX = Math.min(...track.x);
    const maxX = Math.max(...track.x);
    const minZ = Math.min(...track.z);
    const maxZ = Math.max(...track.z);
    const size = Math.max(maxX - minX, maxZ - minZ);
    this.map = { ox: (minX + maxX) / 2, oz: (minZ + maxZ) / 2, size };
    this.mapPath = new Path2D();
    for (let i = 0; i < track.n; i += 3) this.mapPath[i ? 'lineTo' : 'moveTo'](track.x[i], track.z[i]);
    this.mapPath.closePath();
  }

  #drawMap(ghostOn) {
    const { session, map } = this;
    const { g, width, height } = fitCanvas($('map'));
    if (!width) return; // folded
    const scale = (Math.min(width, height) - 16) / map.size;
    g.save();
    g.translate(width / 2, height / 2);
    g.scale(scale, scale);
    g.translate(-map.ox, -map.oz);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,.5)';
    g.lineWidth = 7 / scale;
    g.stroke(this.mapPath);
    g.strokeStyle = 'rgba(244,240,231,.85)';
    g.lineWidth = 3 / scale;
    g.stroke(this.mapPath);
    const start = session.track.sample(session.track.startS);
    const nx = Math.cos(start.heading);
    const nz = -Math.sin(start.heading);
    g.strokeStyle = '#ff4d36';
    g.lineWidth = 2.5 / scale;
    g.beginPath();
    g.moveTo(start.x - nx * (7 / scale), start.z - nz * (7 / scale));
    g.lineTo(start.x + nx * (7 / scale), start.z + nz * (7 / scale));
    g.stroke();
    const dot = (x, z, color, radius) => {
      g.fillStyle = color;
      g.strokeStyle = '#0b0e11';
      g.lineWidth = 1.5 / scale;
      g.beginPath();
      g.arc(x, z, radius / scale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    };
    if (session.mode === 'checkpoint' && session.phase === 'racing') {
      const p = session.track.sample(session.nextGateS);
      dot(p.x, p.z, '#7fdcff', 4.5);
    }
    if (ghostOn && session.ghost && session.mode === 'trial' && session.player.lap > 0) {
      const p = session.track.toWorld(session.track.fromLapS(session.ghost.at(session.lapTime).s), 0);
      dot(p.x, p.z, '#7fdcff', 4);
    }
    for (const e of session.entries) if (!e.isPlayer) dot(e.car.x, e.car.z, e.color, 4);
    dot(session.player.car.x, session.player.car.z, '#ff4d36', 5.5);
    g.restore();
  }
}
