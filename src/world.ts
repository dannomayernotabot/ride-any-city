import { runsNear } from './shared/ski';
import { stand as stance, tyres } from './scene/stance';
import { clearWalls, contact, joinCurbs, kindOf, parkedBody, parkedBox, type Probe } from './shared/cars';
import type { Pistes } from './worker/pistes';
import type { Local } from './shared/locals';
import type { Me, Walkers } from './scene/walkers';
import * as THREE from 'three';
import { phone, plan } from './machine';
import { WHEELS } from './manner';
import { filling, type Floor, Floors } from './shared/floor';
import { originAt, tileAt, TILES, tileCorner, tileSize, type Origin } from './shared/geo';
import { gridFor } from './worker/survey';
import { regionFor, type Region } from './shared/region';
import { crossing, halfOf, pickStart, ridingOffset, type Start } from './shared/start';
import { BOOK, forFeet, LANES, LATE, RISE, SURVEY, WET, type HorizonData, type MapAsk, type MapPlace, type MapSheet, type Stadium, type Frontage, type Known, type Late, type Layer, type Mesh, type Road, type Setup, type TileData, RELIEF } from './shared/types';
import { type Crew, takeCrew } from './crew';
import { within } from './worker/pull';
import { stand, vanish } from './scene/around';
import { free, keep } from './scene/lean';
import { lampsIn } from './scene/lamps';
import { frost } from './scene/snow';
import { inView } from './scene/blocks';
import { ALPINE_REACH, cover, lay, lift } from './scene/cover';
import { front, surface, treetops } from './scene/materials';
import { fieldPaint } from './scene/fields';
import { waterMaterial } from './scene/water';
import { KNEE, Perch, REACH, type Sheet } from './perch';
import { Tops } from './tops';
import { FLOOR } from './scene/turf';
import { reserved } from './worker/grounds';
import { gridHeight, SETTS } from './worker/geom';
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
/** So many metres below their place the houses begin to grow. */
const DEEP = 90;
/** Missing a reservation that arrived after work on this square began. */
const REPLAN = 262144;
const LOCAL = SURVEY | BOOK | LANES | LATE | REPLAN;
/** The squares around the one with the rider in it. */
const RING: [number, number][] = Array.from({ length: 25 }, (_, q): [number, number] => [(q % 5) - 2, Math.floor(q / 5) - 2]).filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) <= plan.ring);

/** What there is under the wheels. */
export type Surface = 'road' | 'walk' | 'slabs' | 'setts' | 'open' | 'deck';
export interface Loaded { data: TileData; retry: number; group: THREE.Group; walls: Cells; decks: Cells; deckSegs: { road: Road; i: number }[]; lanes: Cells; laneSegs: { road: Road; i: number }[]; posts: Cells; paths?: Cells; drifts?: Cells; names: Names;
  /** For whoever flies: roughly how high the houses are, the roofs, and the grid that is made from them once somebody is near. */
  relief?: Uint8Array; roofs?: Pick<Mesh, 'pos' | 'idx'>; tops?: Tops; topped?: number; /** Was asked for again while the camera flew in. */ mended?: boolean }


type Wheels = { x: number; y: number; z: number; yaw: number };
const STEP: Partial<Record<Layer, number>> = { land: 0, use: 1, green: 2, walk: 4, curb: 5, road: 6, mark: 7, deck: 0, roof: 0 };

const bedsOf = (floors: Floor[]) => floors.flatMap((f) => f.bed ? [{ x: f.x, z: f.z, fill: filling(f.bed) }] : []);

function nearby(d: TileData, x: number, z: number, pad: number) {
  return d.lod === 0 && x > d.x - pad && z > d.z - pad && x < d.x + d.size + pad && z < d.z + d.size + pad;
}

function distanceToLane({ road, i }: Loaded['laneSegs'][number], x: number, z: number) {
  const p = road.pts, dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2];
  const k = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 2]) * dz) / (dx * dx + dz * dz || 1)));
  const u = p[i] + dx * k - x, v = p[i + 2] + dz * k - z;
  return { road, d: Math.sqrt(u * u + v * v), half: halfOf(road, i, k) };
}

export class World {
  pistes?: Pistes; /** Settled once the ski runs are known. Only where there are some, and only in winter. */ readonly slopes?: Promise<void>;
  origin: Origin; region: Region;
  /** From rider metres back to the construction grid for details drawn across squares. */
  readonly grid: { x: number; z: number; scale: number };
  readonly hasWinter: boolean;
  readonly tiles = new Map<string, Loaded>();
  readonly group = new THREE.Group();
  /** Counts up whenever a tile comes or goes. */
  version = 0;
  failed = 0;
  /** Seconds to blend in a repair close to the rider. */ blend = 0;
  /** For traffic the models must be here. Arrivals can already use the boxes sent with the street. */
  parked = false;
  /** Street furniture placed by the transit lines, outside the map squares. */
  curb?: (p: Probe, r: number) => boolean;
  /** Until when to wait before asking again. Infinity while the job runs. */
  private asked = new Map<string, number>();
  private crew: Crew;
  private mats: Record<string, THREE.Material>;
  private center: [number, number] = [0, 0]; private at: [number, number] = [0, 0];
  private check = 0;
  private dead = false;
  readonly samples = new THREE.Group();
  /** Towers that stand too far away for the streets around them to be loaded. */
  readonly skyline = new THREE.Group();
  private towers = new Map<string, THREE.Group | null>();
  private still = new Cells(24);
  private outlines = new Cells(24);
  private indexBodies(from: number) {
    const s = this.bodies;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = from; i < s.length; i += 4) {
      const x = s[i], z = s[i + 1];
      this.still.add(i, x, z, s[i + 2], s[i + 3], 2);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      if (s[i + 2] === s[from] && s[i + 3] === s[from + 1]) {
        // The longest parked pickup, including mirrors and a 1.5 m walk.
        this.outlines.add(from, x0, z0, x1, z1, 5.5);
        from = i + 4;
        x0 = z0 = Infinity; x1 = z1 = -Infinity;
      }
    }
  }
  /** Ordinary repairs wait until the street is out of sight. */
  private outOfSight(d: TileData, camera: THREE.Camera) {
    const box = new THREE.Box3(new THREE.Vector3(d.x - 60, -500, d.z - 60), new THREE.Vector3(d.x + d.size + 60, 9000, d.z + d.size + 60));
    return !new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(box);
  }

  /** centres: places whose towers stay in sight from afar, in local metres. */
  constructor(lat: number, lon: number, cc: string, private clear: [number, number, number][], private known: Known[], private centres: [number, number][], /** Walls of the models: x0, z0, x1, z1. */ private bodies: number[] = [], private frontages: Frontage[] = [], summer = false, private paved: Floor[] = []) {
    this.floors = new Floors(paved, (x, z) => this.land(x, z)); this.beds = bedsOf(paved);
    this.indexBodies(0);
    this.origin = originAt(lat, lon);
    const g = gridFor(...tileAt(this.origin, 0, 0));
    this.grid = { x: (this.origin.x - g.x) * g.scale, z: (this.origin.y - g.y) * g.scale, scale: g.scale / this.origin.scale };
    cover.uGroundGrid.value.set(this.grid.x, this.grid.z, this.grid.scale);
    this.region = regionFor(lat, lon, cc); lampsIn(this.region, this.origin);
    cover.uTreeRange.value = this.region.alpine ? ALPINE_REACH : 0;
    this.hasWinter = this.region.snow > 0;
    if (summer) this.region.snow = 0;
    this.slopes = runsNear(this.origin, this.region.snow, () => !this.dead)?.then(p => { if (!this.dead) this.pistes = p; });
    this.mats = this.region.snow ? (winter ??= mixPaints(true)) : (paints ??= mixPaints());
    this.crew = takeCrew();
    this.crew.late = (l) => this.plant(l);
    // One corner of nothing for every material, so that the graphics card can get ready for them before there is a street.
    for (const m of Object.values(this.mats)) { const o = new THREE.Mesh(CORNER, m); o.receiveShadow = true; o.frustumCulled = false; this.samples.add(o); }
    this.samples.visible = false; this.group.add(this.samples);
  }
  /** Only invalidate squares touched by new plans. Ignore work still coming back from the old plans. */
  private revision = new Map<string, number>();
  reserve(clear: [number, number, number][], bodies: number[], frontages: Frontage[], floors: Floor[], rails: number[][], stadiums: Stadium[]) {
    this.clear.push(...clear);
    this.frontages.push(...frontages);
    if (floors.length) {
      this.springs = new WeakMap();
      this.paved.push(...floors);
      this.floors = new Floors(this.paved, (x, z) => this.land(x, z));
      this.beds.push(...bedsOf(floors));
    }
    const from = this.bodies.length;
    this.bodies.push(...bodies);
    this.indexBodies(from);

    const keys = new Set<string>();
    const touch = (x: number, z: number, r: number) => { for (const [i, j] of this.squares(x, z, r)) keys.add(i + '/' + j); };
    const line = (p: number[]) => {
      for (let i = 2; i < p.length; i += 2) {
        const x = p[i - 2], z = p[i - 1], a = p[i], b = p[i + 1];
        touch((x + a) / 2, (z + b) / 2, Math.max(Math.abs(a - x), Math.abs(b - z)) / 2 + 100);
      }
    };
    for (const c of clear) touch(...c);
    for (const f of frontages) {
      touch(f.x, f.z, Math.max(f.width, f.noParking));
      for (const c of f.free ?? []) touch(...c);
      for (const [x, , z, , r] of f.lights ?? []) touch(x, z, r);
      if (f.wall) line(f.wall);
      if (f.level) touch(f.level.x, f.level.z, 80);
    }
    for (const f of floors) f.own.forEach(line);
    for (const m of stadiums) touch(m.x, m.z, 220);
    rails.forEach(line);
    this.plain?.forEach(line);
    for (const key of keys) {
      const t = this.tiles.get(key);
      if (t) { t.data.missing = (t.data.missing ?? 0) | REPLAN; t.retry = 0; }
      if (this.asked.has(key) || this.towers.has(key)) {
        this.revision.set(key, (this.revision.get(key) ?? 0) + 1);
        this.asked.delete(key);
        this.towers.get(key)?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        this.towers.get(key)?.removeFromParent();
        this.towers.delete(key);
      }
    }
    this.check = 0;
  }
  /** A new landmark must stand on the finished ground, clear of the building it replaces. */
  rebuilding(x: number, z: number) { return !!((this.tile(x, z)?.data.missing ?? 0) & REPLAN); }
  /** Streets that are known to have no sidewalk. */ plain: Setup['plain'];
  start(rails: number[][], stadiums?: Stadium[]) {
    const { lat, lon } = this.origin;
    this.crew.setup({ lat, lon, cc: this.region.cc, clear: this.clear, known: this.known, frontages: this.frontages, stadiums, floors: this.paved, snow: this.region.snow, rails, plain: this.plain, lean: phone });
  }
  /** The shops, parks and so on around a point, long before the houses there are built. */
  async places(x: number, z: number): Promise<Local[]> {
    const [tx, ty] = tileAt(this.origin, x, z);
    const all = await within(this.crew.do<Local[]>({ do: 'locals', tx, ty, reach: 2 }, () => -1), 1250);
    if (all?.length) this.early = all;
    return all ?? [];
  }
  private early: Local[] | null = null;
  get alive() { return this.crew.alive; }
  /** Every square touched by the search, including the middle even near the poles. */
  private squares(x: number, z: number, reach: number) {
    const [a, b] = tileAt(this.origin, x - reach, z - reach), [c, d] = tileAt(this.origin, x + reach, z + reach), out: [number, number][] = [];
    for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) out.push([i, j]);
    return out;
  }
  stands(x: number, z: number, reach: number): boolean {
    return this.squares(x, z, reach).every(([i, j]) => this.tiles.get(`${i}/${j}`)?.data.lod === 0);
  }
  horizon(): Promise<HorizonData> { return this.crew.do<HorizonData>({ do: 'horizon', paint: phone ? 1024 : 2048 }, () => 2); }
  mapSheet(ask: MapAsk): Promise<MapSheet> { return this.crew.do<MapSheet>({ do: 'map', ask }, () => -1); }
  /** What the map knows about a point. k: at so many pixels per metre, or else as exactly as it can. rest: somebody waits for the exact answer. */
  mapPlace(x: number, z: number, k?: number, rest?: boolean): Promise<MapPlace> { return this.crew.do<MapPlace>({ do: 'place', x, z, k, rest }, () => -1); }

  /** How far a square is away, in metres, 0 for the one that the point is in. */
  private away(i: number, j: number, x: number, z: number) { const s = tileSize(this.origin), [a, b] = tileCorner(this.origin, i, j); return Math.hypot(Math.max(0, a - x, x - a - s), Math.max(0, b - z, z - b - s)); }

  /** The squares for placement first. The one under the approaching camera can start next without holding up the ride. */
  update(x: number, z: number, { reach, look, camera, flight, rider }: { rider?: Wheels; reach?: number; look?: number; camera?: THREE.Camera; flight?: { vx: number; vz: number; speed: number } } = {}) {
    const [cx, cy] = tileAt(this.origin, x, z), now = performance.now();
    this.at = [x, z];
    if (this.rising) this.settled = now + 3000;
    if (cx !== this.center[0] || cy !== this.center[1]) { this.center = [cx, cy]; this.version++; }
    else if (camera && now < this.check) return;
    this.check = camera ? now + 200 : 0;
    // Aim one square ahead within each ring. Downloads and builds already queued follow the latest turn too.
    const focus: [number, number] = [this.origin.x + x / this.origin.scale, this.origin.y + z / this.origin.scale];
    if (!phone && flight && flight.speed > 60) {
      const step = 1 / (flight.speed * TILES);
      focus[0] += flight.vx * step; focus[1] += flight.vz * step;
    }
    this.crew.net.focus = focus;
    const range = (i: number, j: number) => Math.max(Math.abs(i - this.center[0]), Math.abs(j - this.center[1]));
    const rank = (i: number, j: number) => {
      const [u, v] = this.crew.net.focus;
      return range(i, j) + Math.hypot(i + 0.5 - u * TILES, j + 0.5 - v * TILES) / 10;
    };
    // Let the horizon draw the mountain slopes beyond the neighbouring tiles.
    const ring = this.region.alpine ? RING.filter(([x, z]) => Math.abs(x) < 2 && Math.abs(z) < 2) : RING;
    const wanted = reach === undefined ? ring.map(([i, j]): [number, number] => [cx + i, cy + j]) : this.squares(x, z, reach);
    // The plainest phones have only the square around the rider, and in good time the one that comes next. Without it the way would end there.
    if (plan.ahead && reach === undefined) for (const [i, j] of this.squares(x, z, plan.ahead)) if (range(i, j) > plan.ring) wanted.push([i, j]);
    wanted.sort((a, b) => rank(a[0], a[1]) - rank(b[0], b[1]));
    const required = reach === undefined ? 0 : wanted.length;
    if (look !== undefined) {
      const a = look * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
      const from = tileAt(this.origin, x - s * 800 + c * 300, z + c * 800 + s * 300);
      if (range(...from) === 1) wanted.push(from);
    }
    for (const [i, [tx, ty]] of wanted.entries()) {
      // A phone has room for the kerbs of one to four squares, those that the rider is close to. The others keep their houses and streets.
      const first = i < required, away = phone ? this.away(tx, ty, x, z) : 0, key = `${tx}/${ty}`, old = this.tiles.get(key);
      if ((this.asked.get(key) ?? 0) > now) continue;
      const survey = (old?.data.missing ?? 0) & LOCAL, revision = this.revision.get(key);
      // Keep the finer square if one is already standing, including when repairing it.
      const keep = old?.data.lod === 0 && !(phone && away > plan.near + 450);
      const lod = first || keep || (phone ? away < plan.near : range(tx, ty) < 2) ? 0 : 1, repair = old && old.data.lod === lod;
      let soon = false;
      if (repair) {
        if (!old.data.missing || !camera) continue;
        // The first squares wait only a moment for their houses and trees. What came too late is made up for while the camera still flies in.
        soon = (!!(survey & REPLAN) && !old.retry) || (now < this.settled && !old.mended && (old.data.missing & ~LATE) !== 0);
        if (!soon && (old.retry > now || (!survey && !this.outOfSight(old.data, camera)))) continue;
        old.mended = true; old.retry = now + (survey ? 8000 : 30000);
      }
      this.asked.set(key, Infinity);
      this.crew.do<TileData>({ do: 'tile', tx, ty, lod, first: first && !phone, patient: soon || !!survey || phone }, () => rank(tx, ty) + lod * 2 + (first ? -10 : repair && !soon ? 5 : 0)).then((d) => {
        if (revision !== this.revision.get(key)) { d.map?.close(); return; }
        this.asked.delete(key);
        // A rider can stay on this street long after the flight ends.
        const measured = survey & ~(d.missing ?? 0);
        if (this.dead || (repair && (old !== this.tiles.get(key) || (!measured && performance.now() > this.settled && !this.outOfSight(d, camera!))))) { d.map?.close(); return; }
        this.put(d, rider);
      }).catch((e) => {
        if (this.dead || revision !== this.revision.get(key)) return;
        console.warn('tile', key, e);
        if (first && tx === cx && ty === cy) this.failed++;
        this.asked.set(key, performance.now() + (reach === undefined ? 8000 : 500));
      });
    }
    if (reach !== undefined) return;
    if (plan.skyline) for (const [a, b] of this.centres) if (Math.hypot(a - x, b - z) < 14000) {
      const [mx, my] = tileAt(this.origin, a, b);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Math.max(Math.abs(mx + i - cx), Math.abs(my + j - cy)) > plan.ring) this.raise(mx + i, my + j);
    }
    for (const [key, until] of this.asked) if (until <= now) this.asked.delete(key);
    for (const [key, t] of this.tiles) if (range(t.data.tx, t.data.ty) > (this.region.alpine ? 1 : plan.ring + 1) || (plan.ahead && range(t.data.tx, t.data.ty) > plan.ring && this.away(t.data.tx, t.data.ty, x, z) > plan.ahead + 150)) { this.drop(t); this.tiles.delete(key); this.asked.delete(key); this.version++; }
  }
  // A sphere around a steep tile includes a lot of empty sky. Cull against
  // the tile edges too, keeping nearby shadow casters behind the rider.
  alpineView(camera: THREE.Camera, x: number, z: number) {
    const view = SIGHT.setFromProjectionMatrix(SHIFT.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { data: d, group } of this.tiles.values()) {
      const away = Math.hypot(Math.max(0, d.x - x, x - d.x - d.size), Math.max(0, d.z - z, z - d.z - d.size));
      const box = group.userData.extent ??= new THREE.Box3(
        new THREE.Vector3(d.x - 65, -500, d.z - 65), new THREE.Vector3(d.x + d.size + 65, 9000, d.z + d.size + 65));
      const seen = away < 250 || view.intersectsBox(box);
      for (const mesh of group.children as THREE.Mesh[]) {
        const m = mesh.material;
        mesh.visible = seen;
        if (m === this.mats.walk || m === this.mats.curb || m === this.mats.mark || m === this.mats.use) mesh.visible = away < 230;
        if (m === this.mats.roof || m === this.mats.wall || m === this.mats.deck) mesh.castShadow = away < 250 && !d.lod;
        if (m === this.mats.road) mesh.visible = seen && away < 1250;
      }
    }
  }
  private raise(tx: number, ty: number) {
    const key = `${tx}/${ty}`;
    if (this.towers.has(key)) return;
    const revision = this.revision.get(key);
    this.towers.set(key, null);
    this.crew.do<TileData>({ do: 'tile', tx, ty, lod: 2 }, () => 4.5).then((d) => {
      if (this.dead || revision !== this.revision.get(key)) return;
      const g = new THREE.Group(), mid = Math.hypot(d.x + d.size / 2, d.z + d.size / 2);
      g.position.set(d.x, sunk(mid), d.z);
      for (const [m, mat] of [[d.meshes.wall, this.mats.farWall], [d.meshes.roof, this.mats.farRoof]] as const) if (m) g.add(new THREE.Mesh(geometry(m), mat));
      this.towers.set(key, g);
      this.skyline.add(g);
      this.version++;
    }).catch((e) => { if (this.dead) return; console.warn('skyline', key, e); setTimeout(() => { if (revision === this.revision.get(key)) this.towers.delete(key); }, 30000); });
  }
  /** While the camera flies in, new houses grow out of the ground instead of being there at once. */
  rising = false;
  /** Until then a square in full view may still be swapped for a better one. */
  private settled = 0;
  /** What a new square replaces stays until all of the new one is there. */
  private leaving = new Map<THREE.Object3D, THREE.Group>();
  private growing: { meshes: THREE.Mesh[]; t: number }[] = [];
  /** Upload a few layers each frame. Water goes with land, and roofs with walls. */
  private hidden: THREE.Mesh[][] = [];
  grow(dt: number) {
    for (let room = phone ? 3e6 : this.rising || this.leaving.size ? 5e6 : Infinity; this.hidden.length && room > 0;) {
      const meshes = this.hidden.shift()!, group = meshes[0].parent!;
      if (!group.visible) { group.visible = true; this.version++; }
      for (const m of meshes) {
        for (const a of [...Object.values(m.geometry.attributes), m.geometry.index!]) room -= (a as THREE.BufferAttribute).array.byteLength;
        m.visible = true;
      }
      if (meshes[0].position.y < 0) this.growing.push({ meshes, t: 0 });
      const gone = this.leaving.get(group);
      if (gone && !this.hidden.some((l) => l[0].parent === group)) { this.leaving.delete(group); this.bury(gone); }
    }
    for (const g of this.growing) {
      g.t = Math.min(1, g.t + dt / 1.1);
      for (const m of g.meshes) { m.position.y = -DEEP * (1 - g.t) ** 3; m.updateMatrix(); }
    }
    if (this.growing.length) this.growing = this.growing.filter((g) => g.t < 1);
  }
  /** Far towers make way for the real street once it is there. */
  thin() { for (const [key, g] of this.towers) if (g) g.visible = !this.tiles.get(key)?.group.visible; }
  // A later survey can move a street by metres. Try the new floor under both
  // wheels before changing the picture. A bad fit waits for the usual retry.
  private shifts(old: Loaded, next: Loaded, { x, y, z, yaw }: Wheels) {
    const d = next.data;
    if (this.away(d.tx, d.ty, x, z) > 14) return false;
    const height = (s: number) => this.floor(x + s * Math.sin(yaw), z - s * Math.cos(yaw), y).y;
    const along = [-0.8, -WHEELS.rear, 0, -WHEELS.front, 0.8], before = along.map(height);
    this.tiles.set(d.key, next);
    try { return along.some((s, i) => Math.abs(height(s) - before[i]) > 0.02); }
    finally { this.tiles.set(d.key, old); }
  }
  private put(d: TileData, rider?: Wheels) {
    const old = this.tiles.get(d.key), before = old?.data.missing ?? 0, swap = !!old?.group.visible && (phone || performance.now() < this.settled || !!(before & LOCAL));
    if (old) {
      const after = d.missing ?? 0;
      if ((old.data.lod < d.lod && !(phone && this.away(d.tx, d.ty, ...this.at) > plan.near)) || (old.data.lod === d.lod && !(before & REPLAN) && (after === before || (after & ~before)))) { d.map?.close(); return; }
    }
    if (d.kerb) joinCurbs(d, (x, y) => this.tiles.get(`${x}/${y}`)?.data);
    const group = new THREE.Group(), base: THREE.Mesh[] = [], tall: THREE.Mesh[] = [], layers: THREE.Mesh[][] = [];
    group.position.set(d.x, 0, d.z);
    // Whoever flies needs to know where the roofs are, not what they look like.
    const relief = d.relief, top = d.meshes.roof, roofs = d.lod || !top ? undefined : { pos: top.pos, idx: top.idx };
    const walls = new Cells(24), decks = new Cells(24), lanes = new Cells(24), posts = new Cells(16), deckSegs: Loaded['deckSegs'] = [], laneSegs: Loaded['laneSegs'] = [], s = d.solid;
    const paths = d.paths && new Cells(12);
    if (paths && d.paths) {
      const p = d.paths;
      for (let i = 0; i < p.length; i += p[i] + 2) {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let j = i + 2; j < i + 2 + p[i]; j += 2) {
          x0 = Math.min(x0, p[j]); z0 = Math.min(z0, p[j + 1]); x1 = Math.max(x1, p[j]); z1 = Math.max(z1, p[j + 1]);
        }
        paths.add(i, x0, z0, x1, z1, 0);
      }
    }
    const drifts = d.drifts && new Cells(2);
    if (drifts && d.drifts) {
      const { pos: p, idx } = d.drifts;
      // Index one strip at a time. Four quads share the same ten vertices.
      for (let i = 0; i < idx.length; i += 24) {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let j = 0; j < 24; j++) {
          const a = idx[i + j] * 3, x = p[a], z = p[a + 2];
          x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
        }
        drifts.add(i, x0, z0, x1, z1, 0);
      }
    }
    for (let i = 0; i < d.posts.length; i += 4) posts.add(i, d.posts[i], d.posts[i + 1], d.posts[i], d.posts[i + 1], 1.5);
    if (!d.lod) for (const road of d.roads) if (!road.bridge && (road.rank > 1 || forFeet(road) || road.drive)) for (let i = 0; i + 5 < road.pts.length; i += 3) {
      if (road.drive && !road.drive.includes(i)) continue;
      lanes.add(laneSegs.length, road.pts[i], road.pts[i + 2], road.pts[i + 3], road.pts[i + 5], road.half + Math.max(road.gravel ? .75 : 0, road.walk));
      laneSegs.push({ road, i });
    }
    for (let i = 0, c = d.courts; i < c.length; i += 5) {
      // What a landmark paves itself is not drawn, and its round end must not reach out from there.
      if (this.floors.find(c[i], c[i + 1]) && this.floors.find(c[i + 2], c[i + 3])) continue;
      lanes.add(laneSegs.length, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]);
      laneSegs.push({ road: { pts: new Float32Array([c[i], 0, c[i + 1], c[i + 2], 0, c[i + 3]]), rank: 1, half: 0, walk: c[i + 4], verge: 0, oneway: 0, bridge: false }, i: 0 });
    }
    // The far corner of a parked pickup can reach just over 3.2 metres.
    for (let i = 0; i < d.firm; i += 4) walls.add(i, s[i], s[i + 1], s[i + 2], s[i + 3], 3.3);
    if (d.cars.length) clearWalls(d, this.region.cc, walls);
    for (let i = d.firm; i < d.fixed; i += 4) walls.add(i, s[i], s[i + 1], s[i + 2], s[i + 3], 2);
    for (let i = d.fixed + 4; i < d.solid.length; i += 12) walls.add(i, s[i], s[i + 1], s[i + 2], s[i + 3], 3);
    for (const road of d.roads) if (road.bridge) for (let i = 0; i + 5 < road.pts.length; i += 3) {
      decks.add(deckSegs.length, road.pts[i], road.pts[i + 2], road.pts[i + 3], road.pts[i + 5], road.half + 1);
      deckSegs.push({ road, i });
    }
    const next: Loaded = { data: d, retry: performance.now() + (d.missing === LATE ? 60000 : 5000), group, walls, decks, deckSegs, lanes, laneSegs, posts, paths, drifts, names: new Names(d.streets), relief, roofs };
    // A landmark that came late brings its own ground and has to stand on it.
    if (old && !old.data.lod && !d.lod && rider && !(before & REPLAN) && this.shifts(old, next, rider)) { d.map?.close(); return; }
    if (old) {
      if (swap && (before & LOCAL) && this.away(d.tx, d.ty, ...this.at) < 150) this.blend = .45;
      this.drop(old, swap);
    }
    // Roofs are read again for the jetpack and the birds.
    if (!d.lod && d.meshes.roof) keep(d.meshes.roof.pos, d.meshes.roof.idx);
    for (const [name, m] of Object.entries(d.meshes) as [Layer, Mesh | undefined][]) {
      if (!m) continue;
      const mesh = this.sheet(d, name, m);
      if (swap || (this.rising && !old)) {
        group.visible = mesh.visible = false;
        if (name === 'land' || name === 'water') base.push(mesh);
        else if (name === 'wall' || name === 'roof') { tall.push(mesh); if (!swap) mesh.position.y = -DEEP; }
        else layers.push([mesh]);
      }
      group.add(mesh);
    }
    d.meshes = {};
    stand(d);
    if (!group.visible) this.hidden.push(...[base, ...layers, tall].filter((l) => l.length));
    if (swap && !group.visible) this.leaving.set(group, old!.group); else if (swap) this.bury(old!.group);
    this.group.add(group);
    this.tiles.set(d.key, next);
    this.version++;
  }
  private sheet(d: TileData, name: Layer, m: Mesh) {
    if (name === 'fields') this.mats.fields ??= fieldPaint();
    const mesh = new THREE.Mesh(geometry(m), this.mats[name === 'woods' && !d.lod ? 'wood' : name]);
    if (m.runs) inView(mesh, m.runs);
    if (name === 'fields') mesh.geometry.setAttribute('uv', mesh.geometry.getAttribute('grid'));
    if (name === 'land') lay(d, mesh.geometry); else if (name === 'water') mesh.userData.water = true;
    mesh.castShadow = d.lod === 0 && (name === 'wall' || name === 'roof' || name === 'deck');
    mesh.receiveShadow = true;
    // Draw paint and paving before the ground underneath them.
    mesh.renderOrder = name === 'fields' || name === 'deck' || name === 'roof' || name === 'wall' ? 0 : 8 - (STEP[name] ?? 3);
    mesh.matrixAutoUpdate = false;
    if (name === 'land' || name === 'fields' || name === 'water' || STEP[name]) mesh.layers.enable(FLOOR);
    return mesh;
  }
  /** Trees that came later than their square. They are added to it as it stands, and grow from near to far (scene/sprout.ts). */
  private plant({ key, lod, meshes, grown, request }: Late) {
    const t = this.tiles.get(key), d = t?.data;
    if (this.dead || !d || d.request !== request || d.lod !== lod || !((d.missing ?? 0) & LATE)) return;
    // A late index can say there is no survey here. Put back the ordinary trees.
    if (!grown) { d.missing! |= SURVEY; t.retry = 0; return; }
    const both = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, had = d.posts.length;
    d.missing! &= ~LATE;
    d.trees = grown.trees; d.groves = grown.groves; d.forms = grown.forms.length ? grown.forms : undefined; d.yard = both(d.yard, grown.yard); d.posts = both(d.posts, grown.posts); d.relief = t.relief = grown.relief; d.late = performance.now();
    for (let i = had; i < d.posts.length; i += 4) t.posts.add(i, d.posts[i], d.posts[i + 1], d.posts[i], d.posts[i + 1], 1.5);
    stand(d);
    for (const [name, m] of Object.entries(meshes) as [Layer, Mesh | undefined][]) if (m) {
      const mesh = this.sheet(d, name, m);
      // Far woods are one shape, and come up like the houses.
      if (lod) { mesh.position.y = -DEEP; mesh.updateMatrix(); this.growing.push({ meshes: [mesh], t: 0 }); }
      t.group.add(mesh);
    }
    this.version++;
  }
  private drop(t: Loaded, stays = false) {
    this.hidden = this.hidden.filter((l) => l[0].parent !== t.group);
    this.growing = this.growing.filter((g) => g.meshes[0].parent !== t.group);
    vanish(t.data.key);
    t.data.map?.close();
    const gone = this.leaving.get(t.group);
    if (gone) { this.leaving.delete(t.group); this.bury(gone); }
    if (!stays) this.bury(t.group);
  }
  private bury(group: THREE.Group) {
    this.group.remove(group);
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      lift(o.geometry); o.geometry.dispose();
      // What was never drawn is still here.
      if (phone) for (const a of [...Object.values((o.geometry as THREE.BufferGeometry).attributes), o.geometry.index]) if (a instanceof THREE.BufferAttribute) free(a.array);
    });
  }
  /** The card held the only copy of the meshes. Let update ask for the squares again. */
  clearMeshes() {
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    for (const g of this.towers.values()) g?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.skyline.clear();
    this.towers.clear();
    this.version++;
  }
  close() {
    this.dead = true;
    this.crew.stop();
    this.clearMeshes();
    this.skyline.removeFromParent();
    this.group.removeFromParent();
  }

  tile(x: number, z: number): Loaded | undefined { const [i, j] = tileAt(this.origin, x, z); return this.tiles.get(`${i}/${j}`); }
  /** Tiles whose houses may reach this point. */
  *around(x: number, z: number, pad: number): Generator<Loaded> {
    for (const t of this.tiles.values()) if (nearby(t.data, x, z, pad)) yield t;
  }
  *locals(): Generator<Local> {
    // Keep the first search's order, but the finished squares know the buildings too.
    const seen = new Map<string, Local>(), key = (l: Local) => `${l.x}/${l.z}/${l.name}`;
    for (const l of this.early ?? []) seen.set(key(l), l);
    for (const t of this.tiles.values()) for (const l of t.data.locals) seen.set(key(l), l);
    yield* seen.values();
  }
  private fields = new WeakMap<TileData, ReturnType<typeof reserved>>();
  onField(x: number, z: number) {
    const d = this.tile(x, z)?.data;
    if (!d?.fields?.length) return false;
    let test = this.fields.get(d);
    if (!test) this.fields.set(d, test = reserved(d.fields));
    return test(x - d.x, z - d.z);
  }
  /** What landmarks have filled up between the hills and their streets. */
  private beds: { x: number; z: number; fill: ReturnType<typeof filling> }[];
  land(x: number, z: number): number {
    let y = this.bare(x, z);
    for (const b of this.beds) y += b.fill(x, z, y, () => this.bare(b.x, b.z));
    return y;
  }
  private bare(x: number, z: number): number {
    const t = this.tile(x, z);
    if (!t) return 0;
    const d = t.data, c = d.size / d.cells;
    const u = (x - d.x) / c, v = (z - d.z) / c, y = gridHeight(d.heights, d.cells, u, v);
    // A single triangle can carry both a street and the cut slope beside it.
    if (d.banks) {
      const bank = gridHeight(d.banks, d.cells, u, v);
      if (bank !== y && !this.floors.find(x, z) && !this.streetRise(x, z)) return bank;
    }
    return y;
  }
  /** The ground, or the water where there is some. */
  bed(x: number, z: number): number {
    const d = this.tile(x, z)?.data;
    // A finer road grid leaves the water at its original resolution.
    if (d?.level && this.wet(x, z)) { const w = Math.sqrt(d.level.length), v = d.level[Math.round(((z - d.z) / d.size) * (w - 1)) * w + Math.round(((x - d.x) / d.size) * (w - 1))]; if (v === v) return v; }
    return this.land(x, z);
  }
  /** How far the surface lies above the bare ground here: pavements are a step higher than the roadway. */
  rise(x: number, z: number): number {
    const own = this.floors.rise(x, z);
    return own ?? this.streetRise(x, z);
  }
  private streetRise(x: number, z: number) {
    const path = this.pathRise(x, z);
    // The rounded ends of a street or forecourt can reach past the drawn edge.
    if (path) return path;
    let up = 0;
    // Both wheels of every car ask this. Avoid creating an iterator and
    // a tuple for each piece of street under the wheel.
    for (const t of this.tiles.values()) {
      if (!nearby(t.data, x, z, 12)) continue;
      for (const id of t.lanes.get(x, z)) {
        const { road, d, half } = distanceToLane(t.laneSegs[id], x, z);
        if (!road.rank) continue;
        if (d < half) return RISE.road;
        if (road.gravel && d < half + .75) up = Math.max(up, road.gravel);
        if (d < half + road.walk) up = Math.max(up, RISE.walk);
      }
    }
    return up;
  }
  /** Follow the paving, including round ends and gaps where the map line continues across a square. */
  pathRise(x: number, z: number) {
    const t = this.tile(x, z), p = t?.data.paths;
    if (!p || !t.paths) return 0;
    const k = t.data.fitScale ?? 1;
    x = (x - t.data.x) / k; z = (z - t.data.z) / k;
    let up = 0;
    next: for (const i of t.paths.get(x, z)) {
      // Streets follow the paths in each cell. Away from a path use the ordinary road rules.
      if (!up && p[i + 1] < 0) break;
      const end = i + 2 + p[i];
      for (let j = i + 2, a = end - 2; j < end; a = j, j += 2)
        if ((p[j] - p[a]) * (z - p[a + 1]) < (p[j + 1] - p[a + 1]) * (x - p[a])) continue next;
      up = Math.max(up, Math.abs(p[i + 1]));
    }
    return up / 1000;
  }
  private floors: Floors;
  /** Whether a landmark has paved this place itself. */
  paves(x: number, z: number) { return !!this.floors.find(x, z); }
  /** Whether people walk there who follow this street. */
  onWalk(r: Road, x: number, z: number) {
    const own = this.floors.find(x, z);
    if (own) return own.q.kind < SETTS;
    const up = this.rise(x, z);
    return up === RISE.walk || (!r.rank && up === RISE.foot);
  }
  /** The streets around a point, how far their middle is away, and half their width there. */
  private *lanesAt(x: number, z: number): Generator<[Road, number, number]> {
    for (const t of this.around(x, z, 12)) for (const id of t.lanes.get(x, z)) {
      const { road, d, half } = distanceToLane(t.laneSegs[id], x, z);
      yield [road, d, half];
    }
  }
  /** What the wheels roll on there. */
  surface(x: number, z: number): Surface {
    const own = this.floors.find(x, z);
    if (own) return own.q.kind < SETTS ? 'walk' : 'setts';
    let on: Surface = 'open';
    for (const [road, d, half] of this.lanesAt(x, z)) {
      if (road.rank && d < half) return road.stone ? 'setts' : road.dirt ? 'open' : 'road';
      if (d < half + road.walk) on = road.stone ? 'setts' : road.dirt ? 'open' : this.region.old ? 'slabs' : 'walk';
    }
    return on;
  }
  /** Whether a street is closed here for a while, as on a game day. No car stands or drives there. */ shut: ((x: number, z: number) => boolean) | null = null;
  /** `cut` says that a floor counts even where the land of the map lies higher, because the model has dug into it. */
  readonly walkways: (((x: number, z: number, ground: number, height: number) => number | { bare: number; y: number } | undefined) & { cut?: boolean })[] = [];
  /** Walls of models beside their high decks: how much of the way from the rider to the camera is free, from 0 to 1. */
  readonly screens: ((x: number, z: number, a: number, b: number) => number)[] = [];
  /** Whether a model has a floor here where the map has water. Whoever comes by the menu may arrive on it. */
  readonly piers: ((x: number, z: number) => boolean)[] = [];
  onPier(x: number, z: number) { return this.piers.some((on) => on(x, z)); }
  walkway(x: number, z: number, ground: number, height = ground) {
    const own = this.floors.rise(x, z);
    if (own !== undefined) return this.land(x, z) + own;
    for (const floor of this.walkways) {
      const h = floor(x, z, ground, height);
      if (h !== undefined && ((typeof h === 'number' ? h : h.y) >= ground || floor.cut)) return h;
    }
  }
  // Fit only cars close enough to see or hit, once their make and the
  // neighbouring streets are known. Keep the wheel travel beside each pose.
  private springs = new WeakMap<Float32Array, Map<number, number | null>>();
  canPark(cars: Float32Array, i: number) { return this.park(cars, i) !== null; }
  park(cars: Float32Array, i: number) {
    if (!this.space(cars, i)) return null;
    let list = this.springs.get(cars);
    if (!list) this.springs.set(cars, list = new Map());
    const have = list.get(i);
    if (have !== undefined) return have;
    const x = cars[i], z = cars[i + 2], kind = kindOf(this.region.cc, cars[i + 5], true);
    // A later square may bring the other end of a deck or the other axle.
    const t = this.tile(x, z);
    if (!t || t.data.lod) return null;
    const d = t.data, a = d.cars;
    // A parking aisle can extend past the map square that generated it.
    // If both squares filled the bay, prefer the car from its own square.
    let held = false;
    if (cars !== a) for (const j of t.walls.get(x, z)) if (j >= d.fixed) {
      const k = (j - d.fixed - 4) / 12 * 7;
      if (a[k] === x && a[k + 2] === z && a[k + 5] === cars[i + 5]) { held = false; break; }
      if ((a[k] - x) ** 2 + (a[k + 2] - z) ** 2 < 4) held = true;
    }
    if (held) return null;
    const edge = Math.min(x - d.x, z - d.z, d.x + d.size - x, d.z + d.size - z) <= 12;
    if (edge && !this.stands(x, z, 2.3)) return null;
    const fit = stance(this, x, z, cars[i + 3], this.land(x, z) + RISE.road, tyres[kind], true);
    if (fit) { cars[i + 1] = fit[0]; cars[i + 4] = fit[1]; cars[i + 6] = fit[2]; }
    const travel = fit?.[3] ?? null;
    if (!edge) list.set(i, travel);
    return travel;
  }

  /** A model's walkway replaces the map's parking spaces. Test the same car
   * when placing the model and when checking its three solid lines. */
  private space(cars: Float32Array, i: number) {
    if (this.shut?.(cars[i], cars[i + 2]) || this.floors.find(cars[i], cars[i + 2])?.q.clear) return false;
    if (this.indoorSpace(cars[i], cars[i + 2], cars, i)) return false;
    if (!this.walkways.length) return true;
    const x = cars[i], z = cars[i + 2], h = parkedBody(this.region.cc, cars[i + 5]).long / 2, dx = h * Math.sin(cars[i + 3]), dz = h * Math.cos(cars[i + 3]);
    for (const side of [0, -1, 1]) if (this.walkways.some((w) => w(x + dx * side, z - dz * side, -Infinity, Infinity) !== undefined)) return false;
    return true;
  }
  /** Interpolate the actual snow triangles, including the ends and the slope of the street. */
  private snowAt(x: number, z: number, floor: number) {
    const t = this.tile(x, z), snow = t?.data.drifts;
    if (!snow) return 0;
    const { pos: p, idx } = snow;
    x -= t.data.x; z -= t.data.z;
    let top = floor;
    for (const start of t.drifts!.get(x, z)) for (let i = start; i < start + 24; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const bx = p[b] - p[a], bz = p[b + 2] - p[a + 2], cx = p[c] - p[a], cz = p[c + 2] - p[a + 2];
      const dx = x - p[a], dz = z - p[a + 2], det = bz * cx - bx * cz;
      const u = dz * cx - dx * cz, v = dx * bz - dz * bx;
      if (u < 0 || v < 0 || u + v > det || det <= 0) continue;
      top = Math.max(top, p[a + 1] + (u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1])) / det);
    }
    return top - floor;
  }
  /** The highest thing you can stand on that is not above your head: the ground, a pavement or a bridge. */
  floor(x: number, z: number, y: number): { y: number; deck: boolean; rise: number; tunnel?: Road['tunnel']; snow?: number } {
    const own = this.floors.find(x, z);
    // A floor high above the hill is like a bridge: nothing down there is in the way.
    if (own) { const h = this.floors.rise(x, z)!; return { y: this.land(x, z) + h, deck: h > 0.6, rise: own.up(x, z) }; }
    // At a ramp mouth the two mapped lines end together. Farther down the
    // ramp, stay underneath the projecting edge of the service drive.
    const onStreet = () => {
      let street = Infinity, fast = Infinity;
      for (const [r, d, half] of this.lanesAt(x, z)) if (d < half) {
        if (r.rank >= 6) fast = Math.min(fast, d);
        else if (r.rank > 1) street = Math.min(street, d);
      }
      return fast === Infinity || (street < fast + 0.4 && street < 1.2);
    };
    let sum = 0, weight = 0, inside = 0;
    let rise = this.rise(x, z), best = this.land(x, z) + rise, deck = false, end = -Infinity;
    for (const t of this.tiles.values()) if (nearby(t.data, x, z, 12)) for (const id of t.decks.get(x, z)) {
      const { road, i } = t.deckSegs[id], p = road.pts, dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], l = dx * dx + dz * dz || 1;
      const k = ((x - p[i]) * dx + (z - p[i + 2]) * dz) / l;
      // Cover the outside of a bend. Two streets meeting at an angle can leave a wider wedge.
      const bend = road.raised && (k < 0 ? i > 0 : i + 6 < p.length), past = road.tunnel ? (road.tunnel === 'ramp' ? 0.1 : 1.5) / Math.sqrt(l) : road.lanes ? 1.5 / Math.sqrt(l) : bend ? 0.8 / Math.sqrt(l) : road.raised && road.frontage ? 2.4 / Math.sqrt(l) : 0.05;
      if (k < -past || k > 1 + past) continue;
      const q = Math.min(1, Math.max(0, k)), off = Math.hypot(p[i] + dx * q - x, p[i + 2] + dz * q - z), half = halfOf(road, i, q);
      // Built land lifts nobody from the street beside it: for those below, it only counts where it really lies.
      if (off > half + 0.2 || (road.raised && (off > half || (q !== k && !road.frontage)) && p[i + 1] + (p[i + 4] - p[i + 1]) * q > y + 1.2)) continue;
      if (road.tunnel) {
        const h = p[i + 1] + (p[i + 4] - p[i + 1]) * q;
        if (road.tunnel === 'ramp' || y < h + 2.5) return { y: h, deck: true, rise: 0, tunnel: road.tunnel };
        continue;
      }
      // The extra reach at bridge joints would lift a passing wheel beside the last step.
      if (road.steps && (q !== k || off > half)) continue;
      const h = p[i + 1] + (p[i + 4] - p[i + 1]) * q + (road.steps ? 0 : 0.08);
      // Where two sloping streets overlap, weight each by the distance left
      // to its edge. The extended ends only fill the outside of a high turn.
      if (road.raised && road.frontage) {
        const beyond = Math.abs(q - k), pastEnd = !bend && beyond >= 0.05;
        if (pastEnd && (off <= 3 || h <= best + 0.6)) continue;
        if (h >= y + 1.3 && (pastEnd || !onStreet())) continue;
        const tip = !i ? q : i + 6 >= p.length ? 1 - q : Infinity;
        const inset = half + 0.2 - off, w = Math.min(inset ** 2, 0.001 + tip * tip * l) * Math.max(0, 1 - beyond / past);
        sum += h * w; weight += w; inside = Math.max(inside, inset);
        continue;
      }
      // Past a steep joint use the end only to fill a gap. Otherwise its flat extension makes a step on the next slope.
      if ((road.lanes || road.frontage || (road.raised && p.length > 6)) && q !== k) { if (h < y + 1.3) end = Math.max(end, h); continue; }
      // A mapped pavement on the ground can extend into the first metres of a deck.
      if (!deck && road.frontage && road.rank && rise === RISE.walk && off < half && h >= best - rise) { best -= rise; rise = 0; }
      if (h > best && (h < y + 1.3 || road.raised)) { best = h; deck = true; rise = 0; }
      // At the join the bank can be a little higher than the span between
      // two samples. A coarse water cell here must not cut off the trail.
      else if (this.region.alpine && !road.rank && h <= best && h > best - 1.2) deck = true;
      // Over open water a bank can extend invisibly above the deck in the height grid.
      else if (h > best - 1.5 && h < y + 1.3 && this.wet(x, z)) {
        if (!deck && !rise && this.bed(x, z) < h) best = h;
        deck = true;
      }
    }
    // Blend into the ground over the last 1.2 m of shallow fill. A bank
    // over a drop of half a metre or more supports the wheel to its edge.
    if (weight) {
      const up = Math.max(0, sum / weight - best);
      best += up * Math.min(1, weight / 1.2 ** 2 + up * Math.min(5, 2 + 3 * inside));
      deck = true; rise = 0;
    }
    // On the outside of a bend two pieces of a deck leave a wedge between them, which only the end of one of them covers.
    if (end > best + (deck ? 0.35 : 0) || (!deck && end > best - 1.5 && this.wet(x, z))) { best = Math.max(best, end); deck = true; rise = 0; }
    const h = this.walkways.length ? this.walkway(x, z, best, y) : undefined;
    if (typeof h === 'number') return { y: h, deck: true, rise: RISE.road };
    if (h) {
      const snow = !deck && this.region.snow && Math.max(h.y - h.bare, this.snowAt(x, z, h.bare));
      return { y: snow ? h.bare + snow : h.y, deck, rise, snow: snow || 0 };
    }
    if (!deck && this.region.snow) {
      const snow = this.snowAt(x, z, best);
      if (snow) return { y: best + snow, deck, rise, snow };
    }
    return { y: best, deck, rise };
  }
  /** For whoever has landed on a roof or a model: what they are made of around there, and where the models are. */
  readonly perch = new Perch(); models: ((x: number, z: number, r: number, now: boolean) => Sheet[] | null) | null = null;
  /** Gets the exact roofs and models around a point ready, a little with each picture. True once they are there. now: without models that are still on their way. */
  gather(x: number, z: number, now = false): boolean {
    return this.perch.gather(x, z, () => {
      const out: Sheet[] = [], seen = new Set<Loaded>();
      for (let k = 0; k < 9; k++) {
        const t = this.tile(x + (k % 3 - 1) * REACH, z + (Math.floor(k / 3) - 1) * REACH);
        if (t?.data.lod !== 0) return null;
        if (t.roofs && !seen.has(t)) out.push({ pos: t.roofs.pos, idx: t.roofs.idx, at: new THREE.Matrix4().makeTranslation(t.data.x, 0, t.data.z), house: true });
        seen.add(t);
      }
      const models = this.models ? this.models(x, z, REACH, now) : [];
      return models && [...out, ...models];
    });
  }
  /** Like floor, but roofs and models count too. */
  under(x: number, z: number, y: number): { y: number; deck: boolean; rise: number; tunnel?: Road['tunnel']; snow?: number; roof?: boolean } {
    const f = this.floor(x, z, y), h = this.perch.under(x, z, y + KNEE);
    return h > f.y + 0.03 ? { y: h, deck: true, rise: 0, roof: true } : f;
  }
  wet(x: number, z: number): boolean {
    const t = this.tile(x, z);
    if (!t) return false;
    const d = t.data, i = Math.floor(((x - d.x) / d.size) * WET), j = Math.floor(((z - d.z) / d.size) * WET);
    return d.wet[j * WET + i] === 1;
  }
  /** Closed outlines, concatenated by bodiesOf. Test each on its own so overlapping
   * parts of a building don't make a courtyard. The collision solver only sees edges. */
  indoors(x: number, z: number) {
    return this.indoorSpace(x, z);
  }
  private indoorSpace(x: number, z: number, cars?: Float32Array, k = 0) {
    const rings = this.outlines.get(x, z), s = this.bodies;
    if (!rings.length) return false;
    const hits = cars && parkedBox(this.region.cc, cars, k, 1.5);
    for (const start of rings) {
      let inside = false;
      for (let i = start; i < s.length; i += 4) {
        const a = s[i], b = s[i + 1], c = s[i + 2], d = s[i + 3];
        if (b > z !== d > z && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
        if (hits?.(a, b, c, d)) return true;
        if (c === s[start] && d === s[start + 1]) break;
      }
      if (inside) return true;
    }
    return false;
  }
  /** The closest point that is neither in the water nor inside a landmark. */
  dry(x: number, z: number, look?: number): { x: number; z: number } | null {
    if (this.onPier(x, z)) return { x, z };
    // A pin can be inside a building or facing a wall in its service yard.
    // Move to the street in that case, preserving the requested view.
    if (this.region.alpine && look !== undefined && (this.indoors(x, z) || this.indoors(x + 7 * Math.sin(look), z - 7 * Math.cos(look)))) {
      const q = this.start_at(x, z, look);
      if (q && !this.indoors(q.x, q.z) && !this.wet(q.x, q.z)) return { x: q.x, z: q.z };
    }
    for (let r = 0; r < 170; r += 6) for (let k = 0, n = r ? 16 : 1; k < n; k++) {
      const a = (k / 16) * Math.PI * 2, p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
      if (this.region.alpine && this.indoors(p.x, p.z)) continue;
      // Not on the very edge either.
      if (![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([i, j]) => this.tile(p.x + i, p.z + j)?.data.lod !== 0 || this.wet(p.x + i, p.z + j))) return p;
    }
    return null;
  }
  /** Small groups of people attached to landmarks, in triples of x, z and radius, and who draws them together with everybody else in the city. */
  readonly bystanders: { x: number; z: number; bodies: number[]; show?: (dt: number, walkers: Walkers, me: Me) => void }[] = [];
  /** The same as push for somebody on a roof, or falling from one, with the feet at y. */
  shove(p: { x: number; z: number }, r: number, y: number) { return Math.max(this.push(p, r, Math.max(0, y - this.land(p.x, p.z)), Infinity), this.perch.push(p, r, y)); }
  /** Below the square the only obstacles are the sides of the passage. */
  confine(p: { x: number; z: number }, r: number) {
    let edge = Infinity, nx = 0, nz = 0;
    for (const t of this.around(p.x, p.z, 12)) for (const id of t.decks.get(p.x, p.z)) {
      const { road, i } = t.deckSegs[id];
      if (!road.tunnel) continue;
      const a = road.pts, dx = a[i + 3] - a[i], dz = a[i + 5] - a[i + 2];
      const k = Math.max(0, Math.min(1, ((p.x - a[i]) * dx + (p.z - a[i + 2]) * dz) / (dx * dx + dz * dz || 1)));
      const x = a[i] + dx * k - p.x, z = a[i + 2] + dz * k - p.z, d = Math.hypot(x, z);
      if (d <= road.half - r) return 0;
      if (d - road.half < edge) { edge = d - road.half; nx = x / d; nz = z / d; }
    }
    if (edge === Infinity) return 0;
    p.x += nx * (edge + r); p.z += nz * (edge + r);
    return edge + r;
  }
  /** Moves a point out of the walls, trees, posts and parked cars it touches. Returns how hard it touched. Who is off the ground clears what is lower. */
  push(p: Probe, r: number, clear = 0, /** Walls that end below this height do not count. With Infinity those of houses never do. */ above = -Infinity, parked = this.parked): number {
    let hit = 0;
    for (let go = 0; go < 3; go++) {
      let deep = 0, nx = 0, nz = 0;
      for (const t of this.around(p.x, p.z, 60)) for (const i of t.posts.get(p.x, p.z)) {
        const a = t.data.posts, ex = p.x - a[i], ez = p.z - a[i + 1], d = Math.hypot(ex, ez), far = r * 0.75 + a[i + 2];
        if (far - d > deep && clear < a[i + 3] - 0.12) { deep = far - d; nx = d ? ex / d : 1; nz = d ? ez / d : 0; }
      }
      if (clear < 1.7) for (const group of this.bystanders) {
        const a = group.bodies;
        if (!a.length || Math.abs(group.x - p.x) > 40 || Math.abs(group.z - p.z) > 40) continue;
        for (let i = 0; i < a.length; i += 3) {
          const ex = p.x - a[i], ez = p.z - a[i + 1], far = r * 0.7 + a[i + 2];
          if (ex * ex + ez * ez >= far * far) continue;
          const d = Math.hypot(ex, ez);
          if (far - d > deep) { deep = far - d; nx = d ? ex / d : 1; nz = d ? ez / d : 0; }
        }
      }
      const touch = (s: ArrayLike<number>, i: number) => {
        const dx = s[i + 2] - s[i], dz = s[i + 3] - s[i + 1], l = dx * dx + dz * dz || 1;
        const k = Math.min(1, Math.max(0, ((p.x - s[i]) * dx + (p.z - s[i + 1]) * dz) / l)), ex = p.x - s[i] - dx * k, ez = p.z - s[i + 1] - dz * k, d = Math.hypot(ex, ez);
        if (r - d > deep) {
          if (above > -1e6 && above < Infinity) { const q = Math.sqrt(l), sx = (-dz / q) * 1.6, sz = (dx / q) * 1.6, mx = s[i] + dx * k, mz = s[i + 1] + dz * k; if (this.top(mx + sx, mz + sz) < above && this.top(mx - sx, mz - sz) < above) return; }
          deep = r - d; const q = d || 1; nx = d ? ex / q : -dz; nz = d ? ez / q : dx; }
      };
      for (const t of this.around(p.x, p.z, 60)) for (const i of t.walls.get(p.x, p.z)) {
        const { solid, fixed } = t.data;
        // Whoever rides on a deck is above fences and cars.
        if (i >= t.data.firm ? clear >= 1.6 : above === Infinity) continue;
        if (i < fixed) touch(solid, i);
        else if (parked) {
          const car = this.carAt(t.data, i, p, r);
          if (car && car.depth > deep) { deep = car.depth; nx = car.x; nz = car.z; }
        }
      }
      if (above < Infinity) for (const i of this.still.get(p.x, p.z)) touch(this.bodies, i);
      if (deep <= 0) break;
      p.x += nx * deep; p.z += nz * deep; hit = Math.max(hit, deep);
    }
    return hit;
  }

  /** Gets the shaders of something ready that comes during the ride. */ arrive: ((o: THREE.Object3D) => Promise<void>) | null = null;
  /** The tops of the models that are not on the map. */ marks: ((x: number, z: number) => number) | null = null;
  /** The top of whatever stands here: a roof, a model, or else the ground or the water. */
  top(x: number, z: number, approach = false): number {
    const t = this.tile(x, z);
    let y = this.bed(x, z);
    if (t?.tops && !t.topped) {
      // The wall test reaches 1.6 m beyond the rider's shoulder. Check the whole strip of roof.
      const pad = approach ? 2 : 0;
      for (let j = -pad; j <= pad; j++) for (let i = -pad; i <= pad; i++) y = Math.max(y, t.tops.get(x + i, z + j));
    } else if (t?.relief) { const d = t.data, i = Math.floor(((x - d.x) / d.size) * RELIEF), j = Math.floor(((z - d.z) / d.size) * RELIEF), h = t.relief[(j * RELIEF + i) * 4] ?? 0; y += (h / 255) ** 2 * 480; }
    // On approach count tree trunks and poles too. They cannot be landed on.
    if (approach && t) for (const i of t.posts.get(x, z)) {
      const a = t.data.posts;
      if (Math.hypot(a[i] - x, a[i + 1] - z) < 1 + a[i + 2]) y = Math.max(y, this.land(x, z) + a[i + 3]);
    }
    return Math.max(y, this.marks?.(x, z) ?? -Infinity);
  }
  /** Gets the exact roofs around a flyer ready, a little with each picture. */
  soar(x: number, z: number) {
    for (const t of this.tiles.values()) {
      const d = t.data, close = x > d.x - 150 && z > d.z - 150 && x < d.x + d.size + 150 && z < d.z + d.size + 150;
      if (!close) { t.tops = undefined; continue; }
      if (!t.roofs || (t.tops && !t.topped)) continue;
      if (!t.tops) { t.tops = new Tops(d.x, d.z, d.size, d.size, 1); t.topped = 1; }
      const all = t.roofs.idx.length / 3, from = t.topped! - 1, to = Math.min(all, from + 9000);
      t.tops.fill(t.roofs.pos, t.roofs.idx, from, to, SHIFT.makeTranslation(d.x, 0, d.z));
      t.topped = to < all ? to + 1 : 0;
      return;
    }
  }

  /** Project onto the long and short axes. A flat tailgate pushes straight back,
   * even between the sides of an open bed or when the car appears around us. */
  private carAt(d: TileData, i: number, p: Probe, r: number) {
    const k = (i - d.fixed - 4) / 12 * 7, a = d.cars, dx = p.x - a[k], dz = p.z - a[k + 2];
    if (!plan.cars || dx * dx + dz * dz > (4 + r) ** 2) return;
    const { long, wide } = parkedBody(this.region.cc, a[k + 5]);
    const hit = contact(p, r, a[k], a[k + 2], a[k + 3], long / 2, wide);
    if (hit && this.canPark(a, k)) return hit;
  }

  /** How far one gets on a straight line from a to b, from 0 to 1, before a wall or a parked car comes closer than r. */
  reach(ax: number, az: number, bx: number, bz: number, r: number, parked = this.parked): number {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    const free = (k: number) => {
      const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
      const far = (s: ArrayLike<number>, i: number) => { const dx = s[i + 2] - s[i], dz = s[i + 3] - s[i + 1], q = Math.min(1, Math.max(0, ((x - s[i]) * dx + (z - s[i + 1]) * dz) / (dx * dx + dz * dz || 1))), ex = x - s[i] - dx * q, ez = z - s[i + 1] - dz * q; return ex * ex + ez * ez > r * r; };
      for (const t of this.around(x, z, 60)) for (const i of t.walls.get(x, z)) {
        if (i >= t.data.fixed ? parked && this.carAt(t.data, i, { x, z }, r) : (parked || i < t.data.firm) && !far(t.data.solid, i)) return false;
      }
      for (const i of this.still.get(x, z)) if (!far(this.bodies, i)) return false;
      return true;
    };
    for (let i = 1; i <= n; i++) if (!free(i / n)) { let a = (i - 1) / n, b = i / n; for (let go = 0; go < 4; go++) { const m = (a + b) / 2; if (free(m)) a = m; else b = m; } return a; }
    return 1;
  }

  /** The street one rides along or, for somebody who stands across it, the one right here. */
  street(x: number, z: number, dx: number, dz: number): string { const n = this.tile(x, z)?.names; return n?.at(x, z, dx, dz, 22) || n?.at(x, z, dx, dz, 14, 0) || ''; }

  /** At a fork favour the street straight ahead over one a little closer. A stop may look
   * across its street. Then name that one and not a parallel to the view further off than
   * half of the widest avenue. */
  address(x: number, z: number, dx: number, dz: number, still = false) {
    const names = this.tile(x, z)?.names, across = still && !names?.at(x, z, dx, dz, 16) && names?.at(x, z, dx, dz, 14, 0);
    const street = names?.at(x, z, dx, dz, 4, 0.99) || across || this.street(x, z, dx, dz);
    // "At" reaches as far as the corners, which can lie in the next square. Between two junctions name the closest.
    let best = Infinity, cross = '', far = 160 ** 2, near = '';
    if (street) for (const t of this.around(x, z, 160)) for (const k of t.data.corners) {
      if (k.a !== street && k.b !== street) continue;
      const d = (x - k.x) ** 2 + (z - k.z) ** 2, other = k.a === street ? k.b : k.a;
      if (d < best && d <= k.reach ** 2) { best = d; cross = other; }
      if (d < far) { far = d; near = other; }
    }
    if (street && !cross && names) cross = names.junction(x, z, street);
    return { street, cross, near };
  }

  ridingOffset(r: Road, back = false) { return ridingOffset(r, this.region.left, back); }
  crossing(x: number, z: number, heading?: number, named?: (dx: number, dz: number) => boolean) {
    const tiles = [...this.around(x, z, 12)];
    if (!tiles.some(t => t.decks.get(x, z).length)) return null;
    const roads = tiles.flatMap(t => t.data.roads), at = crossing(roads, x, z, heading, named);
    if (!at) return null;
    // A sliver filling a gap between decks may hold the frame but neither tyre.
    // In that case take the approach to the same street.
    const dx = Math.sin(at.yaw), dz = -Math.cos(at.yaw), floor = this.floor(x, z, at.level);
    if (floor.deck && [-WHEELS.rear, -WHEELS.front].some(s => Math.abs(this.floor(x + dx * s, z + dz * s, floor.y).y - floor.y) > 0.4)) {
      const name = this.street(x, z, dx, dz);
      const near = pickStart(roads, x, z, this.region.left, at.yaw, (a, b) =>
        Math.hypot(a - x, b - z) < 15 && this.street(a, b, dx, dz) === name);
      return near && { ...near, level: this.land(near.x, near.z) };
    }
    // If the underpass is lower than the rider, start just outside it on the same path.
    const top = this.floor(x, z, Infinity), gap = top.y - at.level;
    if (top.deck && gap > 0.8 && gap < 2.5) {
      const name = this.street(x, z, dx, dz);
      for (const side of [-1, 1]) for (let i = 1; i <= 12; i++) {
        const a = x + side * i * dx, b = z + side * i * dz;
        if (this.wet(a, b) || this.indoors(a, b) || this.street(a, b, dx, dz) !== name || (!name && !this.rise(a, b))) break;
        if (!this.floor(a, b, Infinity).deck && !this.floor(a - side * dx, b - side * dz, Infinity).deck) return { ...at, x: a, z: b, level: this.land(a, b) };
      }
    }
    return at;
  }
  start_at(x: number, z: number, heading?: number, radius = 900): Start | null {
    const on = this.crossing(x, z, heading);
    if (on) return on;
    const roads: Road[] = [];
    // Extra tiles under the flying camera must not affect the choice, even in a tie.
    for (const [i, j] of this.squares(x, z, radius)) {
      const d = this.tiles.get(`${i}/${j}`)?.data;
      if (d && !d.lod) roads.push(...d.roads);
    }
    // A drive can finish right at a wall. Keep the requested bearing, a little farther back.
    const start = (clear?: (x: number, z: number) => boolean) => {
      const at = pickStart(roads, x, z, this.region.left, heading, clear);
      return at && (this.crossing(at.x, at.z, at.yaw) ?? at);
    };
    const at = start();
    if (!at || heading === undefined) return at;
    const clear = (a: number, b: number) => {
      const u = a + 10 * Math.sin(heading), v = b - 10 * Math.cos(heading);
      return !this.indoors(a, b) && !this.indoors(u, v) && !this.between(a, b, u, v, 0);
    };
    return clear(at.x, at.z) ? at : start(clear);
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
          const yaw = Math.atan2(dx, -dz) + (back && !wrong ? Math.PI : 0), off = this.ridingOffset(r, back && !wrong);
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
    const [cx, cy] = this.center, whole = (r: number) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!this.tiles.get(`${cx + i}/${cy + j}`)?.group.visible) return false; return true; };
    let r = -1;
    while (r < 2 && whole(r + 1)) r++;
    if (r < 0) return null;
    if (plan.ahead && !r) {
      // Here the squares do not lie evenly around the rider. Add the one to the side, and to the front or the back, if it is there.
      const has = (i: number, j: number) => !!this.tiles.get(`${i}/${j}`)?.group.visible, i = [cx, cx], j = [cy, cy];
      if (has(cx - 1, cy)) i[0]--; else if (has(cx + 1, cy)) i[1]++;
      const row = (y: number) => { for (let k = i[0]; k <= i[1]; k++) if (!has(k, y)) return false; return true; };
      if (row(cy - 1)) j[0]--; else if (row(cy + 1)) j[1]++;
      const a = this.tiles.get(`${i[0]}/${j[0]}`)!.data, b = this.tiles.get(`${i[1]}/${j[1]}`)!.data;
      return [a.x, a.z, b.x + b.size, b.z + b.size];
    }
    const a = this.tiles.get(`${cx - r}/${cy - r}`)!.data, b = this.tiles.get(`${cx + r}/${cy + r}`)!.data;
    return [a.x, a.z, b.x + b.size, b.z + b.size];
  }
}

/** The distant land lies a little low, so that it never pokes through the streets, and curves away with the earth. */
export const sunk = (far: number) => -6 - (far * far) / (2 * 7.4e6);

const NOTHING = new Float32Array(), SHIFT = new THREE.Matrix4(), SIGHT = new THREE.Frustum();
/** The materials are the same in every city, and it takes a while until the graphics card knows them. So they are made once. */
let paints: Record<string, THREE.Material> | null = null;
let winter: Record<string, THREE.Material> | null = null;
function mixPaints(snow = false): Record<string, THREE.Material> {
  const out: Record<string, THREE.Material> = {};
  for (const [k, s] of Object.entries(STEP)) out[k] = surface(s!, k === 'roof' ? THREE.DoubleSide : THREE.FrontSide);
  Object.assign(out, { wall: front(), water: waterMaterial(), woods: treetops(), wood: surface(2.3), farWall: front(), farRoof: surface(0, THREE.DoubleSide) });
  if (snow) for (const [name, m] of Object.entries(out)) {
    if (name !== 'wall' && name !== 'farWall') frost(m, name === 'water' || name === 'woods' ? name : 'ground');
  }
  return out;
}
const CORNER = geometry({ pos: new Float32Array(9), nor: new Int8Array(12), uv: new Float32Array(6), col: new Uint8Array(12), info: new Float32Array(12), idx: new Uint32Array([0, 1, 2]) } as unknown as Mesh, true);
export function geometry(m: Mesh, keep = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true));
  g.setAttribute('grid', new THREE.BufferAttribute(m.uv, 2));
  g.setAttribute('tint', new THREE.BufferAttribute(m.col, 4, true));
  if (m.info) g.setAttribute('info', new THREE.BufferAttribute(m.info, 4));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  if (!m.runs) g.boundingSphere = bounds(m.pos);
  // Once the graphics card has its copy, this one would only fill the memory.
  if (!keep) for (const a of [...Object.values(g.attributes), g.index!]) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { const was = this.array; this.array = NOTHING; free(was); });
  return g;
}

/** The same sphere as computeBoundingSphere, straight from the packed positions. */
function bounds(p: Float32Array) {
  if (!p.length) return new THREE.Sphere(new THREE.Vector3(), 0);
  let x = Infinity, y = Infinity, z = Infinity, u = -Infinity, v = -Infinity, w = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    x = Math.min(x, p[i]); y = Math.min(y, p[i + 1]); z = Math.min(z, p[i + 2]);
    u = Math.max(u, p[i]); v = Math.max(v, p[i + 1]); w = Math.max(w, p[i + 2]);
  }
  const c = new THREE.Vector3((x + u) / 2, (y + v) / 2, (z + w) / 2);
  let r = 0;
  for (let i = 0; i < p.length; i += 3) r = Math.max(r, (p[i] - c.x) ** 2 + (p[i + 1] - c.y) ** 2 + (p[i + 2] - c.z) ** 2);
  return new THREE.Sphere(c, Math.sqrt(r));
}
