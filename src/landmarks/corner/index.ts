import * as THREE from 'three';
import { phone } from '../../machine';
import { slim } from '../../scene/lean';
import { turn } from '../../shared/ask';
import type { Me, Walkers } from '../../scene/walkers';
import type { Sound } from '../../audio';
import type { World } from '../../world';
import type { Landmark } from '..';

type Tick = (seconds: number, night: number, x: number, z: number) => void;
export interface Site {
  sound?: Sound;
  ground(x: number, z: number): number;
  solid(x: number, z: number, r: number): void;
  clear(x: number, z: number, r: number): boolean;
  /** Lets somebody add people to those of the city, in each frame. */
  folk(show: (dt: number, walkers: Walkers, me: Me) => void): void;
  /** Where this place is and how it is turned, and the way from there into the city and back. */
  at(): { x: number; y: number; z: number; turn: number };
  far(x: number, z: number): { x: number; y: number; z: number };
  near(x: number, z: number): { x: number; z: number };
  map?(lat: number, lon: number): [number, number];
}
export type Model = Generator<void, { object: THREE.Object3D; move: Tick }>;
type Builder = (site: Site) => Model;

// The market's survey point also fixes the theatre frontage. Measure distance from the
// middle of the gum, not from the clock. Each visitor has a fresh scene on changing city.
export function scene(name: string, lat: number, lon: number, look: number, load: () => Promise<Builder>, cx = 0, cz = 0, reach = 245): Landmark {
  const a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { name, lat, lon, look, build: () => new THREE.Group(),
    visit(o, t, night, east, south, world: World, sound) {
      const x = east * c + south * s, z = south * c - east * s, d = Math.hypot(x - cx, z - cz);
      const state = o.userData, p = o.position;
      const bodies: number[] = state.bodies ??= [];
      bodies.length = 0;
      if (d > reach || (!state.loading && !world.tile(p.x + c * cx - s * cz, p.z + s * cx + c * cz))) { o.visible = false; return false; }
      if (!state.loading) {
        state.loading = true;
        o.name = 'Corner ' + name;
        turn(load).then((build) => {
          if (!o.parent?.parent) return;
          const ground = (u: number, v: number) => {
            const i = p.x + c * u - s * v, j = p.z + s * u + c * v;
            return world.land(i, j) + world.rise(i, j) - p.y;
          };
          const solid = (u: number, v: number, r: number) => bodies.push(p.x + c * u - s * v, p.z + s * u + c * v, r);
          const clear = (u: number, v: number, r: number) => !world.push({ x: p.x + c * u - s * v, z: p.z + s * u + c * v }, r);
          const group: World['bystanders'][number] = { x: p.x + c * cx - s * cz, z: p.z + s * cx + c * cz, bodies };
          world.bystanders.push(group);
          state.work = build({ ground, solid, clear, sound,
            folk: (show) => { group.show = show; }, at: () => ({ x: p.x, y: p.y, z: p.z, turn: a }),
            far: (u, v) => ({ x: p.x + c * u - s * v, y: p.y, z: p.z + s * u + c * v }),
            near: (i, j) => ({ x: (i - p.x) * c + (j - p.z) * s, z: (j - p.z) * c - (i - p.x) * s }) });
        }).catch((e) => { console.warn(name, e); setTimeout(() => { state.loading = false; }, 15000); });
      }
      if (state.work) {
        const start = performance.now();
        do {
          const next = state.work.next();
          if (next.done) { if (phone) slim(next.value.object, false); o.add(next.value.object); state.tick = next.value.move; state.work = null; break; }
        } while (performance.now() - start < 2);
      }
      o.visible = !!state.tick;
      state.tick?.(t, night, x, z);
      return false;
    } };
}

export const CORNERS = [
  // Project the OSM shop point (47.610008, -122.342581) onto the Pike Place wall.
  { ...scene('The First Starbucks', 47.609983, -122.3426134, 42, () => import('./coffee').then((m) => m.coffee)), frontage: { width: 8.36, noParking: 9 } },
  scene('Piano Player at Pike Place', 47.6094375, -122.341677, 42, () => import('./pianist').then((m) => m.pianist)),
  scene('Gum Wall', 47.60863, -122.34065, 58, () => import('./gum').then((m) => m.gum), 27, -2),
];
