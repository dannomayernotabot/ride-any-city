import * as THREE from 'three';
import { Chase, keepLeft, type Sight } from './chase';
import { Skis, onSnow } from './ski';
import { Flight } from './flight';
import { Manner, WHEELS } from './manner';
import { clamp, smooth } from './shared/geo';
import { cockpit } from './scene/cockpit';
import { type Probe, SHOULDER } from './shared/cars';
import { world as shared } from './scene/materials';
import type { Cyclist } from './scene/cyclist';
import type { Road } from './shared/types';
import type { Surface, World } from './world';

export interface Input { go: number; brake: number; turn: number; sprint: boolean; /** Off the ground, now. */ hop: boolean; /** With the jetpack. */ up?: boolean; down?: boolean; /** By thumb, which has no key for a sprint. */ thumb?: boolean }
/** Whatever moves and must not be ridden through. */
export interface Movers { push(p: Probe, r: number, y: number): number }
type Track = ReturnType<World['under']> & { depth?: number };

const EYE = 1.62, G = 9.81;
// Seven ground samples and up to six step edges per wheel, each a distance and height.
const tread = new Float64Array(2 * 13 * 2);
/** How much each ground shakes, from 0 to 1. */
const ROUGH: Record<Surface, number> = { road: 0.1, deck: 0.16, walk: 0.3, slabs: 0.5, open: 0.55, setts: 1, sand: 0.24 };

/** You, on the bike. */
export class Rider {
  x = 0; y = 0; z = 0; yaw = 0; v = 0;
  steer = 0; lean = 0; slope = 0; phase = 0; ridden = 0; deck = false; tunnel?: Road['tunnel']; bump = 0;
  /** In the air, how fast upwards, and how hard the last landing or kerb was. */
  air = false; vy = 0; knock = 0;
  /** On a roof or a model, or falling from one: from landing there until the wheels touch the ground again. Only then roofs count as ground. */ roof = false;
  /** How hard the landing after a long fall was just now, from 0 to 1, and what is left of its dust. */ hard = 0; private puff = 0;
  /** How far the leaves in front of the camera have made room, from 0 to 1, and the odometer at the last landing with the jetpack. */ private clear = 0; private fresh = -Infinity;
  /** The ground below, how high the pavement stands there, how fast the street climbs under the wheels. */
  private base = 0; private step = 0; private climb = 0;
  /** Odometer at the last bump, and the heading straight into the wall. */
  private struck = -Infinity; private wall = 0;
  /** The give in arms and tyres. */
  private dip = 0; private dipV = 0; private tilt = 0;
  /** Still looking where the place wants you to look; ends with the first push on the pedals. */
  gazing = false;
  /** Extra height to see over the rider at an overlook. */ lift = 0;
  /** Feet on the ground: on a hill the bike waits until you set off. */
  waiting = false;
  /** Moves with the bike; the camera inside it can look around by itself. */
  readonly rig = new THREE.Group();
  readonly look = { yaw: 0, pitch: 0 };
  /** Seen from behind rather than through your own eyes. */ outside = true;
  /** No shaking for people who asked their computer for less motion. */ calm = false; /** Waits without moving. */ still = false;
  surface: Surface = 'road'; rate = 0;
  /** Damp sand, depth off the beach and the level the drops fall back to. */
  washed = false; depth?: number; water = 0;
  readonly manner: Manner; private chase = new Chase();
  skis = new Skis();
  get skiing() { return this.skis.on && !this.flight.on; }
  /** The jetpack, for as long as it is on. */ readonly flight = new Flight();
  /** The camera glides from where it was when bicycle and jetpack change places. */ private cut = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), t: 1 };
  /** The body goes from one posture to the other: how far it is, how long it takes, and how it was held before, measured from the rider. */ private swap = { t: 1, long: 0.6, was: new THREE.Matrix4() }; private body = new THREE.Matrix4();
  /** The bicycle that rolls on alone after the take-off. */ private alone = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, v: 0, vy: 0 };
  /** How the ground lies under the feet. */ private ground = new THREE.Quaternion();
  /** The person and the bicycle, as soon as they are loaded, and how far the camera has moved out to look at them, from 0 to 1. */
  private man: Cyclist | null = null; out = 0; private shown_ = true; private seen: boolean | null = null;
  private stands = { y: 0, pitch: 0, bank: 0 }; private side: 1 | -1 = 1; private shade: THREE.Mesh | null = null; private red: THREE.Mesh | null = null;
  private front = new THREE.Group();
  private screen = document.createElement('canvas'); private shown = ''; private map: THREE.CanvasTexture;

  constructor(readonly camera: THREE.PerspectiveCamera) {
    this.rig.rotation.order = camera.rotation.order = 'YXZ';
    this.rig.add(camera, this.front);
    this.screen.width = 256; this.screen.height = 128;
    this.map = new THREE.CanvasTexture(this.screen);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.manner = new Manner(() => this.side);
  }

  private equipped = false;
  /** Builds the handlebars, the gloves and the screen, as seen from the saddle. That takes a moment, so it is done when there is time. */
  equip() { if (!this.equipped) { this.equipped = true; this.build(); } }
  /** Lets the person get on the bicycle. Both are fetched while the camera flies in; until then the ride is seen from the saddle. */
  async mount(): Promise<boolean> {
    if (this.man) return false;
    const man = await (await import('./scene/cyclist')).cyclist();
    if (this.man) return false;
    man.group.matrixAutoUpdate = false; this.rig.add(man.group); this.shade = shade(); this.red = red(); this.shade.add(this.red); this.rig.add(this.shade); this.man = man; this.seen = null;
    // The rider may already have taken off while the bicycle was loading.
    if (this.flight.on || this.skiing) { man.change(this.flight.on, true, this.skis.on); this.swap.t = 1; }
    this.pose(0);
    return true;
  }
  /** Whether there is somebody to look at. */ get mounted() { return !!this.man; }
  private build() {
    const solid = cockpit();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.073, 0.0425), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    face.rotation.x = -Math.PI / 2 + 0.757; face.position.set(0, 0.033 + 0.0131 * Math.cos(0.757), 0.0131 * Math.sin(0.757));
    solid.add(face); this.front.add(solid);
    this.front.position.set(0, -0.375, -0.8);
    this.front.rotation.order = 'YXZ';
    this.front.traverse((o) => { o.frustumCulled = false; });
  }

  private change(long: number) {
    this.swap.was.copy(this.frame(there)).invert().multiply(this.body); this.swap.t = 0; this.swap.long = long;
  }
  /** Changes to the jetpack, or back to the bicycle right where one stands. rise: how far it takes off by itself. */
  fly(on: boolean, world: World, rise = 9) {
    if (on === this.flight.on) return;
    this.camera.getWorldPosition(this.cut.at); this.camera.getWorldQuaternion(this.cut.turn); this.cut.t = 0;
    this.change(on ? (this.v < 1.5 ? 0.5 : 0.7) : 0.55); if (on) this.man?.change(true, false, this.skiing);
    if (on && this.skiing) this.ground.setFromEuler(e.set(this.skis.pitch, 0, this.skis.roll, 'YXZ'));
    if (on) { Object.assign(this.alone, { x: this.x, y: this.stands.y, z: this.z, yaw: this.yaw, pitch: this.stands.pitch, lean: this.manner.ride.lean, v: Math.max(0, this.v), vy: this.vy }); this.flight.begin(this, Math.max(0, this.v), rise); if (this.roof && this.air) { this.alone.y = this.y; Object.assign(this.flight, { vy: this.vy, landed: false, stand: 0 }); } Object.assign(this, { air: false, lean: 0, steer: 0, dip: 0, dipV: 0, tilt: 0, gazing: false }); this.look.yaw = this.look.pitch = 0; }
    else { this.flight.on = false; const { yaw, pitch } = this.look; this.put(this.x, this.z, this.yaw, world, this.yaw, 0, 0, undefined, this.y); Object.assign(this.look, { yaw, pitch }); this.fresh = this.ridden; }
    this.seen = null; this.pose(0);
  }
  /** Where the rider is and which way they face, without any leaning. */
  private frame(out: THREE.Matrix4) { return out.compose(p.set(this.x, this.y, this.z), q.setFromEuler(e.set(0, -this.yaw, 0)), one); }
  /** Tells the body how far it is on the way from its posture before the change. */
  private easing() {
    const s = this.swap, m = this.man!;
    m.eased = smooth(0, 1, s.t); if (s.t < 1) m.way.copy(this.body).invert().multiply(this.frame(there)).multiply(s.was);
  }
  private turning(dt: number) { this.cut.t = Math.min(1, this.cut.t + dt / 0.9); this.swap.t = Math.min(1, this.swap.t + dt / this.swap.long); this.man?.turn(dt, this.swap.long); }
  /** Fetches the jetpack before it is needed. */
  async strap(ready: (o: THREE.Object3D) => Promise<void>) { if (!this.man || this.man.pack) return; await this.man.strap(ready); this.rig.add(this.man.pack!.dust); this.man.pack!.dust.matrixAutoUpdate = false; this.man.turn(0); this.seen = null; this.dress(); }
  /** Whether nobody has to wait for the jetpack. */ get strapped() { return !this.man || !!this.man.pack; }
  /** About to take off, as soon as the jetpack is there. */ keen = false;

  put(x: number, z: number, yaw: number, world: World, look = yaw, up = 0, lift = 0, sight?: Sight, feet?: number, level?: number) {
    this.struck = this.fresh = -Infinity;
    Object.assign(this, { x, z, yaw, v: 0, steer: 0, lean: 0, air: false, vy: 0, climb: 0, dip: 0, dipV: 0, tilt: 0, hard: 0, puff: 0 });
    // Only a landing can put us on a roof. A street has its own level, even over dry ground.
    this.depth = undefined; this.washed = false;
    const before = this.skiing, landing = feet !== undefined && feet < Infinity;
    const f = this.track(world, x, z, feet ?? level ?? (world.wet(x, z) ? Infinity : world.land(x, z) + 0.3), landing);
    this.depth = f.depth === Infinity ? undefined : f.depth;
    this.roof = !!f.roof; this.y = this.base = f.y; this.step = f.rise; this.deck = f.deck; this.tunnel = f.tunnel;
    this.look.yaw = clamp(Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)), -1.7, 1.7);
    this.look.pitch = (up * Math.PI) / 180;
    this.gazing = this.waiting = true; this.lift = lift;
    this.side = world.region.left ? -1 : 1; keepLeft(world.region.left);
    this.rate = 0; this.slope = 0; this.feel(world); this.touch(world); this.slope = this.stands.pitch;
    this.skis = new Skis(onSnow(world, this));
    if (this.skis.on) {
      this.flight.on = false; this.snow(world);
    }
    if (!this.flight.on && (landing || before !== this.skiing)) {
      this.man?.change(false, !landing, this.skiing); this.seen = null;
      if (!landing) this.swap.t = 1;
    }
    this.manner.still(this.stands.y); this.chase.put(this, world, this.outside && !this.flight.on ? sight : undefined);
    // Whoever comes with the jetpack on hangs in the air there.
    if (this.flight.on) { this.y += 14; this.flight.begin(this, 0, 0); this.flight.landed = false; this.flight.stand = 0; this.flight.film(1, this, world, true); this.man?.change(true, true); this.swap.t = 1; }
    this.pose(0);
  }

  private snow(world: World) {
    this.skis.y = this.stands.y = this.y = this.base;
    this.skis.fit(world, this); this.slope = this.stands.pitch = this.skis.pitch;
  }
  /** Only the bike follows the beach below the water. */
  private track(world: World, x: number, z: number, y: number, landing = false) {
    const f: Track = landing ? world.under(x, z, y) : world.floor(x, z, y);
    if (f.deck) return f;
    if (world.wet(x, z)) {
      f.depth = world.ford(x, z) ?? Infinity;
      if (f.depth !== Infinity) {
        const bottom = world.bed(x, z) - f.depth;
        f.y = world.beach(x, z, f.y, bottom) ?? f.y + (bottom - f.y) * smooth(0, .085, f.depth);
      }
      // At the limit the front wheel still rests on the bottom.
      else if (this.depth !== undefined) f.y = world.bed(x, z) - .5;
    } else if (!f.rise && (this.depth !== undefined || this.washed)) f.y = world.beach(x, z, f.y) ?? f.y;
    return f;
  }
  /** The first wheel can be in the wash while the other is still dry. */
  submerged(far: number) { return this.water - this.stands.y + far * Math.sin(this.stands.pitch); }
  get splash() {
    if (this.depth === undefined || this.air || this.flight.on || this.skiing) return;
    const d = Math.max(this.submerged(WHEELS.front), this.submerged(WHEELS.rear));
    if (d > 0) return d;
  }
  /** What is below. Past the edge of a roof a wheel that is still held by the other one hangs where it was. */
  private below(world: World, x: number, z: number, y: number, axle = Infinity) {
    // Use the same clearance as the frame. Half a metre extra can put the tyres on a low bridge overhead.
    if (!this.roof) {
      const f = this.track(world, x, z, y);
      if (this.depth !== undefined && f.deck) return this.base;
      // A deck higher than the axle can't lift the rim off the path underneath.
      if (f.deck && f.y > axle) {
        const path = world.pathRise(x, z);
        if (path) return world.land(x, z) + path;
      }
      return f.y;
    }
    const h = world.under(x, z, y + 0.3).y;
    return h < y - 0.9 ? y : h;
  }
  /** What the wheels roll on. */
  private feel(world: World) {
    this.surface = this.roof && this.y > world.land(this.x, this.z) + 0.6 ? 'walk' : this.deck && !this.roof ? 'deck' : world.surface(this.x, this.z);
    this.washed = (this.surface === 'sand' || (this.surface === 'open' && !!world.region?.pebbles)) && world.washed(this.x, this.z);
    if (this.depth !== undefined) this.water = world.bed(this.x, this.z);
  }
  /** Sets both wheels on the ground. Each one rolls over an edge as a wheel does: it goes up before its axle is there. */
  private touch(world: World, at: { x: number; y: number; z: number; yaw: number } = this, to: { y: number; pitch: number } = this.stands) {
    const fx = Math.sin(at.yaw), fz = -Math.cos(at.yaw), R = WHEELS.wheel;
    const floor = (s: number, axle?: number) => this.below(world, at.x + fx * s, at.z + fz * s, at.y, axle);
    // Probe the lower arcs in the plane of the hill, so even on a steep climb we sample the tangent.
    const long = WHEELS.rear - WHEELS.front, a = floor(-WHEELS.rear), b = floor(-WHEELS.front), change = b - a;
    const grade = Math.abs(change) > long ? 0 : change / long, c = 1 / Math.sqrt(1 + grade * grade), h = grade * c;
    const probe = (far: number, y: number, start: number) => {
      const mid = far * c - R * h, hub = y + (mid - far) * grade + R / c, height = (x: number) => floor(x, hub);
      for (let i = -3; i <= 3; i++) {
        const x = mid + i * R / 3, v = height(x);
        // A sharp change between samples can hide the lip of a step. Find its upper corner.
        if (i > -3 && Math.abs(v - tread[start - 1] - grade * R / 3) > 0.015) {
          let l = tread[start - 2], a = tread[start - 1], r = x, b = v;
          for (let j = 0; j < 10; j++) {
            const m = (l + r) / 2, h = height(m);
            if (Math.abs(h - a) < Math.abs(h - b)) { l = m; a = h; } else { r = m; b = h; }
          }
          tread[start++] = a > b ? l : r; tread[start++] = Math.max(a, b);
        }
        tread[start++] = x; tread[start++] = v;
      }
      return start;
    };
    const split = probe(-WHEELS.rear, a, 0), end = probe(-WHEELS.front, b, split);
    // Climbing a kerb moves the axles along the street too. Keep the ground samples
    // fixed and check the new tangent between them as the frame tilts.
    const axle = (x: number, start: number, stop: number) => {
      const tangent = x + R * h;
      let y = floor(tangent, a + (x + WHEELS.rear) * grade + R / c) + R * c;
      for (let i = start; i < stop; i += 2) {
        const d = tread[i] - x;
        if (Math.abs(d) <= R) y = Math.max(y, tread[i + 1] + Math.sqrt(R * R - d * d));
      }
      return y;
    };
    let lo = -0.75 / long, hi = -lo, sin = clamp(h, lo, hi);
    for (let n = 0; ; n++) {
      const cos = Math.sqrt(1 - sin * sin), back = axle(-WHEELS.rear * cos - R * sin, 0, split), front = axle(-WHEELS.front * cos - R * sin, split, end);
      const error = front - back - long * sin;
      if (Math.abs(error) < 0.0002 || n === 13) {
        to.pitch = Math.asin(sin); to.y = back + WHEELS.rear * sin - R * cos;
        break;
      }
      if (error > 0) lo = sin; else hi = sin;
      sin = (lo + hi) / 2;
    }
    // The shoe rests to one side of the wheel track, higher or lower on a cross slope.
    if (at === this && (this.manner.ride.foot || !this.v)) {
      const side = this.side * 0.22, rise = this.below(world, at.x - fz * side, at.z + fx * side, at.y) - to.y;
      // A large change on one side alone is a step. Keep the ankle nearly flat there.
      const limit = Math.abs(rise) > 0.06 && Math.abs(this.below(world, at.x + fz * side, at.z - fx * side, at.y) + rise - to.y) < 0.01 ? 0.75 : 0.3;
      this.stands.bank = clamp(Math.atan(rise * Math.cos(to.pitch) / side), -limit, limit);
    }
  }

  /** In the air. True when it has come down by itself and the bicycle goes on. */
  private soar(dt: number, i: Input, world: World, movers?: Movers): boolean {
    const f = this.flight, done = f.update(dt, i, this, world, this.calm, movers);
    this.v = f.speed; this.rate = f.rate; this.bump = this.hard = 0; this.knock = f.knock; this.deck = false; this.tunnel = undefined; this.base = this.stands.y = this.y;
    this.move(dt); this.turning(dt);
    const a = this.alone;
    if (this.man?.left) { a.x += Math.sin(a.yaw) * a.v * dt; a.z -= Math.cos(a.yaw) * a.v * dt; a.v *= Math.exp(-dt * 0.8); a.lean *= Math.exp(-dt * 6); const y = a.y; this.touch(world, a, a); if (this.roof) { a.vy -= G * dt; const h = world.under(a.x, a.z, y - 0.2).y; if (y + a.vy * dt > h + 0.1) a.y = y + a.vy * dt; else a.vy = 0; } }
    if (f.high < 6) {
      const l = 0.32 + smooth(0.2, 1.2, f.high), fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), y = (x: number, z: number) => f.level(this.x + x, this.z + z, this.y, world), slope = (d: number) => clamp(Math.atan(d / (2 * l)), -0.4, 0.4);
      this.ground.slerp(q.setFromEuler(e.set(slope(y(fx * l, fz * l) - y(-fx * l, -fz * l)), 0, slope(y(-fz * l, fx * l) - y(fz * l, -fx * l)))), 1 - Math.exp(-dt * 14));
    }
    if (done || (f.landed && !f.home && i.down && onSnow(world, this))) return true;
    this.pose(0, dt);
    return false;
  }
  /** After the camera has moved. Open a little more room to see a landing in the woods. */
  part(dt: number, approach: number) {
    const f = this.flight, landing = f.on ? !!f.home && f.high < 9 : this.ridden - this.fresh < 5;
    this.clear += ((landing ? 1 : 0) - this.clear) * (1 - Math.exp(-dt * 4));
    const path = shared.path.value.set(this.x, this.y + 1, this.z).applyMatrix4(this.camera.matrixWorldInverse).negate();
    const d = path.length(), near = Math.min(3, d) * smooth(0, 1, this.out);
    shared.clear.value = this.skiing ? Math.max(2.5, d + 1.3) : Math.max(near, this.clear * (d + 0.4));
    // Open the view on the way down, without cutting a path through the whole forest from above.
    if (approach < 1) { path.multiplyScalar(approach); shared.clear.value *= approach; }
  }

  update(dt: number, i: Input, world: World, movers?: Movers) {
    if (this.flight.on) { if (this.soar(dt, i, world, movers)) this.fly(false, world); return; }
    if (world.pistes && !this.air && this.skis.change(onSnow(world, this), dt, Math.abs(this.v) * dt)) {
      this.change(this.skiing ? 0.45 : 0.17);
      this.man?.change(false, false, this.skiing); this.seen = null;
      this.climb = this.dip = this.dipV = this.tilt = 0;
      if (this.skiing) { this.skis = new Skis(true); this.snow(world); }
      else {
        this.manner.still(this.y);
        // Already rolling: both shoes go straight to the pedals.
        if (this.v > 1.7) this.manner.ride.foot = this.manner.ride.lean = 0;
        this.step = world.floor(this.x, this.z, this.y).rise;
      }
    }
    this.turning(dt);
    if (this.skiing) {
      const s = this.skis;
      s.update(dt, i, this, world, movers);
      this.base = this.stands.y = s.y; this.stands.pitch = s.pitch; this.feel(world);
      this.manner.ride.time += dt;
      this.chase.update(dt, this, world, movers, this.calm);
      this.move(dt); this.pose(0);
      return;
    }
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (this.roof) world.gather(this.x, this.z, true);
    const a = this.below(world, this.x + fx * 0.8, this.z + fz * 0.8, this.y), b = this.below(world, this.x - fx * 0.8, this.z - fz * 0.8, this.y);
    const slope = clamp(Math.atan2(a - b, 1.6), -0.45, 0.45);
    this.slope += (slope - this.slope) * Math.min(1, dt * 6);

    // An electric bike, so that every street can be climbed. It is still work: about 17 mph up the steepest ones, and down them it rolls at 40 by itself.
    // Faster than any that is sold: 30 mph at ease, 50 in a sprint. A city is large, and nobody else is in a hurry here.
    const power = i.go * (i.sprint ? 4850 : 1360), mass = 92, slow = Math.max(this.v, 1.6);
    let push = Math.min(i.sprint ? 4.2 : 3, power / (mass * slow)) - (0.0056 - 0.0011 * this.manner.ride.tuck) * this.v * Math.abs(this.v) - 0.05 * Math.sign(this.v) - G * Math.sin(this.slope) * (this.slope > 0 ? 0.88 : 0.95);
    if (i.go && this.v < 2.4) push = Math.max(push, 0.9);
    // A foot on the ground to push off again, in either direction.
    const off = this.ridden - this.struck;
    if (i.brake) {
      if (this.v > 0.15) push -= 8 * i.brake;
      else push = off < 4 ? -8 : clamp((-1.35 - this.v) * 8, -1.4, 3);
    } else if (i.go && off < 3 && this.v < 4.5) push = 8;
    else if (!i.go && Math.abs(this.v) < 0.4 && Math.abs(this.slope) < 0.12) { this.v *= Math.max(0, 1 - dt * 5); push = 0; }
    if (!i.brake && this.v < 0) push = Math.max(push, this.v < -1.4 ? 7 : 2);
    // Nobody takes a corner at full speed: the bike slows down by itself while it is held in a tight bend.
    if (i.turn && this.v > 9 && !this.air) push -= Math.abs(this.steer) * (this.v - 9) * 0.42;
    if (i.go || i.brake) this.waiting = false;
    const water = this.depth !== undefined, shore = water || this.washed;
    const pace = Math.abs(this.v);
    let drag = 0;
    if (this.depth !== undefined) {
      // Walk it back or push off towards the beach even in the deepest part.
      drag = .4 + 2 * this.depth + 10 * smooth(.18, .48, this.depth);
      if (this.v < 0 || a > b) drag = Math.min(drag, 1.4);
    } else if (this.surface === 'sand') drag = (.24 + 2.4 / (pace + 2) + .06 * Math.max(0, pace - 8)) * (this.washed ? .74 : 1);
    this.v = this.waiting ? 0 : this.air ? this.v : clamp((this.v + push * dt) / (1 + drag * dt), -3.6, 27);

    this.steer += (i.turn - this.steer) * Math.min(1, dt * (i.turn ? 5.5 : 8));
    const speed = Math.abs(this.v);
    // Walk the bike round at a wall or in the shallows. In the street it has to roll to turn.
    const turn = water && !this.air ? Math.max(1, speed) : speed;
    this.rate = this.steer * Math.min(turn * 1.6, 2.1 / (1 + speed * 0.13)) * (this.air ? 0.35 : this.v < 0 ? 0.6 : 1);
    // Whoever just stands there keeps facing the same way when a car brushes past.
    if (off < 0.8 && !this.air && this.v >= 0 && dt > 0 && (i.go || i.turn || i.brake || speed > 0.3)) {
      // A tiny steering correction at a dead stop mustn't swing the bars from lock to lock.
      const angle = this.yaw - this.wall, side = Math.abs(i.turn) > 0.05 ? Math.sign(i.turn) : Math.abs(angle) > 0.05 ? Math.sign(angle) : 0;
      if (side && Math.abs(angle) < Math.PI / 2) this.rate = clamp((side * Math.PI / 2 - angle) / dt, -5, 5);
    }
    this.lean += (clamp((this.rate * this.v) / G, -0.5, 0.5) - this.lean) * Math.min(1, dt * 7);

    // Off the ground with a hop, or by itself where the street falls away faster than the bike does.
    const climb = this.roof || shore ? (this.v * (a - b)) / 1.6 : this.deck ? 0 : this.v * (world.land(this.x + fx * 0.5, this.z + fz * 0.5) - world.land(this.x - fx * 0.5, this.z - fz * 0.5));
    if (!this.air && (i.hop || (!shore && (this.roof || !this.deck) && this.v > 6 && this.climb - climb > 1.3))) {
      this.air = true;
      this.vy = i.hop ? 3.1 + clamp(this.v, 0, 12) * 0.08 + clamp(climb, -1, 2) : this.climb;
      if (i.hop) this.dipV -= 0.5;
    }
    this.climb = climb;

    // Even in a tight turn the front wheel must not step right through a wall.
    const steps = Math.max(1, Math.ceil((speed + 0.66 * Math.abs(this.rate)) * dt / 0.2)), h = dt / steps, roof = this.roof, clear = Math.max(0, this.air ? this.y - this.base : 0, this.deck ? this.y - world.land(this.x, this.z) : 0);
    this.bump = this.knock = this.hard = 0;
    for (let k = 0; k < steps; k++) {
      this.yaw += this.rate * h;
      const x = Math.sin(this.yaw), z = -Math.cos(this.yaw), far = this.v * h;
      // Cars need the whole bike, including the bars and the rear wheel.
      const p = { x: this.x + x * far, z: this.z + z * far, bike: this };
      // A shop floor over a hillside still has walls at the rider's height.
      const level = this.deck ? this.y - world.land(this.x, this.z) : 0;
      const high = level > 2.2 && world.walkway(this.x, this.z, this.base - 0.01) === undefined;
      const push = (p: { x: number; z: number }, r: number) => roof ? world.shove(p, r, this.y) : this.tunnel && level < -1.5 ? world.confine(p, r) : high ? 0 : world.push(p, r, clear);
      let hit = Math.max(push(p, SHOULDER), movers?.push(p, SHOULDER, this.y) ?? 0);
      // The front wheel touches things long before the saddle does.
      const nx = p.x + x * 0.66, nz = p.z + z * 0.66, nose = { x: nx, z: nz };
      hit = Math.max(hit, push(nose, 0.28), movers?.push(nose, 0.28, this.y) ?? 0);
      p.x += nose.x - nx; p.z += nose.z - nz;
      const f: Track = roof ? world.under(p.x, p.z, this.y) : this.track(world, p.x, p.z, this.y);
      // Wade in from the sand, not off a bridge or through a pier. Deep water holds the bike without a knock.
      if (this.depth !== undefined && f.depth === Infinity) { this.v = 0; break; }
      const blocked = f.depth === undefined ? this.depth !== undefined && (f.deck || !world.washed(p.x, p.z))
        : f.depth === Infinity || (this.depth === undefined && !this.washed) || world.floor(p.x, p.z, Infinity).deck;
      if (!roof && (blocked || this.base - f.y > 1.6)) { this.bump = speed; this.v = 0; this.struck = this.ridden; this.wall = this.yaw; break; }
      this.depth = f.depth;
      const dx = p.x - this.x, dz = p.z - this.z, moved = Math.hypot(dx, dz);
      this.ridden += moved;
      if (hit > 1e-7 && h > 0) {
        this.bump = Math.max(this.bump, hit * 30);
        this.struck = this.ridden;
        // Being pushed sideways or back out of a bumper isn't forward travel.
        const sign = Math.sign(this.v);
        this.v = sign * clamp(sign * (dx * x + dz * z) / h, 0, Math.abs(this.v));
        // The part of the step the wall took away points straight at it.
        const side = dz * x - dx * z, lost = far - dx * x - dz * z;
        this.wall = far >= 0 && lost > 0 ? this.yaw - Math.atan2(side, lost) : this.yaw + Math.PI;
      }
      // Over the edge of a roof it falls, as fast as it went.
      if (roof && !this.air && this.y - f.y > 0.5) { this.air = true; this.vy = clamp(this.climb, -4, 5); }
      const ledge = f.y - this.base;
      this.x = p.x; this.z = p.z; this.deck = f.deck; this.tunnel = f.tunnel; this.base = f.y; this.roof = !!f.roof;
      if (!this.air && f.snow) this.v *= Math.exp(-h * f.snow * 3);
      // Up or down a kerb.
      const up = roof ? (Math.abs(ledge) > 0.08 + moved ? ledge : 0) : f.rise - this.step;
      this.step = f.rise;
      if (!this.air && Math.abs(up) > 0.08 && speed > 0.8) { const k = Math.min(1, speed / 7); this.knock = Math.max(this.knock, 0.5 + k * 1.6); this.dipV += up > 0 ? 0.55 * k : -0.5 * k; if (up > 0) this.v *= 0.95; }
    }
    if (this.air) {
      this.vy = Math.max(this.vy - G * dt, -42);
      this.y += this.vy * dt;
      if (this.y > this.base) this.roof = roof;
      else {
        const all = Math.max(0, climb - this.vy), fell = roof ? Math.min(9, all) : all;
        // From more than one floor up the landing is felt more and more.
        if (roof) this.hard = this.puff = smooth(9, 28, all);
        Object.assign(this, { air: false, y: this.base, vy: 0 }); this.knock = Math.max(this.knock, fell); this.dipV -= Math.min(1.9, fell * 0.4) + this.hard * 2.4;
      }
    } else this.y += (this.base - this.y) * (Math.abs(this.base - this.y) > 2.5 ? 1 : Math.min(1, dt * 18));
    // Whoever falls from a roof towards the water is caught by the jetpack just above it.
    if (roof && !this.deck && world.wet(this.x, this.z) && this.y - Math.max(this.base, world.bed(this.x, this.z)) < 1.6 + this.vy * this.vy / 30) { this.roof = this.air = true; this.fly(true, world, 3); return; }
    if (this.bump > 1.5) this.dipV += Math.min(0.6, this.bump * 0.05) * (Math.random() - 0.3);
    this.dipV += (-this.dip * 260 - this.dipV * 20) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.16, 0.12);
    this.tilt += ((this.air ? clamp(this.vy * 0.035, -0.1, 0.13) : 0) - this.tilt) * Math.min(1, dt * 9);
    if (i.go || i.turn) this.gazing = false;
    if (this.lift && (!this.gazing || !this.waiting)) this.lift = Math.max(0, this.lift - dt * 1.8);
    // In a fall from a roof there is nothing for the wheels to touch.
    if (this.air && this.roof) { this.stands.y = this.base; this.stands.pitch *= Math.exp(-dt * 4); } else this.touch(world);
    this.feel(world);
    this.manner.update(dt, { v: this.v, steer: this.steer, rate: this.rate, slope: this.slope, air: this.air, ground: this.stands.y + this.height, rough: ROUGH[this.surface], look: this.look, gazing: this.gazing, keen: this.keen, wet: shared.wet.value > 0.6, still: this.still, fall: this.roof && this.air ? smooth(3, 11, -this.vy) : 0, hard: this.hard }, i);
    this.phase = this.manner.ride.phase;
    this.chase.update(dt, this, world, movers, this.calm);
    this.move(dt);
    this.pose(i.go ? 1 : 0);
    if (this.puff && this.man?.pack) {
      this.puff = Math.max(0, this.puff - dt / 0.9); this.man.pack.puff(dt, this.puff);
      e.set(this.stands.pitch, -this.yaw, 0); this.man.pack.dust.matrix.multiplyMatrices(back, there.compose(p.set(this.x, this.stands.y, this.z), q.setFromEuler(e), one));
    }
  }
  /** While nobody rides: breathing, looking about, and the camera on its way. */
  idle(dt: number) { if (this.flight.on) { this.out = this.outside && this.man ? 1 : 0; return; } this.manner.update(dt, { v: 0, steer: 0, rate: 0, slope: this.slope, air: false, ground: this.stands.y, rough: 0, look: this.look, gazing: true, wet: shared.wet.value > 0.6, still: this.still }, { go: 0, brake: 0, turn: 0, sprint: false, hop: false }); this.out = this.outside && this.man ? 1 : 0; }
  /** Above the ground, in a jump. */
  get height() { return this.air ? Math.max(0, this.y - this.base) : 0; }
  private move(dt: number) { const to = this.outside && this.man ? 1 : 0; this.out = to > this.out ? Math.min(1, this.out + dt / 0.75) : Math.max(to, this.out - dt / 0.55); }

  /** The body under the jetpack, and the camera behind it. */
  private hang(dt: number) {
    const f = this.flight, bob = (Math.sin(this.manner.ride.time += dt) * 0.05 + Math.sin(this.manner.ride.time * 2.3) * 0.015) * (1 - f.stand) * smooth(0.3, 2, f.high);
    this.rig.position.set(this.x, this.y + EYE + bob, this.z); this.rig.rotation.set(-f.pitch * 0.3, -this.yaw, -f.bank * 0.4);
    this.camera.position.set(0, 0, 0); this.camera.rotation.set(this.look.pitch - 0.05 - smooth(15, 170, f.over) * 0.16, -this.look.yaw, 0);
    this.rig.updateMatrix(); back.copy(this.rig.matrix).invert();
    if (this.man) {
      // The body turns about the chest, where the pack holds it.
      e.set(-f.pitch, -this.yaw, -f.bank, 'YXZ'); q.setFromEuler(e); there.compose(p.set(0, -1.15, 0).applyQuaternion(q).add(up.set(this.x, this.y + 1.15 + bob, this.z)), q, one);
      this.man.group.matrix.multiplyMatrices(back, there); this.body.copy(there); this.red!.visible = this.man.light(there) > 0;
      // Weight, wind, and the push of the pack: what an arm or a leg feels.
      const speed = Math.hypot(f.vx, f.vy, f.vz); pull.set(-f.gx, -G - f.gy, -f.gz).addScaledVector(p.set(f.vx, f.vy, f.vz), -0.0085 * speed).clampLength(0, 26).applyQuaternion(q.invert()); this.easing();
      const drag = clamp(Math.atan2(Math.sin(this.look.yaw), Math.cos(this.look.yaw)), -0.9, 0.9) * 0.6;
      this.man.aloft(dt, { v: f.speed, thrust: f.thrust, tilt: clamp(f.pitch * 0.5, -0.2, 0.5), turn: clamp(f.rate * 0.6, -1, 1), high: f.high, wet: f.wet, stand: f.stand, ready: f.ready, crouch: f.crouch, run: f.run, pace: smooth(0.4, 1.8, f.speed), ground: this.ground, pull, lookYaw: drag + clamp(f.rate * 0.35, -0.5, 0.5), lookPitch: clamp(f.pitch * 0.75 + this.look.pitch * 0.5 - f.over * 0.0008 - f.ready * (1 - f.stand) * 0.45, -0.75, 0.7), time: this.manner.ride.time }, this.skis.on ? this.skis.hill : undefined, this.body);
      if (this.man.left) { const a = this.alone; e.set(a.pitch, -a.yaw, -a.lean, 'YXZ'); there.compose(p.set(a.x, a.y, a.z), q.setFromEuler(e), one); const g = this.man.bike.group; g.matrixAutoUpdate = false; g.matrix.copy(this.body).invert().multiply(there); for (const w of this.man.bike.wheels) w.rotation.x -= (a.v * dt) / WHEELS.wheel; }
      e.set(0, -this.yaw, 0); there.compose(p.set(this.x, this.y - f.high, this.z), q.setFromEuler(e), one); this.shade!.matrix.multiplyMatrices(back, there); (this.shade!.material as THREE.MeshBasicMaterial).opacity = 0.6 / (1 + f.high * 5);
      if (this.man.pack) { there.compose(p.set(this.x, this.y - f.high, this.z), q.setFromEuler(e.set(0, -this.yaw, 0)).multiply(this.ground), one); this.man.pack.dust.matrix.multiplyMatrices(back, there); }
    }
    this.front.visible = false;
    const k = smooth(0, 1, this.out);
    if (k > 0 && this.shown_) { p.set(0, 0, 0).applyMatrix4(this.rig.matrix).lerp(f.at, k); q.copy(this.rig.quaternion).multiply(this.camera.quaternion).slerp(f.turn, k); this.aim(p, q); }
    this.glide(); this.dress();
  }
  /** From where the camera was before the change to where it belongs now. */
  private glide() {
    if (this.cut.t >= 1 || !this.shown_) return;
    const k = smooth(0, 1, this.cut.t);
    p.copy(this.camera.position).applyMatrix4(this.rig.matrix).lerp(this.cut.at, 1 - k); q.copy(this.rig.quaternion).multiply(this.camera.quaternion).slerp(this.cut.turn, 1 - k);
    this.aim(p, q);
  }

  pose(effort: number, dt = 0) {
    if (this.flight.on) { this.hang(dt); return; }
    const ski = this.skiing ? this.skis : null;
    const sway = Math.sin(this.phase) * 0.011 * effort, rough = Math.min(1, Math.abs(this.v) / 9) * (0.0014 + ROUGH[this.surface] * 0.006), roll = clamp(this.lean, -0.5, 0.5);
    this.rig.position.set(this.x + Math.cos(this.yaw) * sway, ski ? this.y + 1.5 - ski.tuck * 0.28 : this.y + EYE + this.dip + Math.abs(Math.cos(this.phase)) * 0.011 * effort + (Math.random() - 0.5) * rough, this.z + Math.sin(this.yaw) * sway);
    this.rig.rotation.set(this.slope * 0.82 + this.tilt - this.dip * 0.25, -this.yaw, -roll * 0.62 - sway * 0.5);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(this.look.pitch - 0.045, -this.look.yaw, 0);
    this.front.rotation.set(0.05 + this.dip * 0.9, -this.steer * 0.3 / (1 + Math.abs(this.v) * 0.12) - this.steer * 0.05, -roll * 0.25);
    this.rig.updateMatrix(); back.copy(this.rig.matrix).invert();
    if (ski && this.man) {
      const high = this.height, air = smooth(0, 0.5, high);
      e.set(ski.pitch * (1 - air) + clamp(this.vy * 0.026, -0.35, 0.15) * air, -this.yaw, ski.roll * (1 - air), 'YXZ');
      there.compose(p.set(this.x, this.y, this.z), q.setFromEuler(e).multiply(turned.setFromAxisAngle(up.set(0, 1, 0), -ski.skid)), one);
      this.man.group.matrix.multiplyMatrices(back, there); this.body.copy(there); this.easing();
      this.red!.visible = false; this.man.light(there, ski.flood);
      this.man.ski(ski, this.v, this.manner.ride.time, this.look.yaw, this.body);
      e.set(ski.pitch, -this.yaw, ski.roll);
      there.compose(p.set(this.x, ski.y, this.z), q.setFromEuler(e), one);
      this.shade!.matrix.multiplyMatrices(back, there); (this.shade!.material as THREE.MeshBasicMaterial).opacity = 0.26 / (1 + high * 7);
    } else if (this.man) {
      const r = this.manner.ride, high = this.height, pitch = this.stands.pitch * (this.roof ? 1 : 1 - clamp(high * 3, 0, 1)) + this.tilt * 1.3, shiver = r.shake * 0.35;
      e.set(pitch, -this.yaw, -r.lean, 'YXZ'); there.compose(p.set(this.x, this.stands.y + high + shiver, this.z), q.setFromEuler(e), one);
      this.man.group.matrix.multiplyMatrices(back, there); this.body.copy(there); this.easing();
      const red = this.man.light(there); this.red!.visible = red > 0; (this.red!.material as THREE.MeshBasicMaterial).color.setScalar(red / (1 + high * 2));
      this.man.pose(r, -r.lean - this.stands.bank, this.ridden);
      // The dark patch stays on the ground when the bicycle leans or jumps.
      e.set(this.stands.pitch, -this.yaw, 0); there.compose(p.set(this.x, this.stands.y, this.z), q.setFromEuler(e), one); this.shade!.matrix.multiplyMatrices(back, there); (this.shade!.material as THREE.MeshBasicMaterial).opacity = 1 / (1 + high * 7);
    }
    // From the saddle to the place behind, over the shoulder, so that the camera does not go through the head.
    const k = smooth(0, 1, this.out);
    if (k > 0 && this.shown_) {
      const arc = Math.sin(Math.PI * k), w = p.set(0, 0, 0).applyMatrix4(this.rig.matrix), t = q.copy(this.rig.quaternion).multiply(this.camera.quaternion);
      w.lerp(this.chase.at, k); w.y += arc * 0.42 + k * this.lift; w.x -= Math.cos(this.yaw) * arc * 0.3 * this.side; w.z -= Math.sin(this.yaw) * arc * 0.3 * this.side;
      this.aim(w, t.slerp(this.chase.turn, k));
    }
    this.glide(); this.dress();
  }
  /** Puts the camera anywhere in the world. */
  aim(at: THREE.Vector3, turn: THREE.Quaternion) {
    this.camera.position.copy(at).applyMatrix4(back);
    this.camera.quaternion.copy(turn).premultiply(turned.setFromRotationMatrix(back));
  }
  /** Where head and shoulders are in the picture, seen from behind. */
  box(): [number, number, number, number] | undefined {
    if (this.out < 0.5) return;
    const c = this.camera, a = p.set(this.x, this.stands.y + 1.72, this.z).project(c), x = (a.x + 1) / 2, y = (1 - a.y) / 2, one = 0.5 / (Math.max(1, (this.flight.on ? this.flight.at : this.chase.at).distanceTo(p.set(this.x, this.stands.y + 1.4, this.z))) * Math.tan((c.fov * Math.PI) / 360));
    return [x - (0.36 * one) / c.aspect, y - 0.04, x + (0.36 * one) / c.aspect, y + one];
  }
  /** From inside one sees only the handlebars; the rest still throws its shadow on the street. */
  private dress() {
    const seen = this.shown_ && this.out > 0.2;
    this.front.visible = this.shown_ && !seen && !this.flight.on && !this.skiing;
    if (!this.man || seen === this.seen) return;
    this.seen = seen;
    this.man.group.visible = this.shade!.visible = this.shown_;
    this.man.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.colorWrite = seen; m.depthWrite = seen && !m.transparent; } });
  }
  /** Without the rider the camera is where the eyes would be. */
  show(on: boolean) { if (on !== this.shown_) { this.shown_ = on; this.seen = null; } this.dress(); }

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

const back = new THREE.Matrix4(), there = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), turned = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(), pull = new THREE.Vector3();
/** The street gets no light from the sky right under the tyres, and less under the whole bicycle. */
function shade(): THREE.Mesh {
  const n = [18, 40], g = new THREE.PlaneGeometry(1.1, 2.3, n[0], n[1]).rotateX(-Math.PI / 2), a = g.attributes.position, c = new Float32Array(a.count * 4);
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), z = a.getZ(i), soft = (dx: number, dz: number) => Math.max(0, 1 - Math.hypot(dx, dz)), s = (v: number) => v * v * (3 - 2 * v);
    c[i * 4 + 3] = Math.min(0.72, s(soft(x / 0.55, z / 1.12)) * 0.34 + s(soft(x / 0.13, (z - WHEELS.rear) / 0.3)) * 0.55 + s(soft(x / 0.13, (z - WHEELS.front) / 0.3)) * 0.55);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -24 }));
  m.position.y = 0; g.translate(0, 0.012, 0); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 1;
  return m;
}
/** The spot of the rear light on the road behind the wheel, for the night. Of the same stuff as the shadow, so that the graphics card has nothing new to prepare. */
function red(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1.9, 2.8, 16, 24).rotateX(-Math.PI / 2).translate(0, 0.012, 1.55), a = g.attributes.position, c = new Float32Array(a.count * 4);
  for (let i = 0; i < a.count; i++) {
    // The lamp hangs 85 cm above the road and shines backwards: far = metres behind it. The edge is soft on all sides.
    const x = a.getX(i), far = a.getZ(i) - 0.32, r2 = x * x + far * far + 0.73, soft = Math.max(0, 1 - Math.hypot(x / 0.94, (a.getZ(i) - 1.4) / 1.52));
    c.set([1, 0.035, 0.012, (0.05 * soft * soft * Math.max(0, far + 0.25)) / (r2 * Math.sqrt(r2))], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -24 }));
  m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 1; m.visible = false;
  return m;
}
