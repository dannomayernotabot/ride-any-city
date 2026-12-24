import type { World } from '../world';
import * as THREE from 'three';
import { Body } from '../scene/film/marks';
import { FOLDERS } from '../places';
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
  /** Keep the kerb by a busy entrance free of parked cars. */
  frontage?: { width: number; noParking: number };
  /** Compass bearing the front looks to. */
  look?: number;
  /** Outlines (x, z in metres around the middle, before it is turned) that nobody can ride through. */
  body?: [number, number][][];
  build(): THREE.Object3D;
  /** Offset from the landmark in world metres, for details that appear on approach. */
  visit?(o: THREE.Object3D, time: number, night: number, x: number, z: number, world: World): boolean;
  /** For structures spanning several tiles, refit when the land changes. */
  fit?(o: THREE.Object3D, land: (x: number, z: number) => number | null): void;
  /** Called every frame with the seconds since the start. */
  move?(o: THREE.Object3D, time: number, night: number): void;
}

/** Each file is fetched only by those who ride near one of its places. */
export const FILES: { at: [number, number][]; load(): Promise<Record<string, unknown>> }[] = [
  { at: [[40.48, -106.83]], load: () => import('./steamboat').then(m => m.steamboat()) },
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
  { at: [[47.61, -122.34]], load: () => import('./downtown') },
  { at: [[47.61, -122.34]], load: () => import('./pioneer') },
  { at: [[47.61, -122.34]], load: () => import('./fremont') },
  { at: [[47.61, -122.34]], load: () => import('./capitol') },
  { at: [[47.61, -122.34]], load: () => import('./campus') },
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
  readonly group = new THREE.Group();
  private version = -1;
  private all: { mark: Landmark; x: number; z: number; o: THREE.Object3D | null; placed: boolean; reach?: THREE.Box3; tops?: Tops | null }[]; private body = new Body(1);
  /** Builds the nearest ones at once, so that their materials are ready for the first picture. The rest follow one by one. */
  constructor(list: Placed[], private finish?: (o: THREE.Object3D) => void) {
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
  /** Puts each model on the ground as soon as the ground there is known, and builds at most one that is still missing. */
  update(time: number, night: number, world: World, rider: { x: number; z: number }) {
    const land = (x: number, z: number) => world.tile(x, z) ? world.bed(x, z) : null;
    let built = false;
    for (const m of this.all) {
      const first = !m.placed;
      if (first) {
        const y = land(m.x, m.z);
        if (y === null || (!m.o && built)) continue;
        if (!m.o) { m.o = this.make(m); built = true; }
        m.o.position.y = y; m.o.visible = m.placed = true;
      }
      if (first || (m.mark.fit && this.version !== world.version)) {
        m.mark.fit?.(m.o!, land);
        if (!first) { m.reach = undefined; m.tops = undefined; }
        this.finish?.(m.o!);
      }
      if (m.mark.move) { m.mark.move(m.o!, time, night); m.o!.updateMatrixWorld(); this.body.update(m.o!); }
      m.mark.visit?.(m.o!, time, night, rider.x - m.x, rider.z - m.z, world);
    }
    this.version = world.version;
  }
  close() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        if (o.userData.ownMap) o.material.map.dispose();
        if (!o.userData.shared) (o.material as THREE.Material).dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }
  /** The top of the models at a point, or -Infinity. The first question near a model takes a few milliseconds. */
  top = (x: number, z: number): number => {
    let y = -Infinity;
    for (const m of this.all) {
      if (!m.o || !m.placed || (m.mark.visit && !m.mark.body)) continue;
      if (!m.reach) { m.o.updateMatrixWorld(true); m.reach = new THREE.Box3().setFromObject(m.o); }
      const b = m.reach;
      if (x < b.min.x || z < b.min.z || x > b.max.x || z > b.max.z) continue;
      if (m.tops === undefined) m.tops = topsOf(m.o);
      y = Math.max(y, m.tops?.get(x, z) ?? -Infinity);
    }
    return y;
  };
}
