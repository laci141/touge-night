// Three cameras: chase (default, tuned for keyboard), hood and a tactical top-down view.
// FOV and distance grow with speed and boost; the chase camera looks into the slide during drifts.

import * as THREE from 'three';
import { clamp, damp, lerp, lerpAngle, smoothstep } from '../core/math.js';

export const CAMERA_LABELS = { chase: 'Chase', hood: 'Hood', top: 'Top' };
export const CAMERA_MODES = Object.keys(CAMERA_LABELS);

export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.15, 4200);
    this.mode = 'chase';
    this.orbit = { angle: null, lift: 1.3, far: 1 }; // how the car stands in the garage; null: it sways by itself
    this.reset();
  }

  reset() {
    this.fresh = true;
    this.heading = 0;
    this.pull = 0;
    this.shake = 0;
    this.boost = 0;
    this.accel = 0;
  }

  cycle() {
    this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length];
    this.fresh = true;
    return this.mode;
  }

  kick(strength) {
    this.shake = Math.min(1, this.shake + strength * 0.07);
  }

  update(pose, car, dt, time, reducedMotion) {
    const { camera } = this;
    const speed = car.speed;
    const fast = smoothstep(8, 85, speed);
    this.boost = damp(this.boost, car.nitroActive ? 1 : 0, 5, dt);
    this.accel = damp(this.accel, clamp(car.ax / 12, -1, 1), 4, dt);
    this.shake = damp(this.shake, 0, 5, dt);
    const motion = reducedMotion ? 0.25 : 1;
    const tremble = (this.shake + (fast * fast * 0.05 + this.boost * 0.1)) * motion;
    const jx = Math.sin(time * 71) * Math.sin(time * 37) * tremble;
    const jy = Math.sin(time * 83 + 1) * Math.sin(time * 43) * tremble;
    const travel = speed > 4 ? pose.yaw + clamp(car.slip, -0.9, 0.9) * 0.52 : pose.yaw;
    if (this.fresh) this.heading = travel;
    this.heading = lerpAngle(this.heading, travel, 1 - Math.exp(-lerp(7, 9.5, fast) * dt));

    let fov;
    if (this.mode === 'hood') {
      const f = 0.42;
      const up = 1.02;
      const sin = Math.sin(pose.yaw);
      const cos = Math.cos(pose.yaw);
      camera.position.set(pose.x + sin * f, pose.y + up + Math.sin(pose.pitch) * f + jy * 0.05, pose.z + cos * f);
      camera.rotation.set(pose.pitch * 0.92 - 0.03 + pose.bodyPitch * 0.5 + jy * 0.01, pose.yaw + Math.PI, pose.roll - pose.bodyRoll * 0.7, 'YXZ');
      fov = lerp(66, 92, fast) + this.boost * 9;
    } else if (this.mode === 'top') {
      const height = lerp(40, 66, fast);
      const lead = lerp(6, 24, fast);
      const x = pose.x + Math.sin(this.heading) * lead;
      const z = pose.z + Math.cos(this.heading) * lead;
      camera.position.set(x - Math.sin(this.heading) * height * 0.22, pose.y + height, z - Math.cos(this.heading) * height * 0.22);
      camera.up.set(Math.sin(this.heading), 0, Math.cos(this.heading));
      camera.lookAt(x, pose.y, z);
      camera.up.set(0, 1, 0);
      fov = 50;
    } else {
      this.pull = damp(this.pull, fast * 0.95 + Math.max(0, this.accel) * 0.45 + this.boost * 0.8 - Math.max(0, -this.accel) * 0.4, 4, dt);
      // A portrait phone crops the sides, so step back until the corner exit is visible again.
      const back = (5.55 + this.pull) * (camera.aspect < 1 ? 1.35 : 1);
      const up = 1.86 + this.pull * 0.1 + (camera.aspect < 1 ? 0.45 : 0);
      const slopeLift = -Math.sin(pose.pitch) * back;
      const x = pose.x - Math.sin(this.heading) * back;
      const z = pose.z - Math.cos(this.heading) * back;
      const y = pose.y + up + slopeLift;
      this.height = this.fresh ? y : damp(this.height, y, 14, dt);
      camera.position.set(x + jx * 0.1, this.height + jy * 0.1, z);
      const ahead = 6;
      camera.lookAt(pose.x + Math.sin(this.heading) * ahead, pose.y + 0.95 + Math.sin(pose.pitch) * ahead * 0.9, pose.z + Math.cos(this.heading) * ahead);
      camera.rotateZ(clamp(car.yawRate * 0.012, -0.02, 0.02) * motion);
      fov = lerp(60, 80, fast) + this.boost * 8 + Math.max(0, this.accel) * 2;
    }
    if (camera.aspect < 1) fov = Math.min(100, fov * 1.18);
    camera.fov = this.fresh ? fov : damp(camera.fov, fov, 6, dt);
    camera.updateProjectionMatrix();
    this.fresh = false;
  }

  /** Turns the car in the garage by hand: radians round it, metres up. */
  turn(by, up = 0) {
    const { orbit } = this;
    if (orbit.angle === null) Object.assign(orbit, { angle: this.angle ?? 0.72, lift: this.lift ?? 1.3 });
    orbit.angle += by;
    orbit.lift = clamp(orbit.lift + up, 0.45, 3.2);
  }

  /** Shows one side from a little further away, for the tuning page; null goes back to the slow sway. */
  face(angle, lift = 1.3) {
    Object.assign(this.orbit, { angle, lift, far: angle === null ? 1 : 1.2 });
  }

  /** Slow orbit used behind the menus. `shift` moves the car within the frame (fractions of its size). */
  showroom(pose, time, shift = { x: 0, y: 0 }) {
    const { camera } = this;
    // Left alone it sways about the front; once turned by hand it stays where it was put.
    const { orbit } = this;
    const dt = Math.min(0.1, Math.max(0, time - (this.shownAt ?? time)));
    this.shownAt = time;
    const wanted = orbit.angle ?? 0.72 + Math.sin(time * 0.11) * 0.5;
    this.angle = lerpAngle(this.angle ?? wanted, wanted, 1 - Math.exp(-9 * dt));
    this.lift = damp(this.lift ?? 1.3, orbit.angle === null ? 1.3 + Math.sin(time * 0.17) * 0.15 : orbit.lift, 9, dt);
    const a = pose.yaw + this.angle;
    this.far = damp(this.far ?? 1, orbit.far, 6, dt);
    const r = 6.2 * this.far;
    camera.position.set(pose.x + Math.sin(a) * r, pose.y + this.lift, pose.z + Math.cos(a) * r);
    camera.up.set(0, 1, 0);
    camera.lookAt(pose.x, pose.y + 0.62, pose.z);
    // Slim phones look wider, so that a whole car seen from the side fits between the edges.
    camera.fov = camera.aspect < 1 ? Math.max(66, Math.atan(0.39 / camera.aspect) * 360 / Math.PI) : 44;
    const h = 1000 / camera.aspect;
    camera.setViewOffset(1000, h, shift.x * 1000, shift.y * h, 1000, h);
    camera.updateProjectionMatrix();
    this.fresh = true;
  }
}
