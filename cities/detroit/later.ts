import * as THREE from 'three';
import type { Landmark } from '../../src/landmarks';
import { ngon, rect } from '../../src/landmarks/kit';
import station from './places/station';

// The streets need clearings and solid outlines before the models arrive.
export const from = (load: () => Promise<{ default: Landmark[] }>, near: number, ...places: Omit<Landmark, 'build' | 'late'>[]): Landmark[] => places.map((place) => ({
  ...place, build: () => new THREE.Group(),
  late: { near, load: () => load().then((m) => m.default.find((k) => k.name === place.name)!) },
}));

// From the narrow end at Grand River towards State, in metres from the middle of the lawn.
const trees = [[-8,-31],[-10,-18],[2,-16],[-10,-6],[8,-5],[-10,6],[14,7],[-10,18],[19,18],[-5,28],[9,29],[24,31],[1,40]];
const posts = [[-11,-28],[-4,-28],[-9,-13],[3,-13],[-9,-1],[10,-1],[-9,11],[16,11],[-9,23],[22,23]];
const benches = [[-10,-33],[-10,-25],[-8,-8],[-8,1],[-8,10],[13,3],[13,12],[13,21]];
const tables = [[-1,-15],[5,-10],[9,0],[-5,17],[2,18],[6,19],[5,26],[18,25],[-7,-25],[-4,-23]];

export default [
  // Roosevelt Park. Reduced motion skips the flight, so load the station with the city.
  // station
  ...station,
  ...from(() => import('./places/bagley'), 250, {
    name: "Evie's Tamales", lat: 42.3231156, lon: -83.0857238, look: 156.5,
  }),
  ...from(() => import('./places/ambassador'), 1860, {
    name: 'Ambassador Bridge', lat: 42.312173, lon: -83.074197, look: 334.4, high: true,
    spots: [[0, -282, 14], [0, 282, 14]],
  }),
  ...from(() => import('./places/monroe'), 540, {
    name: 'Greektown', lat: 42.335107, lon: -83.0421024, look: 330,
    frontage: { width: 0, noParking: 38, free: [[-26, 0, 11], [-7, 0, 11], [12, 0, 11], [31, 0, 11]],
      lights: [-28, -13, 2, 17, 32, 47].flatMap(x => [-1, 1].map(s =>
        [x, 3.1, s * 5.8, 15, 8, 0, -s, 1, .63, .32])) },
  }),
  ...from(() => import('./places/capitol'), 510, {
    name: 'Capitol Park', lat: 42.3330488, lon: -83.0495428,
    frontage: { width: 0, noParking: 0, level: [5, 4, 20, 41],
      lights: posts.map(([x,z]) => [x,4.3,z,34,12,0,0,1,.75,.44]) },
    body: [...trees.map(([x,z]) => rect(1.6, 1.6, x, z)), ...posts.map(([x,z]) => rect(.3, .3, x, z)),
      ...benches.map(([x,z]) => rect(.64, 2, x, z)), ...tables.map(([x,z]) => rect(1.75, 1.45, x, z))],
    floor() {
      // A brick border surrounds the turf. Both meet the concrete walk flush.
      const park = [-13,-47, -12.4,-47, -5.5,-35, 29,31, 30,38, 26,46, -12,46];
      const slab = (p: number[], rgb: number, kind: number) =>
        ({ p, rgb, kind, f: { x: 0, z: 0, dx: 1, dz: 0 }, up: .19, clear: true });
      const lawn = (r: number) => [-6-r,-9, -4,-11-r, 0,-11-r, 10+r,8, 10+r,12, 8,14+r, -4,14+r, -6-r,12];
      return { x: 0, z: 0, own: [park], kerbs: [], slabs: [
        slab([-11.8,-37, -9,-37, -3.3,-26, -2,-22, -11.8,-22], 0xa2634e, 13.0625),
        slab(lawn(0), 0x769247, 2), slab(lawn(1.25), 0xa2634e, 13.0625),
        slab([-6,22, 5,22, 12,36, -6,36], 0x758e46, 2),
        slab([9,23, 20,23, 26,34, 15,34], 0x9a604e, 13.0625), slab(park, 0xb4aba0, 1),
      ] };
    },
  }),
  // Hart Plaza
  ...from(() => import('./places/hart'), 780, {
    name: 'Hart Plaza', lat: 42.3271142, lon: -83.0440815,
    body: [Array.from({ length: 40 }, (_, i) => [9 * Math.cos(i*Math.PI/20), 9 * Math.sin(i*Math.PI/20)])],
    floor() {
      const p = Array.from({ length: 40 }, (_,i) => [14*Math.cos(i*Math.PI/20),14*Math.sin(i*Math.PI/20)]).flat();
      return { x:0, z:0, own:[p], kerbs:[], slabs:[{ p, up:.04, rgb:0x968a7e, kind:14, f:{ x:0,z:0,dx:1,dz:0 } }] };
    },
    frontage: { width: 0, noParking: 0, free: [[0,0,10]], level: [0,0,9,9],
      lights: [[7,0],[-7,0],[0,7],[0,-7]].map(([x,z]) => [x,1.6,z,38,10,0,0,.24,.68,1]) },
  }),
  // Downtown
  // campus
  ...from(() => import('./places/campus'), 1100, {
    name: 'Campus Martius', lat: 42.331553, lon: -83.046553, look: 359.5, clear: 3,
    spots: [[0.4, 24.7, 3], [0, -28.2, 3], [0.1, -52.5, 3]],
    frontage: { width: 18, noParking: 12.8, free: [[0, 0, 12.8]],
      lights: [[0, 3, 0, 65, 15, 0, 0, 0.48, 0.83, 1], [0.4, 3, 30, 60, 12, 0, 0, 1, 0.62, 0.3],
        [-8.6, 6.3, -43, 85, 17, 0, 0, 1, 0.81, 0.52], [8.6, 6.3, -21, 85, 17, 0, 0, 1, 0.81, 0.52]] },
    body: [
      [[-8.9,-9.1],[8.9,-9.1],[8.9,9.1],[-8.9,9.1]], [[-5.7,20],[6.5,20],[6.5,29],[-5.7,29]],
      Array.from({ length: 8 }, (_, i): [number, number] => {
        const a = Math.PI / 8 + i * Math.PI / 4;
        return [7.5 + 3.1 * Math.cos(a), 42 + 3.1 * Math.sin(a)];
      }),
      ...[-1, 1].flatMap(s => [
        [4*s,-55,.24],[4*s,-49.7,.24],[6*s,-36.2,.1],[6*s,-28.2,.1],[6*s,-20.2,.1],
        [8.6*s,-43,.43],[8.6*s,-32,.43],[8.6*s,-21,.43],[.4+8*s,17.2,.13],[.4+8*s,31,.13],
      ]).map(([x,z,r]): [number, number][] => [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]),
      ...[-8, 8].flatMap(x => [-38.8, -16.5].map((z): [number, number][] => [[x-1.15,z-.5],[x+1.15,z-.5],[x+1.15,z+.5],[x-1.15,z+.5]])),
    ],
  }),
  // The ballpark
  // comerica
  ...from(() => import('./places/comerica'), 1700, {
    name: 'Comerica Park', lat: 42.3391866, lon: -83.0487568, look: 60,
    // Extend the level floor through centre field, short of the street corners behind the bleachers.
    frontage: { width: 0, noParking: 0, level: [0, 0, 95.5, 52] },
    stadium: { floor: [52, 73], outline: [
      [-108.6,-132.1],[4.8,-124.3],[4.7,-121.8],[11.9,-121.3],[12.1,-123.9],[80.6,-120.3],[90,-110.8],[87,-108],
      [99,-96],[102,-99],[108,-93],[108,-61],[102,-54],[102,-44],[108,-44],[108.6,104],[105,119],[97,127],
      [88,130],[48,131],[40,133.6],[31,131],[-22,131],[-25,120],[-31,114],[-40,111.5],[-50,114],[-57,121],[-59,132],
      [-108,132],[-108.6,20],[-104,19],[-106,6],[-105,-7],[-102,-21],[-108,-22],
    ] },
    floor() {
      // Keep the map's own grass off the diamond and the warning track.
      const field = [-53,-11,-23,-38,37,-74,54,-74,96,-31,96,29,46,74,30,74,-25,37,-53,11];
      // Ease down from the sidewalk to a level landing at both banks of doors.
      const rgb = 0xad8a75, f = { x:0,z:0,dx:1,dz:0 };
      const slabs = [-102.5,-95.5].map((x,i) => ({
        p: rect(7,33,x,-.5).flat(), rgb, kind: 1, f, up: .19, clear: true,
        share: [i,1,1,i], level: i ? [10.6,10.6,10.6,10.6] : [10.93,10.6,10.6,10.93],
      }));
      const kerbs = [[-103.5,16,-99,16],[-99,-17,-103.5,-17]].map(p => ({ p, rgb, up: [.19,.19] }));
      return { x: 0, z: 0, own: [field,rect(14,33,-99,-.5).flat()], kerbs, slabs };
    },
    body: [
      [[-102.28,-44.5],[-77,-44.5],[-77,-36.5],[-102.28,-36.5]],
      [[53.3,-71.1],[37,-72],[25,-60],[-22.4,-34.6],[-47.2,-10.8],[-50,-6],[-51,0],[-50,6],[-47.3,10.5],
        [-23.5,35.3],[8,58],[18,58],[32,72.4],[39,72.2],[43,88],[36.3,104.1],[32.6,106.1],[17,106.1],[-6,106.1],[-53,72.1],
        [-84.4,39.7],[-91.4,29.4],[-97.1,-1],[-90.7,-28],[-82.1,-41.4],[-51.4,-71.1],[9.6,-106.1],[35,-104.4],[39,-89],[59,-88]],
      [[53.3,-71.1],[74,-49.6],[94,-29],[94,-46],[84,-74],[84,-78],[104,-63],[106.7,-65.4],[74.9,-109.8],[64,-102],[66,-99],[59,-88]],
      [[91,-21],[91,25],[75,43.6],[68,45],[45.4,66.3],[56.5,78],[81,64],[89,57],[95,54],[98,25],[98,-21]],
    ],
  }),
  // West Grand Boulevard
  ...from(() => import('./places/motown'), 900, {
    name: 'Motown Museum', lat: 42.364092, lon: -83.088406, look: 333.9, clear: 3,
    body: [[[-9.3, -14.5], [-9.3, 10.6], [-2.6, 10.6], [-2.6, 13.4], [3, 13.4], [3, 10.6], [9.3, 10.6],
      [9.3, -14.6], [6.75, -14.6], [6.75, -14.95], [3.85, -14.95], [3.85, -14.6], [1.3, -14.6],
      [1.3, 2], [-0.4, 2], [-0.4, -13.3], [-1.9, -13.3], [-1.9, -14.85], [-4.3, -14.85], [-4.3, -14.5]]],
    frontage: { width: 19, noParking: 16, level: [0, -5, 9.4, 19],
      free: [[-14.4, -30.1, 2.4], [19.1, -28.7, 1.2], [21.9, -34.1, 1.2]],
      lights: [[5.3, 3.9, -12.7, 12, 8, 0, -1, 1, 0.92, 0.8], [-3.1, 3.5, -12.8, 8, 7, 0, -1, 1, 0.8, 0.6]] },
  }),
  // Eastern Market
  // market
  ...from(() => import('./places/market'), 1200, {
    name: 'Eastern Market', lat: 42.347138, lon: -83.040286, look: 244.1, clear: 3,
    frontage: { width: 0, noParking: 0, level: [0, 0, 34.7, 37.3],
      // Parking is tested at the car centre, a couple of metres beyond the east walk.
      free: [[0, -37.3, 5], [-34.7, -4.9, 4], [36, -4.9, 4.6], [-33.8, -36.3, 1.4],
        [-24, 39, 2.2], [-8, 40.5, 4.5], [0, 38.5, 5], [8, 40.5, 4.5], [16.5, 38.5, 2.2], [26.5, 38.6, 2.2]],
      lights: [[-4.8, -23.6], [4.8, -28.9], [0, -4.9], [4.8, 14], [-4.8, 29],
        [-23, 0], [-32, 0], [23, -9.7], [32, -9.7]]
        .map(([x, z]) => [x, 4.3, z, 48, 11, 0, 0, 1, 0.68, 0.38]) },
    // Let the worker cut out the lawn and lay concrete slabs right up to the openings.
    floor() {
      const own = [[-11.2,-37.3, 11.2,-37.3, 11.2,-20.9, -11.2,-20.9],
        [-11.2,11.1, 11.2,11.1, 11.2,37.2, -11.2,37.2],
        [-11.2,-20.9, 11.2,-20.9, 16,-16.1, 16,6.3, 11.2,11.1, -11.2,11.1, -16,6.3, -16,-16.1],
        ...[-1, 1].map(k => [k*16,-16.1, k*34.7,-16.1, k*34.7,6.3, k*16,6.3])];
      const f = { x: 0, z: -4.9, dx: 1, dz: 0 };
      // Rise to the north sidewalk between the piers. Lay the ramp first so it cuts the hall floor.
      const ramp = [31.7,-7.9, 34.7,-7.9, 34.7,-1.9, 31.7,-1.9];
      const apron = [34.7,-7.9, 36,-7.9, 36,-1.9, 34.7,-1.9];
      const slab = (p: number[], up: number | number[]) => ({ p, rgb: 0x938f87, kind: 1, f, up, clear: true });
      return { x: 0, z: 0, own: [...own, apron],
        slabs: [slab(ramp, [.04,.19,.19,.04]), slab(apron, .19), ...own.map(p => slab(p, .04))],
        kerbs: [{ p: [36,-7.9, 34.7,-7.9, 31.7,-7.9], up: [.19,.19,.04], rgb: 0x938f87 },
          { p: [31.7,-1.9, 34.7,-1.9, 36,-1.9], up: [.04,.19,.19], rgb: 0x938f87 }] };
    },
    // The four aisles meet 4.9 m towards Russell. Only the piers, posts and trestles stop the bike.
    body: [[32.4, 3], [34.7, 4], [42.1, 5], [34.7, 4]].flatMap(([end, bays], arm) => {
      const c = [1, 0, -1, 0][arm], s = [0, 1, 0, -1][arm], step = (end - 16.4) / bays;
      const slab = (x: number, d: number, w: number, l = w) =>
        [[x-w/2,d-l/2],[x+w/2,d-l/2],[x+w/2,d+l/2],[x-w/2,d+l/2]]
          .map(([u, v]): [number, number] => [c*u + s*v, s*u - c*v - 4.9]);
      return [-1, 1].flatMap(k => {
        const rows = [slab(7.025*k, end-.4, 8.45, .8), slab(4.8*k, 11.2, .42)];
        if (k > 0 || arm < 2) rows.push(slab(4.8*k, 8.5, 1.2, 3.2));
        for (let i = 0; i < bays; i++) {
          const d = 16 + i * step;
          rows.push(slab(11*k, d, .46), slab(4.8*k, d, .26));
          if (k === ((i + arm) % 2 ? 1 : -1)) rows.push(slab(4.8*k, d + step/2, 1.2, 3.2));
          else if (i === [0,1,3,2][arm]) rows.push(slab(4.1*k, d + step/2 - .3, 1.2, 3.2));
        }
        return rows;
      });
    }),
  },
  {
    name: 'Shed 2', lat: 42.346436, lon: -83.039874, look: 244.1, clear: 4,
    frontage: { width: 0, noParking: 0, level: [0,0,34,32.1],
      free: [[0,-33,4.8],[0,33,4.8],[-35,0,4.8],[35,0,4.8]],
      lights: [[0,4,-27,45,12,0,0,1,.65,.37],[0,4,0,42,14,0,0,1,.65,.37]] },
    // Leave both arches clear of the tables.
    body: [32.1,34,32.1,34].flatMap((end,i) => {
      const c = [1,0,-1,0][i], s = [0,1,0,-1][i];
      const post = (x: number,d: number,r: number,l = r) =>
        [[x-r,d-l],[x+r,d-l],[x+r,d+l],[x-r,d+l]].map(([u,v]): [number,number] => [c*u+s*v,s*u-c*v]);
      const rows = [post(0,end-.32,.16)];
      if (!i) for (const [x,d] of [[4.2,29.1],[-4.2,23.9],[4.2,18.7],[-4.2,13.4]]) rows.push(post(x,d,.6,1.6));
      for (const k of [-1,1]) {
        rows.push(post(k*4,end-.32,.67,.34));
        for (let j=0; j<=4; j++) {
          const d = 10.8+(end-11.1)*j/4;
          if (j || k>0) rows.push(post(k*10.8,d,.12));
          if (j<4) rows.push(post(k*4.43,d,.12));
        }
      }
      return rows;
    }),
    floor() {
      const own = [[-11,-32.1,11,-32.1,11,32.1,-11,32.1],
        ...[-1,1].map(k=>[k*11,-11,k*34,-11,k*34,11,k*11,11])];
      return { x:0,z:0,own,kerbs:[],slabs:own.map(p=>({p,rgb:0x928879,kind:1,f:{x:0,z:0,dx:1,dz:0},up:.04,clear:true})) };
    },
  }),
  // Woodward Avenue
  // fox
  ...from(() => import('./places/fox'), 1600, {
    name: 'Fox Theatre', lat: 42.3383317, lon: -83.0526900, look: 60, clear: 20,
    body: [[[-29.9,-51.75],[-6,-50.34],[-6.1,-48.94],[7.2,-48.15],[7.3,-49.55],[31.2,-48.13],[30.5,50.7],[-29.8,49]]],
    frontage: { width: 0, noParking: 0, free: [[-4,-53,4.6],[5,-52.5,4.6]],
      lights: [[-4,3.7,-53,37,11,0,0,1,.54,.2],[5,3.7,-52.5,37,11,0,0,1,.54,.2],[.95,5,-56.7,63,17,0,0,1,.17,.05]] },
  }),
  ...from(() => import('./places/fisher'), 3600, {
    name: 'Fisher Building', lat: 42.3695751, lon: -83.0775068, look: 154, clear: 35, high: true, near: 3600,
    spots: [[-25,-44,22]],
    body: [[[-52,-57],[47,-57],[47,12],[41,12],[41,18],[33,18],[33,11],[29,11],[29,17],[20,17],[20,8],[-14,8],[-14,21],[-12,21],[-12,33],[-22,33],[-22,25],[-33,25],[-33,58],[-52,58]]],
    frontage: { width: 0, noParking: 0, lights: [[-24,4,-60,52,14,0,-1,1,.7,.37],[-54,4,-11,48,13,-1,0,1,.7,.37]] },
  }),
  ...from(() => import('./places/institute'), 1100, {
    name: 'Detroit Institute of Arts', lat: 42.359395, lon: -83.0644905, look: 244, clear: 37,
    frontage: { width: 0, noParking: 0, free: [[0,-58,12],[13.9,-69,1.7],[-13.9,-69,1.7],[-15,-56,5.5]],
      lights: [[-6,6,-55,65,14,0,-1,1,.78,.47],[0,6,-55,65,14,0,-1,1,.78,.47],[6,6,-55,65,14,0,-1,1,.78,.47]] },
    body: [[[-100,-2],[-46,-2],[-46,-49],[-14,-49],[-14,-55],[-12,-55],[-12,-64],[12,-64],[12,-55],[14,-55],[14,-49],[48,-49],[48,-4],[100,-4],[100,52],[56,52],[56,28],[46,28],[46,59],[-44,59],[-44,54],[-100,54]],
      rect(24,8.3,-.96,-83.4),ngon(5.32,24,0,33.14,-83.45),ngon(5.32,24,0,-35.1,-83.08)],
  }),
  ...from(() => import('./places/library'), 680, {
    name: 'Detroit Public Library', lat: 42.3584832, lon: -83.0669708, look: 64, clear: 31,
    frontage: { width: 0, noParking: 0, level: [0,-43,25,49], free: [[0,-66,13],[0,-84,11]],
      lights: [...[-9.5,-4.3,4.3,9.5].map(x=>[x,5.5,-63.3,44,12,0,0,1,.81,.54]),[-4,5,21,41,9,0,1,1,.7,.42],[4,5,21,41,9,0,1,1,.7,.42]] },
    body: [[[-31.4,-60.3],[-11,-60.3],[-11,-66],[11,-66],[11,-60.3],[31.4,-60.3],[31.4,-41],[28.5,-41],[28.5,-5],
      [45.7,-5],[45.7,-15],[71.5,-15],[71.5,58],[45.7,58],[45.7,18.5],[11.5,18.5],[11.5,22.5],[6.86,22.5],[6.86,18.2],[-6.86,18.2],[-6.86,22.5],[-11.5,22.5],[-11.5,18.5],
      [-43.6,18.5],[-43.6,59.2],[-71.2,59.2],[-71.2,-14.4],[-43.6,-14.4],[-43.6,-5],[-28.5,-5],[-28.5,-41],[-31.4,-41]],
      ...[-4.14,-1.38,1.38,4.14].map((x): [number,number][]=>[[x-.25,21.6],[x+.25,21.6],[x+.25,22.4],[x-.25,22.4]]),
      [[-11,-85.6],[-3.2,-85.6]],[[3.2,-85.6],[11,-85.6]]],
    floor() {
      // The pavement climbs with both staircases, under the stone treads.
      const stairs = [[-89.4,-87.45,.16,.81],[-87.45,-68.73,.81,.81],[-68.73,-66,.81,1.83]].map(([a,b,h,k])=>({
        p: [-10.85,a,10.85,a,10.85,b,-10.85,b], up: [h,h,k,k], kind: 1, rgb: 0xc9c2b1, clear: true,
        f: { x: 0, z: a, dx: 1, dz: 0 }, under: .2,
      }));
      // Cass slopes down from the stacks. Hold the floor under the portico at the threshold.
      const slabs = [...stairs, ...[[18.2,23.2,-.04,-.04],[23.2,24.06,-.04,-.51]].map(([a,b,h,k])=>({
        ...stairs[0], p: [-6.86,a,6.86,a,6.86,b,-6.86,b], up: [.15,.15,.15,.15], share: [1,1,1,1], level: [h,h,k,k],
      }))];
      return { x: 0, z: 0, own: slabs.map(q=>q.p), slabs, kerbs: [] };
    },
  }),
  ...from(() => import('./places/old-main'), 1100, {
    name: 'Old Main', lat: 42.3550412, lon: -83.0672847, look: 67.6, clear: 36,
    frontage: { width: 0, noParking: 0, free: [[-1,-54,7],[-54,-31,6.2]], lights: [[-50,3,-32,41,11,-1,0,1,.74,.41],[-6,4,-52,31,11,0,-1,1,.74,.41],[4,4,-52,31,11,0,-1,1,.74,.41]] },
    body: [[[-48,41],[-18,39],[18,40],[36,39],[36,41.2],[44.5,49.8],[44.5,46.7],[47,46.7],[48,40],[48,14],[36,14],[36,16],[12,16],[12,-18],[28,-18],[28,-16],[45,-16],
      [45,-48],[27,-48],[27,-44],[6,-44],[6,-50],[4,-50],[4,-53],[-6,-53],[-6,-50],[-8,-50],[-8,-44],[-29,-44],[-29,-48],[-47.2,-48],[-47.2,-37],[-49.5,-37],[-49.5,-35.4],[-51,-35.4],[-51,-29],[-49.5,-29],[-49.5,-27.4],[-47.2,-27.4],[-47.2,-16],[-49.5,-16],[-49.5,-12.4],[-48.4,-12.4],[-48.4,15]]],
  }),
] satisfies Landmark[];
