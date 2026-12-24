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
    bars: {
      'Top speed': (top * 3.6 - 180) / 1.9,
      Acceleration: 100 * (1 - (t - 1.8) / 4),
      Grip: 100 * (spec.muFront - 1.2) / 0.34,
      Rotation: 100 * (spec.drift.angle - 0.3) / 0.42,
    },
  };
}
