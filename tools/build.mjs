// Builds dist/: one page that carries the engine, all of the game's own code and styles, plus the pictures.
//
// A new release reaches Cloudflare's servers one by one, so for a few minutes a player can get files from
// two releases. With the code inside the page, old and new code never meet. Pictures carry a fingerprint
// of their content in their name: an unchanged picture keeps its address, a changed one gets a new address.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { build } from 'esbuild';

const ADDRESS = 'https://touge-night.pages.dev/';
const ABOUT = 'Drive mountain and coast roads at night: drift, race rivals or chase your own ghost. Free 3D racing game in the browser.';

const { outputFiles: [bundle] } = await build({
  entryPoints: ['src/main.js'], bundle: true, write: false, format: 'esm', target: 'es2022',
  minifyWhitespace: true, // names stay: shader variants are told apart by function name
  charset: 'utf8', legalComments: 'none',
  banner: { js: '/* Contains three.js, MIT License, Copyright 2010-2025 three.js authors */' },
});

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/assets', { recursive: true });
for (const item of ['_headers', 'CREDITS.md']) cpSync(item, join('dist', item));

const files = {};
for (const name of readdirSync('assets').sort()) {
  const content = readFileSync(join('assets', name));
  const print = createHash('sha256').update(content).digest('hex').slice(0, 10);
  const kind = extname(name);
  files[name] = `assets/${name.slice(0, -kind.length)}.${print}${kind}`;
  writeFileSync(join('dist', files[name]), content);
}

let page = readFileSync('index.html', 'utf8');
const swap = (pattern, text) => {
  if (!pattern.test(page)) throw new Error(`index.html has no match for ${pattern}`);
  page = page.replace(pattern, () => text); // a function, because code may contain $&
};
// The challenge line that players copy uses the canonical address, so it must name this site.
swap(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${ADDRESS}">`);
swap(/<meta name="claude:search" content="[^"]*">/, `<meta name="description" content="${ABOUT}">`);
// The engine is inside the page as well: a request to another server that hangs would stop the game at its first step.
page = page.replace(/<link rel="modulepreload" href="[^"]*">\n/g, '');
swap(/<script type="importmap">[^]*?<\/script>\n<!--[^]*?-->\n/, '');
for (const sheet of ['css/style.css', 'css/hud.css']) swap(new RegExp(`<link rel="stylesheet" href="${sheet}">`), `<style>\n${readFileSync(sheet, 'utf8')}</style>`);
swap(/<script type="module" src="src\/main\.js"/, `<script>globalThis.TOUGE_FILES = ${JSON.stringify(files)};</script>\n<script type="module"`);
const end = page.lastIndexOf('></script>');
page = `${page.slice(0, end)}>\n${bundle.text}</script>${page.slice(end + '></script>'.length)}`;

const local = [...page.matchAll(/(?:src|href)="(?!https?:|#|data:)([^"]+)"/g)].map((m) => m[1]).filter((path) => path !== 'CREDITS.md');
if (local.length) throw new Error(`The page still needs other files: ${local.join(', ')}`);
writeFileSync('dist/index.html', page);
console.log(`index.html ${(page.length / 1000).toFixed(0)} kB, ${Object.keys(files).length} pictures and models`);
