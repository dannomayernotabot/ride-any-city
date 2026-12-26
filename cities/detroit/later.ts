import * as THREE from 'three';
import type { Landmark } from '../../src/landmarks';
import station from './places/station';

// The streets need clearings and solid outlines before the models arrive.
export const from = (load: () => Promise<{ default: Landmark[] }>, near: number, ...places: Omit<Landmark, 'build' | 'late'>[]): Landmark[] => places.map((place) => ({
  ...place, build: () => new THREE.Group(),
  late: { near, load: () => load().then((m) => m.default.find((k) => k.name === place.name)!) },
}));

export default [
  // Roosevelt Park. Reduced motion skips the flight, so load the station with the city.
  // station
  ...station,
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
    name: 'Comerica Park', lat: 42.339236, lon: -83.048641, look: 60,
    // The field is below street level. Finish the apron with the shorter blend inside the kerb.
    frontage: { width: 0, noParking: 0, level: [13, 0, 85, 87] },
    stadium: { floor: [48, 71], outline: [
      [-108.6,-121.1],[4.8,-113.3],[4.7,-110.8],[11.9,-110.3],[12.1,-112.9],[80.6,-109.3],[90,-99.8],[87,-97],
      [99,-85],[102,-88],[108,-82],[108,-50],[102,-43],[102,-33],[108,-33],[108.6,115],[105,130],[97,138],
      [88,141],[48,142],[40,144.6],[31,142],[-22,142],[-25,131],[-31,125],[-40,122.5],[-50,125],[-57,132],[-59,143],
      [-108,143],[-108.6,31],[-104,30],[-106,17],[-105,4],[-102,-10],[-108,-11],
    ] },
    body: [
      [[53.3,-60.1],[37,-61],[25,-49],[-22.4,-23.6],[-47.2,0.2],[-50,5],[-51,11],[-50,17],[-47.3,21.5],
        [-23.5,46.3],[8,69],[18,69],[32,83.4],[39,83.2],[43,99],[36.3,115.1],[32.6,117.1],[17,117.1],[-6,117.1],[-53,83.1],
        [-84.4,50.7],[-91.4,40.4],[-97.1,10],[-90.7,-17],[-82.1,-30.4],[-51.4,-60.1],[9.6,-95.1],[35,-93.4],[39,-78],[59,-77]],
      [[53.3,-60.1],[74,-38.6],[94,-18],[94,-35],[84,-63],[84,-67],[104,-52],[107,-55],[69,-95],[64,-91],[66,-88],[59,-77]],
      [[91,-10],[91,36],[75,54.6],[68,56],[45.4,77.3],[56.5,89],[81,75],[89,68],[95,65],[98,36],[98,-10]],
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
  // Belle Isle
  // scott
  // Woodward Avenue
  // fox
] satisfies Landmark[];
