import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp } from './shared/geo';
import { bar, box, dye, rod } from './scene/models';
import type { World } from './world';

export interface Input { go: number; brake: number; turn: number; sprint: boolean }

const EYE = 1.62, G = 9.81;

/** You, on the bike. */
export class Rider {
  x = 0; y = 0; z = 0; yaw = 0; v = 0;
  steer = 0; lean = 0; slope = 0; phase = 0; ridden = 0; deck = false; bump = 0;
  /** Still looking where the place wants you to look; ends with the first push on the pedals. */
  gazing = false;
  /** Feet on the ground: on a hill the bike waits until you set off. */
  waiting = false;
  /** Moves with the bike; the camera inside it can look around by itself. */
  readonly rig = new THREE.Group();
  readonly look = { yaw: 0, pitch: 0 };
  private front = new THREE.Group();
  private screen = document.createElement('canvas'); private shown = ''; private map: THREE.CanvasTexture;

  constructor(readonly camera: THREE.PerspectiveCamera) {
    this.rig.rotation.order = camera.rotation.order = 'YXZ';
    this.rig.add(camera, this.front);
    this.screen.width = 256; this.screen.height = 128;
    this.map = new THREE.CanvasTexture(this.screen);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.build();
  }

  private build() {
    const metal = 0x2a2d30, silver = 0xb8bcc0, coat = 0xf0ae16, coatDark = 0xc98c0d, glove = 0x26292b, grip = 0x5a3c28;
    const parts: THREE.BufferGeometry[] = [], cable = (p: number[][], r: number, c: number) => dye(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...(q as [number, number, number])))), 28, r, 7), c);
    // Everything is measured from the steering axis.
    parts.push(cable([[-0.33, 0.012, 0.13], [-0.2, 0.012, 0.08], [-0.09, -0.004, 0.012], [0, -0.008, 0], [0.09, -0.004, 0.012], [0.2, 0.012, 0.08], [0.33, 0.012, 0.13]], 0.0125, silver));
    parts.push(dye(bar([0, -0.01, 0], [0, -0.2, 0.03], 0.018), metal), dye(box(0.05, 0.045, 0.07, 0, -0.008, 0.01), metal), dye(bar([0, -0.2, 0.03], [0, -0.62, -0.13], 0.028, 0.03), 0x1f5a45));
    for (const s of [-1, 1]) {
      parts.push(dye(bar([0.235 * s, 0.012, 0.094], [0.365 * s, 0.012, 0.143], 0.0175), grip), dye(bar([0.365 * s, 0.012, 0.143], [0.372 * s, 0.012, 0.146], 0.02), silver));
      parts.push(dye(box(0.03, 0.026, 0.03, 0.205 * s, 0.006, 0.07), metal), dye(bar([0.205 * s, 0.0, 0.055], [0.33 * s, -0.012, 0.082], 0.0055), silver));
      parts.push(cable([[0.2 * s, 0.004, 0.055], [0.15 * s, 0.05, -0.05], [0.06 * s, 0.0, -0.09], [0.02 * s, -0.2, -0.04]], 0.0035, 0x151617));
      // A glove around the grip, and the sleeve of a rain jacket.
      const hx = 0.297 * s, hz = 0.117, turn = -0.36 * s;
      const hand: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) hand.push(dye(new THREE.TorusGeometry(0.0285, 0.0118, 7, 12, 4.1).rotateY(Math.PI / 2).rotateX(-1.1).translate((i - 1.5) * 0.0225, 0, 0), glove));
      hand.push(dye(new THREE.SphereGeometry(0.047, 14, 10).scale(1.02, 0.56, 0.98).translate(0, 0.019, 0.036), glove));
      hand.push(dye(new THREE.CapsuleGeometry(0.0125, 0.038, 4, 8).rotateZ(Math.PI / 2 - 0.3 * s).translate(-0.045 * s, -0.012, 0.022), glove));
      for (let i = 0; i < 3; i++) hand.push(dye(new THREE.SphereGeometry(0.0085, 7, 6).scale(1, 0.6, 1).translate((i - 1) * 0.023, 0.037, 0.006), 0x43484a));
      hand.push(dye(bar([0, 0.012, 0.07], [0.012 * s, -0.002, 0.112], 0.03, 0.033, 12), glove));
      hand.push(dye(bar([0.012 * s, -0.002, 0.1], [0.018 * s, -0.008, 0.128], 0.043, 0.045, 16), coatDark));
      hand.push(dye(bar([0.018 * s, -0.008, 0.125], [0.115 * s, -0.17, 0.45], 0.045, 0.075, 16), coat));
      parts.push(...hand.map((h) => h.rotateY(turn).translate(hx, 0.012, hz)));
    }
    // A bell, a light, a fender and the wheel.
    parts.push(dye(new THREE.SphereGeometry(0.026, 16, 8, 0, 6.3, 0, 1.6).translate(-0.135, 0.024, 0.036), 0xd6a640), dye(rod(0.004, 0.004, 0.012, -0.135, 0.046, 0.036), 0xd6a640));
    parts.push(dye(new THREE.CylinderGeometry(0.03, 0.024, 0.07, 16).rotateX(Math.PI / 2).translate(0, -0.075, -0.06), metal));
    const wheel = new THREE.Vector3(0, -0.92, -0.26);
    parts.push(dye(new THREE.TorusGeometry(0.325, 0.021, 8, 40).rotateY(Math.PI / 2).translate(wheel.x, wheel.y, wheel.z), 0x17181a), dye(new THREE.TorusGeometry(0.375, 0.026, 6, 28, 2.3).scale(1, 1, 0.55).rotateY(Math.PI / 2).rotateX(-0.5).translate(wheel.x, wheel.y, wheel.z), 0x1f5a45));
    parts.push(dye(box(0.084, 0.012, 0.056, 0, 0.026, 0.0), 0x16181a));
    const solid = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.9 }));
    solid.receiveShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.044), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    face.rotation.x = -Math.PI / 2 + 0.28; face.position.set(0, 0.039, 0.002);
    this.front.add(solid, face);
    this.front.position.set(0, -0.375, -0.8);
    this.front.rotation.order = 'YXZ';
    this.front.traverse((o) => { o.frustumCulled = false; });
  }

  put(x: number, z: number, yaw: number, world: World, look = yaw) {
    Object.assign(this, { x, z, yaw, v: 0, steer: 0, lean: 0 });
    this.y = world.land(x, z);
    this.look.yaw = clamp(Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)), -1.7, 1.7);
    this.look.pitch = 0;
    this.gazing = this.waiting = true;
    this.pose(0);
  }

  update(dt: number, i: Input, world: World) {
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const a = world.floor(this.x + fx * 0.8, this.z + fz * 0.8, this.y + 0.5).y, b = world.floor(this.x - fx * 0.8, this.z - fz * 0.8, this.y + 0.5).y;
    const slope = clamp(Math.atan2(a - b, 1.6), -0.45, 0.45);
    this.slope += (slope - this.slope) * Math.min(1, dt * 6);

    // An electric bike: it helps up hills, so that every street can be climbed.
    const power = i.go * (i.sprint ? 800 : 480), mass = 92, slow = Math.max(this.v, 1.6);
    let push = Math.min(3, power / (mass * slow)) - 0.0042 * this.v * Math.abs(this.v) - 0.05 * Math.sign(this.v) - G * Math.sin(this.slope) * (this.slope > 0 ? 0.42 : 0.72);
    if (i.go && this.v < 2.4) push = Math.max(push, 0.9);
    if (i.brake) push = this.v > 0.15 ? push - 6.4 * i.brake : this.v > -1.3 ? -1.4 : 0;
    else if (!i.go && Math.abs(this.v) < 0.4 && Math.abs(this.slope) < 0.12) { this.v *= Math.max(0, 1 - dt * 5); push = 0; }
    if (!i.brake && this.v < 0) push = Math.max(push, 2);
    if (i.go || i.brake) this.waiting = false;
    this.v = this.waiting ? 0 : clamp(this.v + push * dt, -1.4, 19);

    this.steer += (i.turn - this.steer) * Math.min(1, dt * (i.turn ? 5.5 : 8));
    const speed = Math.abs(this.v), rate = this.steer * (speed < 0.6 ? 0.95 : 2.1 / (1 + speed * 0.15));
    this.yaw += rate * dt * (this.v < -0.1 ? -1 : 1);
    this.lean += (clamp((rate * this.v) / G, -0.5, 0.5) - this.lean) * Math.min(1, dt * 7);

    const far = this.v * dt, steps = Math.max(1, Math.ceil(Math.abs(far) / 0.22));
    this.bump = 0;
    for (let k = 0; k < steps; k++) {
      const p = { x: this.x + (Math.sin(this.yaw) * far) / steps, z: this.z - (Math.cos(this.yaw) * far) / steps };
      const high = this.deck && this.y > world.land(this.x, this.z) + 3;
      const hit = high ? 0 : world.push(p, 0.42), f = world.floor(p.x, p.z, this.y);
      // Not off the side of a bridge, and not into the water.
      if ((!f.deck && world.wet(p.x, p.z)) || this.y - f.y > 1.6) { this.bump = speed; this.v *= 0.3; if (speed < 1) this.v = 0; break; }
      if (hit > 0.004) { this.bump = Math.max(this.bump, hit * 30); this.v *= 1 - Math.min(0.5, hit * 2.5); }
      this.ridden += Math.hypot(p.x - this.x, p.z - this.z);
      this.x = p.x; this.z = p.z; this.deck = f.deck;
      this.y += (f.y - this.y) * (Math.abs(f.y - this.y) > 2.5 ? 1 : Math.min(1, (dt / steps) * 16));
    }
    if (i.go || i.turn) this.gazing = false;
    if (i.go && this.v > 0) this.phase += dt * clamp(this.v * 1.05, 3, i.sprint ? 12 : 9.5);
    this.pose(i.go ? 1 : 0);
  }

  pose(effort: number) {
    const sway = Math.sin(this.phase) * 0.011 * effort, rough = Math.min(1, Math.abs(this.v) / 9) * 0.0022;
    this.rig.position.set(this.x + Math.cos(this.yaw) * sway, this.y + EYE + Math.abs(Math.cos(this.phase)) * 0.011 * effort + (Math.random() - 0.5) * rough, this.z + Math.sin(this.yaw) * sway);
    this.rig.rotation.set(this.slope * 0.82, -this.yaw, -this.lean * 0.62 - sway * 0.5);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(this.look.pitch - 0.045, -this.look.yaw, 0);
    this.front.rotation.set(0.05, -this.steer * 0.3 / (1 + Math.abs(this.v) * 0.12) - this.steer * 0.05, -this.lean * 0.25);
  }
  show(on: boolean) { this.front.visible = on; }

  screenText(speed: string, unit: string) {
    if (this.shown === speed + unit) return;
    this.shown = speed + unit;
    const g = this.screen.getContext('2d')!;
    g.fillStyle = '#0b1512'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#d9f5e4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 92px "Overpass Variable", sans-serif'; g.fillText(speed, 104, 74);
    g.font = '600 30px "Overpass Variable", sans-serif'; g.fillStyle = '#f2b21b'; g.fillText(unit, 210, 92);
    this.map.needsUpdate = true;
  }
}
