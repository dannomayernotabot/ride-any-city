import type { City } from '../../src/city';

export default {
  state: 'soon',
  serviceDrives: true,
  author: 'dannomayernotabot',
  start: { name: 'Detroit', lat: 42.330648, lon: -83.076955, cc: 'us', look: 198, exact: true },
  stops: [
    { name: 'Campus Martius', kind: 'Square', lat: 42.331717, lon: -83.046585, look: 172, exact: true, up: 7 },
    { name: 'Michigan Central Station', kind: 'Landmark', lat: 42.32987, lon: -83.07729, look: 198, exact: true, up: 6 },
    { name: 'Guardian Building', kind: 'Tower', lat: 42.3297959, lon: -83.0469273, look: 98, exact: true, up: 45, lift: 1.8 },
    { name: 'Ambassador Bridge', kind: 'Bridge', lat: 42.315582, lon: -83.077801, look: 136, exact: true, up: 21, lift: 1.1 },
    { name: 'Greektown', kind: 'Neighborhood', lat: 42.334932, lon: -83.042527, look: 56, exact: true, up: 11 },
    { name: 'Capitol Park', kind: 'Park', lat: 42.3328152, lon: -83.0494091, look: 335, exact: true, up: 9, lift: 1.25 },
    { name: 'Fox Theatre', kind: 'Stage', lat: 42.33835, lon: -83.05150, look: 285, exact: true, up: 14 },
    { name: 'Comerica Park', kind: 'Stadium', lat: 42.33945, lon: -83.04895, look: 148, exact: true, up: 4 },
    { name: 'Eastern Market', kind: 'Market', lat: 42.346783, lon: -83.040607, look: 1, exact: true, up: 14, lift: 1.3 },
    { name: 'Detroit Institute of Arts', kind: 'Museum', lat: 42.35895, lon: -83.0655, look: 62, exact: true, up: 3 },
    { name: 'Motown Museum', kind: 'Museum', lat: 42.36432, lon: -83.08857, look: 154, exact: true, up: 4 },
    { name: 'Belle Isle · Scott Fountain', kind: 'Monument', lat: 42.33532, lon: -82.99952, look: 154, exact: true, up: 5 },
    { name: 'Sunset Point', kind: 'Viewpoint', lat: 42.33311, lon: -83.00492, look: 269, exact: true, up: 1 },
    { name: 'Belle Isle Conservatory', kind: 'Landmark', lat: 42.3360994, lon: -82.9862176, look: 72.3, exact: true, up: 8 },
    { name: 'Belle Isle Aquarium', kind: 'Museum', lat: 42.3367598, lon: -82.9854567, look: 142, exact: true, up: 9 },
  ],
} satisfies City;
