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
  /** A verified alternate spelling on the map, only within this footprint. */
  alias?: string;
  /** One sees it from all over town, so a phone has it from the start too. */
  high?: boolean;
  /** The centre is only a loading pin. Moving groups find their own ground, even when the centre tile is missing. */
  roaming?: boolean;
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
  /** Only for the files in places/: from how many metres on it is fetched and built, if not from 1500. Say more for what is seen from far away, about forty times its height. */
  near?: number;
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
interface File { at: [number, number][]; local?: boolean; load(summer?: boolean): Promise<Record<string, unknown>> }
export const FILES: File[] = [
  { at: [[40.48, -106.83]], load: summer => import('./lifts').then(m => m.lifts(summer)) },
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
/** What the map has to know about a model whose file is not here yet. */
export type Plan = Omit<Landmark, 'floor' | 'build' | 'visit' | 'fit' | 'move' | 'late' | 'arrive'>;
/** A file of which only the plans are here. The rest is fetched when somebody comes near one of its models. */
export interface Source { load(): Promise<Record<string, unknown>>; marks: Plan[] }
export interface Placed { mark: Landmark; x: number; z: number; /** Set if the mark is only a plan until its file is here. */ from?: Source }

/** All models of a file, always in the same order. */
export const modelsOf = (file: Record<string, unknown>) => Object.values(file).filter((v): v is Landmark[] => Array.isArray(v) && !!v[0]?.build).flat();
/** The plan of a model as tools/places.mjs writes it down, to ten centimetres. */
export function planOf({ floor: _f, build: _b, visit: _v, fit: _i, move: _m, late: _l, arrive: _a, ...plan }: Landmark): Plan {
  return JSON.parse(JSON.stringify(plan, (k, v) => typeof v === 'number' && k !== 'lat' && k !== 'lon' ? Math.round(v * 10) / 10 : v));
}

// Start a little before the three by three squares of nearby streets reach the model.
const close = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < 3800;
const placedIn = (files: Record<string, unknown>[], o: Origin): Placed[] => {
  const all: { mark: Landmark; from?: Source }[] = files.flatMap((f) => [
    ...modelsOf(f).map((mark) => ({ mark })),
    ...((f.PLACES as Source[] | undefined) ?? []).flatMap((from) => from.marks.map((mark) => ({ mark: mark as Landmark, from }))),
  ]);
  return all.map((m) => { const [x, z] = toLocal(o, m.mark.lat, m.mark.lon); return { ...m, x, z }; });
};
interface Retry { retry?: number; pause?: number }
function failed(f: Retry, e: unknown) {
  console.warn('landmarks', e);
  f.pause = Math.min(30000, (f.pause ?? 750) * 2);
  f.retry = performance.now() + f.pause;
}
export interface Waiting extends Retry { at?: [number, number][]; load: File['load']; pending?: ReturnType<File['load']> }
/** The deadline is for starting the ride. Keep listening to the files that miss it. */
export async function landmarksNear(lat: number, lon: number, ms: number, waiting?: Waiting[], summer = false): Promise<Placed[]> {
  const o = originAt(lat, lon), far = (a: number, b: number) => Math.hypot(...toLocal(o, a, b));
  const files = await Promise.all(FILES.filter((f) => f.at.some(([a, b]) => far(a, b) < REACH + 15000)).map(async (f) => {
    const at = f.local ? f.at.map(([a, b]) => toLocal(o, a, b)) : undefined;
    const next: Waiting = { at, load: () => f.load(summer) };
    if (!at || at.some(([x, z]) => close(x, z))) {
      try {
        const file = await within(next.pending = next.load(), ms);
        if (file) return file;
      } catch (e) { next.pending = undefined; failed(next, e); }
    }
    waiting?.push(next);
    return {};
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
    const { lights, free, unlit, wall, level, ...rest } = mark.frontage;
    return [{ ...rest, x, z,
      lights: lights?.map(([u, h, v, power, reach, i, j, ...rgb]) => { const [p, q] = at(u, v); return [p, h, q, power, reach, c * i - s * j, s * i + c * j, ...rgb]; }),
      unlit: unlit?.map(([u, v]) => at(u, v)),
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

/** From how many metres on a place is wanted, and how much farther away it is let go again. On a phone the limit above comes first. */
const NEAR = 1500, MORE = 1000;
/** What fails in one place stays there. It stands still or is left out, and the ride goes on. Also remembers what it gives to the world. */
function careful(mark: Landmark, given: Set<unknown>): Landmark {
  let well = true;
  const failed = (e: unknown) => { well = false; console.warn('landmarks', mark.name, e); };
  return {
    ...mark,
    build() { if (well) try { return mark.build(); } catch (e) { failed(e); } return new THREE.Group(); },
    fit: mark.fit && ((o, land) => { if (well) try { mark.fit!(o, land); } catch (e) { failed(e); } }),
    move: mark.move && ((o, time, night) => { if (well) try { mark.move!(o, time, night); } catch (e) { failed(e); } }),
    visit: mark.visit && ((o, time, night, x, z, world, sound) => {
      const { walkways, bystanders } = world, w = walkways.length, b = bystanders.length;
      let inside = false;
      if (well) try { inside = mark.visit!(o, time, night, x, z, world, sound); } catch (e) { failed(e); }
      for (let i = w; i < walkways.length; i++) given.add(walkways[i]);
      for (let i = b; i < bystanders.length; i++) given.add(bystanders[i]);
      return inside;
    }),
  };
}

// Up to two inserted, omitted or mistyped letters. Preserve numbers (Pier 55 and Pier 56).
function closeName(a: string, b: string, left = 2): boolean {
  if (Math.abs(a.length - b.length) > left) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  if (!left) return false;
  const x = /\p{L}/u.test(a[i] ?? ''), y = /\p{L}/u.test(b[i] ?? '');
  return (x && y && closeName(a.slice(i+1), b.slice(i+1), left-1))
    || (x && closeName(a.slice(i+1), b.slice(i), left-1))
    || (y && closeName(a.slice(i), b.slice(i+1), left-1));
}

export class Landmarks {
  indoors = false;
  readonly group = new THREE.Group();
  private version = -1;
  private all: { mark: Landmark; x: number; z: number; o: THREE.Object3D | null; placed: boolean; reach?: THREE.Box3; tops?: Tops | null; work?: ReturnType<typeof topsOf>;
    /** For late ones: on its way, at rest far away, and for how many pictures it still waits for its shaders. */ added?: boolean; asked?: boolean; retry?: number; pause?: number; came?: boolean; rests?: boolean; wait?: number;
    /** For places: the file it is in, what it has given to the world, and its own moving parts. */ from?: Source; given?: Set<unknown>; body?: Body }[]; private body = new Body(1);
  /** The files that were asked for, and when the next place may be built. */
  private asked = new Map<Source, Retry>(); private next = 0;
  /** Builds the nearest ones at once, so that their materials are ready for the first picture. The rest follow one by one. */
  constructor(list: Placed[], private sound?: Sound, private finish?: (o: THREE.Object3D) => void, private waiting: Waiting[] = []) {
    this.all = list.map((m) => ({ ...m, o: null, placed: false })).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const until = performance.now() + 60;
    for (const m of this.all) { if (performance.now() > until) break; if (m.from || m.mark.late || Math.hypot(m.x, m.z) > within_(m.mark)) continue; m.o = this.make(m); }
  }
  /** Fetches the file of a place once the rider is near and has landed, lets the place go far away, and says whether it is there or may be built now. */
  private wanted(m: Landmarks['all'][number], rider: { x: number; z: number }, world: World): boolean {
    const d = Math.hypot(m.x - rider.x, m.z - rider.z), near = m.mark.near ?? NEAR;
    if (m.o) { if (d < near + MORE) return true; this.leave(m, world); return false; }
    if (d > near || world.rising || !world.tile(m.x, m.z)) return false;
    if (m.given) return performance.now() > this.next; // the file is here
    this.fetch(m.from!);
    return false;
  }
  /** Takes a model away, together with what it has given to the world. */
  private leave(m: Landmarks['all'][number], world: World) {
    if (m.given?.size) for (const all of [world.walkways, world.bystanders] as unknown[][]) for (let i = all.length; i--;) if (m.given.has(all[i])) all.splice(i, 1);
    m.given?.clear(); this.bury(m.o!);
    Object.assign(m, { o: null, placed: false, reach: undefined, tops: undefined, work: undefined, body: undefined });
  }
  private fetch(from: Source) {
    const job = this.asked.get(from) ?? {};
    if ((job.retry ?? 0) > performance.now()) return;
    job.retry = Infinity;
    this.asked.set(from, job);
    void from.load().then((file) => {
      const models = modelsOf(file);
      for (const m of this.all) { const i = from.marks.indexOf(m.mark); if (models[i]) m.mark = careful(models[i], m.given = new Set()); }
    }).catch((e) => failed(job, e));
  }
  private make({ mark, x, z, from }: Placed): THREE.Object3D {
    const o = mark.build();
    o.position.set(x, 0, z);
    o.rotation.y = -((mark.look ?? 0) * Math.PI) / 180;
    o.visible = false;
    if (phone && !mark.fit) slim(o);
    // A phone empties large canvases once the card has their pictures, and the places paint each only once.
    if (phone && from) o.traverse((q) => { q.userData.painted = true; });
    this.group.add(o);
    return o;
  }
  /** Whether a late model is here and awake. Asks for it when the rider comes near. */
  private here(m: Landmarks['all'][number], rider: { x: number; z: number }): boolean {
    const late = m.mark.late!, away = Math.hypot(m.x - rider.x, m.z - rider.z);
    if (!m.came) {
      if (!m.asked && away < late.near && performance.now() >= (m.retry ?? 0)) {
        m.asked = true;
        late.load().then((k) => { m.mark = { ...k, late }; m.came = true; }).catch((e) => { m.asked = false; failed(m, e); });
      }
      return false;
    }
    m.rests = away > late.near * 1.3;
    if (m.rests && m.o) m.o.visible = false;
    return !m.rests;
  }
  find(name: string): Placed | undefined { return this.all.find((m) => m.mark.name === name); }
  /** Prefer the model's spelling only for a label inside its own walls. */
  spelling({ name, x, z }: { name: string; x: number; z: number }, check = false) {
    for (const m of this.all) {
      if (!check && m.mark.alias !== name) continue;
      const { body, name: own, look = 0 } = m.mark;
      if (!body || own === name || Math.abs(own.length - name.length) > 2) continue;
      const dx = x - m.x, dz = z - m.z;
      if (Math.abs(dx) > 300 || Math.abs(dz) > 300 || !closeName(own, name)) continue;
      const a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      if (body.some(r => r.length > 2 && inRing(r.flat(), dx*c + dz*s, dz*c - dx*s))) return own;
    }
    return name;
  }
  /** A street label can see through its own building, but not the one in front.
   * Use the flight grid when ready, without making the rider wait for it. */
  hides(eye: THREE.Vector3, tag: { x: number; y: number; z: number; name: string }) {
    const dir = new THREE.Vector3(tag.x, tag.y, tag.z).sub(eye), end = dir.length() - 1;
    const ray = new THREE.Ray(eye, dir.normalize()), p = new THREE.Vector3();
    for (const m of this.all) {
      const box = m.reach, body = m.mark.body;
      if (!m.o?.visible || !body?.length || !box || m.mark.name === tag.name || !ray.intersectBox(box, p)) continue;
      const start = box.containsPoint(eye) ? 0 : eye.distanceTo(p);
      if (start >= end) continue;
      const a = (m.mark.look ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), rings = body.map(r => r.flat());
      const inside = (x: number, z: number) => rings.some(r => inRing(r, (x - m.x) * c + (z - m.z) * s, (z - m.z) * c - (x - m.x) * s));
      if (inside(tag.x, tag.z)) continue;
      for (let d = start + .5; d < end; d++) {
        if (!box.containsPoint(ray.at(d, p))) break;
        if (inside(p.x, p.z) && (!m.tops || m.tops.get(p.x, p.z) > p.y)) return true;
      }
    }
    return false;
  }
  /** Puts each model on the ground as soon as the ground there is known, and builds at most one that is still missing. */
  update(time: number, night: number, world: World, rider: { x: number; z: number }) {
    const land = (x: number, z: number) => world.tile(x, z) ? world.bed(x, z) : null;
    for (const f of this.waiting) if (performance.now() >= (f.retry ?? 0) && (!f.at || f.at.some(([x, z]) => close(x - rider.x, z - rider.z)))) {
      f.retry = Infinity;
      const job = f.pending ?? f.load();
      f.pending = undefined;
      job.then((file) => {
        if (!this.group.parent) return;
        const more = placedIn([file], world.origin).filter((m) => f.at || Math.hypot(m.x, m.z) < REACH);
        const away = (m: Placed) => Math.hypot(m.x - rider.x, m.z - rider.z);
        more.sort((a, b) => away(a) - away(b));
        for (const m of more) {
          m.mark.arrive?.(world, m.x, m.z);
          this.all.push({ ...m, added: true, o: null, placed: false });
        }
        world.reserve(clearingsOf(more), bodiesOf(more), frontagesOf(more), floorsOf(more), railsOf(more), stadiumsOf(more));
        world.start(railsOf(this.all), stadiumsOf(this.all));
        this.waiting.splice(this.waiting.indexOf(f), 1);
      }, (e) => failed(f, e));
    }
    this.indoors = false;
    let built = false, busy = false, changed = false;
    for (const m of this.all) {
      const past = Math.hypot(m.x - rider.x, m.z - rider.z) - within_(m.mark);
      if (past > 0) { if (m.o && past > 400) this.leave(m, world); if (!m.placed) continue; }
      if (m.from && !this.wanted(m, rider, world)) continue;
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
        if (m.added && !m.mark.roaming && world.rebuilding(m.x, m.z)) continue;
        const y = m.mark.roaming ? 0 : land(m.x, m.z);
        if (y === null || (!m.o && built)) continue;
        // Places come while somebody is riding, so there is a rest after each.
        if (!m.o) { const t = performance.now(); m.o = this.make(m); built = true; if (m.from) { m.body = new Body(1); this.next = performance.now() + (performance.now() - t) * 8; } }
        m.o.position.y = y; m.o.visible = m.placed = true;
        // Its shaders are made while one cannot see it yet. Otherwise the ride would stop for them.
        if (m.mark.late) { m.wait = 20; changed = true; }
      }
      if ((m.wait === 1 || (first && !m.wait && (m.added || m.from))) && Math.hypot(m.x - rider.x, m.z - rider.z) < 180) world.blend = .45;
      if (m.mark.late) { if (m.wait) m.wait--; m.o!.visible = !m.wait; }
      if (first || slept || (m.mark.fit && this.version !== world.version)) {
        m.mark.fit?.(m.o!, land);
        if (!first) { m.reach = undefined; m.tops = undefined; m.work = undefined; }
        this.finish?.(m.o!);
      }
      if (m.mark.move) { m.mark.move(m.o!, time, night); m.o!.updateMatrixWorld(); if ((m.body ?? this.body).update(m.o!)) changed = true; }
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
      // Some only bring people and lamps. Whoever lands there would wait for a model that never comes.
      if (m.o?.userData.bare) continue;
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
        if (m.map && !o.userData.painted) maps.add(m.map);
        m.dispose();
      }
    });
    for (const map of maps) map.dispose();
  }
}
