import * as THREE from 'three';
import { clamp, hash, smooth, toLocal } from '../shared/geo';
import type { TileData } from '../shared/types';
import { type Piece, type Raw, read } from './carriageways';
import { type Fleet, KINDS, kindOf, paintOf } from './cars';
import { Coaches, MODELS, type Section, STYLE, WORK } from './coach';
import { type Car, Flow, type Other, type Scene } from './flow';
import { beams, bridge } from './lamps';
import { carried, type Eye, Many } from './many';
import { world as shared } from './materials';
import { small } from './pack';
import { flows, rush } from './rush';
import type { Streets } from './streets';
import { seattle } from './transit';
import type { Wake } from './wake';

// What one sees of a freeway: close by real cars and lorries, farther off simple bodies, at night points of light, and beyond the cars that really
// drive (flow.ts) others that only glide along their lane.

/** Where I-5 is always slow: latitude, longitude, up to how many metres from there, and how fast it goes. */
const SLOW: [number, number, number, number][] = [[47.6085, -122.3295, 1100, 15], [47.65, -122.3224, 900, 20], [47.57, -122.3205, 700, 20]];
/** Up to there cars have all their parts, and from there on their lamps are drawn as points. */
const NEAR = 380, LAMPS = 70;
/** From the middle of the nose to the first axle. */
const NOSE = { 1: 1.3, 2: 2.65, 3: 1 } as Record<number, number>;
const NONE = -99;
/** A lorry of the American kind with its bonnet, and the trailer that hangs on it. */
const LORRY: Section[] = [
  { ends: [-1.3, 3.1], caps: [true, true], wide: 2.4, low: 0.5, high: 3.7, plan: 0.2, rake: 0, face: [[0.5, 0.05], [0.8, 0], [1.6, 0.12], [1.85, 0.5], [2, 1.35], [2.85, 1.7], [3.7, 2.35]], roof: 0.3, wheels: [0, 4.4, 5.7], r: 0.5, doors: [2.02, 2.82, 2.9, 0], style: STYLE.van, from: 0, to: 5,
    extra: (w) => { w.joint = 1; w.lump([0, 0.8, 4.6], [0.5, 0.16, 2.1], 0, 0.8, 8, 4); for (const e of [-1, 1]) { w.lump([e * 1.36, 2.25, 0.45], [0.09, 0.32, 0.08], 0, 0.6, 8, 5); w.lump([e * 1.02, 0.72, 2.2], [0.26, 0.28, 0.75], 0, 0.75, 8, 5); } w.joint = 2; for (const e of [-1, 1]) w.tube([[e * 1.05, 1, 3.3], [e * 1.05, 3.9, 3.3]], 0.07, 0, 7); } },
  { ends: [-0.9, 13.1], caps: [false, true], wide: 2.55, low: 1.02, high: 4.05, plan: 0.06, rake: 0, roof: 0.05, wheels: [10.6, 11.9], r: 0.5, doors: [NONE, NONE, NONE, NONE], style: STYLE.trailer, from: 5, to: 16.2,
    extra: (w) => { w.joint = 1; for (const e of [-1, 1]) { w.lump([e * 0.75, 0.62, 2.3], [0.07, 0.42, 0.09], 0, 0.8, 6, 4); w.lump([e * 0.95, 0.55, 12.85], [0.3, 0.32, 0.015], 0, 0.9, 6, 3); } w.lump([0, 0.92, 7], [0.45, 0.12, 5.6], 0, 0.85, 6, 4); w.joint = 2; w.lump([0, 0.55, 13.05], [1.15, 0.06, 0.05], 0, 0.8, 6, 4); } },
];
const BODIES = [0xd9dad8, 0xd9dad8, 0x8c1c1a, 0x1d3f6e, 0x1b1c1e, 0x2f5a3c, 0xb8862a].map((c) => new THREE.Color(c)), VANS = [0xe4e5e3, 0xe4e5e3, 0xdcdedd, 0x4a3a28, 0x2a3f58].map((c) => new THREE.Color(c)), BUSES = [0x0f5f63, 0x1c5c3c, 0x1d4f86].map((c) => new THREE.Color(c)), WHITE = new THREE.Color(0.8, 0.8, 0.79);

/** Boxes without a floor, and the colour of their sides and of their roof: far away nobody sees more of a car. Each: half its width, from and to upwards, from and to backwards. */
function boxes(all: [w: number, y0: number, y1: number, z0: number, z1: number, side: number, top: number][]): THREE.BufferGeometry {
  const pos: number[] = [], rgb: number[] = [];
  for (const [w, a, b, f, k, side, top] of all) for (const [q, c] of [[[-w, a, f, -w, b, f, w, b, f, w, a, f], side], [[w, a, k, w, b, k, -w, b, k, -w, a, k], side], [[-w, a, k, -w, b, k, -w, b, f, -w, a, f], side], [[w, a, f, w, b, f, w, b, k, w, a, k], side], [[-w, b, f, -w, b, k, w, b, k, w, b, f], top]] as [number[], number][]) for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); rgb.push(c, c, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals(); return g;
}
/** The same plain material that prams and dogs have, so that nothing new has to be made ready. */
const plain = (glow = 0) => carried(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: glow }));

/** Somebody who only glides along a line of the map, too far away to be more. */
interface Ghost { r: Raw; off: number; from: number; v: number; i: number; big: boolean; colour: THREE.Color }

/** All that drives on the freeways. */
export class Stream {
  readonly group = new THREE.Group(); readonly flow: Flow;
  /** Those on ramps close by, for the traffic in town. */ near: Other[] = [];
  /** Takes over a car at the end of its ramp. */ take: (c: Car) => boolean = () => false; /** The cars from town that are on a ramp. */ town: () => Other[] = () => [];
  honk = 0; private time = 0; private wait = 0; private seen = -1; private due = 0; private squares = new Set<TileData>(); private ghosts: Ghost[] = []; private lines = new WeakMap<TileData, Raw[]>(); private guest: Car | null = null;
  private coaches: Coaches; private bodies: Many; private lorries: Many; private white: Many; private red: Many; private speeds = new Map<number, number>(); private slow: [number, number, number, number][] = [];
  private scene: Scene; private most = small() ? 140 : 420; private big: Car[] = [];
  private left: boolean;

  constructor(private streets: Streets, private fleet: Fleet, private eye: Eye, private wake: Wake) {
    const { origin, region } = streets.world, here = seattle(origin); this.left = region.left;
    if (here) this.slow = SLOW.map(([lat, lon, r, v]) => [...toLocal(origin, lat, lon), r, v]);
    this.coaches = new Coaches([LORRY, MODELS.short, WORK.parcel], here ? ['101|RENTON', '150|KENT STATION', '322|KENMORE'] : ['X|EXPRESS'], eye);
    const far = small() ? 300 : 900;
    this.bodies = new Many(boxes([[0.92, 0.28, 0.95, -2.3, 2.3, 1, 1], [0.78, 0.95, 1.46, -0.8, 1.7, 0.05, 0.95]]), plain(), far, false, true, undefined, true);
    this.lorries = new Many(boxes([[1.2, 0.5, 3.6, -9.5, -5.2, 0.8, 0.8], [1.27, 1.1, 4.05, -4.5, 9.5, 1, 1], [1.1, 0.35, 1.1, -5.2, 9.2, 0.04, 0.04]]), plain(), 160, false, true, undefined, true);
    // A sheet that leans back, so that one sees it from the road and from above.
    const lamps = () => { const g = new THREE.PlaneGeometry(1.5, 0.75).rotateY(Math.PI).rotateX(0.75); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); return g; };
    this.white = new Many(lamps(), plain(0xfff0d8), far, false, true, undefined, true); this.red = new Many(lamps(), plain(0xff1408), far, false, true, undefined, true);
    this.group.add(this.coaches.group, this.bodies.mesh, this.lorries.mesh, this.white.mesh, this.red.mesh);
    this.flow = new Flow((c, p, lane) => this.make(c, p, lane));
    this.scene = { x: 0, y: 0, z: 0, yaw: 0, v: 0, left: region.left, reach: 900, most: this.most, busy: 1, others: [], seen: (x, y, z) => eye.in(x, y, z, 12), flow: (x, z) => this.pace(x, z), leave: (c) => this.leave(c) };
  }
  /** What drives in this lane: lorries on the side of the exits, buses among those who share a car. */
  private make(c: Car, p: Piece, lane: number) {
    const { guest } = this, kind = p.kinds[lane], outer = this.left ? lane : p.n - 1 - lane, dice = Math.random(); c.seed = Math.random(); c.pools = kind === 'p' || kind === 'b'; c.driver = this.left ? 1 : -1;
    if (guest) { c.kind = guest.kind; c.seed = guest.seed; c.colour = guest.colour; c.taxi = guest.taxi; c.rolled = guest.rolled; }
    else if ((kind === 'b' || (c.pools && dice < 0.07)) && !p.low) { c.model = 2; c.long = 12.2; c.wide = 2.55; c.heavy = true; c.colour = BUSES[Math.floor(c.seed * 3)]; c.row = Math.floor(c.seed * 97) % 3; return; }
    else if (!c.pools && p.n > 2 && outer < 2 && dice < 0.11) { c.model = 1; c.long = 19.4; c.wide = 2.55; c.heavy = true; c.colour = BODIES[Math.floor(c.seed * BODIES.length)]; return; }
    else if (!c.pools && p.n > 1 && !p.low && outer < 3 && dice < 0.16) { c.model = 3; c.long = 7.1; c.wide = 2.25; c.heavy = true; c.colour = VANS[Math.floor(c.seed * VANS.length)]; return; }
    else { c.kind = kindOf(this.streets.world.region.cc, c.seed); if (c.kind > 5) c.kind = 3; c.colour = paintOf(c.kind, c.seed); }
    c.long = KINDS[c.kind].long; c.wide = KINDS[c.kind].wide; c.heavy = c.kind === 5;
  }
  /** How fast one gets on there. Where much is going on the road is full, at night it is not. */
  private pace(x: number, z: number): number {
    const k = Math.round(x / 90) * 65536 + Math.round(z / 90), was = this.speeds.get(k); if (was !== undefined) return was;
    let v = 40 - 22 * smooth(22, 70, this.streets.bustle(x, z)); for (const [a, b, r, s] of this.slow) { const q = smooth(r * 0.55, r, Math.hypot(x - a, z - b)); v = Math.min(v, s + (40 - s) * q); }
    v += (40 - v) * shared.night.value * 0.75; this.speeds.set(k, v); return v;
  }
  /** Somebody from town comes up a ramp. */
  enter(c: { x: number; y: number; z: number; yaw: number; v: number; kind: number; seed: number; taxi: number; rolled: number }, colour: THREE.Color): boolean {
    this.guest = { ...c, colour } as Car; const on = this.flow.enter(c.x, c.y, c.z, Math.sin(c.yaw), -Math.cos(c.yaw), c.v); this.guest = null; return !!on;
  }
  /** A ramp ends in town. Close to the rider the traffic there takes the car over; what is far away or out of sight may go. */
  private leave(c: Car): boolean { return Math.hypot(c.x - this.scene.x, c.z - this.scene.z) > 235 || (!c.model && this.take(c)); }

  /** Learns the freeways of the squares that have come. */
  private learn(dt: number) {
    // Squares come one after the other. It is enough to look once they are there.
    const { world } = this.streets; if (this.seen !== world.version) { this.seen = world.version; this.due ||= 0.8; } if (!this.due || (this.due -= dt) > 0) return; this.due = 0; this.speeds.clear();
    const all = [...world.tiles.values()].map((t) => t.data).filter((d) => d.lod < 2), close = all.filter((d) => !d.lod);
    if (close.length !== this.squares.size || close.some((d) => !this.squares.has(d))) { this.squares = new Set(close); this.flow.learn(close.flatMap((d) => d.roads), this.left); }
    const lines = all.flatMap((d) => { let l = this.lines.get(d); if (!l) this.lines.set(d, (l = d.roads.filter((r) => flows(r) && r.lanes!.n > 1 && r.rank === 7).flatMap((r) => read(r, this.left)).filter((r) => r.n > 1 && r.s[r.s.length - 1] > 60))); return l; });
    const room = small() ? 260 : 950, many = lines.reduce((a, r) => a + (r.s[r.s.length - 1] * r.n) / 85, 0), step = 85 * ([1, 1.5, 2, 3, 4.5].find((k) => many / k < room) ?? 7); this.ghosts = [];
    for (const r of lines) for (let l = 0; l < r.n; l++) { const h = hash(r.x[0], r.z[0], l), len = r.s[r.s.length - 1], n = Math.floor(len / step + h); for (let k = 0; k < n; k++) { const a = hash(k * 7.3 + l, h * 991, r.n), big = r.n > 2 && l > r.n - 3 && a < 0.12; this.ghosts.push({ r, off: (l + 0.5) * r.wide, from: ((k + h * 0.7 + a * 0.3) * len) / n, v: 25 + h * 3, i: 0, big, colour: big ? WHITE : paintOf(0, a) }); } }
  }

  update(dt: number, me: { x: number; y: number; z: number; yaw: number; v: number }) {
    const { scene, flow, streets, eye } = this, { world } = streets; rush.left = rush.right = 0; rush.passes.length = 0; this.learn(dt); this.time += dt; this.honk = Math.max(0, this.honk - dt);
    if (dt > 0) {
      if ((this.wait -= dt) < 0) { this.wait = 20; this.speeds.clear(); }
      scene.x = me.x; scene.y = me.y; scene.z = me.z; scene.yaw = me.yaw; scene.v = me.v; scene.busy = 1 - 0.45 * shared.night.value; scene.others = this.town();
      flow.step(Math.min(dt, 0.1), scene, (x, y, z) => world.floor(x, z, y).y); if (flow.horn && !this.honk) this.honk = 6;
      this.near = []; for (const c of flow.cars) if ((c.p.starts || c.p.stops) && Math.abs(c.x - me.x) + Math.abs(c.z - me.z) < 330) this.near.push(c);
      this.hear(me);
    }
    this.show(dt > 0, me, eye);
  }
  /** How the road sounds here: every car adds to the rush, those that pass close by are heard one by one. */
  private hear(me: { x: number; y: number; z: number; yaw: number; v: number }) {
    const fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    for (const c of this.flow.cars) {
      const dx = c.x - me.x, dy = c.y - me.y, dz = c.z - me.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 250000) continue;
      const d = Math.sqrt(d2), loud = ((c.v / 26) ** 2 * (c.heavy ? 3 : 1)) / (1 + d2 / 500), side = (dz * fx - dx * fz) / Math.max(12, d); rush.left += loud * (0.5 - 0.45 * side); rush.right += loud * (0.5 + 0.45 * side);
      // A moment before it is beside the rider.
      const sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw), along = dx * sx + dz * sz, speed = c.v - me.v * (sx * fx + sz * fz), now = d < 45 && Math.abs(speed) > 3 && along * speed < 0 && Math.abs(along) - c.long / 2 < Math.abs(speed) * 0.22;
      if (now && !c.past) { const away = Math.abs(dz * sx - dx * sz) + Math.abs(dy); if (away < 16) rush.passes.push({ side: clamp(side * 1.6, -0.9, 0.9), away, v: Math.abs(speed), big: c.heavy }); c.past = 1; } else if (!now && Math.abs(along) > 25) c.past = 0;
    }
  }
  /** Keeps a point out of the vehicles, as Traffic.push does. */
  push(p: { x: number; z: number }, r: number, y: number): number {
    let hit = 0;
    for (const c of this.flow.cars) {
      const dx = p.x - c.x, dz = p.z - c.z, half = c.long / 2; if (dx * dx + dz * dz > (half + 3) ** 2 || Math.abs(c.y - y) > (c.model ? 4 : 2)) continue;
      const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), a = dx * fx + dz * fz, b = -dx * fz + dz * fx, A = half + r * 0.6 - Math.abs(a), B = c.wide / 2 + r * 0.6 - Math.abs(b); if (A <= 0 || B <= 0) continue;
      if (B < A) { const e = b < 0 ? -B : B; p.x -= fz * e; p.z += fx * e; } else { const e = a < 0 ? -A : A; p.x += fx * e; p.z += fz * e; }
      hit = Math.max(hit, Math.min(A, B));
    }
    return hit;
  }

  private show(moved: boolean, me: { x: number; z: number }, eye: Eye) {
    const { coaches, bodies, lorries, white, red, fleet, wake, big, flow } = this, night = shared.night.value, dark = night > 0.25, { x: ex, y: ey, z: ez } = eye.at, edge = flow.reach;
    coaches.begin(); bodies.n = lorries.n = white.n = red.n = big.length = 0;
    /** size: smaller than it is only where it is just coming or going, far away. */
    const body = (who: object, long: boolean, x: number, y: number, z: number, yaw: number, pitch: number, colour: THREE.Color, size: number, tall = 1) => { const m = long ? lorries : bodies; if (m.full) return; const i = m.add(x, y, z, yaw, pitch, size, 0, tall); m.tint(i, colour); m.follow(i, who, yaw, 3); };
    // One pair of lamps for each: white if it comes, red if it goes. They grow with the distance, so that they stay visible.
    const lamp = (who: object, x: number, y: number, z: number, yaw: number, half: number, d: number, size: number, brake: number) => {
      const sx = Math.sin(yaw), sz = -Math.cos(yaw), on = (ex - x) * sx + (ez - z) * sz > 0, m = on ? white : red; if (m.full) return; const e = on ? half : -half, turn = on ? yaw : yaw + Math.PI, k = size * smooth(LAMPS, LAMPS * 2, d) * Math.min(6, 0.75 + d / 420) * (on ? 1 : 0.85 + brake * 0.6);
      const i = m.add(x + sx * e, y + 0.75, z + sz * e, turn, 0, k); m.follow(i, who, turn, 4);
    };
    for (const c of flow.cars) {
      const half = c.long / 2, d = Math.hypot(c.x - ex, c.y - ey, c.z - ez), size = 1 - smooth(edge - 60, edge, Math.hypot(c.x - me.x, c.z - me.z)), close = d < NEAR;
      if (close && !c.model) { if (moved && fleet.ready) fleet.moving.push(c); } // The fleet looks for itself who is in view.
      if (d < 80 && !(Math.abs(c.y - bridge.y) > 3)) beams.push(c.x, c.z, c.yaw, 1);
      if (size <= 0 || !eye.in(c.x, c.y + 1, c.z, half + 2)) continue;
      if (close && c.model) big.push(c); else if (!close) body(c, c.model === 1 || c.model === 2, c.x, c.y, c.z, c.yaw, c.pitch, c.model === 1 ? WHITE : c.colour, size * (c.model === 2 ? 0.64 : c.model === 3 ? 1.3 : 1), c.model === 2 ? 1.2 : c.model === 3 ? 1.5 : 1);
      if (dark) {
        if (d > LAMPS) lamp(c, c.x, c.y, c.z, c.yaw, half, d, size, c.brake);
        if (d < 170) { const sx = Math.sin(c.yaw) * half * 0.96, sz = -Math.cos(c.yaw) * half * 0.96, up = Math.tan(c.pitch) * half; wake.front(c.x + sx, c.y + up, c.z + sz, c.yaw, c.pitch, c.wide); wake.back(c.x - sx, c.y - up, c.z - sz, c.yaw, c.pitch, c.wide, c.v, c.brake, c.seed * 90); }
      } else if (d < 120) wake.back(c.x - Math.sin(c.yaw) * half, c.y, c.z + Math.cos(c.yaw) * half, c.yaw, c.pitch, c.wide, c.v, c.brake, c.seed * 90);
    }
    // There are only so many models of lorries and buses. The closest ones get them.
    big.sort((a, b) => Math.hypot(a.x - ex, a.z - ez) - Math.hypot(b.x - ex, b.z - ez)); const used = [0, 0, 0, 0];
    for (const c of big) if (++used[c.model] > 14) body(c, c.model < 3, c.x, c.y, c.z, c.yaw, c.pitch, c.model === 1 ? WHITE : c.colour, c.model === 2 ? 0.64 : c.model === 3 ? 1.3 : 1, c.model === 2 ? 1.2 : c.model === 3 ? 1.5 : 1);
    else coaches.put({ who: c, model: c.model - 1, colour: c.colour, at: (b) => flow.trail(c, NOSE[c.model], b), rolled: c.rolled, brake: c.brake > 0.5, blink: c.blink, row: c.row });
    for (const g of this.ghosts) {
      const { r } = g, { s } = r, m = s.length - 1, at = (g.from + g.v * this.time) % s[m]; if (s[g.i] > at) g.i = 0; while (g.i < m - 1 && s[g.i + 1] < at) g.i++;
      const i = g.i, l = s[i + 1] - s[i] || 1, t = (at - s[i]) / l, dx = (r.x[i + 1] - r.x[i]) / l, dz = (r.z[i + 1] - r.z[i]) / l, off = r.first[i] + (r.first[i + 1] - r.first[i]) * t + g.off, x = r.x[i] + dx * t * l - dz * off, z = r.z[i] + dz * t * l + dx * off;
      const size = smooth(edge - 60, edge, Math.hypot(x - me.x, z - me.z)); if (size <= 0) continue; const y = r.y[i] + (r.y[i + 1] - r.y[i]) * t + 0.1; if (!eye.in(x, y, z, 12)) continue;
      const yaw = Math.atan2(dx, -dz), d = Math.hypot(x - ex, y - ey, z - ez); body(g, g.big, x, y, z, yaw, 0, g.colour, size); if (dark) lamp(g, x, y, z, yaw, g.big ? 9.5 : 2.3, d, size, 0);
    }
    for (const [m, k] of [[white, 5], [red, 2.2]] as const) (m.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = k * night;
    coaches.done(); for (const m of [bodies, lorries, white, red]) m.done();
  }
  close() { rush.left = rush.right = rush.passes.length = 0; this.coaches.close(); this.group.removeFromParent(); for (const { mesh } of [this.bodies, this.lorries, this.white, this.red]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); } }
}
