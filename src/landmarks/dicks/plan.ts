import { rect, type P2 } from '../kit';

// Where everything stands, in metres around the middle of each house, as in kit.ts: the front looks to -z, and for whoever stands in the
// street and looks at the front x grows to the left. Outlines are the city's roof edges of 2023. Heights come from free photographs and may
// be off by a tenth: a counter of 1 m, the underside of the roof at 2.9 m, an edge of 0.36 m.
export const FLOOR = 0.196;
export const COUNTER = 1, UNDER = 2.9, EDGE = 0.36, TOP = UNDER + EDGE;
export interface Area { x0: number; x1: number; z0: number; z1: number }
export interface Rear extends Area { /** Top of its walls. */ high: number; colour: number; /** Its own roof reaches this far over the walls. */ eave?: number }
export interface Plan {
  roof: Area; /** Outer faces of the glass. z1: where the panes at the sides end. */ glass: Area; rear: Rear[];
  /** Widths of the front panes from x0 to x1, and how many panes each side has. */ bays: number[]; sides: number;
  /** Middle of each walk-up window in the front. */ windows: number[]; /** Those with people in front of them. */ open: number[];
  edge: 'paint' | 'tiles'; wall: 'dots' | 'mosaic' | 'plain';
  /** Pillars that carry the front of the roof. */ pillars?: P2[];
  /** The name in red letters on the roof, read from the front: its middle and how long it is. */ name?: { x: number; z: number; long: number };
  /** The slanted boxes on the roof at Broadway. */ boxes?: boolean;
  /** The sign on a pole by the sidewalk. It lies along z, its street end at -z, and the arrow points to the house. */ pole?: { x: number; z: number; high: number; /** Rise of the lot from the house to the pole. */ rise: number; striped: boolean };
  /** Orange doors in the walls of the rear wing: where, and which way they face. */ doors?: { x: number; z: number; face: 'front' | 'left' | 'right' }[];
}

export const PLANS = {
  broadway: {
    roof: { x0: -4.1, x1: 4.4, z0: -13.1, z1: 5 }, glass: { x0: -3.1, x1: 3.2, z0: -6.9, z1: 3.4 }, bays: [2.1, 2.1, 2.1], sides: 3, windows: [-2.05, 0.05, 2.15], open: [-2.05, 2.15],
    rear: [{ x0: -3.1, x1: 3.9, z0: 3.4, z1: 5, high: UNDER, colour: 0xb7a387 }, { x0: -3.1, x1: 3.9, z0: 5, z1: 13.2, high: 5.7, colour: 0xb7a387, eave: 0.45 }],
    edge: 'paint', wall: 'dots', pillars: [[0, -12.55], [0, -10.3]], boxes: true,
  },
  wallingford: {
    roof: { x0: -5.9, x1: 10.9, z0: -9.4, z1: 0.3 }, glass: { x0: -5.5, x1: 7, z0: -6, z1: 0.3 }, bays: [2.3, 2.5, 4, 1.4, 2.3], sides: 3, windows: [-4.35, -1.95, 1.3, 5.85], open: [-4.35, -1.95, 1.3],
    rear: [{ x0: -11.2, x1: 13.2, z0: 0.3, z1: 9.8, high: 2.95, colour: 0xc9c58c, eave: 0.3 }], edge: 'tiles', wall: 'mosaic', name: { x: 4.5, z: -8.9, long: 4 },
    pole: { x: 0.6, z: -20.7, high: 8, rise: .41, striped: true }, doors: [{ x: -7, z: 0.3, face: 'front' }, { x: -9.4, z: 0.3, face: 'front' }, { x: -11.2, z: 3.4, face: 'left' }],
  },
  lakecity: {
    roof: { x0: -5.3, x1: 7.6, z0: -12.3, z1: 0 }, glass: { x0: -4.2, x1: 6.5, z0: -9, z1: 0 }, bays: [2.1, 2.1, 2.3, 2.1, 2.1], sides: 3, windows: [-3.15, -1.05, 1.15, 3.35, 5.45], open: [-1.05, 3.35],
    rear: [{ x0: -13.3, x1: 12, z0: 0, z1: 12.2, high: 3, colour: 0xb7a387, eave: 0.3 }], edge: 'paint', wall: 'plain', name: { x: 1.2, z: -11.7, long: 4.6 },
    pole: { x: 0, z: -33, high: 9, rise: .08, striped: false }, doors: [{ x: -8, z: 0, face: 'front' }],
  },
  holman: {
    roof: { x0: -8, x1: 4.8, z0: -7.1, z1: 0.6 }, glass: { x0: -7, x1: 3.8, z0: -4.2, z1: 0.6 }, bays: [2.1, 2.2, 2.2, 2.2, 2.1], sides: 2, windows: [-5.95, -3.8, -1.6, 0.6, 2.75], open: [-3.8, 0.6],
    rear: [{ x0: -7.3, x1: 10.1, z0: 0.6, z1: 10.8, high: 3, colour: 0xb7a387, eave: 0.3 }, { x0: -17.8, x1: -7.3, z0: 6.9, z1: 9.6, high: 2.7, colour: 0xb7a387, eave: 0.2 }],
    edge: 'tiles', wall: 'mosaic', name: { x: -1.6, z: -6.6, long: 4 }, doors: [{ x: 6.2, z: 0.6, face: 'front' }, { x: 8.4, z: 0.6, face: 'front' }],
  },
} satisfies Record<string, Plan>;
export type Spot = keyof typeof PLANS;
/** Where the legs of a sign stand. */
export const legFoot=(p:NonNullable<Plan['pole']>)=>p.z-.48*p.high/8;
/** The walls of the brick house in Queen Anne. */
export const QUEEN:P2[][]=[
  [[-14.2,-3.3],[1.5,-3.3],[1.5,-9.6],[15.8,-9.6],[15.8,9.4],[-14.2,9.4]],
  rect(4,.4,-.5,-9.4), rect(10.6,.74,-8.35,-3.67), rect(13,.66,8.55,-9.93),
];
