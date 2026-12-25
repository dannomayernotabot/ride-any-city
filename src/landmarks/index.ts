import type { Sound } from '../audio';
import type { World } from '../world';
import * as THREE from 'three';
import { Body } from '../scene/film/marks';
import { FOLDERS } from '../places';
import { type Floor, placed } from '../shared/floor';
import { originAt, toLocal } from '../shared/geo';
import { type Tops, topsOf } from '../tops';
import { within } from '../worker/pull';

/**
 * Something the map cannot describe well enough, modelled by hand.
 * See cities/README.md for how to make one with kit.ts.
 */
export interface Landmark {
  name: string; lat: number; lon: number;
  /** Buildings from the map whose middle is this close (metres) are left out, because the model stands there. */
  clear?: number;
  /** Small clearings in the model's own frame, for scattered buildings. */
  spots?: [number, number, number][];
  /** The outer wall and the half sizes of the level ground inside, separate from the gates. */
  stadium?: { outline: [number, number][]; floor: [number, number]; purple?: boolean };
  /** Keep the kerb by a busy entrance free of parked cars. */
  frontage?: { width: number; noParking: number };
  /** Compass bearing the front looks to. */
  look?: number;
  /** Outlines (x, z in metres around the middle, before it is turned) that nobody can ride through. */
  body?: [number, number][][];
  /** The ground it paves itself, around its middle and before it is turned. The map lays nothing there. */
  floor?(): Floor;
  /** Column centres along the monorail this model replaces, in local metres. */
  rail?: [number, number][];
  build(): THREE.Object3D;
  /** Offset from the landmark in world metres, for details that appear on approach. A walkable interior can supply its own floor, and says true while the rider is inside. */
  visit?(o: THREE.Object3D, time: number, night: number, x: number, z: number, world: World, sound?: Sound): boolean;
  /** For structures spanning several tiles, refit when the land changes. */
  fit?(o: THREE.Object3D, land: (x: number, z: number) => number | null): void;
  /** Called every frame with the seconds since the start. */
  move?(o: THREE.Object3D, time: number, night: number): void;
}

/** Each file is fetched only by those who ride near one of its places. */
export const FILES: { at: [number, number][]; load(): Promise<Record<string, unknown>> }[] = [
  { at: [[40.48, -106.83]], load: () => import('./lifts').then(m => m.lifts()) },
  { at: [[47.61, -122.34]], load: () => import('./seattle') },
  { at: [[40.75, -73.98]], load: () => import('./newyork') },
  { at: [[41.88, -87.63]], load: () => import('./chicago') },
  { at: [[38.89, -77.03]], load: () => import('./capital') },
  { at: [[34.09, -118.3], [34.05, -118.25], [34.01, -118.49]], load: () => import('./losangeles') },
  { at: [[41.4, 2.18], [40.42, -3.69], [38.7, -9.17]], load: () => import('./spain') },
  { at: [[47.61, -122.34]], load: () => import('./puget') },
  { at: [[47.61, -122.34]], load: () => import('./pikeplace') },
  { at: [[47.61, -122.34]], load: () => import('./center') },
  { at: [[47.61, -122.34]], load: () => import('./waterfront') },
  { at: [[47.61, -122.34]], load: () => import('./terrace') },
  { at: [[47.61, -122.34]], load: () => import('./downtown') },
  { at: [[47.61, -122.34]], load: () => import('./pioneer') },
  { at: [[47.61, -122.34]], load: () => import('./fremont') },
  { at: [[47.61, -122.34]], load: () => import('./capitol') },
  { at: [[47.61, -122.34]], load: () => import('./campus') },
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
export interface Placed { mark: Landmark; x: number; z: number }
/** Files that take longer than ms are left out, the others count. */
export async function landmarksNear(lat: number, lon: number, ms: number): Promise<Placed[]> {
  const o = originAt(lat, lon), far = (a: number, b: number) => Math.hypot(...toLocal(o, a, b));
  const files = await Promise.all(FILES.filter((f) => f.at.some(([a, b]) => far(a, b) < REACH + 15000)).map(async (f) => (await within(f.load().catch((e) => { console.warn('landmarks', e); return null; }), ms)) ?? {}));
  const all = files.flatMap((f) => Object.values(f).filter((v): v is Landmark[] => Array.isArray(v) && !!v[0]?.build).flat());
  return all.map((mark) => { const [x, z] = toLocal(o, mark.lat, mark.lon); return { mark, x, z }; }).filter((m) => Math.hypot(m.x, m.z) < REACH);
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
  private all: { mark: Landmark; x: number; z: number; o: THREE.Object3D | null; placed: boolean; reach?: THREE.Box3; tops?: Tops | null; work?: ReturnType<typeof topsOf> }[]; private body = new Body(1);
  /** Builds the nearest ones at once, so that their materials are ready for the first picture. The rest follow one by one. */
  constructor(list: Placed[], private sound?: Sound, private finish?: (o: THREE.Object3D) => void) {
    this.all = list.map((m) => ({ ...m, o: null, placed: false })).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const until = performance.now() + 60;
    for (const m of this.all) { if (performance.now() > until) break; m.o = this.make(m); }
  }
  private make({ mark, x, z }: Placed): THREE.Object3D {
    const o = mark.build();
    o.position.set(x, 0, z);
    o.rotation.y = -((mark.look ?? 0) * Math.PI) / 180;
    o.visible = false;
    this.group.add(o);
    return o;
  }
  find(name: string): Placed | undefined { return this.all.find((m) => m.mark.name === name); }
  /** Puts each model on the ground as soon as the ground there is known, and builds at most one that is still missing. */
  update(time: number, night: number, world: World, rider: { x: number; z: number }) {
    const land = (x: number, z: number) => world.tile(x, z) ? world.bed(x, z) : null;
    this.indoors = false;
    let built = false, busy = false, changed = false;
    for (const m of this.all) {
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
      }
      if (first || (m.mark.fit && this.version !== world.version)) {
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
  close() {
    this.group.removeFromParent();
    const maps = new Set<THREE.Texture>();
    this.group.traverse((o) => {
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
