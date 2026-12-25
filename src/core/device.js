// What this device can do, and which settings suit it. Everything stays in the browser: nothing is sent anywhere.

export const LARGEST_PICTURE = 4096; // the game's widest picture; older phones allow no more than this
export const SMOOTH = 54; // pictures a second that feel like the full 60

const SLOW_PHONE = /mali-(t|g3|g5|g7[1268]\b|4)|adreno[^\d]*(3|4|5|6[01])\d|powervr/i;

/** Graphics chip and limits, read from a throw-away WebGL context. */
export function inspectDevice() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { gpu: 'No WebGL 2', software: true, texture: 0, quality: 'basic' };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const texture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  return { gpu, texture, float, software, quality: firstQuality(gpu, software) };
}

/** The chip without the words browsers wrap around it. */
export function shortGpu(gpu) {
  if (/swiftshader/i.test(gpu)) return 'SwiftShader (software)';
  return gpu.replace(/^ANGLE \((?:[^,]*, )?/, '').replace(/,? ?(?:OpenGL|Direct3D|D3D|Vulkan).*$/, '').replace(/ ?\(0x[0-9a-f]+\)/i, '') || gpu;
}

/** The level to begin with, before anything has been measured. */
export function firstQuality(gpu, software = false) {
  if (software || SLOW_PHONE.test(gpu)) return 'basic';
  return /nvidia|geforce|rtx|radeon (rx|pro)|apple m\d/i.test(gpu) ? 'high' : 'medium';
}

/** Browsers count Windows in their own way: 13 and more is Windows 11, 1 to 10 is Windows 10. */
export function systemVersion(platform, version = '') {
  const major = Number(version.split('.')[0]);
  if (platform === 'Windows') return major >= 13 ? '11' : major >= 1 ? '10' : '';
  return version.split('.')[0];
}

/** Lines for the page: [what, value]. Some browsers keep the model or the memory to themselves. */
export async function describeDevice(device) {
  const { userAgentData: ua, userAgent, deviceMemory, hardwareConcurrency } = navigator;
  let name = '';
  try {
    const { model, platform, platformVersion } = await ua.getHighEntropyValues(['model', 'platformVersion']);
    name = [model, platform && `${platform} ${systemVersion(platform, platformVersion)}`.trim()].filter(Boolean).join(', ');
  } catch {
    name = userAgent.match(/Android [\d.]+(?:; [^);]+)?|iPhone OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+|Linux/)?.[0].replace(/_/g, '.').replace('; ', ', ') ?? '';
  }
  let webgpu = 'Not available';
  try {
    const adapter = await Promise.race([navigator.gpu.requestAdapter(), new Promise((resolve) => { setTimeout(resolve, 1500); })]);
    if (adapter) webgpu = `Pictures up to ${adapter.limits.maxTextureDimension2D}`;
  } catch { /* older browsers have none; the game does not need it */ }
  return [
    ['Device', name || 'Not told by the browser'],
    ['Graphics chip', shortGpu(device.gpu)],
    ['Largest picture', `${device.texture} px, ${device.texture >= LARGEST_PICTURE ? 'enough' : `the game wants ${LARGEST_PICTURE}`}`],
    ['Memory', deviceMemory ? `${deviceMemory} GB${deviceMemory >= 8 ? ' or more' : ''}` : 'Not told by the browser'],
    ['Processor cores', String(hardwareConcurrency ?? '?')],
    ['Screen', `${innerWidth} x ${innerHeight}, ${Math.round((devicePixelRatio || 1) * 100) / 100} pixels per point`],
    ['WebGPU', `${webgpu} (not used by this game)`],
  ];
}

/** Times between pictures (ms) to numbers a player understands. `slow` is the pace of the slowest twentieth. */
export function measure(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, t) => sum + t, 0) / sorted.length;
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  // Steady 33 ms from first to last: something holds the browser at 30, the game is not at its limit.
  return { fps: 1000 / mean, slow: 1000 / at(0.95), capped: at(0.1) > 31 && at(0.9) < 36 };
}

export const LEVELS = ['basic', 'low', 'medium', 'high'];
const NAMES = { basic: 'Basic', low: 'Low', medium: 'Medium', high: 'High' };

/**
 * Settings that suit the measurements.
 * @param runs { basic, low, medium, high } as far as tested, each { fps, slow, capped, code }
 */
export function recommend(runs, { phone = false } = {}) {
  const smooth = (run) => run && run.fps >= SMOOTH && run.slow >= 36;
  const quality = [...LEVELS].reverse().find((level) => smooth(runs[level])) ?? 'basic';
  const run = runs[quality];
  const fine = smooth(run);
  const small = ['basic', 'low'].includes(quality);
  const opponents = !fine || run.code > 9 ? 3 : small || run.code > 6 ? 5 : phone || quality === 'medium' ? 7 : 9;
  const fps = Math.round(run.fps);
  const reasons = [];
  if (run.capped) reasons.push('Your browser holds the game at 30 FPS.');
  else if (fine) reasons.push(quality === 'high' ? 'The best picture runs smoothly here.' : `Runs smoothly at ${fps} FPS.`);
  else reasons.push(`${NAMES[quality]}, the lightest picture, reaches ${fps} FPS. While you race the game lowers the resolution by itself, which helps.`);
  const next = LEVELS[LEVELS.indexOf(quality) + 1];
  if (fine && runs[next]) reasons.push(`${NAMES[next]} fell to ${Math.round(runs[next].fps)} FPS.`);
  if (!fine) {
    // How much of the time for one picture goes to the game's own code; the rest is the graphics chip.
    const share = run.code / (1000 / run.fps);
    if (!run.capped) reasons.push(share > 0.6 ? 'The processor is the slow part, so fewer rivals help most.' : 'The graphics chip is the slow part. Day and a dry road are easier to draw than rain at night.');
    if (phone) reasons.push('If battery saver is on, switch it off, let the phone cool down and test again: both slow it down a lot.');
  }
  // Running at its limit makes a phone hot. Half the pictures are half the work, and a steady 30 drives well.
  const saver = phone && small && run.fps >= 28;
  if (saver) reasons.push('Save battery holds it at a steady 30 FPS, so the phone stays cooler.');
  return { quality, opponents, saver, reasons };
}

/**
 * Auto: the level for the next race, from how the last one ran. Never changes during a race, because that stops the picture for a moment.
 * @param state { level, ceiling } `ceiling` is the best level that has not been too slow yet
 * @param run { fps, wanted, scale } pictures a second, how many were asked for, and the part of the resolution that was left
 */
export function nextLevel({ level, ceiling }, { fps, wanted, scale }, { phone = false } = {}) {
  const at = LEVELS.indexOf(level);
  if ((fps < wanted * 0.85 || scale < 0.7) && at > 0) return { level: LEVELS[at - 1], ceiling: LEVELS[at - 1] };
  // A phone stays where it runs well: more work only makes it hot.
  if (!phone && fps >= wanted * 0.95 && scale === 1 && at < LEVELS.indexOf(ceiling)) return { level: LEVELS[at + 1], ceiling };
  return { level, ceiling };
}
