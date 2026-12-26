import type { Landmark } from '../../src/landmarks';
import later, { from } from './later';

export default [
  ...later,
  ...from(() => import('./places/guardian'), 1800, {
    name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240,
  }),
] satisfies Landmark[];
