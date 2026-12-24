import type * as THREE from 'three';
import { toLocal } from '../shared/geo';
import type { World } from '../world';

/** Something that only one town has. It is fetched while one already rides there, so no other town pays for it. */
export interface Extra { group: THREE.Group; update(dt: number, me: { x: number; y: number; z: number; yaw: number }): void; close(): void }
const TOWNS: { lat: number; lon: number; reach: number; load: ((w: World) => Promise<Extra>)[] }[] = [
  { lat: 47.61, lon: -122.34, reach: 15000, load: [
    async (w) => { const [{ Shipping }, { HARBOUR }] = await Promise.all([import('./harbour'), import('../landmarks/seattle-harbour')]); return new Shipping(w, HARBOUR); },
    async (w) => (await import('./shoring')).Shoring.load(w, 'seattle/walls.bin'),
  ] },
];
/** Hands over each one as soon as it is there. */
export function extrasFor(w: World, take: (e: Extra) => void) {
  for (const t of TOWNS) if (Math.hypot(...toLocal(w.origin, t.lat, t.lon)) < t.reach) for (const load of t.load) load(w).then(take).catch((e) => console.warn('extras', e));
}
