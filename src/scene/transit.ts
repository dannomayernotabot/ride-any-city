import * as THREE from 'three';
import { stops } from '../landmarks/districts';
import { contact, type Probe } from '../shared/cars';
import { gap, hash, toLocal } from '../shared/geo';
import { DOOR_CLEARANCE, type Road } from '../shared/types';
import { Coaches, MODELS, type Section, WORK } from './coach';
import { type Eye, Many } from './many';
import { bar, box, dye, join, rod } from './models';
import { type Path, pathOf, type Streets, yawTo } from './streets';
import { TWO, type Wheels } from './wheels';
import { stand } from './stance';
import { Trolley } from './trolley';
import { Wires } from './wires';

// Buses, trams and trains that keep to their real lines. Only Seattle has them so far; tools/seattle/transit.mjs makes the list of lines and stops from the city's open data.

export interface Line { id: string; to: string; kind: 'trolley' | 'rapid' | 'tram' | 'train'; x: number[]; z: number[] }
export interface Stop { x: number; z: number; /** What those who wait look at: the street. */ yaw: number; street: boolean }
interface File { lines: { id: string; to: string; kind: string; at: number[] }[] }
/** How a kind of vehicle is built and driven. base: from the first axle to the one that says where its front part points. */
export interface Make { model: number; /** From the middle of the front part to its nose. */ nose: number; long: number; base: number; wide: number; colours: number[]; wants: number }
const ALL: Record<string, Section[]> = { ...MODELS, ...WORK }, NAMES = Object.keys(ALL);
const make = (name: keyof typeof MODELS | keyof typeof WORK, wants: number, colours: number[]): Make => { const m = ALL[name], [a] = m, z = m[m.length - 1]; return { model: NAMES.indexOf(name), nose: (a.ends[1] - a.ends[0]) / 2, long: z.from + z.ends[1] - a.ends[0], base: a.to - a.from, wide: a.wide, colours, wants }; };
/** King County's colours: purple under the wires, teal, green and blue elsewhere, red for the fast lines. The trams each have one colour. */
export const MAKES = {
  trolley: make('long', 9.5, [0x4a2a6c]), rapid: make('long', 10, [0xa3161c]), hybrid: make('long', 9.5, [0x0f5f63, 0x1c5c3c, 0x1d4f86]), short: make('short', 9.5, [0x0f5f63, 0x1c5c3c, 0x1d4f86]), tram: make('tram', 8.5, [0xb5461c, 0x6a2a62, 0x2b6e8c, 0x8c1d30]), train: make('train', 13, [0xffffff]),
  van: make('van', 10, [0xe4e5e3, 0xe4e5e3, 0xdcdedd, 0x2a3f58, 0x3c4044]), parcel: make('parcel', 9.5, [0xe4e5e3, 0x3d4a58, 0xd8d2c2]), garbage: make('garbage', 6.5, [0xdfe2dd, 0x2f6b4a]),
};
export type Sort = keyof typeof MAKES;
interface Box { x: number; z: number; yaw: number; half: number; wide: number }
/** The serving shelf projects 33 cm on the pavement side only. */
function truck(f: { x: number; z: number; dx: number; dz: number }): Box {
  return { x: f.x - f.dx * 2.6 - f.dz * .165, z: f.z - f.dz * 2.6 + f.dx * .165, yaw: yawTo(f.dx, f.dz), half: 3.67, wide: 2.63 };
}
const FOOD = [0x9c2a22, 0x1f6a6e, 0xd0a23a, 0xe2ddcf, 0x35506e];

export const seattle = (o: { lat: number; lon: number }) => o.lat > 47.45 && o.lat < 47.76 && o.lon > -122.46 && o.lon < -122.2;

/** Which streets the lines follow, and what hangs over and lies in those streets. */
export class Transit {
  readonly trolley = new Trolley();
  readonly group = new THREE.Group(); lines: Line[] = []; /** The stops near the rider. */ here: Stop[] = []; coaches: Coaches | null = null;
  private all: [number, number][] = []; private along = new WeakMap<Road, { line: number; dir: number }[]>(); private wires = new Wires(1800, true); private masts: Many; private flags: Many; private huts: Many; private rails: THREE.Mesh; private key = ''; private gone = false;
  private hires: { kind: number; colour: THREE.Color; x: number; y: number; z: number; yaw: number; pitch: number }[] = []; private food: { colour: THREE.Color; x: number; y: number; z: number; dx: number; dz: number; up: number; roll: number }[] = [];
  constructor(readonly streets: Streets, private eye: Eye) {
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }), glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 });
    this.masts = new Many(join([dye(rod(0.13, 0.09, 7.4, 0, 0, 0, 9), 0x4b5552), dye(rod(0.2, 0.17, 0.35, 0, 0, 0, 9), 0x4b5552), dye(rod(0.1, 0.1, 0.06, 0, 6.9, 0, 9), 0x6d7472)]), iron, 160, true); this.flags = new Many(flag(), iron, 60, true); this.huts = new Many(hut(), glass, 24, true);
    this.rails = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x8d8f90, roughness: 0.32, metalness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); this.rails.frustumCulled = false; this.rails.receiveShadow = true; this.rails.visible = false;
    this.group.add(this.wires.mesh, this.masts.mesh, this.flags.mesh, this.huts.mesh, this.rails); for (const m of [this.masts, this.flags, this.huts]) m.done(); this.wires.done();
    const { origin } = streets.world;
    if (!seattle(origin)) return;
    for (let i = 0; i < stops.length; i += 2) this.all.push(toLocal(origin, stops[i + 1], stops[i]));
    this.arrivals();
    void import('../assets/seattle/transit.json').then(({ default: d }: { default: File }) => {
      if (this.gone) return;
      this.lines = d.lines.map((l) => { const x: number[] = [], z: number[] = []; for (let i = 0; i < l.at.length; i += 2) { const [a, b] = toLocal(origin, l.at[i + 1], l.at[i]); x.push(a); z.push(b); } return { id: l.id, to: l.to, kind: l.kind as Line['kind'], x, z }; });
      this.along = new WeakMap(); this.coaches = new Coaches(NAMES.map((n) => ALL[n]), [...this.lines.map((l) => `${l.id}|${l.to}`), '|TO TERMINAL', '8|MOUNT BAKER', '40|NORTHGATE', '5|SHORELINE', '62|SAND POINT', '48|MOUNT BAKER'], eye); this.group.add(this.coaches.group);
    }, (e) => console.warn('No lines today.', e));
  }
  /** A pin can get here before the first pass of around(). Only lay out
   * the nearby stops and vehicles once for the whole search for a free place. */
  private arrivals() {
    const { world } = this.streets;
    let x = Infinity, z = Infinity, version = -1, near: Box[] = [];
    world.curb = (p, r) => {
      if (version !== world.version || Math.hypot(p.x - x, p.z - z) > 16) {
        x = p.x; z = p.z; version = world.version; near = [];
        const paths: Path[] = [];
        for (const { data } of world.around(x, z, 48)) if (!data.lod) for (const road of data.roads) {
          if (road.rank < 2) continue;
          // A long street may pass the pin without a bend beside it.
          const a = road.pts;
          for (let i = 3; i < a.length; i += 3) {
            if (x < Math.min(a[i - 3], a[i]) - 48 || x > Math.max(a[i - 3], a[i]) + 48 ||
                z < Math.min(a[i - 1], a[i + 2]) - 48 || z > Math.max(a[i - 1], a[i + 2]) + 48) continue;
            paths.push(pathOf(road)); break;
          }
        }
        const { food, hires } = this.park(x, z, paths);
        for (const f of food) near.push(truck(f));
        for (const b of hires) {
          const small = b.kind === TWO.scooter;
          near.push({ x: b.x, z: b.z, yaw: b.yaw, half: small ? .66 : .96, wide: small ? .56 : .72 });
        }
        for (const [a, b] of this.all) {
          if (Math.hypot(x - a, z - b) >= 28) continue;
          const s = this.stop(a, b, paths);
          if (!s.street) continue;
          near.push({ x: a, z: b, yaw: s.yaw, half: .23, wide: .14 });
          const h = this.shelter(s);
          if (h) near.push({ ...h, yaw: h.yaw + Math.PI / 2, half: 1.8, wide: 1.6 });
        }
      }
      return near.some(q => contact(p, r, q.x, q.z, q.yaw, q.half, q.wide));
    };
  }
  /** Stops and parked vehicles are chosen on the same grid as the streets. */
  private seed(x: number, z: number, a: number, b: number) {
    const g = this.streets.world.grid;
    return Math.floor(Math.abs((x * g.scale + g.x) * a + (z * g.scale + g.z) * b));
  }
  /** Which lines run along this street, and in which direction. */
  on(p: Path): { line: number; dir: number }[] {
    const have = this.along.get(p.road); if (have) return have;
    if (p.road.rank < 2) return [];
    const out: { line: number; dir: number }[] = [], n = Math.max(2, Math.ceil(p.len / 25)), at = Array.from({ length: n + 1 }, (_, i) => this.streets.at(p, (p.len * i) / n, 0));
    this.lines.forEach((l, line) => {
      let way = 0, missed = false;
      for (const q of at) {
        let best = 1e9, k = 0;
        for (let i = 1; i < l.x.length; i++) {
          if (q.x < Math.min(l.x[i - 1], l.x[i]) - 30 || q.x > Math.max(l.x[i - 1], l.x[i]) + 30 || q.z < Math.min(l.z[i - 1], l.z[i]) - 30 || q.z > Math.max(l.z[i - 1], l.z[i]) + 30) continue;
          const dx = l.x[i] - l.x[i - 1], dz = l.z[i] - l.z[i - 1], len = Math.hypot(dx, dz) || 1, c = (q.dx * dx + q.dz * dz) / len; if (Math.abs(c) < 0.9) continue; const t = Math.max(0, Math.min(1, ((q.x - l.x[i - 1]) * dx + (q.z - l.z[i - 1]) * dz) / (len * len))), d = Math.hypot(l.x[i - 1] + dx * t - q.x, l.z[i - 1] + dz * t - q.z) - (len > 700 ? 14 : 0); if (d < best) { best = d; k = Math.sign(c); }
        }
        // A short jog can put one tangent across the route at an otherwise good match.
        if (best > 15) {
          if (l.kind !== 'trolley' || missed || n < 6) return;
          missed = true;
        } else way += k;
      }
      if (Math.abs(way) > n * 0.8) { out.push({ line, dir: Math.sign(way) }); if (!p.road.oneway) out.push({ line, dir: -Math.sign(way) }); }
    });
    const kept = p.road.oneway ? out.map((o) => ({ line: o.line, dir: 1 })) : out; this.along.set(p.road, kept); return kept;
  }
  /** How far from the middle of the street they drive: buses at the kerb, trams where their rails are, and trains between the two halves of the street. */
  place(r: Road, dir: number, sort: Sort): number {
    if (sort === 'train') return r.oneway ? -r.half - 2.1 : dir * 1.9;
    const left = this.streets.world.region.left ? -1 : 1; if (!r.oneway) return dir * left * (r.half > 5.8 ? r.half * 0.72 : Math.min(r.half * 0.45, Math.max(1.4, r.half - 3.15)));
    const n = Math.max(1, Math.round((r.half * 2) / 3.4)); return left * (r.half - r.half / n);
  }
  /** Which row of the signs belongs to a line. -1: a line that isn't on the map; -2: out of service. */
  sign(line: number): number { return line >= 0 ? line : line < -1 ? this.lines.length : this.lines.length + 1 + Math.floor(Math.random() * 5); }
  /** The apron crosses the sidewalk and may start in the next tile. */
  mastSite(r: Road, x: number, z: number) {
    if (!this.streets.paved(r, x, z)) return false;
    for (const { data } of this.streets.world.around(x, z, 60)) {
      const p = data.publicWays;
      if (p) for (let i = 0; i < p.length; i += 4) if (gap(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]) < DOOR_CLEARANCE) return false;
    }
    return true;
  }
  /** Once a second: puts up the wires and masts, the rails and the stops around the rider. */
  around(x: number, z: number) {
    const { streets } = this, { world } = streets; if (!this.lines.length) return;
    const paths = streets.close.filter((p) => this.on(p).length), key = `${world.version}:${streets.close.length}:${paths.length}:${Math.round(x / 90)},${Math.round(z / 90)}`; if (key === this.key) return; this.key = key;
    this.here = this.all.filter(([a, b]) => Math.hypot(a - x, b - z) < 260).map(([a, b]) => this.stop(a, b));
    this.wires.n = this.masts.n = this.flags.n = this.huts.n = 0; const piece = new Float32Array(7), rail: number[] = [], up: number[] = [], index: number[] = [];
    const wire = (a: number[], b: number[], kind: number) => { piece.set(a); piece.set(b, 3); piece[6] = kind; this.wires.add(piece, 0); };
    const held = this.trolley.hang(this, x, z, this.masts, wire);
    for (const p of paths) {
      const r = p.road, lines = this.on(p).map((o) => ({ kind: this.lines[o.line].kind, dir: o.dir })), dirs = (k: Line['kind']) => [...new Set(lines.filter((l) => l.kind === k).map((l) => l.dir))];
      if (!lines.some((l) => l.kind === 'tram' || l.kind === 'train')) continue;
      const n = Math.max(1, Math.round(p.len / 16)), lie = (s: number, off: number) => { const q = streets.at(p, s, off); return [q.x, world.floor(q.x, q.z, q.y + 0.8).y, q.z]; };
      for (const kind of ['tram', 'train'] as const) for (const dir of dirs(kind)) {
        const off = this.place(r, dir, kind); let last: number[] | null = null;
        for (let i = 0; i <= n; i++) { const q = lie((p.len * i) / n, off); q[1] += 5.38; if (last) wire(last, q, 2); last = q; }
      }
      // Masts on both sides, with a wire across that carries the others.
      for (let s = Math.min(9, p.len / 2); s < p.len - 5; s += 34) {
        const mid = streets.at(p, s, 0); if (held(mid.x, mid.z)) continue;
        const ends = [-1, 1].map((e) => { const q = streets.at(p, s, e * (r.half + 0.45)); return { x: q.x, y: world.floor(q.x, q.z, q.y).y, z: q.z, on: this.mastSite(r, q.x, q.z), yaw: yawTo(q.dx, q.dz) }; });
        for (const q of ends) if (q.on && !this.masts.full) this.masts.add(q.x, q.y - 0.05, q.z, q.yaw);
        if (ends[0].on && ends[1].on) wire([ends[0].x, ends[0].y + 6.9, ends[0].z], [ends[1].x, ends[1].y + 6.9, ends[1].z], 3);
      }
      // The rails lie in the roadway.
      const m = Math.max(1, Math.round(p.len / 6));
      for (const kind of ['tram', 'train'] as const) for (const dir of dirs(kind)) for (const e of [-0.7175, 0.7175]) {
        const off = this.place(r, dir, kind) + e;
        for (let i = 0; i <= m; i++) { for (const w of [-0.035, 0.035]) { const q = streets.at(p, (p.len * i) / m, off + w); rail.push(q.x, world.land(q.x, q.z) + 0.072, q.z); up.push(0, 1, 0); } if (i) { const k = rail.length / 3 - 4; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      }
    }
    this.wires.done(); this.masts.done();
    this.rails.visible = index.length > 0; if (index.length) { this.rails.geometry.dispose(); const g = (this.rails.geometry = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(rail, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index); }
    for (const s of this.here) if (s.street && !this.flags.full) {
      const y = world.floor(s.x, s.z, world.land(s.x, s.z)).y; this.flags.add(s.x, y, s.z, s.yaw + Math.PI / 2);
      const h = !this.huts.full && this.shelter(s);
      if (h) {
        const [floor, pitch, roll] = stand(world, h.x, h.z, h.yaw, y, [.62, .66, 1.68])!;
        this.huts.add(h.x, floor, h.z, h.yaw, pitch, 1, roll);
      }
    }
    this.flags.done(); this.huts.done();
    const { food, hires } = this.park(x, z); this.food = food; this.hires = hires;
  }
  private shelter(s: Stop) {
    const { streets } = this, { world } = streets;
    // Where many wait there is a roof, behind the sign and along the kerb.
    if (streets.bustle(s.x, s.z) > 5 && hash(this.seed(s.x, s.z, 7, 3), 4) < 0.45) {
      const c = Math.cos(s.yaw), k = Math.sin(s.yaw);
      // The posts can straddle a tree pit. Leave room for feet in front of the bench too.
      for (const a of [-4.2, -1.2, -7.2]) {
        const hx = s.x + c * a - k * 1.5, hz = s.z + k * a + c * 1.5;
        const free = (u: number, v: number, r: number) => { const x = hx + c * u - k * v, z = hz + k * u + c * v; return world.rise(x, z) > .1 && !world.push({ x, z }, r, 0, -Infinity, true); };
        if (![[-1.6, .8], [1.6, .8], [-1.6, -.6], [1.6, -.6]].every(([u, v]) => free(u, v, .2))) { if (a === -4.2) break; continue; }
        if (![-1.6, -.8, 0, .8, 1.6].every(u => free(u, -.55, .85))) continue;
        return { x: hx, z: hz, yaw: s.yaw };
      }
    }
  }
  /** Turns to the street that it stands beside. */
  private stop(x: number, z: number, paths: { road: Road }[] = this.streets.close): Stop {
    let best = 16, yaw = 0, street = false;
    for (const p of paths) { const a = p.road.pts; if (p.road.rank < 2) continue; for (let i = 3; i < a.length; i += 3) { const dx = a[i] - a[i - 3], dz = a[i + 2] - a[i - 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[i - 3]) * dx + (z - a[i - 1]) * dz) / l2)), ex = a[i - 3] + dx * t - x, ez = a[i - 1] + dz * t - z, d = Math.hypot(ex, ez); if (d < best) { best = d; yaw = yawTo(ex, ez); street = true; } } }
    return { x, z, yaw, street };
  }
  /** Bikes and scooters for hire stand about in twos and threes, at the edge of busy pavements, and food trucks at the kerb. */
  private park(x: number, z: number, nearby?: Path[]) {
    const { streets } = this, { world } = streets, paths = nearby ?? streets.close;
    // The four that get drawn can change as distant squares load. Reserve
    // every possible truck beside the pin, independent of that drawing limit.
    const hires: typeof this.hires = [], food: typeof this.food = [];
    for (const p of paths) {
      const r = p.road; if (r.rank < 2 || r.rank > 4 || p.len < 40 || r.half < 3.6) continue;
      const seed = this.seed(r.pts[0], r.pts[2], 5.3, 2.9), h = (k: number) => hash(seed, k); if (h(1) > 0.3 || (!nearby && food.length > 3)) continue;
      const s = 16 + h(2) * (p.len - 32), off = r.half - 1.28, q = streets.at(p, s, off); if (streets.bustle(q.x, q.z) < 4 || Math.hypot(q.x - x, q.z - z) > (nearby ? 28 : 250)) continue;
      // Only where no car is parked already. The hatch opens to the pavement.
      if ([-3, -1.5, 0, 1.5, 3].some((e) => { const w = streets.at(p, s + e, off); return world.push({ x: w.x, z: w.z }, 0.9, 0, -Infinity, true) > 0 || world.rise(w.x, w.z) > 0.12; })) continue;
      const a = streets.at(p, s + 2.6, off);
      const [y, pitch, roll] = stand(world, a.x, a.z, yawTo(a.dx, a.dz), a.y + .8, [0, 4.4, .99])!;
      food.push({ colour: new THREE.Color(FOOD[Math.floor(h(3) * FOOD.length)]), x: a.x, y, z: a.z, dx: a.dx, dz: a.dz, up: Math.tan(pitch), roll });
    }
    for (const p of paths) {
      const r = p.road; if (!r.rank || r.walk < 2.2 || r.verge > 0 || p.len < 30) continue;
      const seed = this.seed(r.pts[0], r.pts[2], 3.1, 1.7), h = (k: number) => hash(seed, k), side = h(1) < 0.5 ? -1 : 1, s = 12 + h(2) * (p.len - 24), q = streets.at(p, s, side * (r.half + 0.85)); if (h(3) > 0.34 || Math.hypot(q.x - x, q.z - z) > (nearby ? 28 : 240) || streets.bustle(q.x, q.z) < 2) continue;
      const n = 1 + Math.floor(h(4) * 4.4), scoot = h(5) < 0.5, kind = scoot ? TWO.scooter : TWO.hire, colour = HIRE[scoot ? 2 + Math.floor(h(6) * 2) : Math.floor(h(6) * 2)], yaw = yawTo(q.dz * side, -q.dx * side);
      for (let i = 0; i < n; i++) {
        const w = streets.at(p, s + i * (scoot ? 0.55 : 0.72), side * (r.half + 0.95));
        if (!streets.paved(r, w.x, w.z) || world.push({ x: w.x, z: w.z }, 0.3, 0, -Infinity, true)) continue;
        const turn = yaw + (h(10 + i) - 0.5) * 0.35, front = scoot ? .52 : .58, rear = scoot ? .46 : .5;
        const at = (d: number) => world.floor(w.x + d * Math.sin(turn), w.z - d * Math.cos(turn), w.y).y;
        const a = at(front), b = at(-rear);
        hires.push({ kind, colour, x: w.x, y: (a * rear + b * front) / (front + rear), z: w.z, yaw: turn, pitch: Math.atan2(a - b, front + rear) });
      }
    }
    return { food, hires };
  }
  /** Those for hire, drawn together with the bikes that are ridden. */
  hired(wheels: Wheels) { for (const b of this.hires) { const away = Math.hypot(b.x - this.eye.at.x, b.z - this.eye.at.z); if (this.eye.in(b.x, b.y + 0.5, b.z, 1.2)) wheels.put(b.kind, b.colour, b.x, b.y, b.z, b.yaw, away, b.pitch, 0.09, 0, 0.25, 0.35); } }
  /** The food trucks, drawn together with the buses. */
  stand(coaches: Coaches) { for (const f of this.food) coaches.put({ model: NAMES.indexOf('food'), colour: f.colour, roll: f.roll, at: (d) => [f.x - f.dx * d, f.y - f.up * d, f.z - f.dz * d], rolled: 0, brake: false, blink: 0, row: 0 }); }
  /** These trucks stand by the kerb but aren't in the map's parked cars. */
  push(p: Probe, r: number, y: number) {
    let hit = 0;
    if (this.coaches) for (const f of this.food) {
      if (Math.abs(f.y - y) > 3) continue;
      const q = truck(f), h = contact(p, r, q.x, q.z, q.yaw, q.half, q.wide);
      if (h) { p.x += h.x * h.depth; p.z += h.z * h.depth; hit = Math.max(hit, h.depth); }
    }
    return hit;
  }
  /** Whether a vehicle of this line may go on there in this direction. */
  leads(line: number, dir: number, p: Path) { return this.on(p).some((o) => o.line === line && o.dir === dir); }
  close() { this.gone = true; this.group.removeFromParent(); this.wires.close(); this.coaches?.close(); this.rails.geometry.dispose(); (this.rails.material as THREE.Material).dispose(); for (const m of [this.masts, this.flags, this.huts]) { m.mesh.geometry.dispose(); (m.mesh.material as THREE.Material).dispose(); m.mesh.dispose(); } }
}
const HIRE = [0x86b81f, 0xc4391d, 0x7fae1e, 0xc9571b].map((c) => new THREE.Color(c));

/** The post at a stop, with a sign that says what stops here. It looks along the street. */
function flag(): THREE.BufferGeometry {
  return join([dye(rod(0.032, 0.03, 3.0, 0, 0, 0, 8), 0x3c4346), dye(box(0.46, 0.62, 0.025, 0, 2.62, -0.03), 0x1d4f7c), dye(box(0.46, 0.17, 0.03, 0, 2.86, -0.03), 0xe9ebe8), dye(box(0.34, 0.1, 0.034, 0, 2.6, -0.03), 0xe9ebe8), dye(box(0.34, 0.1, 0.034, 0, 2.45, -0.03), 0xe3b23a), dye(box(0.3, 0.42, 0.05, 0, 1.5, -0.04), 0x2a3033), dye(box(0.25, 0.36, 0.055, 0, 1.5, -0.04), 0xdadcd6)]);
}
/** A shelter: posts, a roof and a bench. The front is open towards the street. */
function hut(): THREE.BufferGeometry {
  const d = 0x39443f, parts = [dye(box(3.5, 0.09, 1.5, 0, 2.42, 0), d), dye(box(3.6, 0.05, 1.6, 0, 2.49, 0), 0x55605b), dye(box(1.9, 0.05, 0.36, -0.5, 0.46, 0.42), 0x7a5a38), dye(box(1.9, 0.28, 0.04, -0.5, 0.74, 0.6), 0x7a5a38)];
  for (const x of [-1.68, 1.68]) for (const z of [-0.62, 0.66]) parts.push(dye(box(0.07, 2.4, 0.07, x, 1.2, z), d));
  for (const x of [-1.3, 0.3]) parts.push(dye(box(0.05, 0.44, 0.3, x, 0.22, 0.42), d));
  // Glass would hide what is behind it, so only its frames are there, and a map of the lines.
  for (const y of [0.35, 1.15, 2.1]) parts.push(dye(bar([-1.68, y, 0.66], [1.68, y, 0.66], 0.016, 0.016, 5), d)); for (const x of [-0.56, 0.56]) parts.push(dye(bar([x, 0.1, 0.66], [x, 2.4, 0.66], 0.016, 0.016, 5), d)); parts.push(dye(box(0.8, 1.15, 0.05, 1.12, 1.4, 0.63), 0x2a3033), dye(box(0.72, 1.05, 0.055, 1.12, 1.4, 0.625), 0xcfd4cc));
  return join(parts);
}
