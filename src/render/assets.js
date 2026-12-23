// Loads the picture and model files once. Everything here is optional: when a file is missing the
// renderer falls back to its built-in procedural version, so the game always starts.

import * as THREE from 'three';
import { SHEETS } from './carSheets.js';

const url = (name) => new URL(`../../assets/${name}`, import.meta.url).href;
const store = { textures: {}, models: {} };

async function texture(name, { srgb = true, repeat = false, upright = false, smooth = true } = {}) {
  try {
    const t = await new THREE.TextureLoader().loadAsync(url(name));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (upright) t.wrapT = THREE.ClampToEdgeWrapping; // a view repeats sideways only
    if (smooth) t.anisotropy = 8;
    else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    store.textures[name] = t;
  } catch {
    console.warn(`Asset missing: ${name}`);
  }
}

async function model(name) {
  try {
    const response = await fetch(url(name));
    if (!response.ok) throw new Error(response.status);
    store.models[name] = await response.json();
  } catch {
    console.warn(`Asset missing: ${name}`);
  }
}

export async function loadAssets(plants) {
  await Promise.all([
    ...['car-hyper', 'sedan', 'keitruck'].map((name) => model(`${name}.json`)),
    ...Object.values(SHEETS).flatMap(({ file }) => [texture(`${file}.webp`), texture(`${file}-mask.webp`, { srgb: false })]),
    texture('ground.webp', { repeat: true }), texture('cliff.webp', { repeat: true }), texture('boulder.webp', { repeat: true }),
    texture('asphalt.webp', { repeat: true }), texture('concrete.webp', { repeat: true }), texture('moss.webp', { repeat: true }),
    ...['ivy', 'sedan', 'keitruck', 'barrel', 'dish', 'lighthouse', 'houses', 'houses-glow'].map((name) => texture(`${name}.webp`)), texture('drivein.webp'), texture('drivein-glow.webp'),
    ...['basalt', 'tunnel'].map((name) => texture(`${name}.webp`, { repeat: true })),
    ...['sky-sunset', 'sky-storm'].map((name) => texture(`${name}.webp`, { repeat: true, upright: true, smooth: false })),
    ...['range', 'valley', 'ridge', 'islands'].map((name) => texture(`${name}.webp`, { repeat: true, upright: true })),
    ...plants.flatMap(({ file }) => [texture(`${file}.webp`), texture(`${file}-normal.webp`, { srgb: false })]),
  ]);
}

export const getTexture = (name) => store.textures[name] ?? null;
export const getModel = (name) => store.models[name] ?? null;
