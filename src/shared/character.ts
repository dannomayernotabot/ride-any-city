import type { Region, Terraced } from './region';

// What makes a city look like itself and no map says: the brick of Bogotá, the limestone of Jerusalem, the stucco of Phoenix.
// Written from general knowledge. The lists for whole countries in region.ts apply wherever nothing is said here.

type Look = Partial<Pick<Region, 'walls' | 'bricks' | 'roofs' | 'brick' | 'glass' | 'modern' | 'piers' | 'rows' | 'homes' | 'hip' | 'attic' | 'crest' | 'steps' | 'porch' | 'balconies' | 'gable' | 'fall' | 'palm' | 'conifer' | 'shutters' | 'pale' | 'stone' | 'stately' | 'stones' | 'tall' | 'bare' | 'cornices' | 'tiled' | 'bays' | 'garages' | 'bold' | 'setts' | 'slabs' | 'pebbles' | 'bricked' | 'blocks' | 'terraces' | 'lamps'>>;

/** The Olympic Sculpture Park: its land runs from Western Avenue over Elliott Avenue and the railway down to the shore. Only the land, the path and empty bases are here: the works on them belong to their artists. */
const SCULPTURES: Terraced = {
  lat: 47.6164, lon: -122.3553,
  strips: [
    [122, 7, 16.9, 97, 25, 16, 3.2], [96.6, 29.5, 16, 48.5, 0.8, 16, 11], [48.5, 0.8, 16, -25.4, -43.2, 14.5, 11], [-45.7, -63.9, 14.5, -68.24, -41.85, 14.5, 34, 2],
    [-108.2, -50.3, 14.5, -62.1, -3, 14.5, 22.75, 1], [-62.1, -3, 14.5, -7, 53.5, 13.4, 22.75, 1], [-7, 53.5, 13.4, 38.3, 100, 6.6, 22.75], [-23.4, 57, 13.4, -10.9, 112, 13.2, 7, 2], [-5.9, 120.9, 13.2, -28.3, 97.9, 13.2, 7], [-28.3, 97.9, 13.2, -109.9, 14.2, 5.9, 7],
  ],
  streets: [[12, 66, 77, 8.2, 7, 19, 8.3, -88, -83, 8.6, -106, -102, 8.8]],
  paths: [
    [2.9, 122, 7, 100, 23, 84, 20.8, -34, -48.8, -72.5, -65, -24.5, 52.5, -11.3, 111.5, -36.7, 89.4, -109.9, 14.2, -118, 6.5, -148, -25, -176, -50, -181, -54],
    [1.9, 64, 91, 44, 90, 20, 72, -14, 46, -29, 42],
  ],
  plinths: [
    [70, 7, 4.2, 2.6, 0.35, 31], [27, -21, 3, 3, 0.4, 31], [60, 50, 5, 3.4, 0.25, 46], [-16, -56, 1.6, 1.6, 0.8, 31], [17, -35, 2.4, 2.4, 0.5, 31], [-39, -72, 2, 2, 0.7, 31], [-20, -82, 5.5, 3, 0.22, 20],
    [-66, -20, 3.6, 3.6, 0.4, 46], [-58, 14, 6, 3, 0.3, 46], [4, 80, 2.6, 2.6, 0.55, 46], [35, 88, 4.4, 4.4, 0.35, 46], [-88, -46, 2.2, 2.2, 0.5, 46],
    // Low walls in the grass below the pavilion, one behind the other, for sitting.
    ...[0, 1, 2, 3, 4].flatMap((k) => [-1, 1].map((s) => [53.6 - 3.1 * k + s * 3.4, -23.2 - 2.55 * k - s * 4.05, 9.6, 0.5, 0.42, -50])),
  ],
};

// Shares of the small houses with boards, with shingles, with brick; the rest is plastered.
const WOOD: Look['homes'] = [0.72, 0.16, 0.08], BRICKY: Look['homes'] = [0.3, 0.05, 0.6], STUCCO: Look['homes'] = [0.08, 0, 0.06], PLASTER: Look['homes'] = [0, 0, 0.03];
const RED = [0x8a4433, 0x7a3b2e, 0x964f3c, 0x6d3a30, 0x9b5a44], BUFF = [0xb69468, 0xa98357, 0xc0a47c, 0x8f5a41, 0x9c6a4c, 0x7e4a38], BROWN = [0x6e4a3a, 0x7b5644, 0x5f4034, 0x84604c, 0x8d6e58], STOCK = [0x9d8a63, 0x8c7a58, 0xa9966e, 0x7a6a50, 0x8e5a44];
const LIMESTONE = [0xcfc3a8, 0xbfb397, 0xd8cdb6, 0xb3a88f, 0xc7b899, 0xa79c88], SAND = [0xd9bf94, 0xcfae80, 0xe3cda6, 0xc79f70, 0xdcc6a0], WHITE = [0xf2efe6, 0xebe6d9, 0xf6f3ec, 0xe2ddd0, 0xefe9dc], OCHRE = [0xd8b68a, 0xcda27c, 0xdfc49c, 0xc99a7c, 0xe4d2ac, 0xd9b498, 0xbf8b72];
const PASTEL = [0xf0dfb8, 0xe9c9a4, 0xcfdcd0, 0xe6d3c6, 0xb9cdd6, 0xf1ead8, 0xe3bfae, 0xd6d3b4], CARIB = [0xf0c96a, 0xe58f6b, 0x7fb9b0, 0xe9a6a0, 0x9cc48a, 0x86a9cf, 0xf3ead2, 0xd9745c], CONCRETE = [0xc2beb4, 0xaeaaa1, 0xd2cec4, 0x9b978f, 0xb9b1a2, 0xdad6cb];
const PORTLAND = [0xcdc7b8, 0xc2bbab, 0xd6d1c3, 0xb8b2a4, 0xcfc5b0], TRAVERTINE = [0xd9cdb4, 0xcfc2a8, 0xe0d6c0], CREAM = [0xe6dfcc, 0xe9e3d4, 0xe0d8c4, 0xd9d0bb];
const TILE = [0xa9583a, 0xb5653f, 0x9c5038, 0xbd7450], SLATE = [0x4c5157, 0x565b60, 0x434a50, 0x62605e], ZINC = [0x7c868f, 0x6e7982, 0x88919a];

const AT: [number, number, number, Look][] = [
  // North America
  [42.35, -83.08, 0.45, { brick: 0.72, bricks: BUFF, walls: LIMESTONE, glass: 0.16, piers: 0.75, modern: 0.12, homes: BRICKY, hip: 0.4, porch: 0.85, rows: 0.12, stately: 0.5, tall: 0.3 }], // Detroit
  [41.88, -87.7, 0.5, { brick: 0.72, bricks: BUFF, walls: LIMESTONE, glass: 0.42, piers: 0.6, modern: 0.25, homes: [0.22, 0.05, 0.66], hip: 0.55, porch: 0.6, rows: 0.8, stone: 0.6, stately: 0.6, tall: 0.12, bays: 0.35 }], // Chicago
  [40.75, -73.97, 0.45, { bricks: [...RED, ...BROWN], walls: [0x6e4a3a, 0x7b5644, 0x8d6e58, 0xb9a88f, 0xd3cab8, 0x5f4034, 0x9a8f80, 0xc4b59c], glass: 0.32, piers: 0.62, modern: 0.2, brick: 0.62, stone: 0.5, stately: 0.4, tall: 0.45 }], // New York
  [42.36, -71.07, 0.35, { brick: 0.78, bricks: RED, walls: LIMESTONE, glass: 0.35, piers: 0.5, modern: 0.3, homes: [0.55, 0.35, 0.06], rows: 0.75, gable: 0.8, shutters: [0.02, 0.35], stately: 0.45, bays: 0.4 }], // Boston
  [39.95, -75.16, 0.35, { brick: 0.85, bricks: RED, glass: 0.36, piers: 0.6, homes: [0.1, 0, 0.8], rows: 0.9, porch: 0.35, shutters: [0.02, 0.4], stately: 0.4, tall: 0.3, bays: 0.1 }], // Philadelphia
  [39.29, -76.61, 0.3, { brick: 0.8, bricks: RED, glass: 0.3, piers: 0.5, homes: [0.2, 0.05, 0.7], rows: 0.92, porch: 0.3, stately: 0.4, bays: 0.1 }], // Baltimore
  [38.9, -77.03, 0.3, { brick: 0.6, bricks: RED, walls: LIMESTONE, glass: 0.4, piers: 0.55, modern: 0.35, homes: [0.15, 0, 0.75], rows: 0.85, porch: 0.45, shutters: [0.02, 0.35], stone: 0.6, stately: 0.85, bays: 0.2 }], // Washington
  [40.44, -79.98, 0.3, { brick: 0.75, bricks: [...RED, ...BUFF], walls: LIMESTONE, glass: 0.35, piers: 0.6, homes: BRICKY, rows: 0.5, hip: 0.4 }], // Pittsburgh
  [41.5, -81.69, 0.4, { brick: 0.65, bricks: BUFF, walls: LIMESTONE, glass: 0.25, piers: 0.65, homes: WOOD, porch: 0.8 }], // Cleveland
  [38.63, -90.22, 0.35, { brick: 0.88, bricks: RED, walls: LIMESTONE, glass: 0.25, piers: 0.6, homes: [0.05, 0, 0.9], rows: 0.5, hip: 0.5 }], // St. Louis
  [39.1, -84.51, 0.3, { brick: 0.8, bricks: RED, glass: 0.3, piers: 0.6, homes: [0.25, 0, 0.65], rows: 0.6 }], // Cincinnati
  [43.04, -87.92, 0.3, { brick: 0.75, bricks: [0xcdb584, 0xc2a670, 0xd6c295, ...RED], glass: 0.3, piers: 0.5, homes: WOOD, porch: 0.7 }], // Milwaukee, the Cream City
  [44.97, -93.25, 0.4, { brick: 0.6, bricks: BUFF, glass: 0.5, piers: 0.4, modern: 0.4, homes: [0.55, 0.05, 0.1], porch: 0.6 }], // Minneapolis
  [43.66, -79.39, 0.4, { brick: 0.72, bricks: [...RED, 0xc2a478], glass: 0.72, piers: 0.25, modern: 0.35, homes: [0.05, 0, 0.88], rows: 0.6, porch: 0.7, tall: 0.15, bays: 0.3 }], // Toronto
  [45.51, -73.58, 0.35, { brick: 0.78, bricks: [...RED, ...BROWN], walls: [0x9a968d, 0x8a867d, 0xb0aa9e], glass: 0.45, homes: [0.05, 0, 0.85], rows: 0.9, balconies: 0.6, gable: 0.4, stone: 0.7 }], // Montreal
  [49.27, -123.1, 0.3, { brick: 0.25, glass: 0.86, modern: 0.6, homes: [0.5, 0.2, 0.04], porch: 0.5, balconies: 0.35, conifer: 0.4 }], // Vancouver
  [47.61, -122.33, 0.4, { brick: 0.36, bricks: [...RED, ...BROWN], glass: 0.62, piers: 0.3, modern: 0.62, homes: WOOD, hip: 0.2, porch: 0.7, rows: 0.02, slabs: 0.42, pebbles: true, bricked: [[47.6094, -122.3419, 150, 3], [47.6005, -122.3331, 100, 3], [47.6015, -122.3335, 320, 2]], blocks: [[47.60935, -122.33135, 85, -0.52]], terraces: [SCULPTURES],
    // The city's standard for street lights is 4000 K, a neutral white. The old globes downtown got warm LEDs of 2700 K, tried out first in Pioneer Square and at Pike Place: powerlines.seattle.gov, 16 March 2021. Highways belong to the state, which allows only 3000 K: WSDOT, Approved LED Luminaires, 13 January 2025.
    lamps: { hue: [1, 0.82, 0.6], shops: [1, 0.46, 0.13], warm: [[47.6015, -122.3335, 320], [47.6094, -122.3419, 150]] } }], // Seattle: Pike Place, Occidental Mall and the alleys of Pioneer Square; Freeway Park
  [45.52, -122.66, 0.35, { brick: 0.45, bricks: RED, glass: 0.45, piers: 0.35, modern: 0.5, homes: WOOD, porch: 0.8, rows: 0.02 }], // Portland
  [37.77, -122.38, 0.24, { walls: PASTEL, brick: 0.08, glass: 0.46, piers: 0.5, modern: 0.25, homes: [0.5, 0.08, 0.02], rows: 0.85, porch: 0.05, gable: 0.15, palm: 0.12, fall: 0.12, bays: 0.85, garages: 0.75, bare: 0.08, stone: 0.05, bricked: [[37.8021, -122.4188, 8, 2]] }], // San Francisco and Oakland: the crooked block of Lombard Street
  [34.05, -118.3, 0.7, { walls: [...WHITE, ...SAND, 0xd8b79a], roofs: [...TILE, 0x6a625a, 0x7a7168], brick: 0.12, glass: 0.55, piers: 0.35, modern: 0.4, homes: STUCCO, hip: 0.45, gable: 0.6, porch: 0.2, palm: 0.5, fall: 0.05, bare: 0.5, cornices: 0.45 }], // Los Angeles
  [32.75, -117.15, 0.4, { walls: [...WHITE, ...SAND], roofs: TILE, brick: 0.1, glass: 0.6, modern: 0.45, homes: STUCCO, porch: 0.2, palm: 0.5, fall: 0.04, bare: 0.5, cornices: 0.45 }], // San Diego
  [36.14, -115.15, 0.4, { walls: SAND, roofs: TILE, brick: 0.03, glass: 0.6, modern: 0.4, homes: [0, 0, 0], hip: 0.6, porch: 0.1, palm: 0.7, fall: 0, bare: 0.8, cornices: 0.3 }], // Las Vegas
  [33.45, -112.05, 0.6, { walls: SAND, roofs: TILE, brick: 0.12, glass: 0.6, modern: 0.4, homes: [0, 0, 0.15], hip: 0.5, porch: 0.2, palm: 0.5, fall: 0, bare: 0.8, cornices: 0.3 }], // Phoenix
  [35.4, -106.3, 0.9, { walls: [0xc49a72, 0xb98a62, 0xd2ac84, 0xa97c58], brick: 0.04, glass: 0.3, modern: 0.1, homes: [0, 0, 0], gable: 0.15, porch: 0.3, fall: 0.2, bare: 0.9, cornices: 0.05, stone: 0, bold: 0.44 }], // Santa Fe and Albuquerque
  [39.74, -104.98, 0.4, { brick: 0.7, bricks: RED, glass: 0.55, modern: 0.5, homes: [0.2, 0.02, 0.7], porch: 0.6 }], // Denver
  [40.76, -111.89, 0.4, { brick: 0.6, bricks: RED, glass: 0.5, modern: 0.4, homes: [0.2, 0, 0.7], porch: 0.4 }], // Salt Lake City
  [30.27, -97.74, 0.35, { walls: LIMESTONE, brick: 0.3, glass: 0.72, modern: 0.6, homes: [0.6, 0, 0.25], porch: 0.6, fall: 0.08 }], // Austin
  [32.78, -96.8, 0.6, { brick: 0.6, glass: 0.7, modern: 0.4, homes: [0.2, 0, 0.75], hip: 0.6, porch: 0.35, fall: 0.15 }], // Dallas
  [29.76, -95.37, 0.6, { brick: 0.4, glass: 0.72, modern: 0.4, homes: [0.35, 0, 0.55], hip: 0.6, porch: 0.35, palm: 0.12, fall: 0.05 }], // Houston
  [29.95, -90.08, 0.3, { walls: PASTEL, brick: 0.3, glass: 0.4, homes: [0.86, 0, 0.03], hip: 0.4, porch: 0.95, balconies: 0.65, palm: 0.2, fall: 0.03, shutters: [0.65, 0.6], stone: 0.05, bold: 0.42 }], // New Orleans
  [25.8, -80.2, 0.45, { walls: [...WHITE, 0xf3dccb, 0xd9e8e2, 0xf5e6b8], roofs: TILE, brick: 0.02, glass: 0.62, modern: 0.6, homes: [0, 0, 0], hip: 0.6, porch: 0.15, balconies: 0.5, palm: 0.75, fall: 0, bare: 0.7, cornices: 0.15, stone: 0 }], // Miami
  [33.76, -84.39, 0.4, { brick: 0.55, glass: 0.65, modern: 0.45, homes: [0.45, 0.02, 0.45], porch: 0.75, fall: 0.3 }], // Atlanta
  [32.45, -80.5, 0.8, { walls: PASTEL, brick: 0.4, bricks: [0xa86b4f, 0x9b6048, 0xb57e60], glass: 0.1, homes: [0.8, 0, 0.12], porch: 0.9, balconies: 0.35, palm: 0.35, fall: 0.03, shutters: [0.6, 0.5], stone: 0.05, bold: 0.4 }], // Charleston and Savannah
  [21.31, -157.85, 0.3, { walls: WHITE, brick: 0.02, glass: 0.4, modern: 0.4, homes: [0.6, 0, 0], balconies: 0.6, palm: 0.7, fall: 0, bare: 0.8, cornices: 0.15 }], // Honolulu
  [19.42, -99.15, 0.4, { walls: [...CARIB, ...SAND, 0x8f3f34, 0xb5a58c], brick: 0.12, glass: 0.45, modern: 0.3, homes: PLASTER, gable: 0.05, balconies: 0.35, palm: 0.1, fall: 0, bold: 0.5 }], // Mexico City
  [23.12, -82.38, 0.3, { walls: CARIB, brick: 0.02, glass: 0.05, piers: 0.3, modern: 0, homes: PLASTER, gable: 0.05, balconies: 0.85, palm: 0.5, fall: 0, shutters: [0.5, 0.4], bare: 0.2, cornices: 0.7, bold: 0.58 }], // Havana
  // South America
  [4.65, -74.08, 0.4, { brick: 0.88, bricks: [0xa5532f, 0x9c4c2c, 0xb0623c, 0x8f4a30], glass: 0.25, modern: 0.3, homes: [0, 0, 0.75], gable: 0.3, palm: 0.05, fall: 0, tall: 0.8 }], // Bogotá
  [6.24, -75.57, 0.3, { brick: 0.85, bricks: [0xb0623c, 0xa5532f, 0xbd7450], glass: 0.15, homes: [0, 0, 0.8], gable: 0.2, balconies: 0.6, fall: 0, tall: 0.85 }], // Medellín
  [10.42, -75.54, 0.2, { walls: CARIB, brick: 0.02, homes: PLASTER, balconies: 0.7, roofs: TILE, palm: 0.6, fall: 0, shutters: [0.3, 0.2], bold: 0.56 }], // Cartagena
  [-13.52, -71.97, 0.2, { walls: [...WHITE, 0xc9a27c, 0xb98a62], roofs: TILE, brick: 0.15, homes: PLASTER, gable: 0.85, balconies: 0.35, palm: 0, fall: 0 }], // Cusco
  [-22.93, -43.25, 0.5, { walls: [...WHITE, ...CONCRETE, 0xe9d3b4], brick: 0.1, bricks: [0xb0623c, 0xa5532f], glass: 0.3, modern: 0.35, homes: PLASTER, gable: 0.2, balconies: 0.6, palm: 0.45, fall: 0 }], // Rio de Janeiro
  [-23.56, -46.64, 0.5, { walls: [...CONCRETE, ...WHITE], brick: 0.12, glass: 0.35, modern: 0.4, homes: PLASTER, gable: 0.4, roofs: TILE, balconies: 0.5, palm: 0.15, fall: 0 }], // São Paulo
  [-34.61, -58.42, 0.4, { walls: [...LIMESTONE, ...WHITE], brick: 0.15, glass: 0.25, modern: 0.3, homes: PLASTER, gable: 0.1, balconies: 0.85, attic: 0.12, palm: 0.05, fall: 0.15, stone: 0.3, bare: 0.35, cornices: 0.8 }], // Buenos Aires
  // Britain and Ireland
  [51.51, -0.12, 0.45, { brick: 0.68, bricks: STOCK, walls: CREAM, roofs: SLATE, glass: 0.62, piers: 0.3, modern: 0.25, homes: [0, 0, 0.75], rows: 0.95, attic: 0.35, porch: 0.1, stones: PORTLAND, stone: 0.35, stately: 0.85, tall: 0.06, bays: 0.35 }], // London
  [55.9, -3.7, 0.75, { brick: 0.04, walls: [0xb29c78, 0xa08c6c, 0x8d7b62, 0xbfa884, 0x9b6a54], roofs: SLATE, glass: 0.3, homes: [0, 0, 0.05], rows: 0.1, attic: 0.6, stone: 0.95, stately: 0.95, bays: 0.4, setts: [5, 14, 0.5, 0x6f6b67] }], // Edinburgh and Glasgow
  [53.45, -2.4, 0.9, { brick: 0.88, bricks: [0x8f3f2e, 0x9a4836, 0x7c382c, 0xa55842], roofs: SLATE, glass: 0.45, homes: [0, 0, 0.92], rows: 0.95, attic: 0.25, stone: 0.3, tall: 0.3 }], // Manchester and Liverpool
  [51.42, -2.45, 0.3, { brick: 0.1, walls: [0xd9c08c, 0xcfb47e, 0xe2cc9c], roofs: SLATE, homes: [0, 0, 0.2], rows: 0.15, attic: 0.45, stone: 0.9, bays: 0.4 }], // Bath and Bristol
  [51.75, -1.26, 0.15, { brick: 0.3, walls: [0xd6bd88, 0xcbb07a, 0xdec89a], roofs: SLATE, homes: [0, 0, 0.6], attic: 0.4, stone: 0.8 }], // Oxford
  [53.35, -6.26, 0.3, { brick: 0.72, bricks: [0x8a4a38, 0x7d4636, 0x9c5f48, 0x8c7558], roofs: SLATE, glass: 0.4, homes: [0, 0, 0.6], rows: 0.92, attic: 0.2, stones: PORTLAND, bays: 0.12 }], // Dublin
  // Continental Europe
  [48.86, 2.34, 0.35, { walls: [0xe3d7bd, 0xdacdb0, 0xe9dfca, 0xd3c5a8, 0xded1b6, 0xcdbf9f], roofs: ZINC, brick: 0.05, modern: 0.1, attic: 0.92, stone: 0.85, pale: 0.9 }], // Paris
  [45.76, 4.84, 0.2, { walls: OCHRE, roofs: TILE, brick: 0.03, attic: 0.6, stone: 0.2, pale: 0.4 }], [43.6, 1.44, 0.2, { brick: 0.6, bricks: [0xc07a5c, 0xb86f54, 0xcb8a6c], roofs: TILE, attic: 0.5, stone: 0.1, pale: 0.5, tall: 0.3 }], // Lyon, Toulouse
  [43.7, 7.27, 0.25, { walls: OCHRE, roofs: TILE, attic: 0.4, palm: 0.35, shutters: [0.7, 0.8], pale: 0.15, stone: 0.08, bold: 0.42 }], [44.84, -0.58, 0.2, { walls: LIMESTONE, roofs: SLATE, attic: 0.5, stone: 0.9 }], // Nice, Bordeaux
  [52.37, 4.9, 0.5, { brick: 0.86, bricks: [0x5a3a30, 0x6b4438, 0x4a3430, 0x7d4a3a, 0x8f5a44], walls: [...WHITE, 0x3d4a44], roofs: [0x9c5038, 0x4c5157, 0xa9583a], glass: 0.55, modern: 0.25, homes: [0, 0, 0.9], rows: 0.98, attic: 0.75, crest: 0.75, balconies: 0, stately: 0.2, tall: 0.4 }], // Amsterdam
  [51.92, 4.48, 0.3, { brick: 0.6, glass: 0.68, modern: 0.55, homes: [0, 0, 0.9], attic: 0.25 }], // Rotterdam
  [51.1, 3.9, 0.8, { brick: 0.6, bricks: [0x9a5a44, 0x8a4a38, 0xb08468], roofs: TILE, homes: [0, 0, 0.75], rows: 0.9, attic: 0.75, crest: 0.6 }], // Ghent, Bruges and Antwerp
  [55.68, 12.57, 0.3, { brick: 0.6, bricks: [0x9a4a36, 0xb98a5a, 0x8a4433, 0xc19a68], walls: [0xd9a35f, 0xc97f55, 0xe6c892, 0xb9c4c0], roofs: TILE, glass: 0.4, modern: 0.3, attic: 0.75, bold: 0.48 }], // Copenhagen
  [59.33, 18.07, 0.3, { brick: 0.12, walls: [0xe0b36a, 0xd99a5e, 0xc97f55, 0xe9cf9a, 0xd6a58a, 0xe6dcc2], roofs: [0x4c5157, 0x7a4a3a, 0x5a7a6a], attic: 0.8, bold: 0.46 }], // Stockholm
  [60.39, 5.32, 0.3, { brick: 0.08, walls: [...WHITE, 0xb5493a, 0xd9a35f, 0xe9cf9a], homes: [0.95, 0, 0], roofs: SLATE, attic: 0.6, bold: 0.58 }], [59.91, 10.75, 0.3, { brick: 0.4, walls: PASTEL, homes: [0.8, 0, 0.1], roofs: SLATE, attic: 0.55 }], // Bergen, Oslo
  [60.17, 24.94, 0.3, { brick: 0.2, walls: [0xe9d9a8, 0xd9c49a, 0xe6d3c6, 0xc9d0c4, 0xd6a58a], attic: 0.5 }], [64.14, -21.92, 0.2, { brick: 0, walls: [...WHITE, 0xb5493a, 0x5f7f96, 0x6f8f7a], roofs: [0xa8443a, 0x4a6a86, 0x4c5157, 0x5a7a5e], homes: [0.75, 0, 0], attic: 0.4, bold: 0.58 }], // Helsinki, Reykjavik
  [52.52, 13.4, 0.4, { brick: 0.06, bricks: RED, walls: [0xe6d9b8, 0xd9c8a4, 0xcfc9ba, 0xe9dfca, 0xd6bfa0, 0xc4c8c4], roofs: TILE, glass: 0.45, modern: 0.3, balconies: 0.6, attic: 0.62, stone: 0.14, stately: 0.5, stones: [0xcdbf9f, 0xc2b494, 0xd6cab0] }], // Berlin
  [53.55, 10, 0.3, { brick: 0.72, bricks: [0x7a3b2e, 0x8a4433, 0x5f3530], walls: WHITE, glass: 0.4, attic: 0.55, crest: 0.04, stately: 0.25, tall: 0.45 }], [48.14, 11.57, 0.3, { brick: 0.05, walls: [0xf0e0b4, 0xe6cf9a, 0xf2ead6, 0xd9b98a, 0xe3d3c0], roofs: TILE, attic: 0.88 }], // Hamburg, Munich
  [48.21, 16.37, 0.3, { brick: 0.04, walls: [0xe9dfc4, 0xe0d2b0, 0xefe8d6, 0xd6c8a8, 0xdcd3c4], roofs: [...TILE, 0x5a5552], attic: 0.85 }], [50.08, 14.43, 0.25, { brick: 0.03, walls: PASTEL, roofs: TILE, attic: 0.95 }], // Vienna, Prague
  [54.35, 18.65, 0.2, { brick: 0.3, bricks: [0x9a4a36, 0x8a4433], walls: PASTEL, roofs: TILE, attic: 0.7, crest: 0.7, steps: 0.1 }], // Gdańsk
  [47.5, 19.05, 0.3, { brick: 0.12, walls: [0xe0c88f, 0xd6b87c, 0xe9dcc0, 0xc9a878, 0xd9c9b0], roofs: TILE, attic: 0.75, balconies: 0.35 }], [51, 20, 1.6, { brick: 0.12, walls: PASTEL, roofs: TILE, attic: 0.6 }], // Budapest, Kraków and Warsaw
  [41.39, 2.17, 0.3, { walls: [0xd9bf94, 0xcfae80, 0xe3cda6, 0xc9a07a, 0xdcc6a0, 0xd8a58a], brick: 0.14, bricks: [0xb0704f, 0xa56448], modern: 0.25, attic: 0, balconies: 0.92, palm: 0.12, fall: 0.15, shutters: [0.35, 0.35], stone: 0.35 }], // Barcelona
  [40.42, -3.7, 0.3, { brick: 0.45, bricks: [0xb0704f, 0xa56448, 0xbd8260], walls: [...OCHRE, ...LIMESTONE], roofs: TILE, attic: 0.35, balconies: 0.88, fall: 0.2 }], [37.2, -4.8, 1.3, { walls: [...WHITE, ...WHITE, 0xe2b878], roofs: TILE, brick: 0.06, attic: 0.3, balconies: 0.75, palm: 0.35, fall: 0.02, bare: 0.35 }], // Madrid, Andalusia
  [38.72, -9.14, 0.25, { walls: [...PASTEL, 0xf0dfa0, 0xe3a89a, 0x9fbfc9, ...WHITE], roofs: TILE, brick: 0.02, attic: 0.75, balconies: 0.8, palm: 0.12, fall: 0.05, bold: 0.4 }], [41.15, -8.62, 0.2, { walls: [0x9b8f7c, 0x6f8fae, 0xd9a35f, 0xb5493a, ...WHITE], roofs: TILE, brick: 0.02, attic: 0.8, balconies: 0.8, bold: 0.44 }], // Lisbon, Porto
  [41.9, 12.48, 0.3, { walls: OCHRE, roofs: TILE, brick: 0.04, attic: 0.55, balconies: 0.3, palm: 0.08, fall: 0.08, bricks: [0xbd8e6c, 0xc79c78, 0xb5835f], stone: 0.12, stately: 0.35, stones: TRAVERTINE, bold: 0.4 }], [43.9, 11.3, 0.75, { walls: [0xe6cf9a, 0xd9b67c, 0xe9dcc0, 0xcf9a66], bricks: [0xa56448, 0xb5785a], brick: 0.15, roofs: TILE, attic: 0.85, balconies: 0.12, stone: 0.2 }], // Rome, Florence and Bologna
  [45.44, 12.33, 0.12, { walls: [0xc4664a, 0xd98f6a, 0xe2b878, 0xcf7f5f, 0xe3cda6], brick: 0.35, bricks: [0xa56448, 0xb5785a], roofs: TILE, attic: 0.9, balconies: 0.35, bold: 0.48 }], [40.84, 14.26, 0.25, { walls: [0xe2b878, 0xd98f6a, 0xc9705a, 0xe9d2a8], brick: 0.02, attic: 0.08, balconies: 0.9, palm: 0.15, bold: 0.45 }], // Venice, Naples
  [37.98, 23.73, 0.3, { walls: WHITE, brick: 0, modern: 0.1, homes: PLASTER, gable: 0.15, attic: 0, balconies: 0.96, palm: 0.12, fall: 0, shutters: [0.22, 0.4], bare: 0.7, cornices: 0.15 }], [41.02, 28.98, 0.35, { walls: [...PASTEL, 0xc9705a, 0xd9a35f, 0xcfc9ba], roofs: TILE, brick: 0.06, attic: 0.55, balconies: 0.45, palm: 0.05, fall: 0.12, bays: 0.25, bare: 0.4, cornices: 0.6 }], // Athens, Istanbul
  // Near East and Africa
  [31.78, 35.22, 0.2, { walls: [0xe3d5b4, 0xdac9a4, 0xe9dec4, 0xcfbd96], brick: 0, homes: PLASTER, gable: 0.1, attic: 0, glass: 0.15, piers: 0, balconies: 0.35, palm: 0.12, fall: 0, stone: 1, stately: 1, bare: 0, cornices: 0.25, shutters: [0.15, 0.15] }], [32.08, 34.78, 0.2, { walls: WHITE, brick: 0, homes: PLASTER, glass: 0.7, modern: 0.5, attic: 0, gable: 0.05, balconies: 0.88, palm: 0.4, fall: 0, bare: 0.85, cornices: 0.05 }], // Jerusalem, Tel Aviv
  [30.04, 31.24, 0.4, { walls: SAND, brick: 0.38, bricks: [0xa5684a, 0x96603f], homes: PLASTER, gable: 0, attic: 0, balconies: 0.6, palm: 0.4, fall: 0, bare: 0.5 }], [31.63, -8, 0.3, { walls: [0xc9785a, 0xbd6c4e, 0xd48a6a, 0xc47f5e], brick: 0, homes: PLASTER, gable: 0, attic: 0, balconies: 0.15, palm: 0.75, fall: 0, bare: 0.75, cornices: 0.2, bold: 0.5 }], // Cairo, Marrakesh
  [25, 54.8, 0.9, { walls: [...SAND, ...WHITE], brick: 0, homes: PLASTER, gable: 0.05, attic: 0, glass: 0.8, modern: 0.5, palm: 0.85, fall: 0, bare: 0.85, cornices: 0.1 }], [25.29, 51.53, 0.3, { walls: SAND, brick: 0, homes: PLASTER, gable: 0, attic: 0, glass: 0.8, modern: 0.4, palm: 0.85, fall: 0, bare: 0.85, cornices: 0.1 }], // Dubai and Abu Dhabi, Doha
  [-33.93, 18.45, 0.3, { walls: [...WHITE, ...PASTEL], brick: 0.18, homes: [0, 0, 0.12], glass: 0.4, modern: 0.3, gable: 0.5, balconies: 0.4, palm: 0.12, fall: 0.05 }], // Cape Town
  // Asia
  [28.6, 77.2, 0.5, { walls: [...CONCRETE, 0xc9785a, 0xe3cda6], brick: 0.35, bricks: [0xa5532f, 0x9c4c2c], homes: PLASTER, gable: 0, balconies: 0.7, palm: 0.05, fall: 0 }], [26.92, 75.82, 0.2, { walls: [0xcf7f62, 0xc4705a, 0xd99078, 0xe0a58a], brick: 0, homes: PLASTER, gable: 0, balconies: 0.5, fall: 0, bold: 0.44 }], // Delhi, Jaipur
  [35.68, 139.7, 0.6, { walls: [0xe6e4de, 0xd9d6ce, 0xc8c4ba, 0xb0a89c, 0xefece6, 0xbfae98, 0x8f8a82], brick: 0.16, bricks: [0x9a6a54, 0xb08a70, 0x7d5a4a], glass: 0.45, modern: 0.55, homes: [0.45, 0, 0.02], hip: 0.4, balconies: 0.55, fall: 0.3 }], // Tokyo
  [35.01, 135.76, 0.2, { walls: [0x8a6a4e, 0x6f5440, 0xe6e0d0, 0xc9bda6, 0xa58a6a], roofs: SLATE, brick: 0.04, glass: 0.1, modern: 0.25, homes: [0.55, 0, 0], gable: 0.95, hip: 0.35, balconies: 0.2, palm: 0, fall: 0.45 }], // Kyoto
  [37.55, 126.98, 0.4, { walls: CONCRETE, brick: 0.55, bricks: [0x9a4a36, 0xa55a44, 0x8a4433], glass: 0.55, modern: 0.35, homes: [0, 0, 0.75], gable: 0.4, fall: 0.4 }], [39.91, 116.4, 0.4, { walls: CONCRETE, brick: 0.35, bricks: [0x8a8780, 0x7d7a74, 0x9a968d], roofs: SLATE, glass: 0.55, homes: [0, 0, 0.7], fall: 0.3 }], // Seoul, Beijing
  [31.23, 121.47, 0.4, { walls: [...CONCRETE, ...LIMESTONE], brick: 0.32, bricks: [0x9a5a44, 0x8a4a38, 0x8a8780], roofs: TILE, glass: 0.58, modern: 0.4, fall: 0.2, stone: 0.3, stately: 0.3, tiled: 0.7, cornices: 0.35, shutters: [0.08, 0] }], [22.3, 114.17, 0.3, { walls: [...CONCRETE, 0xe3cfc0, 0xc9d6d0, 0xe9dcb8], brick: 0.02, glass: 0.38, modern: 0.35, gable: 0, palm: 0.15, fall: 0 }], // Shanghai, Hong Kong
  [1.29, 103.85, 0.3, { walls: [...WHITE, ...PASTEL], roofs: TILE, brick: 0.02, glass: 0.68, modern: 0.5, homes: PLASTER, palm: 0.4, fall: 0, tiled: 0.15, bare: 0.3, cornices: 0.5, shutters: [0.55, 0.2] }], [13.75, 100.5, 0.4, { walls: [...WHITE, ...CONCRETE, ...PASTEL], brick: 0.02, glass: 0.45, modern: 0.35, homes: PLASTER, balconies: 0.45, palm: 0.35, fall: 0, tiled: 0.4 }], // Singapore, Bangkok
  // Australia and New Zealand
  [-33.87, 151.2, 0.5, { brick: 0.62, bricks: [0x9a4a36, 0xb0704f, 0x8a4433], walls: LIMESTONE, roofs: TILE, glass: 0.62, modern: 0.4, homes: [0.12, 0, 0.7], rows: 0.55, hip: 0.8, porch: 0.6, palm: 0.12, fall: 0.05 }], // Sydney
  [-37.81, 144.96, 0.5, { brick: 0.6, bricks: [...RED, 0x7a6a5a], glass: 0.62, modern: 0.45, homes: [0.45, 0, 0.42], rows: 0.4, hip: 0.8, porch: 0.7, fall: 0.2 }], [-41.29, 174.78, 0.3, { brick: 0.1, walls: PASTEL, homes: [0.9, 0, 0.02], roofs: [0xa8443a, 0x4c5157, 0x5a7a5e], porch: 0.6, glass: 0.5 }], // Melbourne, Wellington
];

/** The character of the nearest city that has one written down, or nothing. */
export function characterOf(lat: number, lon: number): Look {
  let best: Look = {}, near = 1;
  for (const [a, b, reach, look] of AT) { const d = Math.hypot(a - lat, (b - lon) * Math.cos((lat * Math.PI) / 180)) / reach; if (d < near) { near = d; best = look; } }
  return best;
}
