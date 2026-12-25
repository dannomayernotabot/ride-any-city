import type { Sound } from '../audio';
import type { Frontage } from '../shared/types';
import type { World } from '../world';
import * as THREE from 'three';
import { Body } from '../scene/film/marks';
import { phone, plan } from '../machine';
import { slim } from '../scene/lean';
import { FOLDERS } from '../places';
import { type Floor, placed } from '../shared/floor';
import { type Origin, originAt, toLocal } from '../shared/geo';
import type { Sheet } from '../perch';
import { type Tops, topsOf } from '../tops';
import { within } from '../worker/pull';
import { inRing } from '../worker/rings';
import { districts } from './districts';

/**
 * Something the map cannot describe well enough, modelled by hand.
 * See cities/README.md for how to make one with kit.ts.
 */
export interface Landmark {
  name: string; lat: number; lon: number;
  /** One sees it from all over town, so a phone has it from the start too. */
  high?: boolean;
  /** Buildings from the map whose middle is this close (metres) are left out, because the model stands there. */
  clear?: number;
  /** Small clearings in the model's own frame, for scattered buildings. */
  spots?: [number, number, number][];
  /** The outer wall and the half sizes of the level ground inside, separate from the gates. */
  stadium?: { outline: [number, number][]; floor: [number, number]; purple?: boolean };
  /** Space and light around the entrance, in local metres like the body. */
  frontage?: Omit<Frontage, 'x' | 'z' | 'level'> & { /** Middle and half sizes of the level ground. */ level?: [x: number, z: number, wide: number, deep: number] };
  /** Compass bearing the front looks to. */
  look?: number;
  /** Outlines (x, z in metres around the middle, before it is turned) that nobody can ride through. */
  body?: [number, number][][];
  /** The ground it paves itself, around its middle and before it is turned. The map lays nothing there. */
  floor?(): Floor;
  /** Column centres along the monorail this model replaces, in local metres. */
  rail?: [number, number][];
  /** The model comes only when the rider is this near (metres), and rests when he is far away again. What the streets have to know before it is there stands beside this: clear, spots, stadium, body. */
  late?: { near: number; load(): Promise<Landmark> };
  build(): THREE.Object3D;
  /** Called once for a new city, before its first street is there. x, z: where the model will stand. Floors over water belong here, so that the menu can put somebody on them. */
  arrive?(world: World, x: number, z: number): void;
  /** Offset from the landmark in world metres, for details that appear on approach. A walkable interior can supply its own floor, and says true while the rider is inside. */
  visit?(o: THREE.Object3D, time: number, night: number, x: number, z: number, world: World, sound?: Sound): boolean;
  /** For structures spanning several tiles, refit when the land changes. */
  fit?(o: THREE.Object3D, land: (x: number, z: number) => number | null): void;
  /** Called every frame with the seconds since the start. */
  move?(o: THREE.Object3D, time: number, night: number): void;
}

/** Each file is fetched only by those who ride near one of its places. */
interface File { at: [number, number][]; local?: boolean; load(): Promise<Record<string, unknown>> }
export const FILES: File[] = [
  { at: [[40.48, -106.83]], load: () => import('./lifts').then(m => m.lifts()) },
  ...districts,
  { at: [[47.66565, -122.3977]], local: true, load: () => import('./locks') },
  { at: [[40.75, -73.98]], load: () => import('./newyork') },
  { at: [[41.88, -87.63]], load: () => import('./chicago') },
  { at: [[38.89, -77.03]], load: () => import('./capital') },
  { at: [[34.09, -118.3], [34.05, -118.25], [34.01, -118.49]], load: () => import('./losangeles') },
  { at: [[41.4, 2.18], [40.42, -3.69], [38.7, -9.17]], load: () => import('./spain') },
  { at: [[47.647291, -122.30462], [47.65289, -122.299814]], local: true, load: () => import('./regatta') },
  { at: [[-22.912157, -43.230187]], load: async () => ({ stadium: [(await import('./rio')).MARACANA] }) },
  { at: [[48.86, 2.3], [51.5, -0.1], [35.66, 139.75], [37.82, -122.48]], load: () => import('./famous') },
  { at: [[51.5, -0.1], [-22.95, -43.21], [40.71, -74.0], [41.89, 12.49], [37.795, -122.4], [48.87, 2.34], [52.37, 4.93], [35.71, 139.81], [38.89, -77.04], [-33.86, 151.22]], load: () => import('./more') },
];

// Pair the small city records with lazy imports. A distant stop may be closer than the start.
const models = import.meta.glob<{ default: Landmark[] }>('../../cities/*/landmarks.ts');
for (const [path, load] of Object.entries(models)) {
  const city = FOLDERS.get(path.split('/').at(-2)!);
  if (!city) throw new Error(`${path} needs a city.ts in the same folder.`);
  FILES.push({ at: [city.start, ...city.stops].map((p) => [p.lat, p.lon]), load });
}

const REACH = 12000;
/** A phone only has room for the landmarks nearby, and for the towers that one sees from everywhere. */
const within_ = (m: Landmark) => (m.high ? Math.max(plan.marks, 4500) : plan.marks);
export interface Placed { mark: Landmark; x: number; z: number }
// Start a little before the three by three squares of nearby streets reach the model.
const close = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < 3800;
const placedIn = (files: Record<string, unknown>[], o: Origin) => {
  const all = files.flatMap((f) => Object.values(f).filter((v): v is Landmark[] => Array.isArray(v) && !!v[0]?.build).flat());
  return all.map((mark) => { const [x, z] = toLocal(o, mark.lat, mark.lon); return { mark, x, z }; });
};
export interface Waiting { at: [number, number][]; load: File['load']; retry?: number }
/** Files that take longer than ms are left out, the others count. */
export async function landmarksNear(lat: number, lon: number, ms: number, waiting?: Waiting[]): Promise<Placed[]> {
  const o = originAt(lat, lon), far = (a: number, b: number) => Math.hypot(...toLocal(o, a, b));
  const files = await Promise.all(FILES.filter((f) => f.at.some(([a, b]) => far(a, b) < REACH + 15000)).map(async (f) => {
    const at = f.local && f.at.map(([a, b]) => toLocal(o, a, b));
    const file = !at || at.some(([x, z]) => close(x, z)) ? await within(f.load().catch((e) => { console.warn('landmarks', e); return null; }), ms) : null;
    if (!file && at) waiting?.push({ at, load: f.load });
    return file ?? {};
  }));
  return placedIn(files, o).filter((m) => Math.hypot(m.x, m.z) < REACH);
}
export function stadiumsOf(list: Placed[]) {
  return list.flatMap(({ mark, x, z }) => {
    if (!mark.stadium) return [];
    const look = mark.look ?? 0, a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const { outline, floor, purple } = mark.stadium;
    return [{ x, z, look, floor, purple, outline: outline.flatMap(([u, v]) => [x + u * c - v * s, z + u * s + v * c]) }];
  });
}
export function clearingsOf(list: Placed[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const { mark, x, z } of list) {
    if (mark.clear) out.push([x, z, mark.clear]);
    if (!mark.spots) continue;
    const a = (mark.look ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    for (const [u, v, r] of mark.spots) out.push([x + u * c - v * s, z + u * s + v * c, r]);
  }
  return out;
}
export function floorsOf(list: Placed[]): Floor[] {
  return list.flatMap(({ mark, x, z }) => (mark.floor ? [placed(mark.floor(), x, z, mark.look ?? 0)] : []));
}
export function frontagesOf(list: Placed[]): Frontage[] {
  return list.flatMap(({ mark, x, z }) => {
    if (!mark.frontage) return [];
    const look = mark.look ?? 0, a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): [number, number] => [x + c * u - s * v, z + s * u + c * v];
    const { lights, free, wall, level, ...rest } = mark.frontage;
    return [{ ...rest, x, z,
      lights: lights?.map(([u, h, v, power, reach, i, j, ...rgb]) => { const [p, q] = at(u, v); return [p, h, q, power, reach, c * i - s * j, s * i + c * j, ...rgb]; }),
      free: free?.map(([u, v, r]) => [...at(u, v), r] as [number, number, number]),
      wall: wall && [...at(wall[0], wall[1]), ...at(wall[2], wall[3])] as Frontage['wall'],
      level: level && { x: at(level[0], level[1])[0], z: at(level[0], level[1])[1], look, floor: [level[2], level[3]] as [number, number] } }];
  });
}
export function railsOf(list: Placed[]): number[][] {
  return list.flatMap(({ mark, x, z }) => {
    if (!mark.rail) return [];
    const a = ((mark.look ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [mark.rail.flatMap(([u, v]) => [x + u * c - v * s, z + u * s + v * c])];
  });
}
/** The sides of all bodies as x0, z0, x1, z1, turned the way the models are. */
export function bodiesOf(list: Placed[]): number[] {
  const out: number[] = [];
  for (const { mark, x, z } of list) {
    const a = ((mark.look ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = ([u, v]: [number, number]) => [x + u * c - v * s, z + u * s + v * c];
    for (const ring of mark.body ?? []) ring.forEach((p, i) => out.push(...at(p), ...at(ring[(i + 1) % ring.length])));
  }
  return out;
}

export class Landmarks {
  indoors = false;
  readonly group = new THREE.Group();
  private version = -1;
  private all: { mark: Landmark; x: number; z: number; o: THREE.Object3D | null; placed: boolean; reach?: THREE.Box3; tops?: Tops | null; work?: ReturnType<typeof topsOf>;
    /** For late ones: on its way, at rest far away, and for how many pictures it still waits for its shaders. */ asked?: boolean; came?: boolean; rests?: boolean; wait?: number }[]; private body = new Body(1);
  /** Builds the nearest ones at once, so that their materials are ready for the first picture. The rest follow one by one. */
  constructor(list: Placed[], private sound?: Sound, private finish?: (o: THREE.Object3D) => void, private waiting: Waiting[] = []) {
    this.all = list.map((m) => ({ ...m, o: null, placed: false })).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const until = performance.now() + 60;
    for (const m of this.all) { if (performance.now() > until) break; if (m.mark.late || Math.hypot(m.x, m.z) > within_(m.mark)) continue; m.o = this.make(m); }
  }
  private make({ mark, x, z }: Placed): THREE.Object3D {
    const o = mark.build();
    o.position.set(x, 0, z);
    o.rotation.y = -((mark.look ?? 0) * Math.PI) / 180;
    o.visible = false;
    if (phone && !mark.fit) slim(o);
    this.group.add(o);
    return o;
  }
  /** Whether a late model is here and awake. Asks for it when the rider comes near. */
  private here(m: Landmarks['all'][number], rider: { x: number; z: number }): boolean {
    const late = m.mark.late!, away = Math.hypot(m.x - rider.x, m.z - rider.z);
    if (!m.came) {
      if (!m.asked && away < late.near) {
        m.asked = true;
        late.load().then((k) => { m.mark = { ...k, late }; m.came = true; }).catch((e) => { console.warn('landmark', m.mark.name, e); setTimeout(() => { m.asked = false; }, 8000); });
      }
      return false;
    }
    m.rests = away > late.near * 1.3;
    if (m.rests && m.o) m.o.visible = false;
    return !m.rests;
  }
  find(name: string): Placed | undefined { return this.all.find((m) => m.mark.name === name); }
  /** Puts each model on the ground as soon as the ground there is known, and builds at most one that is still missing. */
  update(time: number, night: number, world: World, rider: { x: number; z: number }) {
    const land = (x: number, z: number) => world.tile(x, z) ? world.bed(x, z) : null;
    for (const f of this.waiting) if (time >= (f.retry ?? 0) && f.at.some(([x, z]) => close(x - rider.x, z - rider.z))) {
      f.retry = Infinity;
      f.load().then((file) => {
        if (!this.group.parent) return;
        const more = placedIn([file], world.origin);
        world.reserve(clearingsOf(more), bodiesOf(more));
        for (const m of more) {
          m.mark.arrive?.(world, m.x, m.z);
          this.all.push({ ...m, o: null, placed: false });
        }
        world.start(railsOf(this.all), stadiumsOf(this.all));
        this.waiting.splice(this.waiting.indexOf(f), 1);
      }).catch((e) => { console.warn('landmarks', e); f.retry = time + 15; });
    }
    this.indoors = false;
    let built = false, busy = false, changed = false;
    for (const m of this.all) {
      const past = Math.hypot(m.x - rider.x, m.z - rider.z) - within_(m.mark);
      if (past > 0) { if (m.o && past > 400) { this.bury(m.o); Object.assign(m, { o: null, placed: false, reach: undefined, tops: undefined, work: undefined }); } if (!m.placed) continue; }
      // The model itself has come and taken the place of a plain block.
      if (m.o?.userData.fresh) { m.o.userData.fresh = false; m.reach = undefined; m.tops = undefined; m.work = undefined; }
      const slept = m.rests;
      if (m.mark.late && !this.here(m, rider)) continue;
      // What a jetpack has to know is found out ahead, one small step with each picture: where each model stands, and the roofs of those nearby.
      if (!busy && this.solid(m)) {
        // A street can still be waiting for its first mesh when the land arrives.
        if (!m.reach || (m.mark.spots && m.reach.isEmpty() && m.o!.children.length)) { this.measure(m); busy = true; }
        else if (m.tops === undefined && rider.x > m.reach.min.x - 90 && rider.z > m.reach.min.z - 90 && rider.x < m.reach.max.x + 90 && rider.z < m.reach.max.z + 90) { this.roof(m, false); busy = true; }
      }
      const first = !m.placed;
      if (first) {
        const y = land(m.x, m.z);
        if (y === null || (!m.o && built)) continue;
        if (!m.o) { m.o = this.make(m); built = true; }
        m.o.position.y = y; m.o.visible = m.placed = true;
        // Its shaders are made while one cannot see it yet. Otherwise the ride would stop for them.
        if (m.mark.late) { m.wait = 20; changed = true; }
      }
      if (m.mark.late) { if (m.wait) m.wait--; m.o!.visible = !m.wait; }
      if (first || slept || (m.mark.fit && this.version !== world.version)) {
        m.mark.fit?.(m.o!, land);
        if (!first) { m.reach = undefined; m.tops = undefined; m.work = undefined; }
        this.finish?.(m.o!);
      }
      if (m.mark.move) { m.mark.move(m.o!, time, night); m.o!.updateMatrixWorld(); if (this.body.update(m.o!)) changed = true; }
      if (m.mark.visit?.(m.o!, time, night, rider.x - m.x, rider.z - m.z, world, this.sound)) this.indoors = true;
    }
    this.version = world.version;
    return changed;
  }
  /** Whether one can stand on it. */
  private solid(m: Landmarks['all'][number]) { return m.o && m.placed && !(m.mark.visit && !m.mark.body); }
  private measure(m: Landmarks['all'][number]) { m.o!.updateMatrixWorld(true); return (m.reach = new THREE.Box3().setFromObject(m.o!)); }
  /** Goes on with the roof of a model by one step, or to the end. */
  private roof(m: Landmarks['all'][number], whole: boolean) {
    m.work ??= topsOf(m.o!);
    do { const r = m.work.next(); if (r.done) { m.tops = r.value; m.work = undefined; return; } } while (whole);
  }
  /** The top of the models at a point, or -Infinity. */
  top = (x: number, z: number): number => {
    let y = -Infinity;
    for (const m of this.all) {
      if (!this.solid(m)) continue;
      const b = m.reach ?? this.measure(m);
      if (x < b.min.x || z < b.min.z || x > b.max.x || z > b.max.z) continue;
      if (m.tops === undefined) this.roof(m, true);
      y = Math.max(y, m.tops?.get(x, z) ?? -Infinity);
    }
    return y;
  };
  /** All one can stand on or bump into within r of a point, or null while a model that belongs there is still missing. now: do not wait for it. */
  near = (x: number, z: number, r: number, now = false): Sheet[] | null => {
    const out: Sheet[] = [], box = new THREE.Box3(), one = new THREE.Matrix4(), away = () => box.min.x > x + r || box.max.x < x - r || box.min.z > z + r || box.max.z < z - r;
    for (const m of this.all) {
      // Models that follow the land are empty until it is there. The market is hidden until somebody comes near, and then it is built bit by bit.
      const there = !!m.o && m.placed && m.o.visible && !m.o.userData.busy && !box.setFromObject(m.o).isEmpty();
      if (!there && !now && (!m.placed || m.mark.fit || m.mark.visit) && Math.hypot(m.x - x, m.z - z) < Math.min(200, plan.marks - 20)) return null;
      if (!there || away()) continue;
      m.o!.traverseVisible((o) => {
        // Not light, foam and lettering, which are painted over things.
        if (!(o instanceof THREE.Mesh) || o.geometry.attributes.position?.itemSize !== 3) return;
        const paint = [o.material].flat()[0];
        if (!paint.depthWrite && !paint.isMeshStandardMaterial) return;
        const g = o.geometry as THREE.BufferGeometry, pos = g.attributes.position.array, idx = g.index?.array ?? null;
        if (!g.boundingBox) g.computeBoundingBox();
        for (let i = 0; i < (o instanceof THREE.InstancedMesh ? o.count : 1); i++) {
          const at = o instanceof THREE.InstancedMesh ? (o.getMatrixAt(i, one), new THREE.Matrix4().multiplyMatrices(o.matrixWorld, one)) : o.matrixWorld;
          box.copy(g.boundingBox!).applyMatrix4(at);
          if (!away()) out.push({ pos, idx, at: at.clone() });
        }
      });
    }
    return out;
  };
  /** The name of the model one stands on, or of the stadium one is in. */
  called(x: number, z: number, on: boolean): string {
    for (const m of this.all) {
      const a = (m.mark.look ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), u = (x - m.x) * c + (z - m.z) * s, v = (z - m.z) * c - (x - m.x) * s;
      if (Math.hypot(u, v) > 300) continue;
      if ((on && ((m.tops?.get(x, z) ?? -Infinity) > -Infinity || m.mark.body?.some((r) => inRing(r.flat(), u, v)))) || (m.mark.stadium && inRing(m.mark.stadium.outline.flat(), u, v))) return m.mark.name;
    }
    return '';
  }
  close() { this.group.removeFromParent(); this.bury(this.group); }
  private bury(all: THREE.Object3D) {
    all.removeFromParent();
    const maps = new Set<THREE.Texture>();
    all.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose();
      if (o.userData.shared) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.map) maps.add(m.map);
        m.dispose();
      }
    });
    for (const map of maps) map.dispose();
  }
}
