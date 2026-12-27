// Opens the game in headless Chromium for the checks in this folder. Files are served straight from the
// repository, or from another folder given in GROOT (for example GROOT=dist). Pictures go to CHECK_OUT.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.env.GROOT || path.join(__dirname, '../..'));
exports.OUT = process.env.CHECK_OUT || path.join(os.tmpdir(), 'touge-check');
fs.mkdirSync(exports.OUT, { recursive: true });
const TYPES = { '.webp': 'image/webp', '.json': 'application/json', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

exports.open = async (viewport = { width: 1280, height: 720 }, options = {}) => {
  // Software rendering: slow (about 10 fps), but the same picture everywhere.
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, ...options });
  const p = await ctx.newPage();
  const seen = new Set();
  p.on('console', (m) => {
    const key = m.text().slice(0, 60);
    if (seen.has(key) || m.type() === 'debug' || /GPU stall|GL Driver|KHR_parallel/.test(m.text())) return;
    seen.add(key);
    console.log(`[${m.type()}]`, m.text().slice(0, 700));
  });
  p.on('pageerror', (e) => console.log('[pageerror]', e.stack || e.message));
  // three.js from node_modules: a hiccup of its server must not fail a check.
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.180.0/**', (r) => {
    const file = path.join(__dirname, '../../node_modules/three', new URL(r.request().url()).pathname.split('three@0.180.0')[1]);
    return fs.existsSync(file) ? r.fulfill({ body: fs.readFileSync(file), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.fallback();
  });
  await ctx.route('http://game.test/**', (r) => {
    const { pathname } = new URL(r.request().url());
    const file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
    if (!fs.existsSync(file)) { console.log('404', pathname); return r.fulfill({ status: 404, body: '' }); }
    return r.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  return { b, p, ctx };
};
