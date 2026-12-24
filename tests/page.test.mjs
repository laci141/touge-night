import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('no class name that browser extensions style on every page', () => {
  // An extension with its own `.slider` switch once covered the whole circuit panel in red.
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const names = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(' '));
  assert.ok(names.length > 20);
  const risky = ['slider', 'switch', 'round', 'overlay', 'modal', 'toggle', 'popup', 'tooltip', 'container', 'button', 'btn', 'badge', 'close', 'menu', 'panel', 'hidden', 'active'];
  assert.deepEqual(names.filter((name) => risky.includes(name)), []);
});
