import * as THREE from 'three';
import { clamp } from './shared/geo';
import { cockpit } from './scene/cockpit';
import type { World } from './world';

export interface Input { go: number; brake: number; turn: number; sprint: boolean; /** Off the ground, now. */ hop: boolean }
/** Whatever moves and must not be ridden through. */
export interface Movers { push(p: { x: number; z: number }, r: number, y: number): number }

const EYE = 1.62, G = 9.81;

/** You, on the bike. */
export class Rider {
  x = 0; y = 0; z = 0; yaw = 0; v = 0;
  steer = 0; lean = 0; slope = 0; phase = 0; ridden = 0; deck = false; bump = 0;
  /** In the air, how fast upwards, and how hard the last landing or kerb was. */
  air = false; vy = 0; knock = 0;
  /** The ground below, how high the pavement stands there, how fast the street climbs under the wheels. */
  private base = 0; private step = 0; private climb = 0;
  /** The give in arms and tyres. */
  private dip = 0; private dipV = 0; private tilt = 0;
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

  }

  private equipped = false;
  /** Builds the handlebars, the gloves and the screen. That takes a moment and nobody sees them before the camera has landed, so it is done when there is time. */
  equip() { if (!this.equipped) { this.equipped = true; this.build(); } }
  private build() {
    const solid = cockpit();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.073, 0.0425), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    face.rotation.x = -Math.PI / 2 + 0.757; face.position.set(0, 0.033 + 0.0131 * Math.cos(0.757), 0.0131 * Math.sin(0.757));
    this.front.add(solid, face);
    this.front.position.set(0, -0.375, -0.8);
    this.front.rotation.order = 'YXZ';
    this.front.traverse((o) => { o.frustumCulled = false; });
  }

  put(x: number, z: number, yaw: number, world: World, look = yaw, up = 0) {
    Object.assign(this, { x, z, yaw, v: 0, steer: 0, lean: 0, air: false, vy: 0, climb: 0, dip: 0, dipV: 0, tilt: 0 });
    const f = world.floor(x, z, world.land(x, z) + 0.3);
    this.y = this.base = f.y; this.step = f.rise; this.deck = f.deck;
    this.look.yaw = clamp(Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)), -1.7, 1.7);
    this.look.pitch = (up * Math.PI) / 180;
    this.gazing = this.waiting = true;
    this.pose(0);
  }

  update(dt: number, i: Input, world: World, movers?: Movers) {
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const a = world.floor(this.x + fx * 0.8, this.z + fz * 0.8, this.y + 0.5).y, b = world.floor(this.x - fx * 0.8, this.z - fz * 0.8, this.y + 0.5).y;
    const slope = clamp(Math.atan2(a - b, 1.6), -0.45, 0.45);
    this.slope += (slope - this.slope) * Math.min(1, dt * 6);

    // An electric bike: it helps up hills, so that every street can be climbed.
    // Faster than any that is sold: 30 mph at ease, 47 in a sprint. A city is large, and nobody else is in a hurry here.
    const power = i.go * (i.sprint ? 4850 : 1360), mass = 92, slow = Math.max(this.v, 1.6);
    let push = Math.min(i.sprint ? 4.2 : 3, power / (mass * slow)) - 0.0056 * this.v * Math.abs(this.v) - 0.05 * Math.sign(this.v) - G * Math.sin(this.slope) * (this.slope > 0 ? 0.42 : 0.72);
    if (i.go && this.v < 2.4) push = Math.max(push, 0.9);
    if (i.brake) push = this.v > 0.15 ? push - 8 * i.brake : this.v > -1.3 ? -1.4 : 0;
    else if (!i.go && Math.abs(this.v) < 0.4 && Math.abs(this.slope) < 0.12) { this.v *= Math.max(0, 1 - dt * 5); push = 0; }
    if (!i.brake && this.v < 0) push = Math.max(push, 2);
    // Nobody takes a corner at full speed: the bike slows down by itself while it is held in a tight bend.
    if (i.turn && this.v > 9 && !this.air) push -= Math.abs(this.steer) * (this.v - 9) * 0.42;
    if (i.go || i.brake) this.waiting = false;
    this.v = this.waiting ? 0 : clamp(this.v + (this.air ? 0 : push) * dt, -1.4, 27);

    this.steer += (i.turn - this.steer) * Math.min(1, dt * (i.turn ? 5.5 : 8));
    const speed = Math.abs(this.v), rate = this.steer * (speed < 0.6 ? 0.95 : 2.1 / (1 + speed * 0.13)) * (this.air ? 0.35 : 1);
    this.yaw += rate * dt * (this.v < -0.1 ? -1 : 1);
    this.lean += (clamp((rate * this.v) / G, -0.5, 0.5) - this.lean) * Math.min(1, dt * 7);

    // Off the ground with a hop, or by itself where the street falls away faster than the bike does.
    const climb = this.deck ? 0 : this.v * (world.land(this.x + fx * 0.5, this.z + fz * 0.5) - world.land(this.x - fx * 0.5, this.z - fz * 0.5));
    if (!this.air && (i.hop || (!this.deck && this.v > 6 && this.climb - climb > 1.3))) {
      this.air = true;
      this.vy = i.hop ? 3.1 + clamp(this.v, 0, 12) * 0.08 + clamp(climb, -1, 2) : this.climb;
      if (i.hop) this.dipV -= 0.5;
    }
    this.climb = climb;

    const far = this.v * dt, steps = Math.max(1, Math.ceil(Math.abs(far) / 0.22)), clear = this.air ? Math.max(0, this.y - this.base) : 0;
    this.bump = this.knock = 0;
    for (let k = 0; k < steps; k++) {
      const p = { x: this.x + (Math.sin(this.yaw) * far) / steps, z: this.z - (Math.cos(this.yaw) * far) / steps };
      const high = this.deck && this.y > world.land(this.x, this.z) + 3;
      const hit = Math.max(high ? 0 : world.push(p, 0.42, clear), movers?.push(p, 0.42, this.y) ?? 0), f = world.floor(p.x, p.z, this.y);
      // Not off the side of a bridge, and not into the water.
      if ((!f.deck && world.wet(p.x, p.z)) || this.base - f.y > 1.6) { this.bump = speed; this.v *= 0.3; if (speed < 1) this.v = 0; break; }
      if (hit > 0.004) { this.bump = Math.max(this.bump, hit * 30); this.v *= 1 - Math.min(0.5, hit * 2.5); }
      this.ridden += Math.hypot(p.x - this.x, p.z - this.z);
      this.x = p.x; this.z = p.z; this.deck = f.deck; this.base = f.y;
      // Up or down a kerb.
      const up = f.rise - this.step;
      this.step = f.rise;
      if (!this.air && Math.abs(up) > 0.08 && speed > 0.8) { const k = Math.min(1, speed / 7); this.knock = Math.max(this.knock, 0.5 + k * 1.6); this.dipV += up > 0 ? 0.55 * k : -0.5 * k; if (up > 0) this.v *= 0.95; }
    }
    if (this.air) {
      this.vy -= G * dt;
      this.y += this.vy * dt;
      if (this.y <= this.base) { const fell = Math.max(0, climb - this.vy); Object.assign(this, { air: false, y: this.base }); this.knock = Math.max(this.knock, fell); this.dipV -= Math.min(1.9, fell * 0.4); }
    } else this.y += (this.base - this.y) * (Math.abs(this.base - this.y) > 2.5 ? 1 : Math.min(1, dt * 18));
    if (this.bump > 1.5) this.dipV += Math.min(0.6, this.bump * 0.05) * (Math.random() - 0.3);
    this.dipV += (-this.dip * 260 - this.dipV * 20) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.16, 0.12);
    this.tilt += ((this.air ? clamp(this.vy * 0.035, -0.1, 0.13) : 0) - this.tilt) * Math.min(1, dt * 9);
    if (i.go || i.turn) this.gazing = false;
    if (i.go && this.v > 0) this.phase += dt * clamp(this.v * 0.9, 3, i.sprint ? 13 : 9.5);
    this.pose(i.go ? 1 : 0);
  }

  pose(effort: number) {
    const sway = Math.sin(this.phase) * 0.011 * effort, rough = Math.min(1, Math.abs(this.v) / 9) * 0.0022;
    this.rig.position.set(this.x + Math.cos(this.yaw) * sway, this.y + EYE + this.dip + Math.abs(Math.cos(this.phase)) * 0.011 * effort + (Math.random() - 0.5) * rough, this.z + Math.sin(this.yaw) * sway);
    this.rig.rotation.set(this.slope * 0.82 + this.tilt - this.dip * 0.25, -this.yaw, -this.lean * 0.62 - sway * 0.5);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(this.look.pitch - 0.045, -this.look.yaw, 0);
    this.front.rotation.set(0.05 + this.dip * 0.9, -this.steer * 0.3 / (1 + Math.abs(this.v) * 0.12) - this.steer * 0.05, -this.lean * 0.25);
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
