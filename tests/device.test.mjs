import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { firstQuality, LARGEST_PICTURE, measure, nextLevel, recommend, shortGpu, systemVersion } from '../src/core/device.js';

/** Width and height from the header of a WebP file. */
function size(file) {
  const b = readFileSync(file);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

test('no picture is larger than old phones allow', () => {
  const folder = new URL('../assets/', import.meta.url);
  const files = readdirSync(folder).filter((f) => f.endsWith('.webp'));
  assert.ok(files.length > 80);
  const sizes = files.map((f) => Math.max(...size(new URL(f, folder))));
  assert.equal(Math.max(...sizes), LARGEST_PICTURE);
});

test('first level of graphics: old phone chips start on Basic', () => {
  const cases = { 'Mali-G72': 'basic', 'Mali-T880': 'basic', 'Adreno (TM) 540': 'basic', 'Adreno (TM) 618': 'basic', 'Mali-G715': 'medium', 'Mali-G710 MC10': 'medium', 'Adreno (TM) 740': 'medium', 'NVIDIA GeForce RTX 3060': 'high', 'Apple M2': 'high' };
  for (const [gpu, level] of Object.entries(cases)) assert.equal(firstQuality(gpu), level, gpu);
  assert.equal(firstQuality('anything', true), 'basic');
});

test('advice: the best level that stays smooth, and fewer rivals when it does not', () => {
  const run = (fps, code = 4, slow = fps * 0.85, capped = false) => ({ fps, slow, code, capped });
  assert.deepEqual(measure(Array(100).fill(20)), { fps: 50, slow: 50, capped: false });
  assert.equal(measure(Array(100).fill(33.3)).capped, true);

  const fast = recommend({ basic: run(60, 2), low: run(60, 2), medium: run(60, 3), high: run(59, 3) });
  assert.deepEqual([fast.quality, fast.opponents, fast.saver], ['high', 9, false]);
  const middle = recommend({ basic: run(60), low: run(60), medium: run(58), high: run(35) }, { phone: true });
  assert.deepEqual([middle.quality, middle.opponents], ['medium', 7]);
  assert.match(middle.reasons.join(' '), /High fell to 35/);
  const small = recommend({ basic: run(57, 7), low: run(31, 7) }, { phone: true });
  assert.deepEqual([small.quality, small.opponents, small.saver], ['basic', 5, true]);
  // Measured on a phone from 2017 in battery saver: 13 FPS, 16.5 ms of code. That is the graphics chip, not the processor.
  const weak = recommend({ basic: run(13, 16.5, 10) }, { phone: true });
  assert.deepEqual([weak.quality, weak.opponents, weak.saver], ['basic', 3, false]);
  assert.match(weak.reasons.join(' '), /graphics chip is the slow part.*battery saver/);
  assert.match(recommend({ basic: run(33, 25) }).reasons.join(' '), /processor/);
  assert.match(recommend({ basic: run(30, 5, 29, true) }, { phone: true }).reasons.join(' '), /30 FPS.*battery saver/);
  assert.equal(recommend({ basic: run(58, 4, 20) }).opponents, 3, 'stutter is not smooth');
});

test('Auto goes down when a race was slow, tries a better level once, and never swings to and fro', () => {
  const slow = { fps: 40, wanted: 60, scale: 0.55 };
  const fine = { fps: 60, wanted: 60, scale: 1 };
  let state = { level: 'medium', ceiling: 'high' };
  state = nextLevel(state, fine);
  assert.equal(state.level, 'high');
  state = nextLevel(state, slow);
  assert.deepEqual(state, { level: 'medium', ceiling: 'medium' });
  for (let i = 0; i < 5; i++) state = nextLevel(state, fine);
  assert.equal(state.level, 'medium', 'High is not tried again');
  assert.equal(nextLevel({ level: 'medium', ceiling: 'high' }, { ...fine, scale: 0.6 }).level, 'low', 'smooth only at half the resolution');
  assert.equal(nextLevel({ level: 'low', ceiling: 'high' }, { fps: 30, wanted: 30, scale: 1 }, { phone: true }).level, 'low', 'phones stay cool');
  assert.equal(nextLevel({ level: 'basic', ceiling: 'basic' }, slow).level, 'basic', 'nothing below Basic');
  assert.equal(nextLevel({ level: 'medium', ceiling: 'high' }, { fps: 55, wanted: 60, scale: 0.88 }).level, 'medium', 'close enough stays');
});

test('names of graphics chips are short enough to read', () => {
  assert.equal(shortGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce RTX 3060');
  assert.equal(shortGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), 'SwiftShader (software)');
  assert.equal(shortGpu('ANGLE (AMD, Radeon RX 580 Series (0x000067DF) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Radeon RX 580 Series');
  assert.equal(systemVersion('Windows', '19.0.0'), '11');
  assert.equal(systemVersion('Windows', '10.0.0'), '10');
  assert.equal(systemVersion('Android', '16.0.0'), '16');
  assert.equal(shortGpu('Mali-G72'), 'Mali-G72');
  assert.equal(shortGpu('Apple GPU'), 'Apple GPU');
});
