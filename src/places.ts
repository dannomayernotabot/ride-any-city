import { readCities, type City } from './city';
import { distance } from './shared/geo';
import type { Kind, Sight } from './guide';

export interface Place { name: string; lat: number; lon: number; cc: string; /** Compass bearing to look along at the start. */ look?: number; /** The point is something to look at, not where to stand. */ see?: boolean; /** Stand right there, even if it is not a street. Without a bearing the spot may be in a house or on water, and the nearest open ground is meant. */ exact?: boolean; /** Up on the bridge there, not below it. */ top?: boolean; /** The name of a whole town: begin where most is going on. */ town?: boolean; /** Keep the search result until the first streets are ready. */ result?: Stop;
  /** From the bicycle to the subject, metres east and south, then degrees up. */ aim?: [number, number, number] }

export const HOME: Place = { name: 'Seattle', lat: 47.60932, lon: -122.33942, cc: 'us', look: 239 };

/** Good corners to start from in some well-mapped cities. */
const existing: Place[] = [
  HOME,
  { name: 'New York', lat: 40.74185, lon: -73.98935, cc: 'us', look: 209 },
  { name: 'San Francisco', lat: 37.79205, lon: -122.41035, cc: 'us', look: 81 },
  { name: 'Los Angeles', lat: 34.05568, lon: -118.24876, cc: 'us', look: 214 },
  { name: 'Chicago', lat: 41.88690, lon: -87.62445, cc: 'us', look: 2 },
  { name: 'Washington', lat: 38.8929, lon: -77.0200, cc: 'us', look: 112 },
  { name: 'Paris', lat: 48.8722, lon: 2.3003, cc: 'fr', look: 296 },
  { name: 'Barcelona', lat: 41.39163, lon: 2.16527, cc: 'es', look: 316 },
  { name: 'Madrid', lat: 40.41876, lon: -3.69662, cc: 'es', look: 274 },
  { name: 'Lisbon', lat: 38.70915, lon: -9.13708, cc: 'pt', look: 163 },
  { name: 'Tokyo', lat: 35.65955, lon: 139.70055, cc: 'jp', look: 320 },
  { name: 'London', lat: 51.5136, lon: -0.1365, cc: 'gb', look: 150 },
  { name: 'Amsterdam', lat: 52.3731, lon: 4.8871, cc: 'nl', look: 15 },
  { name: 'Rio de Janeiro', lat: -22.9722, lon: -43.1836, cc: 'br', look: 35 },
  { name: 'Hong Kong', lat: 22.2985, lon: 114.1722, cc: 'hk', look: 0 },
  { name: 'Cape Town', lat: -33.9253, lon: 18.4195, cc: 'za', look: 215 },
];

export const FOLDERS = readCities(existing, import.meta.glob<{ default: City }>('../cities/*/city.ts', { eager: true }));
const added = [...FOLDERS.values()];
export const READY: Place[] = [HOME, ...added.filter((c) => c.state === 'ready').map((c) => c.start)];
/** The menu promises only what is really next. The others stay in the search, with their good corner and their places to see. */
const NEXT = ['New York'];
export const SOON: Place[] = [...existing.filter((c) => NEXT.includes(c.name)), ...added.filter((c) => c.state === 'soon').map((c) => c.start)];
export const CITIES: Place[] = [...new Set([...READY, ...existing, ...SOON])];

/** A place to jump to. With a bearing it says where to stand, without one a street with a good view of it is looked for. */
export interface Stop extends Sight {
  /** From the search, separately from the words shown in the menu. Bounds run west, north, east, south. */
  site?: { street?: string; shop: boolean; bounds?: number[] };
  /** Short description for a useful address after the sights. */ everyday?: string; look?: number; /** Stand right there, even if it is not a street. */ exact?: boolean; /** Degrees to look up. */ up?: number; /** Raise the camera behind the rider this many metres until they set off. */ lift?: number; /** All low houses this many metres around belong to the temple. */ yard?: number }
/** The best places of the cities above, picked by hand. Every other city gets its list from guide.ts. */
export const STOPS: { lat: number; lon: number; list: Stop[] }[] = [
  {
    lat: 38.70915, lon: -9.13708, list: [
      { name: 'Belém Tower', kind: 'Tower', lat: 38.69195, lon: -9.21517, look: 239, exact: true, up: 12 },
      { name: 'Arco da Rua Augusta', kind: 'Monument', lat: 38.70873, lon: -9.13693, look: 163, exact: true, up: 23 },
      { name: 'Mosteiro dos Jerónimos', kind: 'Church', lat: 38.69723, lon: -9.20638, look: 32, exact: true, up: 13 },
      { name: 'Padrão dos Descobrimentos', kind: 'Monument', lat: 38.69385, lon: -9.20616, look: 125, exact: true, up: 22 },
      { name: 'Praça do Rossio', kind: 'Square', lat: 38.71305, lon: -9.13934, look: 358, exact: true, up: 6 },
      { name: 'Sé de Lisboa', kind: 'Church', lat: 38.7099, lon: -9.13337, look: 101, exact: true, up: 19 },
      { name: 'Elevador de Santa Justa', kind: 'Tower', lat: 38.71223, lon: -9.13891, look: 253, exact: true, up: 29 },
      { name: 'Praça dos Restauradores', kind: 'Square', lat: 38.7151, lon: -9.14104, look: 322, exact: true, up: 8 },
      { name: 'MAAT', kind: 'Museum', lat: 38.69556, lon: -9.19443, look: 58, exact: true, up: 7 },
      { name: 'Ponte 25 de Abril', kind: 'Bridge', lat: 38.69808, lon: -9.18045, look: 131, exact: true, up: 10 },
    ],
  },
  {
    lat: 40.41876, lon: -3.69662, list: [
      { name: 'Puerta de Alcalá', kind: 'Monument', lat: 40.42006, lon: -3.68817, look: 260, exact: true, up: 11 },
      { name: 'Metropolis Building', kind: 'Landmark', lat: 40.41875, lon: -3.69672, look: 276, exact: true, up: 21 },
      { name: 'Plaza Mayor', kind: 'Square', lat: 40.41525, lon: -3.70768, look: 17, exact: true, up: 7 },
      { name: 'Palacio Real', kind: 'Palace', lat: 40.41814, lon: -3.71279, look: 255, exact: true, up: 9 },
      { name: 'Museo del Prado', kind: 'Museum', lat: 40.41397, lon: -3.69289, look: 87, exact: true, up: 9 },
      { name: 'Plaza de Cibeles', kind: 'Square', lat: 40.41941, lon: -3.69376, look: 110, exact: true, up: 12 },
      { name: 'Puerta del Sol', kind: 'Square', lat: 40.41705, lon: -3.70394, look: 169, exact: true, up: 8 },
      { name: 'Parque del Retiro', kind: 'Park', lat: 40.41738, lon: -3.68493, look: 91, exact: true, up: 3 },
      { name: 'Templo de Debod', kind: 'Temple', lat: 40.4241, lon: -3.71646, look: 269, exact: true, up: 7 },
      { name: 'Estadio Santiago Bernabéu', kind: 'Stadium', lat: 40.45274, lon: -3.69044, look: 78, exact: true, up: 18 },
    ],
  },
  {
    lat: 41.39163, lon: 2.16527, list: [
      { name: 'Sagrada Família', kind: 'Church', lat: 41.40418, lon: 2.17515, look: 225, exact: true, up: 36 },
      { name: 'Arc de Triomf', kind: 'Monument', lat: 41.39073, lon: 2.18106, look: 315, exact: true, up: 15 },
      { name: 'Torre Glòries', kind: 'Tower', lat: 41.40318, lon: 2.18823, look: 71, exact: true, up: 27 },
      { name: 'Casa Batlló', kind: 'Landmark', lat: 41.39184, lon: 2.16515, look: 224, exact: true, up: 17 },
      { name: 'La Pedrera', kind: 'Landmark', lat: 41.39498, lon: 2.16177, look: 11, exact: true, up: 16 },
      { name: 'Catedral de Barcelona', kind: 'Church', lat: 41.38442, lon: 2.17551, look: 125, exact: true, up: 20 },
      { name: 'Plaça Reial', kind: 'Square', lat: 41.38018, lon: 2.17549, look: 238, exact: true, up: 5 },
      { name: 'Palau Nacional', kind: 'Museum', lat: 41.3706, lon: 2.15189, look: 150, exact: true, up: 10 },
      { name: 'La Barceloneta', kind: 'Beach', lat: 41.37854, lon: 2.1914, look: 164, exact: true, up: 1 },
      { name: 'Mercat de la Boqueria', kind: 'Market', lat: 41.38198, lon: 2.17262, look: 251, exact: true, up: 6 },
    ],
  },
  {
    lat: 34.05568, lon: -118.24876, list: [
      { name: 'Walt Disney Concert Hall', kind: 'Stage', lat: 34.05583, lon: -118.24888, look: 238, exact: true, up: 14 },
      { name: 'Los Angeles City Hall', kind: 'Landmark', lat: 34.05532, lon: -118.24536, look: 127, exact: true, up: 12 },
      { name: 'Union Station', kind: 'Landmark', lat: 34.05614, lon: -118.23708, look: 97, exact: true, up: 12 },
      { name: 'Grand Central Market', kind: 'Market', lat: 34.05055, lon: -118.2484, look: 304, exact: true, up: 13 },
      { name: 'Griffith Observatory', kind: 'Museum', lat: 34.11881, lon: -118.30022, look: 192, exact: true, up: 9 },
      { name: 'Hollywood Sign', kind: 'Landmark', lat: 34.13065, lon: -118.32037, look: 344, exact: true, up: 21 },
      { name: 'Capitol Records Building', kind: 'Tower', lat: 34.10265, lon: -118.32671, look: 29, exact: true, up: 24 },
      { name: 'Hollywood Walk of Fame', kind: 'Street', lat: 34.10155, lon: -118.34003, look: 277, exact: true, up: 6 },
      { name: 'Venice Beach Boardwalk', kind: 'Beach', lat: 33.98687, lon: -118.47364, look: 325, exact: true },
      { name: 'Pacific Wheel, Santa Monica Pier', kind: 'Landmark', lat: 34.00818, lon: -118.49834, look: 84, exact: true, up: 16 },
    ],
  },
  {
    lat: 41.885, lon: -87.625, list: [
      { name: 'Cloud Gate', kind: 'Landmark', lat: 41.88268, lon: -87.62302, look: 268, exact: true, up: 4 },
      { name: 'Buckingham Fountain', kind: 'Landmark', lat: 41.87579, lon: -87.61960, look: 90, exact: true, up: 7 },
      { name: 'Wrigley Building', kind: 'Landmark', lat: 41.88835, lon: -87.62440, look: 335, exact: true, up: 22 },
      { name: 'Willis Tower', kind: 'Tower', lat: 41.87935, lon: -87.63960, look: 95, up: 38 },
      { name: 'Tribune Tower', kind: 'Tower', lat: 41.88975, lon: -87.62440, look: 60, exact: true, up: 32 },
      { name: '875 North Michigan Avenue', kind: 'Tower', lat: 41.89690, lon: -87.62420, look: 20, exact: true, up: 38 },
      { name: 'Marina City', kind: 'Tower', lat: 41.88690, lon: -87.62795, look: 352, exact: true, up: 24 },
      { name: 'Navy Pier', kind: 'Water', lat: 41.89165, lon: -87.61150, look: 90 },
      { name: 'Art Institute of Chicago', kind: 'Museum', lat: 41.87960, lon: -87.62445, look: 90, exact: true, up: 4 },
      { name: 'Lincoln Park', kind: 'Park', lat: 41.91820, lon: -87.63340, look: 170, exact: true, up: 4 },
    ],
  },
  {
    lat: 38.895, lon: -77.03, list: [
      { name: 'United States Capitol', kind: 'Landmark', lat: 38.88985, lon: -77.01450, look: 90, exact: true, up: 8 },
      { name: 'Washington Monument', kind: 'Monument', lat: 38.88950, lon: -77.03750, look: 90, exact: true, up: 20 },
      { name: 'Lincoln Memorial', kind: 'Monument', lat: 38.88930, lon: -77.04895, look: 270, exact: true, up: 6 },
      { name: 'White House', kind: 'Landmark', lat: 38.89890, lon: -77.03655, look: 180, exact: true, up: 3 },
      { name: 'Jefferson Memorial', kind: 'Monument', lat: 38.88235, lon: -77.03640, look: 178, exact: true, up: 6 },
      { name: 'Tidal Basin', kind: 'Water', lat: 38.88640, lon: -77.04040, look: 160 },
      { name: 'Georgetown', kind: 'Neighborhood', lat: 38.90520, lon: -77.06240, look: 270 },
      { name: 'Dupont Circle', kind: 'Square', lat: 38.90960, lon: -77.04340, look: 0 },
    ],
  },
  {
    lat: 47.61, lon: -122.33, list: [
      { name: 'Pike Place Market', kind: 'Market', lat: 47.608735, lon: -122.340135, look: 254, exact: true, up: 16, lift: 1 },
      { name: 'Space Needle', kind: 'Tower', lat: 47.6188, lon: -122.35, look: 20, exact: true, up: 24 },
      { name: 'Fremont Troll', kind: 'Landmark', lat: 47.65055, lon: -122.34725, look: 328, exact: true, up: 6 },
      { name: 'Gas Works Park', kind: 'Park', lat: 47.64435, lon: -122.33618, look: 180, exact: true, up: 10, lift: 1.2 },
      { name: 'Kerry Park', kind: 'Viewpoint', lat: 47.62946, lon: -122.35992, look: 148, exact: true, up: 5, lift: 1.35 },
      { name: 'Seattle Public Library', kind: 'Library', lat: 47.60727, lon: -122.33248, look: 222, exact: true, up: 10 },
      { name: 'Lumen Field', kind: 'Stadium', lat: 47.59475, lon: -122.33163, look: 0, exact: true, up: 8 },
      { name: 'Husky Stadium', kind: 'Stadium', lat: 47.65043, lon: -122.30219, look: 108, exact: true, up: 5 },
      { name: 'Montlake Cut', kind: 'Water', lat: 47.646989, lon: -122.301767, look: 40, exact: true, up: 1, lift: 1.2 },
      { name: 'Ballard Locks', kind: 'Water', lat: 47.66573, lon: -122.39797, look: 115, exact: true, up: -9, lift: 2.5 },
      { name: 'Seattle Great Wheel', kind: 'Landmark', lat: 47.6069, lon: -122.342, look: 207, exact: true, up: 15 },
      { name: 'Museum of Pop Culture', kind: 'Museum', lat: 47.62165, lon: -122.3489, look: 118, exact: true, up: 13 },
      { name: 'Amazon Spheres', kind: 'Landmark', lat: 47.61607, lon: -122.33858, look: 246, exact: true, up: 8 },
      { name: 'Dick’s Drive-In', kind: 'Landmark', lat: 47.61922, lon: -122.32099, look: 332, up: 8, exact: true },
      { name: 'Jimi Hendrix Statue', kind: 'Monument', lat: 47.615491, lon: -122.320728, look: 40, exact: true, up: 2 },
      { name: 'Pioneer Square', kind: 'Square', lat: 47.60205, lon: -122.33395, look: 350 },
      { name: 'The Quad', kind: 'Square', lat: 47.6569, lon: -122.30765, look: 60, exact: true, up: 8 },
      { name: 'Capitol Hill', kind: 'Neighborhood', lat: 47.6142, lon: -122.3203, look: 270 },
      { name: 'Alki Avenue', kind: 'Beach', lat: 47.591713, lon: -122.38199, look: 61, exact: true, up: 6, lift: 1.25 },
    ],
  },
  {
    lat: 40.74, lon: -73.99, list: [
      { name: 'Empire State Building', kind: 'Tower', lat: 40.7416, lon: -73.9893, look: 24, exact: true },
      { name: 'Times Square', kind: 'Square', lat: 40.7575, lon: -73.9858 },
      { name: 'Brooklyn Bridge', kind: 'Bridge', lat: 40.7045, lon: -73.9905, look: 296, exact: true, up: 5 },
      { name: 'Washington Square Arch', kind: 'Monument', lat: 40.7319, lon: -73.99665, look: 210, exact: true },
      { name: 'Flatiron Building', kind: 'Landmark', lat: 40.7427, lon: -73.9889, look: 201 },
      { name: 'Grand Central Terminal', kind: 'Landmark', lat: 40.7528, lon: -73.9772 },
      { name: 'Statue of Liberty', kind: 'Monument', lat: 40.68835, lon: -74.0438, look: 328, exact: true, up: 20 },
      { name: 'The High Line', kind: 'Park', lat: 40.748, lon: -74.0048 },
      { name: 'One World Trade Center', kind: 'Tower', lat: 40.7205, lon: -74.0128, look: 184, exact: true, up: 14 },
      { name: 'Dumbo', kind: 'Neighborhood', lat: 40.7033, lon: -73.9895 },
      { name: 'Chrysler Building', kind: 'Tower', lat: 40.7488, lon: -73.9690, look: 301 },
    ],
  },
  {
    lat: 37.78, lon: -122.42, list: [
      { name: 'Golden Gate Bridge', kind: 'Bridge', lat: 37.8106, lon: -122.4771 },
      { name: 'Lombard Street', kind: 'Street', lat: 37.8021, lon: -122.4188 },
      { name: 'Alamo Square', kind: 'Park', lat: 37.776213, lon: -122.43358, look: 39, exact: true, up: 7 },
      { name: 'Ferry Building', kind: 'Market', lat: 37.7955, lon: -122.3937 },
      { name: 'Coit Tower', kind: 'Tower', lat: 37.80215, lon: -122.40655, look: 57, exact: true, up: 20 },
      { name: 'Palace of Fine Arts', kind: 'Landmark', lat: 37.80278, lon: -122.44833 },
      { name: 'Chinatown Gate', kind: 'Monument', lat: 37.7907, lon: -122.4056 },
      { name: 'Transamerica Pyramid', kind: 'Tower', lat: 37.7952, lon: -122.4028 },
      { name: 'Haight-Ashbury', kind: 'Neighborhood', lat: 37.77, lon: -122.4469 },
      { name: 'Twin Peaks', kind: 'Viewpoint', lat: 37.75159, lon: -122.44772 },
    ],
  },
  {
    lat: 48.86, lon: 2.33, list: [
      { name: 'Eiffel Tower', kind: 'Tower', lat: 48.8611, lon: 2.2905, look: 137, exact: true },
      { name: 'Arc de Triomphe', kind: 'Monument', lat: 48.87378, lon: 2.29503 },
      { name: 'Louvre', kind: 'Museum', lat: 48.86145, lon: 2.3346, look: 115, exact: true },
      { name: 'Notre-Dame', kind: 'Church', lat: 48.8534, lon: 2.3478, look: 106, exact: true },
      { name: 'Sacré-Cœur', kind: 'Church', lat: 48.8853, lon: 2.34305, look: 1, exact: true, up: 14 },
      { name: 'Place de la Concorde', kind: 'Square', lat: 48.8652, lon: 2.3222, look: 288, exact: true, up: 4 },
      { name: 'Panthéon', kind: 'Monument', lat: 48.84611, lon: 2.34583 },
      { name: 'Palais Garnier', kind: 'Stage', lat: 48.87194, lon: 2.33167 },
      { name: 'Moulin Rouge', kind: 'Stage', lat: 48.88417, lon: 2.3325 },
      { name: 'Place des Vosges', kind: 'Square', lat: 48.85556, lon: 2.36556 },
    ],
  },
  {
    lat: 35.68, lon: 139.75, list: [
      { name: 'Shibuya Crossing', kind: 'Square', lat: 35.6595, lon: 139.70056 },
      { name: 'Tokyo Tower', kind: 'Tower', lat: 35.65861, lon: 139.74556 },
      { name: 'Sensō-ji', kind: 'Temple', lat: 35.71418, lon: 139.79669, look: 4, exact: true, up: 6, yard: 125 },
      { name: 'Tokyo Skytree', kind: 'Tower', lat: 35.7101, lon: 139.8107 },
      { name: 'Tokyo Station', kind: 'Landmark', lat: 35.68083, lon: 139.76694 },
      { name: 'Meiji Shrine', kind: 'Temple', lat: 35.6742, lon: 139.699, look: 5, exact: true, yard: 260 },
      { name: 'Akihabara', kind: 'Neighborhood', lat: 35.69833, lon: 139.77306 },
      { name: 'Kabukichō', kind: 'Neighborhood', lat: 35.695, lon: 139.705 },
      { name: 'Zōjō-ji', kind: 'Temple', lat: 35.65735, lon: 139.7493, look: 284, exact: true, up: 5, yard: 110 },
      { name: 'Ginza', kind: 'Neighborhood', lat: 35.67122, lon: 139.76501 },
    ],
  },
  {
    lat: 51.507, lon: -0.12, list: [
      { name: 'Big Ben', kind: 'Tower', lat: 51.5007, lon: -0.1245 },
      { name: 'Tower Bridge', kind: 'Bridge', lat: 51.50465, lon: -0.0783, look: 64, exact: true },
      { name: 'Buckingham Palace', kind: 'Palace', lat: 51.50083, lon: -0.14194 },
      { name: 'St Paul’s Cathedral', kind: 'Church', lat: 51.51395, lon: -0.1012, look: 88 },
      { name: 'Trafalgar Square', kind: 'Square', lat: 51.5074, lon: -0.12795, look: 355, exact: true, up: 8 },
      { name: 'London Eye', kind: 'Landmark', lat: 51.5033, lon: -0.1194 },
      { name: 'Piccadilly Circus', kind: 'Square', lat: 51.51, lon: -0.13444 },
      { name: 'The Shard', kind: 'Tower', lat: 51.5075, lon: -0.0815, look: 224, exact: true, up: 7 },
      { name: 'Covent Garden', kind: 'Market', lat: 51.5125, lon: -0.1225 },
      { name: 'Royal Albert Hall', kind: 'Stage', lat: 51.5011, lon: -0.1774 },
    ],
  },
  {
    lat: 52.37, lon: 4.89, list: [
      { name: 'Rijksmuseum', kind: 'Museum', lat: 52.36, lon: 4.8853 },
      { name: 'Anne Frank House', kind: 'Museum', lat: 52.37525, lon: 4.88432 },
      { name: 'Dam Square', kind: 'Square', lat: 52.3731, lon: 4.8928 },
      { name: 'Westerkerk', kind: 'Church', lat: 52.37444, lon: 4.88361 },
      { name: 'Magere Brug', kind: 'Bridge', lat: 52.36361, lon: 4.9025 },
      { name: 'Vondelpark', kind: 'Park', lat: 52.358, lon: 4.868 },
      { name: 'Concertgebouw', kind: 'Stage', lat: 52.3563, lon: 4.8791 },
      { name: 'Jordaan', kind: 'Neighborhood', lat: 52.37639, lon: 4.88167 },
      { name: 'Centraal Station', kind: 'Landmark', lat: 52.37833, lon: 4.9 },
      { name: 'De Gooyer Windmill', kind: 'Landmark', lat: 52.3668, lon: 4.9264 },
    ],
  },
  {
    lat: -22.94, lon: -43.19, list: [
      { name: 'Copacabana', kind: 'Beach', lat: -22.9716, lon: -43.1833, look: 38 },
      { name: 'Ipanema', kind: 'Beach', lat: -22.98685, lon: -43.2035, look: 262 },
      { name: 'Sugarloaf Mountain', kind: 'Viewpoint', lat: -22.9546, lon: -43.1669, look: 65, up: 8 },
      { name: 'Maracanã', kind: 'Stadium', lat: -22.9122, lon: -43.2303 },
      { name: 'Escadaria Selarón', kind: 'Street', lat: -22.91432, lon: -43.17895 },
      { name: 'Lapa Arches', kind: 'Monument', lat: -22.91259, lon: -43.17985 },
      { name: 'Museum of Tomorrow', kind: 'Museum', lat: -22.8944, lon: -43.1794 },
      { name: 'Theatro Municipal', kind: 'Stage', lat: -22.90922, lon: -43.17649 },
      { name: 'Lagoa', kind: 'Water', lat: -22.9793, lon: -43.21, look: 0, exact: true, up: 3 },
      { name: 'Christ the Redeemer', kind: 'Monument', lat: -22.95191, lon: -43.21018, look: 262, exact: true, up: 20 },
    ],
  },
  {
    lat: 22.3, lon: 114.17, list: [
      { name: 'Clock Tower', kind: 'Tower', lat: 22.29368, lon: 114.16936 },
      { name: 'Bank of China Tower', kind: 'Tower', lat: 22.27917, lon: 114.16139 },
      { name: 'Man Mo Temple', kind: 'Temple', lat: 22.284196, lon: 114.150184, look: 201, exact: true, up: 8, yard: 48 },
      { name: 'Temple Street', kind: 'Market', lat: 22.30589, lon: 114.16987 },
      { name: 'Mong Kok', kind: 'Neighborhood', lat: 22.3225, lon: 114.17056 },
      { name: 'Wong Tai Sin Temple', kind: 'Temple', lat: 22.342, lon: 114.1937, look: 0, exact: true, yard: 150 },
      { name: 'Avenue of Stars', kind: 'Street', lat: 22.294, lon: 114.1757, look: 128, exact: true },
      { name: 'ICC Tower', kind: 'Tower', lat: 22.3034, lon: 114.1602 },
      { name: 'Victoria Peak', kind: 'Viewpoint', lat: 22.278192, lon: 114.146855, look: 45, exact: true, up: 15, lift: 3 },
      { name: 'Nan Lian Garden', kind: 'Park', lat: 22.33909, lon: 114.20477 },
    ],
  },
  {
    lat: -33.925, lon: 18.42, list: [
      { name: 'V&A Waterfront', kind: 'Water', lat: -33.90306, lon: 18.42278 },
      { name: 'Bo-Kaap', kind: 'Neighborhood', lat: -33.92083, lon: 18.41528 },
      { name: 'Signal Hill', kind: 'Viewpoint', lat: -33.91778, lon: 18.40278 },
      { name: 'Castle of Good Hope', kind: 'Castle', lat: -33.9259, lon: 18.4278 },
      { name: 'Camps Bay', kind: 'Beach', lat: -33.9508, lon: 18.3778 },
      { name: 'Cape Town Stadium', kind: 'Stadium', lat: -33.9034, lon: 18.4111 },
      { name: 'City Hall', kind: 'Landmark', lat: -33.92528, lon: 18.42389 },
      { name: 'Company’s Garden', kind: 'Park', lat: -33.92778, lon: 18.41694 },
      { name: 'Green Point', kind: 'Neighborhood', lat: -33.905, lon: 18.4035 },
      { name: 'Table Mountain Cableway', kind: 'Viewpoint', lat: -33.9463, lon: 18.4115, look: 212, exact: true, up: 6 },
    ],
  },
  ...added.map(({ start, stops }) => ({ lat: start.lat, lon: start.lon, list: stops })),
];
/** Neighbouring towns can both be in range. Prefer the nearer centre, then try outlying sights. */
export function stopsNear(lat: number, lon: number): Stop[] {
  let nearest = 0.15, list: Stop[] | undefined;
  for (const s of STOPS) {
    const d = Math.hypot(s.lat - lat, s.lon - lon);
    if (d < nearest) { nearest = d; list = s.list; }
  }
  return list ?? STOPS.find((s) => s.list.some((t) => Math.hypot(t.lat - lat, t.lon - lon) < 0.012))?.list ?? [];
}
/** The same for a place that somebody asked for. A town next to a big city has its own name and its own places. */
export function stopsOf(p: Place): Stop[] {
  // A jump to a sight may cross into the next town. Keep the original list of sights.
  const own = added.find(({ start }) => start.name === p.name && start.cc === p.cc && distance(start, p) < 30000);
  if (own) return own.stops;
  const list = stopsNear(p.lat, p.lon);
  return !p.town || CITIES.some((c) => c.name === p.name) || list.some((s) => distance(s, p) < 1500) ? list : [];
}

interface Photon { features: { geometry: { coordinates: [number, number] }; properties: Partial<Record<'name' | 'housenumber' | 'street' | 'district' | 'city' | 'state' | 'country' | 'countrycode' | 'county' | 'osm_key' | 'osm_value', string>> & { extent?: number[] } }[] }

/** The town and country of a point. The country decides the side of the road, the units and what the houses look like. */
export async function whereIs(lat: number, lon: number, signal: AbortSignal): Promise<{ name: string; cc: string } | null> {
  const r = await fetch(`https://photon.komoot.io/reverse?lang=en&lat=${lat}&lon=${lon}`, { signal });
  if (!r.ok) return null;
  const p = ((await r.json()) as Photon).features[0]?.properties;
  return p ? { name: p.city ?? p.county ?? p.name ?? '', cc: (p.countrycode ?? '').toLowerCase() } : null;
}

/** Looks a place up by name: a city, a neighbourhood or a street address. */
export async function search(text: string, signal: AbortSignal): Promise<(Place & { detail: string })[]> {
  const point = /^\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (point && Math.abs(+point[1]) <= 85 && Math.abs(+point[2]) <= 180) {
    const at = await whereIs(+point[1], +point[2], signal).catch((e) => { if (signal.aborted) throw e; return null; });
    return [{ name: at?.name || 'This point', detail: `${point[1]}, ${point[2]}`, lat: +point[1], lon: +point[2], cc: at?.cc ?? '' }];
  }
  const r = await fetch(`https://photon.komoot.io/api/?limit=7&lang=en&q=${encodeURIComponent(text)}`, { signal });
  if (!r.ok) throw new Error(`search ${r.status}`);
  // A city outranks a station named for it. A neighbourhood needn't hide the lake or park it is named for.
  const all = ((await r.json()) as Photon).features;
  const town = ({ properties: p }: Photon['features'][0]) => p.osm_key === 'boundary' || (p.osm_key === 'place' && /^(city|town|village|hamlet|municipality)$/.test(p.osm_value ?? ''));
  const towns = new Set(all.filter(town).map((f) => f.properties.name?.toLowerCase()));
  const list = all.filter((f) => town(f) || !towns.has(f.properties.name?.toLowerCase()));
  const seen = new Set<string>(), out: (Place & { detail: string })[] = [];
  for (const f of list) {
    const p = f.properties, [lon, lat] = f.geometry.coordinates;
    const name = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ');
    if (!name || Math.abs(lat) > 80) continue;
    const detail = [p.name && p.street, p.city !== name && p.city, p.state !== name && p.state, p.country !== name && p.country].filter(Boolean).join(', ');
    if (seen.has(name + detail)) continue;
    seen.add(name + detail);
    out.push({ name, detail, lat, lon, cc: (p.countrycode ?? '').toLowerCase(), ...(kindOf(p) === 'Neighborhood' ? { town: true } : { result: destination(f, name) }) });
  }
  return out;
}

/** Something that was looked up around the rider. detail: the street or the neighbourhood, to tell two of a name apart. */
export interface Nearby extends Stop { detail: string }
/** What it is decides how one gets there: onto the street, right into the park, or in front of the house. */
function kindOf({ osm_key: k, osm_value: v = '' }: Photon['features'][number]['properties']): Kind {
  if (k === 'place' && v === 'square') return 'Square';
  if (k === 'highway') return /stop|platform/.test(v) ? 'Address' : 'Street';
  if (k === 'boundary' || (k === 'place' && !/house|square/.test(v))) return 'Neighborhood';
  if (/^(park|garden|nature_reserve|common|golf_course|recreation_ground|playground|cemetery|wood|forest)$/.test(v)) return 'Park';
  return v === 'beach' ? 'Beach' : k === 'water' || k === 'waterway' || /^(water|bay|strait)$/.test(v) ? 'Water' : 'Address';
}
function destination({ properties: p, geometry: { coordinates: [lon, lat] } }: Photon['features'][number], name: string): Stop {
  const shop = p.osm_key === 'shop' || /^(cafe|restaurant|fast_food|bar|pub|ice_cream|pharmacy)$/.test(p.osm_value ?? '');
  const bounds = Array.isArray(p.extent) && p.extent.length === 4 && p.extent.every(Number.isFinite) ? p.extent : undefined;
  return { name, lat, lon, kind: kindOf(p), site: { street: p.street, shop, bounds } };
}
/** Sorts what the search has answered: no place twice, and not every piece of the same street. */
export function sift(features: Photon['features']): Nearby[] {
  const out: Nearby[] = [];
  for (const f of features) {
    const { properties: p, geometry: { coordinates: [lon, lat] } } = f;
    const address = [p.housenumber, p.street].filter(Boolean).join(' '), name = p.name ?? address, kind = kindOf(p);
    const parts = [p.name && kind === 'Address' && address, p.district, p.city].filter((s): s is string => !!s && s !== name), detail = parts.join(', ');
    if (!name || out.some((o) => o.name === name && (o.detail === detail || distance(o, { lat, lon }) < 700))) continue;
    out.push({ ...destination(f, name), detail, everyday: parts[0] ?? '' });
  }
  return out;
}
/** Looks up a place around a point by its name: a shop, a park, a street or an address, up to so many metres away. */
export async function around(text: string, at: { lat: number; lon: number }, reach: number, signal: AbortSignal): Promise<Nearby[]> {
  const n = reach / 111320, e = n / Math.cos((at.lat * Math.PI) / 180), box = [at.lon - e, at.lat - n, at.lon + e, at.lat + n].map((v) => v.toFixed(4)).join();
  // Roughly where the city is will do.
  const r = await fetch(`https://photon.komoot.io/api/?limit=12&lang=en&zoom=12&lat=${at.lat.toFixed(2)}&lon=${at.lon.toFixed(2)}&bbox=${box}&q=${encodeURIComponent(text)}`, { signal });
  if (!r.ok) throw new Error(`search ${r.status}`);
  return sift(((await r.json()) as Photon).features);
}

/** The address of the page says where you are: #47.61055,-122.33735,239,us,Seattle. With "to" as the bearing it names something to look at, with 239! the very spot to stand on, and with 239!top that spot up on a bridge. */
export function readHash(hash: string): Place | null {
  let text: string;
  try { text = decodeURIComponent(hash.replace(/^#/, '')); } catch { return null; } // a link that was cut off or mangled
  const [lat, lon, bearing, cc, ...name] = text.split(','), [look, ...offset] = (bearing ?? '').split('~');
  const a = parseFloat(lat), b = parseFloat(lon), c = parseFloat(look);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 85 || Math.abs(b) > 180) return null;
  const p: Place = { lat: a, lon: b, look: Number.isFinite(c) ? c : undefined, ...(look === 'to' ? { see: true } : look === 'town' ? { town: true } : /^(-?[\d.]+)?!(top)?$/.test(look) ? { exact: true, ...(look.endsWith('top') ? { top: true } : {}) } : {}), cc: /^[a-z]{2}$/i.test(cc ?? '') ? cc : '', name: name.join(',').slice(0, 60) || 'Somewhere' };
  const [x, z, up] = offset.map(Number);
  if (p.exact && p.look !== undefined && offset.length === 3 && Math.hypot(x, z) <= 1000 && Math.abs(up) <= 90) p.aim = [x, z, up];
  return p;
}
export function writeHash(p: Place): string {
  // A metre more or less puts somebody on the wrong side of a wall.
  const at = (v: number) => v.toFixed(p.exact ? 6 : 5), aim = p.aim ? '~' + p.aim.map((v) => +v.toFixed(2)).join('~') : '';
  const exact = p.exact ? `!${p.top ? 'top' : ''}${aim}` : '';
  return `#${at(p.lat)},${at(p.lon)},${p.look !== undefined ? Math.round(p.look) + exact : p.see ? 'to' : p.town ? 'town' : exact},${p.cc},${encodeURIComponent(p.name)}`;
}
