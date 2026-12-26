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
