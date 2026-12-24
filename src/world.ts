import type { Local } from './shared/locals';
import * as THREE from 'three';
import { originAt, tileAt, type Origin } from './shared/geo';
import { regionFor, type Region } from './shared/region';
import { pickStart, type Start } from './shared/start';
import { RISE, WET, type Answer, type Ask, type HorizonData, type Known, type Layer, type Mesh, type Road, type TileData } from './shared/types';
import { lay, lift } from './scene/cover';
import { front, surface, treetops, water } from './scene/materials';
import { gridHeight } from './worker/geom';
import { Names } from './worker/streets';

/** Finds line pieces near a point without looking at all of them. */
export class Cells {
  private at = new Map<number, number[]>();
  constructor(private size: number) {}
  add(id: number, x0: number, z0: number, x1: number, z1: number, pad: number) {
    const s = this.size;
    for (let i = Math.floor((Math.min(x0, x1) - pad) / s); i <= Math.floor((Math.max(x0, x1) + pad) / s); i++)
      for (let j = Math.floor((Math.min(z0, z1) - pad) / s); j <= Math.floor((Math.max(z0, z1) + pad) / s); j++) {
        const k = i * 65536 + j, c = this.at.get(k);
        if (c) c.push(id); else this.at.set(k, [id]);
      }
  }
  get(x: number, z: number): number[] { return this.at.get(Math.floor(x / this.size) * 65536 + Math.floor(z / this.size)) ?? NONE; }
}
const NONE: number[] = [];

export interface Loaded { data: TileData; group: THREE.Group; walls: Cells; decks: Cells; deckSegs: { road: Road; i: number }[]; lanes: Cells; laneSegs: { road: Road; i: number }[]; posts: Cells; names: Names }

interface Job { by?: Worker; ask: Record<string, unknown>; far: () => number; ok: (v: unknown) => void; no: (e: Error) => void }

/** A few workers that build the city. The nearest tile always goes first. */
class Crew {
  private workers: { w: Worker; busy: number }[] = [];
  private queue: Job[] = [];
  private waiting = new Map<number, Job>();
  private id = 0;
  constructor(n: number) {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker/index.ts', import.meta.url), { type: 'module' }), me = { w, busy: 0 };
      w.onmessage = ({ data }: MessageEvent<Answer>) => {
        me.busy--;
        const j = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.error) j?.no(new Error(data.error)); else j?.ok(data.ok);
        this.next();
      };
      // The worker itself could not be loaded or has died: whoever waits for it must hear about that.
      w.onerror = (e) => { me.busy = 0; for (const [id, j] of this.waiting) if (j.by === w) { this.waiting.delete(id); j.no(new Error(e.message || 'A worker stopped.')); } };
      this.workers.push(me);
    }
  }
  all(ask: Record<string, unknown>) {
    return Promise.all(this.workers.map((m) => new Promise((ok, no) => this.send(m, { ask, far: () => 0, ok, no }))));
  }
  do<T>(ask: Record<string, unknown>, far: () => number): Promise<T> {
    return new Promise<T>((ok, no) => { this.queue.push({ ask, far, ok: ok as (v: unknown) => void, no }); this.next(); });
  }
  private send(m: { w: Worker; busy: number }, j: Job) {
    const id = ++this.id;
    j.by = m.w;
    this.waiting.set(id, j);
    m.busy++;
    m.w.postMessage({ ...j.ask, id } as Ask);
  }
  private next() {
    while (this.queue.length) {
      const m = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a));
      if (m.busy >= 2) return;
      this.queue.sort((a, b) => b.far() - a.far());
      this.send(m, this.queue.pop()!);
    }
  }
  stop() { for (const m of this.workers) m.w.terminate(); this.queue = []; this.waiting.clear(); }
}

const STEP: Partial<Record<Layer, number>> = { land: 0, use: 1, green: 2, walk: 4, curb: 5, road: 6, mark: 7, deck: 0, roof: 0 };

export class World {
  origin: Origin; region: Region;
  readonly tiles = new Map<string, Loaded>();
  readonly group = new THREE.Group();
  /** Counts up whenever a tile comes or goes. */
  version = 0;
  failed = 0;
  private asked = new Map<string, number>();
  private crew: Crew;
  private mats: Record<string, THREE.Material> = {};
  private center: [number, number] = [0, 0];
  private dead = false;
  /** Towers that stand too far away for the streets around them to be loaded. */
  readonly skyline = new THREE.Group();
  private towers = new Map<string, THREE.Group | null>();
  private still = new Cells(24);

  /** centres: places whose towers stay in sight from afar, in local metres. */
  constructor(lat: number, lon: number, cc: string, private url: string, private clear: [number, number, number][], private known: Known[], private centres: [number, number][], /** Walls of the models: x0, z0, x1, z1. */ private bodies: number[] = []) {
    for (let i = 0; i < bodies.length; i += 4) this.still.add(i, bodies[i], bodies[i + 1], bodies[i + 2], bodies[i + 3], 2);
    this.origin = originAt(lat, lon);
    this.region = regionFor(lat, lon, cc);
    this.crew = new Crew(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)));
    for (const [k, s] of Object.entries(STEP)) this.mats[k] = surface(s!, k === 'roof' ? THREE.DoubleSide : THREE.FrontSide);
    this.mats.wall = front();
    this.mats.water = water();
    this.mats.woods = treetops();
    this.mats.farWall = front();
    this.mats.farRoof = surface(0, THREE.DoubleSide);
  }
  async start(): Promise<void> {
    const { lat, lon } = this.origin;
    await this.crew.all({ do: 'setup', setup: { lat, lon, cc: this.region.cc, url: this.url, clear: this.clear, known: this.known } });
  }
  horizon(): Promise<HorizonData> { return this.crew.do<HorizonData>({ do: 'horizon' }, () => 0.5); }

  /** Loads what is near and lets go of what is far. */
  update(x: number, z: number) {
    const [cx, cy] = (this.center = tileAt(this.origin, x, z));
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const lod = Math.max(Math.abs(i), Math.abs(j)) < 2 ? 0 : 1, tx = cx + i, ty = cy + j, key = `${tx}/${ty}`;
      const have = this.tiles.get(key)?.data.lod ?? 9, asked = this.asked.get(key) ?? 9;
      if (have <= lod || asked <= lod) continue;
      this.asked.set(key, lod);
      const far = () => { const d = Math.max(Math.abs(tx - this.center[0]), Math.abs(ty - this.center[1])); return d + lod * 2; };
      this.crew.do<TileData>({ do: 'tile', tx, ty, lod }, far).then((d) => { if (!this.dead) this.put(d); }).catch((e) => {
        console.warn('tile', key, e);
        this.failed++;
        setTimeout(() => this.asked.delete(key), 8000);
      });
    }
    for (const [a, b] of this.centres) if (Math.hypot(a - x, b - z) < 14000) {
      const [mx, my] = tileAt(this.origin, a, b);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Math.max(Math.abs(mx + i - cx), Math.abs(my + j - cy)) > 2) this.raise(mx + i, my + j);
    }
    for (const [key, t] of this.tiles) if (Math.max(Math.abs(t.data.tx - cx), Math.abs(t.data.ty - cy)) > 3) { this.drop(t); this.tiles.delete(key); this.asked.delete(key); this.version++; }
  }
  private raise(tx: number, ty: number) {
    const key = `${tx}/${ty}`;
    if (this.towers.has(key)) return;
    this.towers.set(key, null);
    this.crew.do<TileData>({ do: 'tile', tx, ty, lod: 2 }, () => 4.5).then((d) => {
      if (this.dead) return;
      const g = new THREE.Group(), mid = Math.hypot(d.x + d.size / 2, d.z + d.size / 2);
      g.position.set(d.x, sunk(mid), d.z);
      for (const [m, mat] of [[d.meshes.wall, this.mats.farWall], [d.meshes.roof, this.mats.farRoof]] as const) if (m) g.add(new THREE.Mesh(geometry(m), mat));
      this.towers.set(key, g);
      this.skyline.add(g);
      this.version++;
    }).catch((e) => { console.warn('skyline', key, e); setTimeout(() => this.towers.delete(key), 30000); });
  }
  /** Far towers make way for the real street once it is there. */
  thin() { for (const [key, g] of this.towers) if (g) g.visible = !this.tiles.has(key); }
  private put(d: TileData) {
    const old = this.tiles.get(d.key);
    if (old) { if (old.data.lod <= d.lod) return; this.drop(old); }
    const group = new THREE.Group();
    group.position.set(d.x, 0, d.z);
    for (const [name, m] of Object.entries(d.meshes) as [Layer, Mesh | undefined][]) {
      if (!m) continue;
      const mesh = new THREE.Mesh(geometry(m), this.mats[name]);
      if (name === 'land') lay(d, mesh.geometry);
      mesh.castShadow = d.lod === 0 && (name === 'wall' || name === 'roof' || name === 'deck');
      mesh.receiveShadow = true;
      mesh.renderOrder = STEP[name] ?? (name === 'water' ? 3 : 0);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    d.meshes = {};
    const walls = new Cells(24), decks = new Cells(24), lanes = new Cells(24), posts = new Cells(16), deckSegs: Loaded['deckSegs'] = [], laneSegs: Loaded['laneSegs'] = [], s = d.solid;
    for (let i = 0; i < d.posts.length; i += 4) posts.add(i, d.posts[i], d.posts[i + 1], d.posts[i], d.posts[i + 1], 1.5);
    if (!d.lod) for (const road of d.roads) if (!road.bridge && road.rank > 1) for (let i = 0; i + 5 < road.pts.length; i += 3) {
      lanes.add(laneSegs.length, road.pts[i], road.pts[i + 2], road.pts[i + 3], road.pts[i + 5], road.half + road.walk);
      laneSegs.push({ road, i });
    }
    for (let i = 0; i < s.length; i += 4) walls.add(i, s[i], s[i + 1], s[i + 2], s[i + 3], 2);
    for (const road of d.roads) if (road.bridge) for (let i = 0; i + 5 < road.pts.length; i += 3) {
      decks.add(deckSegs.length, road.pts[i], road.pts[i + 2], road.pts[i + 3], road.pts[i + 5], road.half + 1);
      deckSegs.push({ road, i });
    }
    this.group.add(group);
    this.tiles.set(d.key, { data: d, group, walls, decks, deckSegs, lanes, laneSegs, posts, names: new Names(d.streets) });
    this.version++;
  }
  private drop(t: Loaded) {
    this.group.remove(t.group);
    t.group.traverse((o) => { if (o instanceof THREE.Mesh) { lift(o.geometry); o.geometry.dispose(); } });
    t.data.map?.close();
  }
  close() {
    this.dead = true;
    this.crew.stop();
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    for (const g of this.towers.values()) g?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.skyline.removeFromParent();
    for (const m of Object.values(this.mats)) m.dispose();
    this.group.removeFromParent();
  }

  tile(x: number, z: number): Loaded | undefined { const [i, j] = tileAt(this.origin, x, z); return this.tiles.get(`${i}/${j}`); }
  /** Tiles whose houses may reach this point. */
  *around(x: number, z: number, pad: number): Generator<Loaded> {
    for (const t of this.tiles.values()) { const d = t.data; if (d.lod === 0 && x > d.x - pad && z > d.z - pad && x < d.x + d.size + pad && z < d.z + d.size + pad) yield t; }
  }
  *locals(): Generator<Local> { for (const t of this.tiles.values()) yield* t.data.locals; }
  land(x: number, z: number): number {
    const t = this.tile(x, z);
    if (!t) return 0;
    const d = t.data, c = d.size / d.cells;
    return gridHeight(d.heights, d.cells, (x - d.x) / c, (z - d.z) / c);
  }
  /** The ground, or the water where there is some. */
  bed(x: number, z: number): number {
    const d = this.tile(x, z)?.data, w = d ? d.cells + 1 : 0;
    if (d?.level && this.wet(x, z)) { const v = d.level[Math.round(((z - d.z) / d.size) * d.cells) * w + Math.round(((x - d.x) / d.size) * d.cells)]; if (v === v) return v; }
    return this.land(x, z);
  }
  /** How far the surface lies above the bare ground here: pavements are a step higher than the roadway. */
  rise(x: number, z: number): number {
    let up = 0;
    for (const t of this.around(x, z, 12)) for (const id of t.lanes.get(x, z)) {
      const { road, i } = t.laneSegs[id], p = road.pts, dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], k = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 2]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[i] + dx * k - x, p[i + 2] + dz * k - z);
      if (d < road.half) return RISE.road;
      if (d < road.half + road.walk) up = RISE.walk;
    }
    return up;
  }
  /** The highest thing you can stand on that is not above your head: the ground, a pavement or a bridge. */
  floor(x: number, z: number, y: number): { y: number; deck: boolean; rise: number } {
    let rise = this.rise(x, z), best = this.land(x, z) + rise, deck = false;
    for (const t of this.around(x, z, 1)) for (const id of t.decks.get(x, z)) {
      const { road, i } = t.deckSegs[id], p = road.pts, dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], l = dx * dx + dz * dz || 1;
      const k = ((x - p[i]) * dx + (z - p[i + 2]) * dz) / l;
      if (k < -0.05 || k > 1.05) continue;
      const q = Math.min(1, Math.max(0, k));
      if (Math.hypot(p[i] + dx * q - x, p[i + 2] + dz * q - z) > road.half + 0.2) continue;
      const h = p[i + 1] + (p[i + 4] - p[i + 1]) * q + 0.08;
      if (h > best && h < y + 1.3) { best = h; deck = true; rise = 0; }
    }
    return { y: best, deck, rise };
  }
  wet(x: number, z: number): boolean {
    const t = this.tile(x, z);
    if (!t) return false;
    const d = t.data, i = Math.floor(((x - d.x) / d.size) * WET), j = Math.floor(((z - d.z) / d.size) * WET);
    return d.wet[j * WET + i] === 1;
  }
  /** The closest point that is not in the water. */
  dry(x: number, z: number): { x: number; z: number } {
    for (let r = 0; r < 170; r += 6) for (let k = 0, n = r ? 16 : 1; k < n; k++) {
      const a = (k / 16) * Math.PI * 2, p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
      // Not on the very edge either.
      if (![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([i, j]) => this.wet(p.x + i, p.z + j))) return p;
    }
    return { x, z };
  }
  /** Moves a point out of the walls, trees, posts and parked cars it touches. Returns how hard it touched. Who is off the ground clears what is lower. */
  push(p: { x: number; z: number }, r: number, clear = 0): number {
    let hit = 0;
    for (let go = 0; go < 3; go++) {
      let deep = 0, nx = 0, nz = 0;
      for (const t of this.around(p.x, p.z, 60)) for (const i of t.posts.get(p.x, p.z)) {
        const a = t.data.posts, ex = p.x - a[i], ez = p.z - a[i + 1], d = Math.hypot(ex, ez), far = r * 0.75 + a[i + 2];
        if (far - d > deep && clear < a[i + 3] - 0.12) { deep = far - d; nx = d ? ex / d : 1; nz = d ? ez / d : 0; }
      }
      const touch = (s: ArrayLike<number>, i: number) => {
        const dx = s[i + 2] - s[i], dz = s[i + 3] - s[i + 1], l = dx * dx + dz * dz || 1;
        const k = Math.min(1, Math.max(0, ((p.x - s[i]) * dx + (p.z - s[i + 1]) * dz) / l)), ex = p.x - s[i] - dx * k, ez = p.z - s[i + 1] - dz * k, d = Math.hypot(ex, ez);
        if (r - d > deep) { deep = r - d; const q = d || 1; nx = d ? ex / q : -dz; nz = d ? ez / q : dx; }
      };
      for (const t of this.around(p.x, p.z, 60)) for (const i of t.walls.get(p.x, p.z)) touch(t.data.solid, i);
      for (const i of this.still.get(p.x, p.z)) touch(this.bodies, i);
      if (deep <= 0) break;
      p.x += nx * deep; p.z += nz * deep; hit = Math.max(hit, deep);
    }
    return hit;
  }

  street(x: number, z: number, dx: number, dz: number): string { return this.tile(x, z)?.names.at(x, z, dx, dz, 22) ?? ''; }

  start_at(x: number, z: number, heading?: number): Start | null {
    const roads: Road[] = [];
    for (const t of this.around(x, z, 900)) roads.push(...t.data.roads);
    return pickStart(roads, x, z, this.region.left, heading);
  }
  /** A spot on a street with a clear view of what stands at (x, z), and the way to look. ideal: how far off it looks best. */
  view(x: number, z: number, ideal: number): (Start & { look: number }) | null {
    let best = Infinity, out: (Start & { look: number }) | null = null;
    for (const t of this.around(x, z, 330)) for (const r of t.data.roads) {
      if (r.rank < 2 || r.rank > 5 || r.bridge) continue;
      const p = r.pts;
      for (let i = 0; i + 5 < p.length; i += 3) {
        const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], l = Math.hypot(dx, dz), n = Math.ceil(l / 12);
        if (l < 4) continue;
        for (let k = 0; k < n; k++) {
          const px = p[i] + (dx * (k + 0.5)) / n, pz = p[i + 2] + (dz * (k + 0.5)) / n, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
          if (d < 24 || d > 330) continue;
          const ahead = (ex * dx + ez * dz) / (d * l), back = ahead < 0, wrong = back && !!r.oneway;
          let score = (d < ideal ? (ideal - d) * 1.5 : (d - ideal) * 0.5) + (1 - Math.abs(ahead)) * 50 + (wrong ? 60 : 0);
          if (score >= best) continue;
          score += this.between(px, pz, x, z, Math.min(70, d * 0.45)) * 60;
          if (score >= best) continue;
          best = score;
          const yaw = Math.atan2(dx, -dz) + (back && !wrong ? Math.PI : 0), off = r.oneway ? 0 : Math.max(0, Math.min(r.half * 0.42, r.half - 3.6)) * (this.region.left ? -1 : 1);
          out = { x: px + Math.cos(yaw) * off, z: pz + Math.sin(yaw) * off, yaw, look: Math.atan2(ex, -ez) };
        }
      }
    }
    return out;
  }
  /** How many walls of houses stand between two points, apart from those close to the second one. */
  between(ax: number, az: number, bx: number, bz: number, free: number): number {
    const d = Math.hypot(bx - ax, bz - az), end = 1 - free / d, ex = ax + (bx - ax) * end, ez = az + (bz - az) * end, seen = new Set<string>();
    const side = (px: number, pz: number, qx: number, qz: number, x: number, z: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px) > 0;
    let n = 0;
    for (let s = 0; s <= d * end; s += 8) {
      const x = ax + ((bx - ax) * s) / d, z = az + ((bz - az) * s) / d;
      for (const t of this.around(x, z, 60)) for (const i of t.walls.get(x, z)) {
        const id = `${t.data.key}:${i}`, w = t.data.solid;
        if (i >= t.data.firm || seen.has(id)) continue;
        seen.add(id);
        if (side(ax, az, ex, ez, w[i], w[i + 1]) !== side(ax, az, ex, ez, w[i + 2], w[i + 3]) && side(w[i], w[i + 1], w[i + 2], w[i + 3], ax, az) !== side(w[i], w[i + 1], w[i + 2], w[i + 3], ex, ez)) n++;
      }
    }
    return n;
  }
  /** Half the side of the square around the rider that is completely there, as x0, z0, x1, z1. */
  solidSquare(): [number, number, number, number] | null {
    const [cx, cy] = this.center, whole = (r: number) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!this.tiles.has(`${cx + i}/${cy + j}`)) return false; return true; };
    let r = -1;
    while (r < 2 && whole(r + 1)) r++;
    if (r < 0) return null;
    const a = this.tiles.get(`${cx - r}/${cy - r}`)!.data, b = this.tiles.get(`${cx + r}/${cy + r}`)!.data;
    return [a.x, a.z, b.x + b.size, b.z + b.size];
  }
}

/** The distant land lies a little low, so that it never pokes through the streets, and curves away with the earth. */
export const sunk = (far: number) => -6 - (far * far) / (2 * 7.4e6);

const NOTHING = new Float32Array();
function geometry(m: Mesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true));
  g.setAttribute('grid', new THREE.BufferAttribute(m.uv, 2));
  g.setAttribute('tint', new THREE.BufferAttribute(m.col, 4, true));
  if (m.info) g.setAttribute('info', new THREE.BufferAttribute(m.info, 4));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  g.computeBoundingSphere();
  // Once the graphics card has its copy, this one would only fill the memory.
  for (const a of [...Object.values(g.attributes), g.index!]) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = NOTHING; });
  return g;
}
