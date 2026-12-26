import type { Floor } from './floor';
import type { Local } from './locals';

export interface Mesh { pos: Float32Array; nor: Int8Array; uv: Float32Array; col: Uint8Array; idx: Uint16Array | Uint32Array; runs?: Float32Array; info?: Float32Array }

export interface Road {
  /** x, y, z of every bend, in metres around the origin. */
  pts: Float32Array;
  /** A crossing between the two service drives of a freeway. */ frontage?: boolean;
  /** Lower deck under a square, including its open approaches. */ tunnel?: 'ramp' | 'covered';
  /** Stair landings give the finished height and stop exactly at their ends. */ steps?: boolean;
  rank: number; half: number; walk: number; /** How much of the pavement, from the kerb on, is lawn. */ verge: number; oneway: number; bridge: boolean; /** Not a bridge but land that was built: nobody can be below it. */ raised?: boolean;
  /** Segments to ride at paving height on an alley. */ drive?: number[];
  /** Centre of each bike lane. Zero where there is none. */ bike?: [number, number];
  /** Clear lanes to the left and right of columns, measured from the centre line. */ pass?: [number, number];
  /** Paved with setts or bricks, or not at all. */ stone?: boolean; dirt?: boolean; /** Height of the gravel shoulder. */ gravel?: number;
  /** Through lanes on a divided street with paved shoulders. */ count?: number;
  /** Only on freeways and their ramps. half is then the widest place, shoulders included. */ lanes?: Laid;
}
/** What lies side by side on a freeway, measured in metres to the right of the middle line, pts. */
export interface Laid {
  /** How many lanes, how wide each is, and one letter for each from left to right: see Lanes in worker/lanes.ts. */ n: number; wide: number; kinds: string;
  /** So many of them, on the left, run against the line. */ back: number;
  /** Miles an hour, 0 if nobody knows. */ mph: number;
  /** At every bend: where the leftmost lane begins, and half the width of all that is paved. */ first: Float32Array; half: Float32Array;
  /** x and z of both ends as the map has them. A ramp begins beside the middle of the road it leaves, and here both have the same point. */ ends: number[];
}
export const SHOP_HEIGHT = 4.5, SHOP_HEAD = 2.12;
/** The first three rows above the street can have window boxes. */
export const FLOWER_ROWS = 3;
export interface Shop { seed: number; x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; name: string; kind: string }
/** One line of a green sign above a highway: its middle, the way it looks and its size. */
export interface Board { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; text: string }
/** A street corner: where the sign post stands (px, pz), both names and both directions. */
export interface Corner { reach: number; x: number; y: number; z: number; px: number; pz: number; noPost?: boolean; a: string; b: string; ax: number; az: number; bx: number; bz: number; /** Names that found a wall of the corner house. The others hang on the post. */ plates: { name: string; x: number; y: number; z: number; nx: number; nz: number }[] }
/** A sign that stands out from a wall or hangs high on it, or a screen. n: which way it looks. */
export interface Hang { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; deep: number; name: string; seed: number; /** Painted, with no lamp inside. */ dull?: boolean; screen?: boolean }
/** A sign from the book of fronts. Its lower edge starts on the wall or the edge of the roof. */
export interface Emblem {
  x: number; y: number; z: number; /** The way the wall looks. */ nx: number; nz: number; w: number; h: number;
  shape: 'blade' | 'hanging' | 'marquee' | 'band' | 'letters' | 'awning' | 'painted' | 'roof' | 'round' | 'window' | 'pole' | 'figure';
  text: string; board: string; ink: string; light: 'none' | 'lit' | 'neon' | 'bulbs' | 'spots'; thing?: string;
}
export interface Named { name: string; pts: Float32Array; road?: 'street' | 'service' }

/** How far streets lie above the bare ground. Pavements are a step higher than the roadway, and streets without cars have none. */
export const RISE = { road: 0.06, walk: 0.19, foot: 0.038 };
/** A street that belongs to those on foot, not just a path. */
export const forFeet = (r: { rank: number; half: number }) => !r.rank && r.half > 2;
/** Half a 4.3 m engine door plus room for the foot of a mast or a bin. */
export const DOOR_CLEARANCE = 2.65;
/** What stands on the pavements: its number, how wide it is around its middle and how high, in metres. */
export const THING = {
  hydrant: { id: 0, r: 0.17, h: 0.75 }, bin: { id: 1, r: 0.27, h: 0.92 }, bench: { id: 2, r: 0.3, h: 0.5 }, planter: { id: 3, r: 0.4, h: 0.6 },
  rack: { id: 4, r: 0.35, h: 0.95 }, cabinet: { id: 5, r: 0.35, h: 1.25 }, bollard: { id: 6, r: 0.09, h: 0.92 }, cafe: { id: 7, r: 0.5, h: 1 },
  /** The same without a parasol. */ table: { id: 8, r: 0.5, h: 0.8 }, /** Three of them along the kerb. */ bikes: { id: 9, r: 0.3, h: 1 },
};

/** Kinds of tree. tall: a fir among others or beside a street, which has lost its lower boughs. coco: the palm that leans over the beach. pine: the umbrella pine. */
export const TREE = { leaf: 0, fir: 1, palm: 2, tall: 3, fan: 4, coco: 5, pine: 6, cypress: 7 };
/** Height of the trunk at size 1 and how far its top leans over. */
export const PALMS: Record<number, { h: number; lean: number }> = { [TREE.palm]: { h: 10.5, lean: 0 }, [TREE.fan]: { h: 18, lean: 0 }, [TREE.coco]: { h: 8.6, lean: 1.9 } };
export function treeHeight(kind: number, size: number) {
  if (PALMS[kind]) return PALMS[kind].h * size + 2.5;
  if (kind === TREE.leaf) return 5 + 3.5 * size;
  return (kind === TREE.pine ? 8.5 : kind === TREE.cypress ? 11 : 12) * size;
}
/** What stands in the gardens. The last four are pieces of a row and point along it. */
export const PLOT = { bush: 0, bloom: 1, fern: 2, agave: 3, hedge: 4, fence: 5, picket: 6, wall: 7 };

export type Layer = 'land' | 'use' | 'green' | 'fields' | 'water' | 'walk' | 'curb' | 'road' | 'mark' | 'deck' | 'roof' | 'wall' | /** Woods far away. */ 'woods';

export interface TileData {
  /** Match late trees to the exact build of this square. */ request?: number;
  /** Walls seen in glass: start in the tile and vector along it, floor zero, top, storey height, foot, colour, style (+16 for shops), seed, bays. */ faces?: Float32Array;
  /** Walls to a street for scene/fittings.ts, FIT numbers each: x and z of both ends, the ground at both, the lowest floor, the top, how many floors and bays, the bay with the door or -1, 1 for a shop plus 2 for a house of wood or 4 for a lobby, the seed. */ fits?: Float32Array;
  /** Wall ends stay on the construction grid until the fittings are chosen. Multiply by this to get rider metres. */ fitScale?: number;
  /** Convex paths in construction metres. Coordinate count, rise in millimetres (negative for crossing streets), then x,z pairs. */ paths?: Float32Array;
  /** Snowbank triangles kept after the kerbs go to the GPU. */ drifts?: Pick<Mesh, 'pos' | 'idx'>;
  /** Tops of smoking chimneys, in tile coordinates. */ flues?: Float32Array;
  key: string; tx: number; ty: number; lod: number;
  x: number; z: number; size: number; cells: number;
  /** What covers the open ground, from the aerial photo: see coverIn. */ cover?: Uint8Array; /** The cover is only a guess (see soilOf), and what is paved is of concrete (1) or of slabs (2). Add 3 where the cover also holds ski runs. */ paving: number;
  /** Outlines where nobody walks, and light cast by the stands. */
  fields?: number[][][]; floods?: Float32Array;
  /** Keep clear from public doors and engine bays to the kerb. Both ends in rider metres. */
  publicWays?: Float32Array;
  heights: Float32Array;
  /** Grade of the open earth where it differs from the streets. */ banks?: Float32Array;
  /** Heights and colours of what stands here, for light: see reliefOf. */ relief?: Uint8Array;
  meshes: Partial<Record<Layer, Mesh>>;
  /** Where each tree stood on the construction grid, if different from the rider's. */
  groves?: Float32Array;
  /** x, y, z, size, kind of TREE, turn */ trees: Float32Array; /** Where trees were surveyed, four more numbers for each: species (see species.ts), height, radius of the crown and width of the trunk in metres. */ forms?: Float32Array;
  /** x, y, z, turn, pitch, size, kind of PLOT, seed */ yard: Float32Array;
  /** End of the automatically mixed curb spaces, before the car parks. */ kerb?: number;
  /** x, y, z, turn, pitch, seed, lean. Height and angles are filled in near the rider. */ cars: Float32Array;
  /** x, y, z, turn, and what it is: 1 hangs on a wall, 0 stands on a pole, -1 on the pole of a highway, -2 if that stands on a bridge, 2 is a low one in a park */ lamps: Float32Array;
  /** Shop windows that light the sidewalk at night: x, y, z and the way they face. */ glows?: Float32Array;
  /** x, y, z, turn, how far behind the stop line it stands */ signals: Float32Array;
  /** x, y, z, turn, kind, seed */ things: Float32Array;
  /** Boxes on the houses, BIT numbers each and measured from the corner of the tile, sorted by block; and where each block starts. */ bits: Float32Array; bitStarts: Uint32Array;
  /** x1, z1, x2, z2 */ solid: Float32Array; /** How many numbers belong to walls, then walls and fences. The rest are cars. */ firm: number; fixed: number;
  /** Rocks and logs: x, y, z, turn, size, kind and a number of its own, see src/worker/shore.ts */ strewn: Float32Array;
  /** x, z, radius, height of trunks, posts and whatever else stands around */ posts: Float32Array;
  wet: Uint8Array; /** How high the water stands at each corner of the ground, not a number where there is none. */ level?: Float32Array;
  /** x, y, z, turn, seed */ poles: Float32Array; /** Both ends of a wire, and whether it is a single one to a house. */ wires: Float32Array;
  roads: Road[]; /** Pavement beyond the usual edge: x and z of both ends of its middle line, and half its width. */ courts: Float32Array; shops: Shop[]; hangs: Hang[]; boards: Board[]; emblems: Emblem[]; corners: Corner[]; streets: Named[];
  /** How many shops are close by, twice the number, on a grid of BUSY by BUSY squares. */ busy: Uint8Array;
  areas: { name: string; x: number; z: number; reach?: number; city?: boolean }[];
  /** Named outlines, in metres from this tile's corner. */
  grounds?: { name: string; rings: number[][] }[];
  locals: (Local & { /** How high its label floats. */ up?: number })[];
  map?: ImageBitmap;
  /** Where grass grows that nobody mows: x and z of one corner, x and z of the other. */ tall?: Float32Array;
  /** One bit for each input still missing. */ missing?: number; /** When its trees came, if they came later: performance.now(). */ late?: number;
}
export const BIT = 9, FIT = 13, BITS_ACROSS = 10, BUSY = 48;
/** Side of the coarse "is this water" grid of a tile. */
export const WET = 512;
/** Side of the grid of heights that light is worked out from. */
export const RELIEF = 512;

export interface HorizonData {
  /** near: the squares i to i + n and j to j + n around the city again, each split into k by k. */
  mid: { x: number; z: number; size: number; n: number; heights: Float32Array; paint: ImageBitmap; near: { i: number; j: number; n: number; k: number; heights: Float32Array } };
  far: { x: number; z: number; size: number; n: number; heights: Float32Array };
}
/** x, z, what the map would call it, and how far its yard reaches. */
export type Known = [number, number, string, string, number];
/** A modelled shop supplies its own signs. Leave space at the kerb for its queue. */
export interface Frontage {
  x: number; z: number; width: number; noParking: number;
  /** Label over the house and its height above ground. */ name?: { text: string; up: number };
  /** x, height above ground, z, strength, reach, direction x and z, red, green, blue. */ lights?: number[][];
  /** x, z, radius clear of trees, street furniture and parked cars. */ free?: [number, number, number][];
  /** Outer edge of a garden whose paths should have no lamps. */ unlit?: [number, number][];
  /** A modelled shop front, x, z to x, z. Keep boughs and automatic awnings clear of it. */ wall?: [number, number, number, number];
  /** The house stands on level ground on a sloping lot: its middle and half sizes. */ level?: Pick<Stadium, 'x' | 'z' | 'look' | 'floor'>;
}
export interface Stadium { x: number; z: number; look: number; outline: number[]; floor: [number, number]; purple?: boolean }
export interface Setup { /** For a phone: every block of memory goes back at once. */ lean?: boolean; snow?: number; stadiums?: Stadium[]; /** Ground that landmarks pave themselves. */ floors?: Floor[]; frontages?: Frontage[]; lat: number; lon: number; cc: string; /** x, z, radius: ground kept free for landmarks */ clear: [number, number, number][]; /** x, z and what the map would call it */ known: Known[]; rails?: number[][]; /** x0, z0, x1, z1: streets without a sidewalk */ plain?: [number, number, number, number][] }

export interface MapName { text: string; kind: 'sight' | 'stop' | 'area' | 'park' | 'water' | 'street' | 'ref'; x: number; z: number; turn: number; rank?: number; grade?: number; /** 1 stands to the right of its dot, -1 to the left. */ side?: number }
export interface MapAsk { /** x, z and a radius in pixels, kept free of names. */ free: [number, number, number][]; x: number; z: number; w: number; h: number; k: number; dpr: number; sights: { name: string; x: number; z: number; small?: boolean }[]; keep: MapName[]; /** Without names and dots. */ bare?: boolean }
export interface MapSheet {
  /** Clear where a square of the map did not arrive, so that an older picture below shows through. */ picture: ImageBitmap; names: MapName[]; /** Whether every square arrived. */ whole: boolean;
  /** Where the dots of the sights were painted, in metres. From afar only those whose name found room are there. */ dots: { name: string; x: number; z: number }[];
}
/**
 * What lies at a point of the map: World.mapPlace(x, z, k), in metres from the start. k: pixels of the page per metre, the scale at which the map is shown.
 * With k it is read from the squares that the sheet of this scale is painted from, close up or with rest also from the finest, which alone knows every street,
 * park and house. Without k always from the finest: ask so once somebody has clicked. What the map has no name for is left out.
 */
export interface MapPlace {
  /** The nearest street with a name, within 30 m, or 12 pixels up to 90 m. From afar only a large one. */ street?: string;
  /** Neighbourhood, or the town or island where there is none. */ area?: string;
  /** Park, garden or cemetery, only if the point lies in it. */ park?: string;
  /** Lake, bay or river, only if the point is wet. */ water?: string;
  wet: boolean; /** In a building. The coarse tiles of the far scales have none, so there it is always false. */ inside: boolean;
}

export type Ask =
  | { id: number; do: 'map'; ask: MapAsk }
  | { id: number; do: 'place'; x: number; z: number; k?: number; rest?: boolean }
  | { do: 'net'; port: MessagePort }
  | { do: 'floor'; floor: number }
  | { id: number; do: 'setup'; setup: Setup }
  | { id: number; do: 'tile'; tx: number; ty: number; lod: number; first?: boolean; /** Is built for the second time, now with everything. */ patient?: boolean }
  | { id: number; do: 'warm'; tx: number; ty: number; /** Also the squares farther around. */ wide: boolean }
  | { id: number; do: 'locals'; tx: number; ty: number; /** So many squares in each direction. */ reach: number }
  | { id: number; do: 'horizon'; paint?: number };
export type Answer = { id: number; ok?: unknown; error?: string; /** The trees of this square follow by themselves. */ owes?: boolean; /** Not an answer: something that comes by itself. */ late?: Late };
/** Bit of TileData.missing: this square has surveyed trees, and they did not come in time. */
export const LATE = 8192;
/** A measured street changes the ground under the wheels, even after the first view. */
export const SURVEY = 32768;
/** The same for the page of the book of fronts: its real walls and signs. */
export const BOOK = 65536;
/** Bit of TileData.missing: the list of lanes did not come in time. */
export const LANES = 131072;
/** The trees of a square that was built without them. grown: as in TileData, posts and yard are only what is new. None if there are no trees to be had. */
export interface Late { request?: number; key: string; lod: number; meshes: Partial<Record<'woods' | 'walk', Mesh>>; grown?: { groves?: Float32Array; trees: Float32Array; forms: Float32Array; posts: Float32Array; yard: Float32Array; relief: Uint8Array } }
