import type { Landmark } from '..';
import type { Floor } from '../../shared/floor';
import { KERBSTONE, SLABS } from '../../worker/geom';
import { FLOOR, PLANS, TOP, type Plan, type Spot } from './plan';

type Front = NonNullable<Landmark['frontage']>;
const warm = (x: number, z: number, dx = 0, dz = 0) => [x, 2.6, z, dx || dz ? 22 : 26, dx || dz ? 14 : 13, dx, dz, 1, .92, .76];
/** Its label floats over the roof. */
const label = (up: number) => ({ text: 'Dick’s Drive-In', up });
const red = (x: number, h: number, z: number) => [x, h, z, 30, 12, 0, 0, 1, .25, .1];

/** The raised pavement below each roof, with a kerb around it. */
export function ground({ glass: g, roof, boxes }: Plan): Floor {
  const l = Math.min(roof.x0, g.x0 - .2), r = Math.max(roof.x1, g.x1 + .2), a = boxes ? -14.2 : roof.z0, b = g.z0 + .3, stone = .15, rgb = 0xc4c1b8, up = FLOOR;
  const box = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1], along = { x: l, z: a, dx: 1, dz: 0 }, across = { x: l, z: a, dx: 0, dz: 1 };
  return { x: 0, z: 0, own: [box(l, a, r, b)],
    slabs: [
      { p: box(l, a, r, a + stone), rgb, kind: KERBSTONE, f: along, up }, { p: box(l, a + stone, l + stone, b), rgb, kind: KERBSTONE, f: across, up }, { p: box(r - stone, a + stone, r, b), rgb, kind: KERBSTONE, f: across, up },
      { p: box(l + stone, a + stone, r - stone, b), rgb: 0xa9a69f, kind: SLABS, f: along, up, clear: true },
    ],
    kerbs: [{ p: [r, b, r, a, l, a, l, b], up: [up, up, up, up], rgb }] };
}

function stand({ glass: g, roof, name, boxes, pole }: Plan, free: Front['free'], level?: Front['level']): Front {
  const z = (g.z0 + g.z1) / 2, lights = [warm(g.x0, z, -1), warm(g.x1, z, 1)];
  const n = boxes ? 2 : 3;
  for (let i = 0; i < n; i++) lights.push(warm(g.x0 + (g.x1 - g.x0) * (i + .5) / n, (roof.z0 + g.z0) / 2));
  if (name) lights.push(red(name.x, TOP + .85, name.z));
  if (pole) lights.push(red(pole.x, pole.high - 1, pole.z));
  if (boxes) lights.push(red(0, 6.4, -12.55));
  return { width: 34, noParking: 0, name: label(name ? 10 : 6), lights, free, level };
}

export const FRONT: Record<Spot | 'queenanne', Front> = {
  broadway: stand(PLANS.broadway, [[14.1,-11,2],[2.1,-16.2,2.6],[-5.2,-15.6,2.7],[0,-10,6.4],[-4.3,-1.75,2.9],[4.4,-1.75,2.9]]),
  wallingford: stand(PLANS.wallingford, [[.6,-20.7,5],[-9,-23,4.8],[10,-23,4.8],[-2,-9,6.2],[5,-9,4],[-2,-15,5.9],[-6.7,-2.85,2.9],[8.2,-2.85,2.9]], [1,.2,12.2,9.6]),
  lakecity: stand(PLANS.lakecity, [[0,-33,4],[1,-12,7.5],[-5.4,-4.5,2.9],[7.7,-4.5,2.9]]),
  holman: stand(PLANS.holman, [[-1.6,-8,7],[-8.2,-1.8,2.9],[5,-1.8,2.9]], [-1.5,1.8,8.8,9]),
  queenanne: { width: 34, noParking: 0, name: label(8), level: [.8,-.5,15,10], free: [[-2.5,-6.45,4.4],[-8,-3.3,5.6],[12.8,-9,2.6],[-15.4,-10.6,1],[-16.6,-28.4,2.1],[-.6,11.5,6.85],[-15.8,5.3,1],[17,12.9,1]],
    lights: [warm(-1,-5), warm(-1,-8), warm(-8,-3.3,0,-1), warm(-8,9.4,0,1), red(-8,3.65,-3.5), red(-8,3.65,9.6), red(-2.5,3.5,-6.45)] },
};
