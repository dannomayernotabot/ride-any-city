import type { StreetSurvey } from '../../src/worker/local';
import { frame, TREES, ways } from './aspen';

export default [
  { ...frame, edges: [-7.5, 3.5], crossings: [116.6, 230.3], ways, yard: [135, 8, 214, 79],
    grove: { bounds: [-20, -58, 345, 58], trees: TREES, species: { s: 'spruce', c: 'poplar', a: 'small blossom' } },
    poles: [[11, 5, false, [19.4, 15.9, 4.3]], [62, 5, false, [47.8, 14, 4.1]],
      [124, 5, true, [140.8, -13.3, 5.2]], [175, 6, true, [181.3, -10.7, 4.5]], [288, 8, false, [306, 12, 4]]],
    lamps: [[124, 5], [236, 5.5, true]],
    cars: [[25.6, 2.55, .6, .74], [151, -9.8, -90, .181]],
    bays: [{ corner: [119.95, 11], depth: [6.45, 3.55], step: [-.065, 3.35], cars: [-1, .525, -1, .715, -1] }] },
] satisfies StreetSurvey[];
