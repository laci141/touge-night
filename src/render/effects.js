// Particles (smoke, spray, sparks), rain streaks and skid marks. Fixed-size pools, no allocation per frame.

import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { glowTexture, smokeTexture } from './textures.js';

const PARTICLE_VERTEX = `
  attribute vec3 iPos; attribute vec4 iColor; attribute vec3 iShape; varying vec2 vUv; varying vec4 vColor;
  void main(){
    vUv = uv; vColor = iColor;
    vec4 mv = modelViewMatrix * vec4(iPos, 1.);
    float c = cos(iShape.y), s = sin(iShape.y);
    vec2 p = mat2(c, s, -s, c) * position.xy; p.y *= iShape.z;
    mv.xy += p * iShape.x; gl_Position = projectionMatrix * mv;
  }`;
const PARTICLE_FRAGMENT = `
  uniform sampler2D uMap; varying vec2 vUv; varying vec4 vColor;
  void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(vColor.rgb, vColor.a * t.a); if (gl_FragColor.a < .003) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

class ParticlePool {
  constructor(capacity, texture, additive) {
    this.capacity = capacity;
    this.items = Array.from({ length: capacity }, () => ({ life: 0 }));
    this.cursor = 0;
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos);
    g.setAttribute('iColor', this.color);
    g.setAttribute('iShape', this.shape);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX, fragmentShader: PARTICLE_FRAGMENT, uniforms: { uMap: { value: texture } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 5;
    g.instanceCount = 0;
  }

  emit(p) {
    Object.assign(this.items[this.cursor], { age: 0, grow: 0, drag: 0, gravity: 0, stretch: 1, spin: 0, angle: 0, fadeIn: 0, ...p });
    this.cursor = (this.cursor + 1) % this.capacity;
  }

  update(dt) {
    let n = 0;
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.age += dt;
      if (p.age >= p.life) { p.life = 0; continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.angle += p.spin * dt;
      const t = p.age / p.life;
      const fade = (p.fadeIn ? Math.min(1, t / p.fadeIn) : 1) * (1 - t) ** 1.3;
      this.pos.setXYZ(n, p.x, p.y, p.z);
      this.color.setXYZW(n, p.r, p.g, p.b, p.a * fade);
      this.shape.setXYZ(n, p.size + p.grow * p.age, p.angle, p.stretch);
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    if (n) this.pos.needsUpdate = this.color.needsUpdate = this.shape.needsUpdate = true;
  }
}

class SkidMarks {
  constructor(capacity = 900) {
    this.capacity = capacity;
    this.cursor = 0;
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.alpha = new THREE.BufferAttribute(new Float32Array(capacity * 4), 1).setUsage(THREE.DynamicDrawUsage);
    const index = new Uint16Array(capacity * 6);
    for (let i = 0; i < capacity; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('aAlpha', this.alpha);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: `attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(.004, .004, .005, vA); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.last = new Map();
  }

  add(key, x, y, z, nx, nz, strength) {
    const previous = this.last.get(key);
    const w = 0.12;
    const now = { x, y: y + 0.018, z, nx, nz, strength };
    if (strength <= 0.02) { this.last.delete(key); return; }
    if (previous) {
      const gap = Math.hypot(x - previous.x, z - previous.z);
      if (gap < 0.35) return;
      if (gap < 4) {
        const v = this.cursor * 4;
        const q = [previous, now];
        q.forEach((p, k) => {
          this.position.setXYZ(v + k * 2, p.x + p.nx * w, p.y, p.z + p.nz * w);
          this.position.setXYZ(v + k * 2 + 1, p.x - p.nx * w, p.y, p.z - p.nz * w);
          this.alpha.setX(v + k * 2, p.strength);
          this.alpha.setX(v + k * 2 + 1, p.strength);
        });
        this.cursor = (this.cursor + 1) % this.capacity;
        this.position.needsUpdate = this.alpha.needsUpdate = true;
      }
    }
    this.last.set(key, now);
  }

  clear() {
    this.alpha.array.fill(0);
    this.alpha.needsUpdate = true;
    this.last.clear();
  }
}

class Rain {
  constructor(shared, count = 5200) {
    const position = new Float32Array(count * 6);
    const end = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const p = [Math.random(), Math.random(), Math.random()];
      position.set([...p, ...p], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.uniforms = { uTime: shared.uTime, uEye: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color('#9fb4cc') }, uAlpha: { value: 0.2 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uEye, uWind; varying float vA;
        void main(){
          vec3 box = vec3(34., 16., 34.); vec3 fall = vec3(1.4, -15., .7);
          vec3 p = position * box + fall * uTime;
          p = mod(p - uEye + box * .5, box) - box * .5 + uEye;
          float d = length(p - uEye);
          p += (fall - uWind) * .026 * aEnd;
          vA = (1. - aEnd * .75) * smoothstep(1.2, 4., d) * (1. - smoothstep(11., 17., d));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `uniform vec3 uTint; uniform float uAlpha; varying float vA; void main(){ gl_FragColor = vec4(uTint, vA * uAlpha); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }
}

export class Effects {
  constructor(scene, shared) {
    this.smoke = new ParticlePool(420, smokeTexture(), false);
    this.sparks = new ParticlePool(260, glowTexture(), true);
    this.skids = new SkidMarks();
    this.rain = new Rain(shared);
    this.shared = shared;
    this.budget = new Map();
    scene.add(this.smoke.mesh, this.sparks.mesh, this.skids.mesh, this.rain.mesh);
  }

  reset(brightness) {
    this.skids.clear();
    for (const p of [...this.smoke.items, ...this.sparks.items]) p.life = 0;
    this.brightness = brightness;
  }

  /** Emits tire smoke, spray and skid marks for one car. `lit` is the local light level, 0..1. */
  car(key, car, dt, near, lit) {
    const wet = this.shared.uWet.value;
    const rain = this.shared.uRain.value;
    const { spec } = car;
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    const slide = clamp((Math.abs(car.slip) - 0.1) * 3.2, 0, 1) * clamp(car.speed / 10, 0, 1);
    const scrub = Math.max(slide, car.handbrake && car.speed > 5 ? 0.6 : 0, car.wheelSlip * 0.35 * (car.speed < 22 ? 1 : 0));
    const spray = (rain * 1 + wet * 0.22) * clamp((car.speed - 12) / 42, 0, 1);
    const due = (this.budget.get(key) ?? 0) + dt * (near ? 1 : 0.4) * (scrub * 58 * (1 - wet * 0.45) + spray * 74);
    let count = Math.floor(due);
    this.budget.set(key, due - count);
    const light = (0.1 + 0.9 * lit) * this.brightness;
    for (const side of [-1, 1]) {
      const x = car.x - sin * (spec.wheelbase / 2) + cos * side * (spec.width / 2 - 0.16);
      const z = car.z - cos * (spec.wheelbase / 2) - sin * side * (spec.width / 2 - 0.16);
      this.skids.add(`${key}${side}`, x, car.y - Math.tan(car.roll) * side * (spec.width / 2), z, cos, -sin, Math.min(0.62, scrub * 0.8) * (1 - rain * 0.7));
      if (count > 0 && (count > 1 || side === (Math.random() < 0.5 ? -1 : 1))) {
        count--;
        const isSpray = Math.random() * (scrub + spray) < spray;
        const shade = (isSpray ? 0.42 : 0.6) * light;
        this.smoke.emit({
          x: x + (Math.random() - 0.5) * 0.3, y: car.y + 0.14, z: z + (Math.random() - 0.5) * 0.3,
          vx: car.vx * (isSpray ? 0.42 : 0.16) + (Math.random() - 0.5) * 2, vy: isSpray ? 1.5 + Math.random() * 1.6 : 0.7 + Math.random() * 0.8,
          vz: car.vz * (isSpray ? 0.42 : 0.16) + (Math.random() - 0.5) * 2,
          r: shade, g: shade * 1.01, b: shade * 1.05, a: isSpray ? 0.34 : 0.44, size: isSpray ? 0.5 : 0.55, grow: isSpray ? 3.6 : 2.7,
          life: isSpray ? 0.55 + Math.random() * 0.35 : 0.9 + Math.random() * 0.8, drag: 1.8, spin: (Math.random() - 0.5) * 2, angle: Math.random() * 6, gravity: isSpray ? 2.6 : -0.2, fadeIn: 0.12,
        });
      }
    }
  }

  impact(car, strength, side) {
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    const n = Math.min(36, Math.round(4 + strength * 3));
    for (let i = 0; i < n; i++) {
      const along = (Math.random() - 0.3) * car.spec.length;
      this.sparks.emit({
        x: car.x + sin * along * 0.5 + cos * side * car.halfWidth, y: car.y + 0.35 + Math.random() * 0.35, z: car.z + cos * along * 0.5 - sin * side * car.halfWidth,
        vx: car.vx * 0.55 - cos * side * Math.random() * 3 + (Math.random() - 0.5) * 4, vy: Math.random() * 3.6, vz: car.vz * 0.55 + sin * side * Math.random() * 3 + (Math.random() - 0.5) * 4,
        r: 5, g: 2.1 + Math.random(), b: 0.5, a: 1, size: 0.05 + Math.random() * 0.06, life: 0.25 + Math.random() * 0.45, gravity: 11, drag: 0.6,
      });
    }
  }

  nitro(car, exhausts) {
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    for (const e of exhausts) {
      if (Math.random() > 0.6) continue;
      this.sparks.emit({
        x: car.x + sin * e.z + cos * e.x, y: car.y + e.y, z: car.z + cos * e.z - sin * e.x,
        vx: car.vx - sin * 7, vy: 0.4, vz: car.vz - cos * 7, r: 0.7, g: 1.1, b: 3.2, a: 0.7, size: 0.16, grow: 1.3, life: 0.14 + Math.random() * 0.1,
      });
    }
  }

  update(dt, camera, velocity) {
    this.smoke.update(dt);
    this.sparks.update(dt);
    const raining = this.shared.uRain.value > 0;
    this.rain.mesh.visible = raining;
    if (raining) {
      this.rain.uniforms.uEye.value.copy(camera.position);
      this.rain.uniforms.uWind.value.set(velocity.x, 0, velocity.z);
    }
  }
}
