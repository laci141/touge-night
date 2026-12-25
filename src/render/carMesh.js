// Puts a drivable car together: body, wheels, lights, flames, shadow. Bodies are built
// from photographs (photoCar.js); the wheels come from a simplified CC BY model (carBody.js).
// Local axes: +Z forward, +Y up, +X left. Origin on the ground in the middle of the car.

import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { getTexture } from './assets.js';
import { tunedParts } from './carBody.js';
import { photoPaint } from './photoCar.js';
import { surface } from './surface.js';
import { stripeTexture } from './textures.js';
import { RIM_COLORS, STOCK, STRIPE_COLORS, STRIPES } from './tuning.js';

export function applyFinish(material, color, finish, { ownStripes = false } = {}) {
  material.map?.dispose();
  material.map = null;
  const isLight = new THREE.Color(color).getHSL({}).l > 0.55;
  if (finish === 'stripes' && !ownStripes) {
    material.map = stripeTexture(color, isLight ? '#16181c' : '#f1efe9');
    material.color.set('#ffffff');
  } else {
    material.color.set(color);
  }
  const matte = finish === 'matte';
  material.metalness = matte ? 0.1 : finish === 'metallic' ? 0.62 : 0.25;
  material.roughness = matte ? 0.62 : finish === 'metallic' ? 0.34 : 0.4;
  if ('clearcoat' in material) { // simpler kinds have no lacquer, and asking for it breaks their shader
    material.clearcoat = matte ? 0 : 1;
    material.clearcoatRoughness = 0.06;
  }
  material.envMapIntensity = matte ? 0.7 : 1.15;
}

/** Sky light catching the edges of the bodywork. Shared by all cars and set from the time of day. */
export const RIM_LIGHT = { value: new THREE.Color(0, 0, 0) };

/** Faint light from the camera at night: without it the backs of the cars ahead are black shapes with lamps. */
export const FILL_LIGHT = { value: new THREE.Color(0, 0, 0) };

/** What cars mirror; made by the environment whenever time or weather change. */
export const CAR_SKY = { texture: null, power: 1, color: { value: new THREE.Color() } };

/** Adds the rim light on top of whatever the material already does to its shader. */
function withRimLight(material, name = '') {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uRimLight = RIM_LIGHT;
    shader.uniforms.uFillLight = FILL_LIGHT;
    shader.uniforms.uShine = CAR_SKY.color;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimLight, uFillLight, uShine;')
      .replace('#include <opaque_fragment>', `
        // A low sun or a pair of headlights would lay one cream-coloured sheet over a whole bonnet.
        vec3 glint = reflectedLight.directSpecular, others = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
        outgoingLight *= 1. - .65 * dot(glint, vec3(.33)) / max(dot(glint + others, vec3(.33)), .0001);
        // Only where the body bends (bend = turn of the surface per metre): lines stand out, while flat bonnets and
        // windows seen at a low angle keep their colour instead of turning milky. Hard edges between two parts are left out.
        // The shape of the body counts, not the panel gaps of the photo: those broke the line into dashes.
        float rimEdge = 1. - saturate(dot(normal, normalize(vViewPosition)));
        float bend = length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-4);
        rimEdge = pow(max(rimEdge, .0001), 2.4) * (.07 + 1.5 * smoothstep(1.6, 7., bend) * (1. - smoothstep(12., 24., bend)));
        outgoingLight += uRimLight * rimEdge * smoothstep(-.5, .5, normal.y);
        float faced = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += uFillLight * (diffuseColor.rgb + .02) * faced * (.35 + .65 * faced);
        #ifdef PLAIN
        // No mirror on Basic: a touch of sky on what faces it, more at a low angle, keeps paint from looking like chalk.
        float skyward = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix).y;
        outgoingLight = outgoingLight * .8 + uShine * smoothstep(-.15, .5, skyward) * (.05 + .5 * pow(max(1. - faced, .0001), 4.));
        #endif
        // Headlights and the sun may not burn the paint out: above .5 the light is pressed together and stays below 1,
        // where glow begins. Lamps are not touched.
        vec3 lampLight = totalEmissiveRadiance; vec3 bodyLight = max(outgoingLight - lampLight, 0.);
        float peak = max(max(bodyLight.r, bodyLight.g), max(bodyLight.b, .0001));
        float held = peak <= .5 ? peak : .5 + .48 * (1. - exp(-(peak - .5) / .75));
        outgoingLight = bodyLight * (held / peak) + lampLight;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `rim${name}`;
  return material;
}

const FLAME_SHADER = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uPower; uniform float uTime; varying vec2 vUv;
    void main(){
      float along = 1.0 - vUv.y;                 // 0 at the pipe, 1 at the tip
      float flick = 0.82 + 0.18 * sin(uTime * 91.0 + along * 21.0) * sin(uTime * 53.0);
      float body = smoothstep(1.0, 0.0, along / max(0.05, uPower * flick));
      vec3 hot = mix(vec3(0.35, 0.62, 2.4), vec3(2.6, 1.0, 0.28), smoothstep(0.12, 0.7, along));
      gl_FragColor = vec4(hot * body * (1.6 + 1.4 * (1.0 - along)), body);
    }`,
};

const RIMS = { hatch: '#c4c6c8', coupe: '#8e9297', gt: '#d5d8dc', hyper: '#4a4d52', rally: '#eceae4', falke: '#c4c6c8', fiamma: '#7d8186', raiden: '#4a4d52', colosse: '#c9ccd0', outlaw: '#9a9da1' };

export class CarModel {
  constructor(spec, { color, finish = 'metallic', ghost = false, shadowTexture = null, simple = false, tune = STOCK } = {}) {
    this.spec = spec;
    this.isGhost = ghost;
    this.geometry = tunedParts(spec, tune);
    this.tune = tune;
    this.root = new THREE.Group();   // follows the road surface
    this.sprung = new THREE.Group(); // adds body roll and pitch
    this.root.add(this.sprung);
    this.materials = [];
    this.ownGeometry = [];
    this.wheels = [];
    // On Low the lacquer layer goes: it is the most expensive part of the paint.
    this.simple = simple;
    if (ghost) this.#buildGhost();
    else this.#build(color ?? spec.body.colors[0], finish, shadowTexture);
  }

  #make(Type, options) {
    // Without lacquer the plain material looks the same and has less to work out.
    if (this.simple && Type === THREE.MeshPhysicalMaterial) {
      Type = THREE.MeshStandardMaterial;
      options = { ...options };
      delete options.clearcoat;
      delete options.clearcoatRoughness;
    }
    const lit = Type === THREE.MeshStandardMaterial || Type === THREE.MeshPhysicalMaterial;
    const material = lit ? surface(options, Type) : new Type(options);
    if (this.simple && lit) material.defines = { ...material.defines, LITE: '' };
    this.materials.push(material);
    return material;
  }

  #add(geometry, material, parent = this.sprung, cast = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast && !this.isGhost;
    parent.add(mesh);
    return mesh;
  }

  #buildGhost() {
    const veil = this.#make(THREE.ShaderMaterial, {
      // Your own ghost is a glow (uSolid 0). A friend's is a blue car that covers the road by uSolid.
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uColor: { value: new THREE.Color('#8fdcff') }, uFade: { value: 1 }, uSolid: { value: 0 }, uPower: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uFade, uSolid, uPower; varying vec3 vN; varying vec3 vV;
        void main(){ float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.001, 1.0), 2.2); 
          vec3 body = vec3(.07, .3, .62) * (.45 + .75 * clamp(vN.y, 0., 1.)) + uColor * rim * .5;
          gl_FragColor = uSolid > 0. ? vec4(body * uPower, 1.) * uSolid * uFade : vec4(uColor * (0.05 + rim * 0.75), 0.) * uFade; }`,
    });
    this.veil = veil;
    this.tail = this.#make(THREE.MeshBasicMaterial, { color: '#ff5a4a', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    const { body, tail } = this.geometry;
    for (const key of ['paint', 'trim', 'glass']) if (body[key]) this.#add(body[key], veil);
    if (tail) this.#add(tail, this.tail);
    this.#addWheels({ tyre: veil, rim: veil });
  }

  #build(color, finish, shadowTexture) {
    const { spec, geometry: g } = this;
    const make = (Type, options) => this.#make(Type, options);
    this.brake = { value: 0 };
    this.lamps = { value: 0 };
    const map = getTexture(`car-${g.photo}.webp`);
    const mask = getTexture(`car-${g.photo}-mask.webp`);
    const photo = g.photo && map && mask;

    const paint = make(THREE.MeshPhysicalMaterial, {});
    applyFinish(paint, color, finish, { ownStripes: !!photo });
    if (photo) {
      const uniforms = photoPaint(paint, { id: g.photo, map, mask, width: spec.width, brake: this.brake, lamps: this.lamps });
      const { stripe, stripeColor } = this.tune;
      uniforms.uStripe.value = stripe !== 'none' ? Object.keys(STRIPES).indexOf(stripe) : finish === 'stripes' ? 1 : 0;
      if (STRIPE_COLORS[stripeColor][1]) uniforms.uStripeColor.value.set(STRIPE_COLORS[stripeColor][1]);
    }
    withRimLight(paint, photo ? '-photo' : '');
    const trim = withRimLight(make(THREE.MeshPhysicalMaterial, { color: '#15171a', metalness: 0.4, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 }));
    const dark = withRimLight(make(THREE.MeshStandardMaterial, { color: '#24272b', roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }));
    const metal = make(THREE.MeshStandardMaterial, { color: '#a9adb3', metalness: 1, roughness: 0.25, side: THREE.DoubleSide });
    this.tail = make(THREE.MeshStandardMaterial, { color: '#2a0303', emissive: '#ff1a10', roughness: 0.3, side: THREE.DoubleSide });
    this.head = make(THREE.MeshStandardMaterial, { color: '#20242a', emissive: '#e9f2ff', roughness: 0.2 });
    const materials = {
      paint, trim, dark,
      interior: () => make(THREE.MeshStandardMaterial, { color: '#17181b', roughness: 0.85 }),
      seats: () => make(THREE.MeshStandardMaterial, { color: '#6d1418', roughness: 0.75 }),
      glass: () => make(THREE.MeshPhysicalMaterial, { color: '#0a0e13', roughness: 0.03, transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false }),
      head: this.head,
    };
    for (const [key, geometry] of Object.entries(g.body)) {
      const material = typeof materials[key] === 'function' ? materials[key]() : materials[key];
      const mesh = this.#add(geometry, material, this.sprung, ['paint', 'trim', 'dark'].includes(key));
      if (key === 'glass') mesh.renderOrder = 4;
      if (key === 'paint') this.shell = mesh;
    }
    this.small = [];
    // Bolt-on painted parts share the colour but not the photo or the stripes.
    if (g.painted || g.popups) {
      const plain = withRimLight(make(THREE.MeshPhysicalMaterial, {}));
      applyFinish(plain, color, finish === 'stripes' ? 'solid' : finish);
      if (g.painted) this.small.push(this.#add(g.painted, plain));
      if (g.popups) {
        this.popups = new THREE.Group();
        this.sprung.add(this.popups);
        for (const { shell, frame, lens } of g.popups) { this.#add(shell, plain, this.popups); this.#add(frame, dark, this.popups, false); this.#add(lens, this.head, this.popups, false); }
        this.popupLift = 0;
      }
    }
    if (g.tail) this.#add(g.tail, this.tail, this.sprung, false);
    if (g.pipes) this.small.push(this.#add(g.pipes, metal, this.sprung, false));
    if (g.fittings) this.small.push(this.#add(g.fittings, dark));
    if (g.aero) this.#add(g.aero, this.carbon());

    // The wheel's own photograph; a little light of its own keeps the spokes visible in the shade of the arch.
    this.face = photo ? withRimLight(make(THREE.MeshStandardMaterial, { map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.1, metalness: 0.3, roughness: 0.42 })) : null;
    this.disc = make(THREE.MeshStandardMaterial, { color: '#7a7f85', metalness: 0.9, roughness: 0.4, emissive: '#ff3a08', emissiveIntensity: 0 });
    if (this.simple) for (const m of this.materials) if (m.clearcoat) m.clearcoat = 0;
    const tyre = make(THREE.MeshStandardMaterial, { color: '#17181a', roughness: 0.86 });
    this.#addWheels({
      tyre,
      face: this.face,
      rim: make(THREE.MeshStandardMaterial, { color: this.tune.rim === 'stock' ? RIMS[spec.body.shape] : RIM_COLORS[this.tune.rimColor][1], metalness: this.tune.rimColor === 'white' ? 0.2 : 0.8, roughness: 0.3 }),
      rimDark: make(THREE.MeshStandardMaterial, { color: '#1b1d20', metalness: 0.8, roughness: 0.35 }),
      disc: this.disc,
      caliper: make(THREE.MeshStandardMaterial, { color: '#c4212b', roughness: 0.4 }),
    });
    this.#addDistant(paint, tyre);
    this.#addFlames();
    if (shadowTexture) this.#addShadow(shadowTexture);
  }

  /** Dark carbon for splitter, blades and wing. Lying flat under the open sky it would turn white with a normal mirror. */
  carbon() {
    const material = withRimLight(this.#make(THREE.MeshStandardMaterial, { color: '#191b1e', roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
    material.userData.mirror = 0.3;
    return material;
  }

  #addWheels(materials) {
    const { wheel, wheelX, axleZ, radius } = this.geometry;
    for (const [front, side] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * wheelX[front], radius, axleZ[front]);
      const spin = new THREE.Group();
      const turning = new THREE.Group();
      const fixed = new THREE.Group();
      turning.rotation.y = fixed.rotation.y = side > 0 ? 0 : Math.PI;
      spin.add(turning);
      pivot.add(spin, fixed);
      for (const [key, geometry] of Object.entries(wheel)) {
        if (materials[key]) this.#add(geometry, materials[key], key === 'caliper' ? fixed : turning, key === 'tyre');
      }
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, front: !!front });
    }
  }

  /** Coarse stand-ins for a car further away; see setDistance. */
  #addDistant(paint, tyre) {
    const { shell, tyres, faces } = this.geometry.distant;
    this.near = [this.shell, ...this.wheels.map((w) => w.pivot)];
    this.far = [this.#add(shell, paint), this.#add(tyres, tyre, this.root)];
    if (faces && this.face) this.far.push(this.#add(faces, this.face, this.root, false));
    for (const o of this.far) o.visible = false;
  }

  /** Swaps full detail for the stand-ins beyond `limit` metres. Mirrors, pipes and wheel arches go at one and a half times that. */
  setDistance(metres, limit) {
    if (!this.far) return;
    const away = metres > limit * (this.away ? 0.92 : 1); // a little slack, so it does not flicker at the border
    const tiny = metres > limit * 1.5 * (this.tiny ? 0.92 : 1);
    if (away !== !!this.away) {
      for (const o of this.near) o.visible = !away;
      for (const o of this.far) o.visible = away;
    }
    if (tiny !== !!this.tiny) for (const o of this.small) o.visible = !tiny;
    this.away = away;
    this.tiny = tiny;
  }

  #addFlames() {
    this.flameUniforms = { uPower: { value: 0 }, uTime: { value: 0 } };
    const material = this.#make(THREE.ShaderMaterial, {
      ...FLAME_SHADER, uniforms: this.flameUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const geometry = new THREE.ConeGeometry(0.075, 1.05, 12, 6, true).translate(0, 0.525, 0).rotateX(-Math.PI / 2);
    this.ownGeometry.push(geometry);
    this.flames = this.geometry.exhausts.map((p) => {
      const mesh = this.#add(geometry, material, this.sprung, false);
      mesh.position.copy(p);
      mesh.visible = false;
      return mesh;
    });
    this.flamePower = 0;
  }

  #addShadow(map) {
    const { width, length } = this.spec;
    const geometry = new THREE.PlaneGeometry(width * 1.5, length * 1.22).rotateX(-Math.PI / 2);
    this.ownGeometry.push(geometry);
    const material = this.#make(THREE.MeshBasicMaterial, { map, color: '#000', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const blob = this.#add(geometry, material, this.root, false);
    blob.position.y = 0.025;
    blob.renderOrder = 1;
  }

  setPose(p) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(-p.pitch, p.yaw, -p.roll, 'YXZ');
    this.sprung.rotation.set(-p.bodyPitch, 0, p.bodyRoll);
    for (const wheel of this.wheels) {
      wheel.pivot.rotation.y = wheel.front ? p.steerAngle : 0;
      wheel.spin.rotation.x = p.wheelSpin;
    }
  }

  setLights({ brake = 0, nitro = false, lampsOn = true, heat = 0 }, dt, time) {
    if (this.isGhost) {
      this.tail.opacity = brake ? 0.9 : 0.35;
      return;
    }
    if (this.sky !== CAR_SKY.texture) {
      this.sky = CAR_SKY.texture;
      for (const m of this.materials) if (m.isMeshStandardMaterial) { m.envMap = this.sky; m.envMapIntensity = CAR_SKY.power * (m.userData.mirror ?? 1); }
    }
    const red = brake > 0.05 ? 9 : lampsOn ? 1.7 : 0.35;
    const white = lampsOn ? 2.6 : 1.2;
    this.tail.emissiveIntensity = red;
    this.head.emissiveIntensity = white;
    this.brake.value = red;
    this.lamps.value = white * 0.62;
    if (this.face) this.face.emissiveIntensity = lampsOn ? 0.24 : 0.1;
    if (this.glare) this.glare.value = brake > 0.05 ? 1 : lampsOn ? 0.4 : 0;
    if (this.beam) this.beam.visible = lampsOn;
    if (this.popups) {
      this.popupLift = clamp(this.popupLift + (lampsOn ? 1 : -1) * Math.min(dt, 0.1) * 2.2, 0, 1);
      this.popups.position.y = (this.popupLift - 1) * this.geometry.popups[0].drop;
      this.popups.visible = this.popupLift > 0.02 && !this.tiny;
    }
    this.disc.emissiveIntensity = heat * 1.6;
    this.flamePower += ((nitro ? 1 : 0) - this.flamePower) * Math.min(1, dt * 14);
    this.flameUniforms.uPower.value = this.flamePower;
    this.flameUniforms.uTime.value = time;
    for (const flame of this.flames) flame.visible = this.flamePower > 0.03;
  }

  /** Body geometry is cached per car type and shared; only per-instance resources are freed here. */
  dispose() {
    this.root.removeFromParent();
    this.ownGeometry.forEach((geometry) => geometry.dispose());
    for (const m of this.materials) {
      if (m.map && m.map.isCanvasTexture) m.map.dispose();
      m.dispose();
    }
  }
}
