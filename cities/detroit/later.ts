import * as THREE from 'three';
import type { Landmark } from '../../src/landmarks';
import station from './places/old-station';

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
  // West Grand Boulevard
  // motown
  // Eastern Market
  // market
  // Belle Isle
  // scott
  // Woodward Avenue
  // fox
] satisfies Landmark[];
