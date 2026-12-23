// Lap and sector records, one table per circuit and surface (grip changes make them incomparable).
//   green  = personal best with this car          purple = overall best with any car

import { load, save } from '../core/storage.js';
import { TRACKS } from '../track/trackData.js';
import { decodeGhost, encodeGhost } from './ghost.js';

const BOARD_SIZE = 10;
const emptyEntry = () => ({ lap: Infinity, sectors: [Infinity, Infinity, Infinity] });
const revive = (e) => ({ lap: e?.lap ?? Infinity, sectors: [0, 1, 2].map((i) => e?.sectors?.[i] ?? Infinity) });

export class Records {
  constructor() {
    this.tables = load('records', {});
  }

  #key(trackId, weather) {
    return `${trackId}/${weather}`;
  }

  #table(trackId, weather) {
    return (this.tables[this.#key(trackId, weather)] ??= { overall: null, cars: {}, board: [] });
  }

  personal(trackId, weather, carId) {
    const e = this.#table(trackId, weather).cars[carId];
    return e ? revive(e) : emptyEntry();
  }

  overall(trackId, weather) {
    const e = this.#table(trackId, weather).overall;
    return e ? revive(e) : emptyEntry();
  }

  board(trackId, weather) {
    return this.#table(trackId, weather).board;
  }

  submitSector(trackId, weather, carId, index, time) {
    const table = this.#table(trackId, weather);
    const personal = this.personal(trackId, weather, carId);
    const overall = this.overall(trackId, weather);
    personal.sectors[index] = Math.min(personal.sectors[index], time);
    overall.sectors[index] = Math.min(overall.sectors[index], time);
    table.cars[carId] = personal;
    table.overall = overall;
    save('records', this.tables);
  }

  /** Returns the 1-based leaderboard place, or 0 when the lap did not make the board. */
  submitLap(trackId, weather, carId, time) {
    const table = this.#table(trackId, weather);
    const personal = this.personal(trackId, weather, carId);
    const overall = this.overall(trackId, weather);
    personal.lap = Math.min(personal.lap, time);
    overall.lap = Math.min(overall.lap, time);
    table.cars[carId] = personal;
    table.overall = overall;
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const row = { time, carId, date };
    table.board.push(row);
    table.board.sort((a, b) => a.time - b.time);
    table.board.length = Math.min(table.board.length, BOARD_SIZE);
    save('records', this.tables);
    return table.board.indexOf(row) + 1;
  }

  /** Remembers whose lap it is, so the game can say "your ghost" or "imported ghost". */
  saveGhost(ghost, imported = false) {
    ghost.imported = imported;
    const key = this.#key(ghost.trackId, ghost.weather);
    save(`ghost-imported/${key}`, imported);
    return save(`ghost/${key}`, encodeGhost(ghost));
  }

  loadGhost(trackId, weather) {
    const code = load(`ghost/${this.#key(trackId, weather)}`, null);
    if (!code) return null;
    try {
      const ghost = decodeGhost(code, TRACKS);
      ghost.imported = load(`ghost-imported/${this.#key(trackId, weather)}`, false) === true;
      return ghost;
    } catch {
      return null;
    }
  }
}
