import * as THREE from 'three';
import { within } from '../worker/pull';
import { originAt, toLocal } from '../shared/geo';

/**
 * Something the map cannot describe well enough, modelled by hand.
 * To add one for your own city, write a file like newyork.ts and list it below. The tools for it are in kit.ts.
 */
export interface Landmark {
  name: string; lat: number; lon: number;
  /** Buildings from the map whose middle is this close (metres) are left out, because the model stands there. */
  clear?: number;
  /** Compass bearing the front looks to. */
  look?: number;
  /** Outlines (x, z in metres around the middle, before it is turned) that nobody can ride through. */
  body?: [number, number][][];
  /** Centre line of a monorail this model replaces, in local metres. */
  rail?: [number, number][];
  build(): THREE.Object3D;
  /** Called every frame with the seconds since the start. */
  move?(o: THREE.Object3D, time: number, night: number): void;
}

/** Each file is fetched only by those who ride near one of its places. */
export const FILES: { at: [number, number][]; load(): Promise<Record<string, unknown>> }[] = [
  { at: [[47.61, -122.34]], load: () => import('./seattle') },
  { at: [[42.33, -83.06]], load: () => import('./detroit') },
  { at: [[40.75, -73.98]], load: () => import('./newyork') },
  { at: [[41.88, -87.63]], load: () => import('./chicago') },
  { at: [[38.89, -77.03]], load: () => import('./capital') },
  { at: [[34.09, -118.3], [34.05, -118.25], [34.01, -118.49]], load: () => import('./losangeles') },
  { at: [[41.4, 2.18], [40.42, -3.69], [38.7, -9.17]], load: () => import('./spain') },
  { at: [[47.61, -122.34]], load: () => import('./puget') },
  { at: [[47.61, -122.34]], load: () => import('./pikeplace') },
  { at: [[47.61, -122.34]], load: () => import('./center') },
  { at: [[48.86, 2.3], [51.5, -0.1], [35.66, 139.75], [37.82, -122.48]], load: () => import('./famous') },
  { at: [[51.5, -0.1], [-22.95, -43.21], [40.71, -74.0], [41.89, 12.49], [37.795, -122.4], [48.87, 2.34], [52.37, 4.93], [35.71, 139.81], [38.89, -77.04], [-33.86, 151.22]], load: () => import('./more') },
];

const REACH = 12000;
export interface Placed { mark: Landmark; x: number; z: number }
export async function landmarksNear(lat: number, lon: number, ms?: number): Promise<Placed[]> {
  const o = originAt(lat, lon), far = (a: number, b: number) => Math.hypot(...toLocal(o, a, b));
  const files = await Promise.all(FILES.filter((f) => f.at.some(([a, b]) => far(a, b) < REACH + 15000)).map(async (f) => {
    const p = f.load().catch((e) => { console.warn('landmarks', e); return {}; });
    return ms === undefined ? p : await within(p, ms) ?? {};
  }));
  const all = files.flatMap((f) => Object.values(f).filter((v): v is Landmark[] => Array.isArray(v) && !!v[0]?.build).flat());
  return all.map((mark) => { const [x, z] = toLocal(o, mark.lat, mark.lon); return { mark, x, z }; }).filter((m) => Math.hypot(m.x, m.z) < REACH);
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
  readonly group = new THREE.Group();
  private all: (Placed & { o?: THREE.Object3D })[];
  constructor(list: Placed[]) {
    this.all = list.map((p) => ({ ...p })).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  }
  /** Build at most one model per frame. Once placed it stays in the skyline. */
  update(time: number, night: number, land: (x: number, z: number) => number | null) {
    let built = false;
    for (const m of this.all) {
      if (!m.o) {
        if (built) continue;
        const y = land(m.x, m.z);
        if (y === null) continue;
        m.o = m.mark.build();
        m.o.position.set(m.x, y, m.z);
        m.o.rotation.y = -((m.mark.look ?? 0) * Math.PI) / 180;
        this.group.add(m.o);
        built = true;
      }
      m.mark.move?.(m.o, time, night);
    }
  }
  close() {
    this.group.removeFromParent();
    const maps = new Set<THREE.Texture>();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.map) maps.add(m.map);
        m.dispose();
      }
    });
    for (const map of maps) map.dispose();
  }
}
