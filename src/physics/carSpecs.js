// Car archetypes. SI units unless noted. The render/ layer reads only `body`; physics ignores it.

export const CARS = [
  {
    id: 'kaze',
    name: 'Kaze R',
    archetype: 'Agile drift coupe',
    blurb: 'Light and eager to rotate. Lives sideways, runs out of legs on the straights.',
    mass: 1240, wheelbase: 2.55, frontShare: 0.53, inertia: 1750, cgHeight: 0.46,
    length: 4.32, width: 1.84,
    power: 262e3, drag: 0.74, downforce: 0.00004, rolling: 0.013,
    gearTop: [17, 27, 38, 50, 64, 76], shiftTime: 0.16, tractionShare: 0.62,
    muFront: 1.42, muRear: 1.5, brake: 12.6,
    peakSlipFront: 0.115, peakSlipRear: 0.105, steerMax: 0.66,
    drift: { grip: 0.96, drive: 0.95, angle: 0.68, kick: 3.4, charge: 0.155 },
    nitroForce: 5200, nitroSeconds: 3.4,
    engine: { cylinders: 4, idleRpm: 950, redlineRpm: 8200, tone: 'four' },
    body: { shape: 'coupe', colors: ['#d8412f', '#e9e6df', '#1c5fb8', '#f0b429', '#22252b'] },
  },
  {
    id: 'meridian',
    name: 'Meridian GT',
    archetype: 'Balanced GT',
    blurb: 'Planted, honest and quick everywhere. Forgives late decisions at speed.',
    mass: 1470, wheelbase: 2.65, frontShare: 0.49, inertia: 2350, cgHeight: 0.45,
    length: 4.52, width: 1.92,
    power: 382e3, drag: 0.62, downforce: 0.00009, rolling: 0.013,
    gearTop: [19, 30, 42, 55, 70, 85], shiftTime: 0.12, tractionShare: 0.66,
    muFront: 1.5, muRear: 1.62, brake: 13.8,
    peakSlipFront: 0.105, peakSlipRear: 0.1, steerMax: 0.6,
    drift: { grip: 0.84, drive: 0.74, angle: 0.54, kick: 2.8, charge: 0.125 },
    nitroForce: 6200, nitroSeconds: 3.4,
    engine: { cylinders: 6, idleRpm: 900, redlineRpm: 8800, tone: 'six' },
    body: { shape: 'gt', colors: ['#c9ced3', '#0f6b5c', '#b3202c', '#2b2f36', '#e8d9b0'] },
  },
  {
    id: 'vanta',
    name: 'Vanta X1',
    archetype: 'Top-speed hypercar',
    blurb: 'Enormous thrust, wide and heavy on the nose. Brake early or meet the guardrail.',
    mass: 1560, wheelbase: 2.72, frontShare: 0.45, inertia: 2650, cgHeight: 0.4,
    length: 4.66, width: 2.02,
    power: 745e3, drag: 0.6, downforce: 0.00012, rolling: 0.013,
    gearTop: [23, 36, 50, 66, 83, 103], shiftTime: 0.07, tractionShare: 0.86,
    muFront: 1.4, muRear: 1.54, brake: 12.2,
    peakSlipFront: 0.1, peakSlipRear: 0.095, steerMax: 0.54,
    drift: { grip: 0.8, drive: 0.55, angle: 0.48, kick: 2.5, charge: 0.115 },
    nitroForce: 7800, nitroSeconds: 3,
    engine: { cylinders: 10, idleRpm: 1000, redlineRpm: 9200, tone: 'ten' },
    body: { shape: 'hyper', colors: ['#1a1d22', '#e4572e', '#dfe4e8', '#31456e', '#8f1d2c'] },
  },
  {
    id: 'tsubame',
    name: 'Tsubame S',
    archetype: 'Lightweight hatchback',
    blurb: 'An old mountain hero with pop-up lamps. Barely a tonne, so it brakes late and changes its mind at once.',
    mass: 960, wheelbase: 2.51, frontShare: 0.53, inertia: 1290, cgHeight: 0.47,
    length: 4.2, width: 1.67,
    power: 188e3, drag: 0.66, downforce: 0.00003, rolling: 0.013,
    gearTop: [15, 24, 34, 45, 57, 69], shiftTime: 0.17, tractionShare: 0.6,
    muFront: 1.46, muRear: 1.52, brake: 13.6,
    peakSlipFront: 0.115, peakSlipRear: 0.108, steerMax: 0.68,
    drift: { grip: 0.97, drive: 0.96, angle: 0.63, kick: 3.5, charge: 0.165 },
    nitroForce: 4300, nitroSeconds: 3.6,
    engine: { cylinders: 4, idleRpm: 1000, redlineRpm: 8600, tone: 'light' },
    body: { shape: 'hatch', colors: ['#e9e9e6', '#c8342b', '#2f6fb0', '#e8b63a', '#5b6166'] },
  },
  {
    id: 'ryusei',
    name: 'Ryusei 4',
    archetype: 'Rally sedan',
    blurb: 'Four doors, a scoop and endless traction. Leaves corners first and hates standing still.',
    mass: 1290, wheelbase: 2.6, frontShare: 0.52, inertia: 1980, cgHeight: 0.5,
    length: 4.25, width: 1.78,
    power: 248e3, drag: 0.76, downforce: 0.00004, rolling: 0.014,
    gearTop: [16, 26, 37, 49, 62, 74], shiftTime: 0.14, tractionShare: 0.78,
    muFront: 1.44, muRear: 1.56, brake: 12.9,
    peakSlipFront: 0.112, peakSlipRear: 0.106, steerMax: 0.64,
    drift: { grip: 0.93, drive: 0.9, angle: 0.6, kick: 3.2, charge: 0.145 },
    nitroForce: 5400, nitroSeconds: 3.4,
    engine: { cylinders: 4, idleRpm: 900, redlineRpm: 7800, tone: 'four' },
    body: { shape: 'rally', colors: ['#2455a4', '#eceae4', '#b8232c', '#d9a52b', '#2a2d31'] },
  },
  {
    id: 'falke',
    name: 'Falke 9',
    archetype: 'Rear-engined sports car',
    blurb: 'The engine sits behind the axle: superb drive out of corners, and patience going in.',
    mass: 1420, wheelbase: 2.64, frontShare: 0.4, inertia: 2150, cgHeight: 0.45,
    length: 4.5, width: 1.88,
    power: 365e3, drag: 0.62, downforce: 0.00013, rolling: 0.013,
    gearTop: [20, 32, 45, 58, 73, 88], shiftTime: 0.09, tractionShare: 0.78,
    muFront: 1.46, muRear: 1.64, brake: 13.7,
    peakSlipFront: 0.108, peakSlipRear: 0.102, steerMax: 0.6,
    drift: { grip: 0.86, drive: 0.8, angle: 0.56, kick: 3, charge: 0.13 },
    nitroForce: 6000, nitroSeconds: 3.3,
    engine: { cylinders: 6, idleRpm: 950, redlineRpm: 9000, tone: 'six' },
    body: { shape: 'falke', colors: ['#c8c9c6', '#c2272d', '#1f5f4a', '#e3a51f', '#23262b'] },
  },
  {
    id: 'fiamma',
    name: 'Fiamma V8',
    archetype: 'Mid-engined supercar',
    blurb: 'Loud, sharp and always asking for one more gear. The engine is on show under glass.',
    mass: 1450, wheelbase: 2.85, frontShare: 0.42, inertia: 2250, cgHeight: 0.42,
    length: 4.55, width: 1.94,
    power: 505e3, drag: 0.6, downforce: 0.00015, rolling: 0.013,
    gearTop: [21, 33, 46, 60, 76, 94], shiftTime: 0.07, tractionShare: 0.74,
    muFront: 1.48, muRear: 1.6, brake: 13.4,
    peakSlipFront: 0.104, peakSlipRear: 0.098, steerMax: 0.58,
    drift: { grip: 0.84, drive: 0.7, angle: 0.53, kick: 2.8, charge: 0.125 },
    nitroForce: 6600, nitroSeconds: 3.2,
    engine: { cylinders: 8, idleRpm: 1000, redlineRpm: 9200, tone: 'eight' },
    body: { shape: 'fiamma', colors: ['#c3161c', '#e8b90f', '#eceae6', '#1d3f8f', '#1c1e22'] },
  },
  {
    id: 'raiden',
    name: 'Raiden E4',
    archetype: 'Electric record car',
    blurb: 'Four motors, no gears to speak of and nearly 500 km/h. Heavy, silent and gone.',
    mass: 2050, wheelbase: 3, frontShare: 0.48, inertia: 3500, cgHeight: 0.38,
    length: 4.75, width: 2.02,
    power: 1700e3, drag: 0.56, downforce: 0.00012, rolling: 0.013,
    gearTop: [72, 139], shiftTime: 0.05, tractionShare: 0.95,
    muFront: 1.36, muRear: 1.5, brake: 11.8,
    peakSlipFront: 0.1, peakSlipRear: 0.095, steerMax: 0.54,
    drift: { grip: 0.8, drive: 0.5, angle: 0.46, kick: 2.4, charge: 0.11 },
    nitroForce: 9000, nitroSeconds: 2.8,
    engine: { cylinders: 0, idleRpm: 500, redlineRpm: 9000, tone: 'electric' },
    body: { shape: 'raiden', colors: ['#e2e5e8', '#4b2a86', '#e0591f', '#0f7f86', '#202328'] },
  },
  {
    id: 'colosse',
    name: 'Colosse 16',
    archetype: 'Luxury hypercar',
    blurb: 'Sixteen cylinders in a two-tone suit. Crushes every straight and needs room to stop.',
    mass: 1980, wheelbase: 2.89, frontShare: 0.45, inertia: 3300, cgHeight: 0.41,
    length: 4.55, width: 2.04,
    power: 1120e3, drag: 0.6, downforce: 0.00016, rolling: 0.013,
    gearTop: [26, 41, 57, 75, 94, 117], shiftTime: 0.08, tractionShare: 0.92,
    muFront: 1.38, muRear: 1.52, brake: 11.9,
    peakSlipFront: 0.1, peakSlipRear: 0.096, steerMax: 0.54,
    drift: { grip: 0.8, drive: 0.52, angle: 0.47, kick: 2.4, charge: 0.112 },
    nitroForce: 8600, nitroSeconds: 2.9,
    engine: { cylinders: 16, idleRpm: 850, redlineRpm: 7000, tone: 'sixteen' },
    body: { shape: 'colosse', colors: ['#1f5fae', '#b01c26', '#d9d4c7', '#0f6b5c', '#c07a1c'] },
  },
  {
    id: 'outlaw',
    name: 'Outlaw V8',
    archetype: 'Muscle coupe',
    blurb: 'A long bonnet full of torque. Points where the throttle says, mostly sideways.',
    mass: 1690, wheelbase: 2.82, frontShare: 0.55, inertia: 2850, cgHeight: 0.5,
    length: 4.75, width: 1.9,
    power: 345e3, drag: 0.8, downforce: 0.00003, rolling: 0.014,
    gearTop: [20, 33, 47, 61, 78], shiftTime: 0.18, tractionShare: 0.6,
    muFront: 1.38, muRear: 1.47, brake: 12,
    peakSlipFront: 0.118, peakSlipRear: 0.108, steerMax: 0.64,
    drift: { grip: 0.95, drive: 1, angle: 0.7, kick: 3.5, charge: 0.16 },
    nitroForce: 6400, nitroSeconds: 3.4,
    engine: { cylinders: 8, idleRpm: 750, redlineRpm: 6600, tone: 'muscle' },
    body: { shape: 'outlaw', colors: ['#d8641c', '#1d4f9e', '#a8161c', '#e4e1d8', '#3f6b3a'] },
  },
];

export const getCar = (id) => CARS.find((c) => c.id === id) ?? CARS[1];

export const FINISHES = ['metallic', 'matte', 'stripes'];

/** Normalised torque over normalised rpm (0..1). */
export function torqueCurve(rpm) {
  return 0.62 + 0.95 * rpm - 0.62 * rpm * rpm - (rpm > 0.98 ? (rpm - 0.98) * 12 : 0);
}

const EFFICIENCY = 0.88;

export function driveForce(spec, gear, rpm) {
  return Math.max(0, (spec.power * EFFICIENCY * torqueCurve(rpm)) / (torqueCurve(0.9) * 0.9 * spec.gearTop[gear]));
}

/** Best available forward acceleration at a speed; mirrors the automatic gearbox. */
export function forwardAccel(spec, speed, grip = 1) {
  let gear = 0;
  while (gear < spec.gearTop.length - 1 && speed > spec.gearTop[gear] * 0.97) gear++;
  const rpm = Math.min(1, Math.max(0.35, speed / spec.gearTop[gear]));
  const traction = spec.muRear * 9.81 * grip * spec.tractionShare * spec.mass;
  const force = Math.min(driveForce(spec, gear, rpm), traction);
  return (force - spec.drag * speed * speed) / spec.mass - spec.rolling * 9.81;
}

/** 0..100 bars for the garage. */
export function displayStats(spec) {
  let v = 0;
  let t = 0;
  while (v < 27.78 && t < 20) { v += forwardAccel(spec, v) * 0.01; t += 0.01; }
  let top = 40;
  while (top < 140 && forwardAccel(spec, top) > 0.02) top += 0.25;
  return {
    topSpeedKmh: Math.round(top * 3.6),
    zeroToHundred: t,
    downforce: Math.round(spec.downforce * (200 / 3.6) ** 2 * 100), // extra weight on the tyres at 200 km/h, in percent
    bars: {
      'Top speed': (top * 3.6 - 180) / 1.9,
      Acceleration: 100 * (1 - (t - 1.8) / 4),
      Grip: 100 * (spec.muFront - 1.2) / 0.34,
      Rotation: 100 * (spec.drift.angle - 0.3) / 0.42,
      Downforce: 2 * spec.downforce * (200 / 3.6) ** 2 * 100,
    },
  };
}
