import * as THREE from 'three';
import type { Landmark } from '..';
import { settled } from '../../shared/ask';
import { made, prism, rect, type P2 } from '../kit';
import { PEOPLE } from './crowd';
import { FRONT, ground } from './front';
import { FLOOR, legFoot, PLANS, QUEEN, TOP, type Plan, type Spot } from './plan';

// The start of the game does not wait for these houses. A plain block of the same size stands in for each until somebody comes near.
type Block = [ring: P2[], low: number, high: number, colour: number];
interface Come { o: THREE.Object3D; lay?(ground: (x: number, z: number) => number): void }
function place(spot: Spot | 'queenanne', name: string, lat: number, lon: number, look: number, body: P2[][], blocks: Block[], load: () => Promise<() => Come>, more: Partial<Landmark> = {}): Landmark {
  const a = look * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { name: 'Dick’s Drive-In, ' + name, lat, lon, look, clear: 8, frontage: FRONT[spot], body, ...more,
    build() { const o = new THREE.Group(); o.add(made(blocks.map(([ring, low, high, colour]) => prism(ring, low, high, colour)), 'stone')); return o; },
    visit(o, _time, _night, x, z, world) {
      const state = o.userData as { asked?: boolean; came?: Come; version?: number; fresh?: boolean; turns?: THREE.Object3D };
      const far = x * x + z * z;
      if (!state.asked && far < 700 * 700) {
        state.asked = true;
        settled.then(load).then((make) => {
          if (!o.parent) return;
          for (const m of [...o.children]) { o.remove(m); (m as THREE.Mesh).geometry.dispose(); }
          state.came = make(); state.turns = state.came.o.getObjectByName('turns'); state.fresh = true; o.add(state.came.o);
        }).catch((e) => { console.warn('Dick’s Drive-In', e); setTimeout(() => { state.asked = false; }, 15000); });
      }
      if (state.came?.lay && state.version !== world.version && far <= 300 * 300) {
        state.came.lay((u, v) => { const i = o.position.x + c * u - s * v, j = o.position.z + s * u + c * v; return world.land(i, j) + world.rise(i, j) - o.position.y; });
        state.version = world.version;
      }
      return false;
    } };
}

function stand(spot: Spot, name: string, lat: number, lon: number, look: number): Landmark {
  const p: Plan = PLANS[spot], g = p.glass, r = p.roof;
  const body = [rect(g.x1 - g.x0 + .16, g.z1 - g.z0 + .32, (g.x0 + g.x1) / 2, (g.z0 + g.z1 - .32) / 2)];
  for (const { x0, x1, z0, z1 } of p.rear) body.push(rect(x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2));
  for (const [x, z] of p.pillars ?? []) body.push(rect(.28, .28, x, z));
  if (p.pole) body.push(rect(.34, .34, p.pole.x, p.pole.z), rect(.34, p.pole.striped ? .27 : .48, p.pole.x, legFoot(p.pole)));
  const blocks: Block[] = [[body[0], -1, TOP, 0xe8ddc8], [rect(r.x1 - r.x0, r.z1 - r.z0, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), TOP - .36 + FLOOR, TOP + FLOOR, 0xe07f22],
    ...p.rear.map((q, i): Block => [body[i + 1], -1, q.high + FLOOR, q.colour])];
  return place(spot, name, lat, lon, look, body, blocks, () => import('./house').then((m) => () => { const o = m.house(p); return { o, lay: (land) => m.lay(o, land) }; }), { floor: () => ground(p),
    move: p.pole?.striped ? (o, t) => { const turns = o.userData.turns as THREE.Object3D | undefined; if (turns) turns.rotation.y = t * Math.PI * 2 / 9; } : undefined });
}

export const DICKS: Landmark[] = [
  stand('broadway', 'Broadway', 47.619322, -122.321193, 90),
  stand('wallingford', 'Wallingford', 47.661063, -122.327798, 0),
  stand('lakecity', 'Lake City', 47.718219, -122.296935, 90),
  place('queenanne', 'Queen Anne', 47.623467, -122.356393, 0, QUEEN, [[QUEEN[0], -1, 5, 0x7a4a3c]], () => import('./brick').then((m) => () => ({ o: m.queenAnne() }))),
  stand('holman', 'Holman Road', 47.696410, -122.371662, 0),
  ...PEOPLE,
];
