// Owns the Three.js scene and turns simulation state into pixels. It reads the session, never writes it.

import * as THREE from 'three';
import { clamp, lerp, lerpAngle } from '../core/math.js';
import { CARS, getCar } from '../physics/carSpecs.js';
import { SEA_LEVEL } from '../track/heightfield.js';
import { CameraRig } from './cameraRig.js';
import { getTexture, setSharpness } from './assets.js';
import { CarModel, FILL_LIGHT, RIM_LIGHT } from './carMesh.js';
import { SHEETS } from './carSheets.js';
import { Effects } from './effects.js';
import { Environment, TIMES } from './environment.js';
import { LightEffects } from './lightEffects.js';
import { createSharedUniforms, LampField, ReflectionPicker } from './lighting.js';
import { Pipeline } from './pipeline.js';
import { buildProps, CheckpointArch, planLights } from './props.js';
import { buildSea } from './sea.js';
import { SURFACE } from './surface.js';
import { Terrain } from './terrain.js';
import { rivalTune } from './tuning.js';
import { beamTexture, glowTexture } from './textures.js';
import { buildRacingLine, buildTrackMeshes } from './trackMesh.js';

// rocks: how finely boulders are cut. sharpness: looks per texture on surfaces seen at a low angle; phones pay for each one.
// carDetail: metres from the camera within which other cars are drawn in full.
export const QUALITY = {
  high: { label: 'High', pixelRatio: 2, sharp: [1.5, 1.25], bloom: true, shadows: true, sunShadows: true, trees: 3600, grass: 2.6, reflections: 20, samples: 4, rocks: 5, sharpness: 8, carDetail: 80 },
  medium: { label: 'Medium', pixelRatio: 1.25, bloom: true, shadows: false, sunShadows: true, trees: 2600, grass: 2.6, reflections: 14, samples: 4, rocks: 5, sharpness: 8, carDetail: 50 },
  low: { label: 'Low', pixelRatio: 1, bloom: false, shadows: false, sunShadows: false, trees: 1100, grass: 1.5, reflections: 6, samples: 0, rocks: 2, sharpness: 2, carDetail: 20 },
  basic: { label: 'Basic', pixelRatio: 1, bloom: false, plain: true, shadows: false, sunShadows: false, trees: 600, grass: 0.9, reflections: 3, samples: 0, rocks: 1, sharpness: 1, carDetail: 7 },
};

/** For groups that never move: three.js would otherwise work out the place of every part again for each picture. */
const standStill = () => {};

const POSE_ANGLES = ['yaw', 'pitch', 'roll'];
const POSE_LINEAR = ['x', 'y', 'z', 'bodyRoll', 'bodyPitch', 'wheelSpin', 'steerAngle', 'rpm'];

function interpolate(prev, now, t, out) {
  for (const key of POSE_LINEAR) out[key] = lerp(prev[key], now[key], t);
  for (const key of POSE_ANGLES) out[key] = lerpAngle(prev[key], now[key], t);
  return out;
}

export class World {
  constructor(canvas, qualityId) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !QUALITY[qualityId].plain, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.shared = createSharedUniforms();
    this.environment = new Environment(this.scene, this.renderer, this.shared);
    this.rig = new CameraRig(1);
    this.effects = new Effects(this.scene, this.shared);
    this.lights = new LightEffects(this.shared);
    this.cars = [];
    this.time = 0;
    this.scales = [1, 1]; // garage and race find their own resolution, so a heavy race does not blur the garage
    this.shadowTexture = glowTexture();
    this.beam = beamTexture();
    this.beamGeometry = new THREE.PlaneGeometry(9, 26).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.06, 15);
    this.#buildHeadlights();
    this.setQuality(qualityId);
  }

  #buildHeadlights() {
    // The player's beams are real spotlights with a flattened falloff, the way an auto-exposed eye sees
    // them: no burnt patch at the bumper. Two point lights shadow the nearest street lamps.
    this.low = new THREE.SpotLight('#fff3dc', 0, 70, 0.66, 1, 0.4);
    this.high = new THREE.SpotLight('#f4f3ff', 0, 170, 0.3, 0.8, 0.4);
    this.poolLights = [0, 1].map(() => new THREE.PointLight('#ffffff', 0, 24, 1.6));
    this.tailGlow = new THREE.PointLight('#ff2a1c', 0, 9, 1.8);
    for (const spot of [this.low, this.high]) this.scene.add(spot, spot.target);
    this.scene.add(...this.poolLights, this.tailGlow);
    this.high.shadow.mapSize.set(1024, 1024);
    this.high.shadow.camera.near = 1;
    this.high.shadow.bias = -0.0008;
    this.high.shadow.normalBias = 0.04;
  }

  setQuality(id) {
    const before = this.quality;
    this.qualityId = id;
    this.quality = QUALITY[id];
    SURFACE.plain = !!this.quality.plain;
    this.environment.setPlain(SURFACE.plain);
    setSharpness(this.quality.sharpness);
    this.renderer.shadowMap.enabled = this.quality.sunShadows;
    this.high.castShadow = this.quality.shadows;
    // Every light costs time on every pixel, so Low keeps only the ones that matter most.
    this.poolLights[1].visible = this.tailGlow.visible = this.quality.bloom;
    this.poolLights[0].visible = this.high.visible = !this.quality.plain;
    this.lights.volumes = this.quality.bloom;
    this.shared.uRelief.value = this.quality.bloom ? 1 : 0;
    this.pipeline?.dispose();
    // Some phones cannot draw into floating-point images; they get the direct path.
    const { extensions } = this.renderer;
    const float = extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float');
    this.pipeline = this.quality.bloom && float ? new Pipeline(this.renderer, this.scene, this.rig.camera, this.quality) : null;
    if (this.conditions) this.setConditions(this.conditions.time, this.conditions.weather);
    this.scene.traverse((o) => { if (o.material) for (const m of [o.material].flat()) m.needsUpdate = true; });
    this.resize(this.width ?? 4, this.height ?? 4);
    // Trees, grass and rocks belong to the level too: plant the circuit again.
    if (this.track && before.trees !== this.quality.trees) {
      const { track } = this;
      this.track = null;
      this.setTrack(track);
    }
  }

  get renderScale() { return this.scales[this.session ? 1 : 0]; }

  set renderScale(value) { this.scales[this.session ? 1 : 0] = value; }

  resize(width, height) {
    this.width = width;
    this.height = height;
    // `sharp`: least pixels per screen pixel on High. More than one makes outlines and panel gaps finer on ordinary screens.
    const least = matchMedia('(pointer: coarse)').matches ? 1 : this.quality.sharp?.[this.session ? 1 : 0] ?? 1;
    const ratio = Math.max(least, Math.min(globalThis.devicePixelRatio || 1, this.quality.pixelRatio)) * this.renderScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.pipeline?.setSize(width, height, ratio);
    this.rig.camera.aspect = width / height;
    this.rig.camera.updateProjectionMatrix();
    this.environment.cityUniforms.uScale.value = ratio;
  }

  setTrack(track) {
    if (this.track === track) return;
    if (this.trackGroup) {
      this.trackGroup.removeFromParent();
      const materials = new Set();
      this.trackGroup.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (o.material) [o.material].flat().forEach((m) => materials.add(m));
      });
      for (const m of materials) { if (m.map?.isCanvasTexture) m.map.dispose(); m.alphaMap?.dispose(); m.uniforms?.uMap?.value.dispose(); m.uniforms?.uDepth?.value.dispose(); m.dispose(); }
    }
    this.track = track;
    this.trackGroup = new THREE.Group();
    const field = new LampField();
    const plan = planLights(track, field);
    const terrain = new Terrain(track);
    const { group } = buildTrackMeshes(track, this.shared, field, !this.quality.bloom);
    this.props = buildProps(track, terrain, this.shared, field, plan, { trees: this.quality.trees, grass: this.quality.grass, rocks: this.quality.rocks, lights: this.lights });
    this.trackGroup.add(terrain.buildMesh(this.shared, field), group, this.props.group);
    const coast = track.def.scenery === 'coast';
    if (coast) this.trackGroup.add(buildSea(terrain, this.environment.skyUniforms, this.shared));
    this.shared.uShore.value = coast ? SEA_LEVEL : -1e4;
    this.trackGroup.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    this.scene.add(this.trackGroup);
    this.trackGroup.updateMatrixWorld(true);
    this.trackGroup.updateMatrixWorld = standStill;
    this.field = field;
    this.reflections = new ReflectionPicker(this.shared, field, track);
    this.environment.centerOn(track);
    this.#clearLine();
    this.arch ??= new CheckpointArch(track);
    this.arch.track = track;
    this.arch.s = NaN;
    this.scene.add(this.arch.root);
    if (this.conditions) this.setConditions(this.conditions.time, this.conditions.weather);
  }

  setConditions(time, weather) {
    this.conditions = { time, weather };
    const preset = TIMES[time];
    // Moonlight shadows are too faint to pay for; by night only the headlights cast them, on High.
    this.environment.apply(time, weather, { shadows: this.quality.sunShadows && time !== 'night' });
    this.lights.setConditions(preset.headlights, weather.rain);
    this.pipeline?.grade.setGrade(time);
    this.props?.setNight(preset.lamps, preset.foliage);
    RIM_LIGHT.value.set(preset.rim).multiplyScalar(preset.rimPower);
    FILL_LIGHT.value.set('#d3dcff').multiplyScalar(0.46 * preset.lamps ** 2);
    this.effects.reset(time === 'night' ? 0.5 : time === 'day' ? 1 : 0.85);
    if (this.pipeline) this.pipeline.bloom.strength = { day: 0.14, sunrise: 0.24 }[time] ?? 0.4;
  }

  /** Pictures of cars that are not on screen leave the graphics memory; they return by themselves when needed. */
  #releaseSheets() {
    const used = new Set(this.cars.map(({ model }) => model.geometry.photo));
    for (const [id, { file }] of Object.entries(SHEETS)) {
      if (!used.has(id)) for (const name of [file, `${file}-mask`]) getTexture(`${name}.webp`)?.dispose();
    }
  }

  #clearCars() {
    for (const entry of this.cars) { entry.model.dispose(); entry.beam?.removeFromParent(); entry.beam?.material.dispose(); }
    this.cars = [];
    this.ghostModel?.dispose();
    this.ghostModel = null;
    this.ghostKey = null;
  }

  #clearLine() {
    this.line?.removeFromParent();
    this.line?.geometry.dispose();
    this.line?.material.dispose();
    this.line = null;
  }

  /** The drive-in has a long sign for the road and a short one at the end the garage camera sees. */
  #showSign(which) {
    for (const [name, sign] of Object.entries(this.props.signs ?? {})) sign.visible = name === which;
  }

  setSession(session) {
    this.#clearCars();
    const moved = !this.session;
    this.session = session;
    if (moved && this.width) this.resize(this.width, this.height);
    this.#showSign('roof');
    for (const [slot, entry] of session.entries.entries()) {
      const model = new CarModel(entry.spec, { tune: entry.tune ?? rivalTune(entry.who ?? slot), color: entry.color, finish: entry.finish, shadowTexture: this.shadowTexture, simple: !this.quality.bloom });
      this.lights.attach(model, !entry.isPlayer);
      this.scene.add(model.root);
      let beam = null;
      if (!entry.isPlayer) {
        beam = new THREE.Mesh(
          this.beamGeometry,
          new THREE.MeshBasicMaterial({ map: this.beam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -3 }),
        );
        beam.renderOrder = 3;
        this.scene.add(beam);
      }
      this.cars.push({ entry, model, beam, pose: {} });
    }
    this.#releaseSheets();
    this.#clearLine();
    this.line = buildRacingLine(session.track, session.profile);
    this.line.visible = false;
    this.scene.add(this.line);
    this.arch.root.visible = session.mode === 'checkpoint';
    this.effects.reset(this.effects.brightness);
    this.rig.reset();
  }

  setShowcase(spec, color, finish, pose, tune) {
    this.#clearCars();
    const moved = !!this.session;
    this.session = null;
    if (moved && this.width) this.resize(this.width, this.height);
    this.#showSign('end');
    const model = new CarModel(spec, { color, finish, tune, shadowTexture: this.shadowTexture, simple: !this.quality.bloom });
    this.lights.attach(model);
    this.scene.add(model.root);
    this.cars.push({ entry: null, model, beam: null, pose });
    this.#releaseSheets();
    if (this.line) this.line.visible = false;
    if (this.arch) this.arch.root.visible = false;
  }

  #aimHeadlights(pose, strength) {
    const f = [Math.sin(pose.yaw), Math.sin(pose.pitch), Math.cos(pose.yaw)];
    const place = (light, reach, drop) => {
      light.position.set(pose.x + f[0] * 1.9, pose.y + 0.78, pose.z + f[2] * 1.9);
      light.target.position.set(pose.x + f[0] * reach, pose.y + f[1] * reach + drop, pose.z + f[2] * reach);
      light.target.updateMatrixWorld();
    };
    place(this.low, 22, -0.6);
    place(this.high, 60, 0.6);
    this.low.intensity = (this.quality.plain ? 80 : 44) * strength;
    this.high.intensity = 52 * strength;
  }

  #nearestLamps(pose) {
    let first = null;
    let second = null;
    for (const lamp of this.field.lamps) {
      if (lamp.power < 2) continue;
      const d2 = (lamp.x - pose.x) ** 2 + (lamp.z - pose.z) ** 2 + (lamp.y - pose.y - 4) ** 2;
      lamp.near = d2;
      if (!first || d2 < first.near) { second = first; first = lamp; } else if (!second || d2 < second.near) second = lamp;
    }
    [first, second].forEach((lamp, i) => {
      const light = this.poolLights[i];
      if (!lamp) { light.intensity = 0; return; }
      light.position.set(lamp.x, lamp.y, lamp.z);
      light.color.setRGB(lamp.r, lamp.g, lamp.b);
      light.intensity = lamp.power * lamp.pool * 5 * this.shared.uLampGain.value * clamp(2.2 - Math.sqrt(lamp.near) / 14, 0, 1);
    });
    this.lampLevel = clamp(1.25 - Math.sqrt(first?.near ?? 1e6) / 20, 0, 1) * this.shared.uLampGain.value;
  }

  /** For the device test only. */
  showPlants(on) {
    for (const mesh of this.props.plants) mesh.visible = on;
  }

  /** Compiles every shader up front, so the first corner does not stutter. */
  async warmUp() {
    if (!this.warm) {
      // One hidden car of each kind stays loaded for good. Shader programs live as long as some material
      // uses them, so changing cars or starting a race never has to compile anything again.
      this.warm = new THREE.Group();
      this.warm.visible = false;
      for (const spec of CARS) {
        const model = new CarModel(spec, { shadowTexture: this.shadowTexture, simple: !this.quality.bloom });
        this.lights.attach(model);
        this.lights.attach(model, true);
        this.warm.add(model.root);
      }
      this.warm.add(new CarModel(CARS[0], { ghost: true }).root, ...[CARS[0], CARS[2]].map((spec) => new CarModel(spec, { finish: 'stripes', simple: !this.quality.bloom }).root));
      this.scene.add(this.warm);
      this.warm.updateMatrixWorld = standStill;
    }
    // Programs differ between screen and off-screen targets, so compile for the one the scene is drawn to.
    this.renderer.setRenderTarget(this.pipeline?.sceneTarget ?? null);
    const ready = this.renderer.compileAsync(this.scene, this.rig.camera);
    this.renderer.setRenderTarget(null);
    await ready;
  }

  /** @param options { showLine, ghostTime, reducedMotion, paused } */
  render(alpha, dt, options = {}) {
    this.time += options.paused ? 0 : dt;
    this.shared.uTime.value = this.time;
    const preset = this.environment.preset;
    const night = 1 - clamp((preset.ambient - 0.6) / 1.2, 0, 1);
    const { session } = this;
    const carLights = [];
    let player = this.cars[0];

    for (const car of this.cars) {
      const { entry, model, pose } = car;
      if (!entry) {
        model.setPose(pose);
        model.setLights({ brake: 0, lampsOn: preset.headlights > 0.3 }, dt, this.time);
        carLights.push({ x: pose.x - Math.sin(pose.yaw) * 2.3, y: pose.y + 0.78, z: pose.z - Math.cos(pose.yaw) * 2.3, r: 1.4 * preset.headlights, g: 0.08 * preset.headlights, b: 0.05 * preset.headlights });
        continue;
      }
      if (entry.isPlayer) player = car;
      const sim = entry.car;
      interpolate(entry.prev, sim, alpha, pose);
      model.setPose(pose);
      if (!entry.isPlayer) model.setDistance(this.rig.camera.position.distanceTo(model.root.position), this.quality.carDetail);
      const braking = sim.brake > 0.05 || sim.handbrake || (session.phase === 'countdown' && !entry.isPlayer);
      model.setLights({ brake: braking ? 1 : 0, nitro: sim.nitroActive, lampsOn: preset.headlights > 0.3, heat: clamp(sim.brake * sim.speed / 50, 0, 1) }, dt, this.time);
      model.root.visible = !(entry.isPlayer && this.rig.mode === 'hood') && !(sim.ghosted && Math.sin(this.time * 34) > 0.35);
      // Beams of cars behind would only smear light over the lens.
      if (!entry.isPlayer && sim.progress < session.player.car.progress && model.beam) model.beam.visible = false;
      const back = sim.spec.length / 2;
      const k = braking ? 5.5 : 1.3 * preset.headlights;
      carLights.push({ x: pose.x - Math.sin(pose.yaw) * back, y: pose.y + 0.74, z: pose.z - Math.cos(pose.yaw) * back, r: k, g: k * 0.05, b: k * 0.03, isPlayer: entry.isPlayer });
      if (car.beam) {
        car.beam.position.copy(model.root.position);
        car.beam.rotation.copy(model.root.rotation);
        car.beam.material.opacity = 0.34 * preset.headlights;
      }
    }

    const pose = player.pose;
    const camera = this.rig.camera;
    if (session) {
      camera.clearViewOffset();
      this.rig.update(pose, player.entry.car, dt, this.time, options.reducedMotion);
      this.#updateSessionVisuals(session, player, dt, options);
      const sim = player.entry.car;
      this.tailGlow.position.set(pose.x - Math.sin(pose.yaw) * 3.5, pose.y + 0.35, pose.z - Math.cos(pose.yaw) * 3.5);
      this.tailGlow.intensity = (sim.brake > 0.05 || sim.handbrake ? 9 : 1.6) * night;
      this.effects.update(options.paused ? 0 : dt, camera, { x: sim.vx, z: sim.vz });
    } else {
      this.rig.showroom(pose, this.time, options.showroomShift);
      this.tailGlow.intensity = 0;
      this.effects.update(dt, camera, { x: 0, z: 0 });
    }
    this.#aimHeadlights(pose, preset.headlights * (session ? 1 : 0.1));
    this.#nearestLamps(pose);
    this.props.roofs.visible = !session || this.rig.mode !== 'top';
    this.environment.update(camera, pose, options.paused ? 0 : dt, options.reducedMotion);
    const cameraS = this.track.project(pose.x, pose.z, session ? player.entry.car.proj.index : -1).s;
    this.reflections.update(camera.position, cameraS, carLights, this.quality.reflections);

    this.#updateGrade(camera, session && player.entry.car, options);
    if (this.pipeline) this.pipeline.render(dt);
    else this.renderer.render(this.scene, camera);
  }

  #updateGrade(camera, car, { reducedMotion, paused }) {
    if (!this.pipeline) return;
    const u = this.pipeline.grade.uniforms;
    const fast = car && !reducedMotion && !paused && this.rig.mode !== 'top' ? clamp((car.speed - 24) / 60, 0, 1) : 0;
    u.uBlur.value = fast * 0.1 + (fast > 0 ? this.rig.boost * 0.07 : 0);
    u.uFringe.value = reducedMotion ? 0 : this.rig.boost * 0.0028 + fast * 0.001;
    u.uAspect.value = camera.aspect;
    // Where the sun is on screen, and how much of it can shine into the lens.
    const { preset, skyUniforms } = this.environment;
    const sun = (this.sunPoint ??= new THREE.Vector3()).copy(camera.position).addScaledVector(skyUniforms.uSunDir.value, 1000).project(camera);
    const ahead = sun.z < 1 && Math.abs(sun.x) < 1.6 && Math.abs(sun.y) < 1.6;
    const dry = 1 - this.shared.uRain.value;
    u.uSun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, ahead && preset.disc > 1.5 ? dry * clamp(1.9 - Math.max(Math.abs(sun.x), Math.abs(sun.y)), 0, 1) : 0);
    u.uSunColor.value.set(preset.sun);
  }

  #updateSessionVisuals(session, player, dt, options) {
    const sim = player.entry.car;
    const u = this.line.material.uniforms;
    this.line.visible = !!options.showLine && session.phase !== 'finished';
    u.uSpeed.value = sim.speed;
    u.uCarS.value = sim.proj.s;
    u.uGain.value = this.conditions.time === 'day' ? 1.3 : 0.95;
    this.props.gantry.setLights(session.lightsOn, session.phase !== 'countdown' && session.time < 2.5);
    if (session.mode === 'checkpoint') {
      this.arch.root.visible = session.phase === 'racing';
      this.arch.moveTo(session.nextGateS);
    }
    if (!options.paused && dt > 0) {
      for (const { entry, model } of this.cars) {
        const near = entry.isPlayer || Math.abs(entry.car.progress - sim.progress) < 60;
        if (session.phase !== 'countdown') this.effects.car(entry.name, entry.car, dt, near, clamp((this.lampLevel ?? 0) + (this.conditions.time === 'night' ? 0.3 : 0.8), 0, 1));
        if (entry.car.nitroActive && near) this.effects.nitro(entry.car, model.geometry.exhausts);
      }
      if (sim.scraping > 0.5 && sim.speed > 10 && Math.random() < 0.5) this.effects.impact(sim, 0.2, sim.impactSide);
    }
    this.#updateGhost(session, options);
  }

  #updateGhost(session, { showGhost, alpha = 1 }) {
    const ghost = session.ghost;
    this.rivalTag = null;
    const active = showGhost && ghost && session.mode === 'trial' && session.player.lap > 0 && session.phase === 'racing';
    if (!active) {
      if (this.ghostModel) this.ghostModel.root.visible = false;
      return;
    }
    const key = `${ghost.carId}`;
    if (this.ghostKey !== key) {
      this.ghostModel?.dispose();
      this.ghostModel = new CarModel(getCar(ghost.carId), { ghost: true });
      this.scene.add(this.ghostModel.root);
      this.ghostKey = key;
    }
    const time = Math.max(0, session.lapTime + (alpha - 1) / 120);
    const g = ghost.at(time, (this.ghostState ??= {}));
    const p = this.track.toWorld(this.track.fromLapS(g.s), g.d, (this.ghostPoint ??= {}));
    this.ghostModel.root.visible = true;
    this.ghostModel.setPose({
      x: p.x, y: p.y, z: p.z, yaw: p.heading + g.yaw, pitch: Math.atan(p.slope), roll: Math.atan(Math.tan(p.bank)),
      bodyRoll: 0, bodyPitch: 0, wheelSpin: g.s / 0.34, steerAngle: g.steer,
    });
    this.ghostModel.setLights({ brake: g.flags & 1 }, 0, 0);
    const gap = Math.hypot(p.x - session.player.car.x, p.z - session.player.car.z);
    const { veil } = this.ghostModel;
    const { uFade, uSolid, uPower } = veil.uniforms;
    uSolid.value = session.rival ? 0.65 : 0;
    uPower.value = lerp(0.5, 1.5, clamp(this.environment.preset.ambient / 1.8, 0, 1)) * (this.conditions.time === 'night' ? 0.5 : 1);
    veil.depthWrite = !!session.rival; // or the far side of the car would show through the near one
    uFade.value = clamp(gap / 7, session.rival ? 0.3 : 0.12, 1);
    if (!session.rival || gap < 3 || gap > 120) return; // closer, the name would look like the player's own
    const at = (this.tagPoint ??= new THREE.Vector3()).set(p.x, p.y + 1.75, p.z).project(this.rig.camera);
    if (at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1) this.rivalTag = { x: at.x * 0.5 + 0.5, y: 0.5 - at.y * 0.5 };
  }
}
