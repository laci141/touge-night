// Small canvas textures generated at load time: signs, stripes, glows and machine fronts.

import * as THREE from 'three';

export function canvasTexture(width, height, draw, { srgb = true, repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export const glowTexture = () => canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.55)');
  r.addColorStop(0.45, 'rgba(255,255,255,.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});

export const smokeTexture = () => canvasTexture(128, 128, (g) => {
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * 34;
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d;
    const rad = 12 + rnd() * 20;
    const r = g.createRadialGradient(x, y, 0, x, y, rad);
    r.addColorStop(0, 'rgba(255,255,255,.10)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }
});

/** Headlight pool painted on the road in front of cars that do not own a real spotlight. */
export const beamTexture = () => canvasTexture(128, 256, (g, w, h) => {
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = 1 - y / h; // 0 at the bumper, 1 far away
      const u = (x / w) * 2 - 1;
      let lum = 0;
      for (const side of [-0.16, 0.16]) {
        const spread = 0.12 + v * 0.42;
        lum += Math.exp(-(((u - side) / spread) ** 2)) * Math.exp(-(((v - 0.2) / 0.3) ** 2));
      }
      const k = (y * w + x) * 4;
      image.data[k] = 255;
      image.data[k + 1] = 250;
      image.data[k + 2] = 238;
      image.data[k + 3] = Math.min(255, lum * 150 * Math.min(1, v * 9));
    }
  }
  g.putImageData(image, 0, 0);
});

export const vendingTexture = () => canvasTexture(256, 384, (g, w, h) => {
  g.fillStyle = '#e9f4f2';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d32f2f';
  g.fillRect(0, 0, w, 44);
  g.fillStyle = '#fff';
  g.font = '700 30px "Barlow Condensed", Arial Narrow, sans-serif';
  g.textAlign = 'center';
  g.fillText('HOT & COLD', w / 2, 33);
  const colors = ['#c62828', '#1565c0', '#2e7d32', '#f9a825', '#4e342e', '#00838f', '#eceff1', '#6a1b9a'];
  for (let row = 0; row < 3; row++) {
    g.fillStyle = '#f9ffff';
    g.fillRect(14, 58 + row * 78, w - 28, 66);
    for (let i = 0; i < 8; i++) {
      const x = 20 + i * 27.5;
      const y = 66 + row * 78;
      g.fillStyle = colors[(i * 3 + row * 5) % colors.length];
      g.fillRect(x, y, 19, 38);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(x + 3, y + 3, 4, 32);
      g.fillStyle = row === 2 && i > 3 ? '#e53935' : '#1e88e5';
      g.fillRect(x + 1, y + 43, 17, 8);
    }
  }
  g.fillStyle = '#b0bec5';
  g.fillRect(14, 300, w - 28, 66);
  g.fillStyle = '#1c2326';
  g.fillRect(30, 318, 130, 34);
  g.fillRect(186, 306, 40, 46);
});

export const chevronTexture = () => canvasTexture(128, 128, (g) => {
  g.fillStyle = '#050505';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#fff';
  g.lineWidth = 20;
  g.lineJoin = 'miter';
  for (const x of [34, 72]) {
    g.beginPath();
    g.moveTo(x - 12, 18);
    g.lineTo(x + 26, 64);
    g.lineTo(x - 12, 110);
    g.stroke();
  }
});

export const signTexture = (text, { width = 512, height = 128, bg = '#0d3b2e', fg = '#f4f7f5', border = true } = {}) =>
  canvasTexture(width, height, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = fg;
      g.lineWidth = h * 0.04;
      g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    }
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = h * 0.56;
    do {
      g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      size *= 0.94;
    } while (g.measureText(text).width > w * 0.86);
    g.fillText(text, w / 2, h * 0.53);
  });

export const checkerTexture = () => canvasTexture(256, 32, (g) => {
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#0b0b0b';
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) if ((x + y) % 2) g.fillRect(x * 16, y * 16, 16, 16);
});

export function stripeTexture(base, stripe) {
  return canvasTexture(256, 8, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 8);
    g.fillStyle = stripe;
    g.fillRect(96, 0, 24, 8);
    g.fillRect(136, 0, 24, 8);
    g.fillRect(89, 0, 3, 8);
    g.fillRect(164, 0, 3, 8);
  });
}
