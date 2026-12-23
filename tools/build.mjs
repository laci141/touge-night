// Checks every module for syntax errors and copies what the game needs to dist/. Nothing is bundled.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ADDRESS = 'https://touge-night.laszlokasa6.workers.dev/';
const ABOUT = 'Drive wet mountain roads at night: drift, race rivals or chase your own ghost. Free 3D racing game in the browser.';

const modules = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join('src', f));
for (const file of modules) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    console.error(`Syntax error in ${file}\n${error.stderr}`);
    process.exit(1);
  }
}

rmSync('dist', { recursive: true, force: true });
for (const item of ['index.html', '_headers', 'css', 'src', 'assets', 'CREDITS.md']) cpSync(item, join('dist', item), { recursive: true });

// The challenge line that players copy uses the canonical address, so it must name this site.
const swap = (html, pattern, text) => {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern}`);
  return html.replace(pattern, text);
};
let page = readFileSync('dist/index.html', 'utf8');
page = swap(page, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${ADDRESS}">`);
page = swap(page, /<meta name="claude:search" content="[^"]*">/, `<meta name="description" content="${ABOUT}">`);
writeFileSync('dist/index.html', page);

const files = readdirSync('dist', { recursive: true }).map((f) => join('dist', f)).filter((f) => statSync(f).isFile());
console.log(`${modules.length} modules checked, ${files.length} files in dist, ${(files.reduce((sum, f) => sum + statSync(f).size, 0) / 1e6).toFixed(1)} MB`);
