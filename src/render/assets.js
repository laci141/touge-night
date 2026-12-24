// Loads the picture and model files once. Everything here is optional: when a file is missing the
// renderer falls back to its built-in procedural version, so the game always starts.

import * as THREE from 'three';
import { SHEETS } from './carSheets.js';

const store = { textures: {}, models: {} };
const missing = [];

// The build gives every file a fingerprint and leaves the list of real names in the page.
const built = globalThis.TOUGE_FILES;
const url = (name) => (built ? new URL(built[name] ?? `assets/${name}`, document.baseURI) : new URL(`../../assets/${name}`, import.meta.url)).href;

/** Right after a release a file may not have reached every server yet, so a failed download is repeated. */
async function fetchFile(name, load) {
  const pauses = built ? [600, 1500, 3000, 5000] : [];
  for (let attempt = 0; ; attempt++) {
    try {
      return await load(url(name) + (attempt ? `?retry=${Date.now()}` : ''));
    } catch {
      if (attempt >= pauses.length) break;
      await new Promise((resolve) => { setTimeout(resolve, pauses[attempt]); });
    }
  }
  console.warn(`Asset missing: ${name}`);
  missing.push(name);
  return null;
}

async function texture(name, { srgb = true, repeat = false, upright = false, smooth = true, large = false } = {}) {
  const t = await fetchFile(name, (address) => new THREE.TextureLoader().loadAsync(address));
  if (!t) return;
  // Large car sheets are for big screens; phones keep a quarter of the memory and lose nothing visible.
  if (large && t.image.width > 1600 && globalThis.matchMedia?.('(pointer: coarse)').matches) {
    const half = Object.assign(document.createElement('canvas'), { width: t.image.width / 2, height: t.image.height / 2 });
    const g = half.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(t.image, 0, 0, half.width, half.height);
    t.image = half;
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (upright) t.wrapT = THREE.ClampToEdgeWrapping; // a view repeats sideways only
  if (smooth) t.anisotropy = 8;
  else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  store.textures[name] = t;
}

async function model(name) {
  const data = await fetchFile(name, async (address) => {
    const response = await fetch(address);
    if (!response.ok) throw new Error(response.status);
    return response.json();
  });
  if (data) store.models[name] = data;
}

/** Loads everything. Returns true when files are gone because this page belongs to an older release. */
export async function loadAssets(plants) {
  await Promise.all([
    ...['car-hyper', 'sedan', 'keitruck', 'boat', 'trawler'].map((name) => model(`${name}.json`)),
    ...Object.values(SHEETS).flatMap(({ file }) => [texture(`${file}.webp`, { large: true }), texture(`${file}-mask.webp`, { srgb: false })]),
    texture('ground.webp', { repeat: true }), texture('cliff.webp', { repeat: true }), texture('boulder.webp', { repeat: true }),
    texture('asphalt.webp', { repeat: true }), texture('concrete.webp', { repeat: true }), texture('moss.webp', { repeat: true }),
    ...['ivy', 'sedan', 'keitruck', 'boat', 'trawler', 'petrol', 'petrol-glow', 'vending', 'vending-glow', 'torii', 'torii-rope', 'barrel', 'dish', 'lighthouse', 'houses', 'houses-glow', 'pits', 'pits-glow', 'grandstand', 'tyrewall', 'timbered', 'timbered-glow', 'crane', 'container', 'shipbridge'].map((name) => texture(`${name}.webp`)), texture('drivein.webp'), texture('drivein-glow.webp'),
    ...['basalt', 'tunnel', 'hull', 'slope', 'guardrail'].map((name) => texture(`${name}.webp`, { repeat: true })),
    ...['sky-day', 'sky-sunset', 'sky-storm', 'sky-rain', 'sky-cloudsea'].map((name) => texture(`${name}.webp`, { repeat: true, upright: true, smooth: false })),
    texture('sky-milkyway.webp'), // with smaller copies, so its stars do not flicker on small screens
    ...['range', 'valley', 'ridge', 'islands', 'port'].map((name) => texture(`${name}.webp`, { repeat: true, upright: true })),
    ...plants.flatMap(({ file }) => [texture(`${file}.webp`), texture(`${file}-normal.webp`, { srgb: false })]),
  ]);
  return !!built && missing.length > 0;
}

/** How many times a surface seen at a low angle is looked up. Pictures already in use are sent to the graphics card again. */
export function setSharpness(count) {
  for (const t of Object.values(store.textures)) {
    if (!t.generateMipmaps || t.anisotropy === count) continue;
    t.anisotropy = count;
    t.needsUpdate = true;
  }
}

export const getTexture = (name) => store.textures[name] ?? null;
export const getModel = (name) => store.models[name] ?? null;
