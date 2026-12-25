// What this device can do, and which settings suit it. Everything stays in the browser: nothing is sent anywhere.

export const LARGEST_PICTURE = 4096; // the game's widest picture; older phones allow no more than this
export const SMOOTH = 54; // pictures a second that feel like the full 60

const SLOW_PHONE = /mali-(t|g3|g5|g7[1268]\b|4)|adreno[^\d]*(3|4|5|6[01])\d|powervr/i;

/** Graphics chip and limits, read from a throw-away WebGL context. */
export function inspectDevice() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { gpu: 'No WebGL 2', software: true, texture: 0, quality: 'low' };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const texture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  return { gpu, texture, float, software, quality: firstQuality(gpu, software) };
}

/** The level to begin with, before anything has been measured. */
export function firstQuality(gpu, software = false) {
  if (software || SLOW_PHONE.test(gpu)) return 'low';
  return /nvidia|geforce|rtx|radeon (rx|pro)|apple m\d/i.test(gpu) ? 'high' : 'medium';
}

/** Lines for the page: [what, value]. Some browsers keep the model or the memory to themselves. */
export async function describeDevice(device) {
  const { userAgentData: ua, userAgent, deviceMemory, hardwareConcurrency } = navigator;
  let name = '';
  try {
    const { model, platform, platformVersion } = await ua.getHighEntropyValues(['model', 'platformVersion']);
    name = [model, platform && `${platform} ${platformVersion.split('.')[0]}`].filter(Boolean).join(', ');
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
    ['Graphics chip', device.gpu.replace(/^ANGLE \((?:[^,]*, )?/, '').replace(/,? ?(?:OpenGL|Direct3D|D3D|Vulkan).*$/, '') || device.gpu],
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

/**
 * Settings that suit the measurements.
 * @param runs { low, medium, high } as far as tested, each { fps, slow, capped, code }
 */
export function recommend(runs, { phone = false } = {}) {
  const smooth = (run) => run && run.fps >= SMOOTH && run.slow >= 36;
  const quality = ['high', 'medium', 'low'].find((level) => smooth(runs[level])) ?? 'low';
  const run = runs[quality];
  const fine = smooth(run);
  const opponents = !fine ? 3 : run.code > 9 ? 3 : quality === 'low' || run.code > 6 ? 5 : phone || quality === 'medium' ? 7 : 9;
  const reasons = [];
  if (run.capped) reasons.push('Your browser holds the game at 30 FPS. Switch off battery saver and test again.');
  else if (fine) reasons.push(`${quality === 'high' ? 'The best picture runs smoothly here.' : `Runs smoothly at ${Math.round(run.fps)} FPS.`}`);
  else reasons.push(`Even Low reaches only ${Math.round(run.fps)} FPS. The game draws a softer picture by itself while you race, which helps.`);
  const next = { low: 'medium', medium: 'high' }[quality];
  if (fine && runs[next]) reasons.push(`${next === 'high' ? 'High' : 'Medium'} fell to ${Math.round(runs[next].fps)} FPS.`);
  if (!fine && !run.capped) reasons.push(run.code > 12 ? 'The processor is the slow part, so fewer rivals help most.' : 'The graphics chip is the slow part. Day and a dry road are easier to draw than rain at night.');
  return { quality, opponents, reasons };
}
