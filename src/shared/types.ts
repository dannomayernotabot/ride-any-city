export interface Mesh { pos: Float32Array; nor: Int8Array; uv: Float32Array; col: Uint8Array; idx: Uint32Array; info?: Float32Array }

export interface Road {
  /** x, y, z of every bend, in metres around the origin. */
  pts: Float32Array;
  rank: number; half: number; walk: number; oneway: number; bridge: boolean;
}
export interface Shop { x: number; y: number; z: number; nx: number; nz: number; w: number; name: string; kind: string }
/** A street corner: where the sign post stands (px, pz), both names and both directions. */
export interface Corner { x: number; y: number; z: number; px: number; pz: number; a: string; b: string; ax: number; az: number; bx: number; bz: number }
export interface Named { name: string; pts: Float32Array }

export type Layer = 'land' | 'use' | 'green' | 'water' | 'walk' | 'curb' | 'road' | 'mark' | 'deck' | 'roof' | 'wall';

export interface TileData {
  key: string; tx: number; ty: number; lod: number;
  x: number; z: number; size: number; cells: number;
  heights: Float32Array;
  meshes: Partial<Record<Layer, Mesh>>;
  /** x, y, z, size, kind, turn */ trees: Float32Array;
  /** x, y, z, turn, pitch, seed */ cars: Float32Array;
  /** x, y, z, turn */ lamps: Float32Array;
  /** x, y, z, turn, reach */ signals: Float32Array;
  /** x1, z1, x2, z2 */ solid: Float32Array;
  wet: Uint8Array;
  roads: Road[]; shops: Shop[]; corners: Corner[]; streets: Named[];
  areas: { name: string; x: number; z: number }[];
  map?: ImageBitmap;
}
/** Side of the coarse "is this water" grid of a tile. */
export const WET = 512;

export interface HorizonData {
  mid: { x: number; z: number; size: number; n: number; heights: Float32Array; paint: ImageBitmap };
  far: { x: number; z: number; size: number; n: number; heights: Float32Array };
}
export interface Setup { lat: number; lon: number; cc: string; url: string; /** x, z, radius: ground kept free for landmarks */ clear: [number, number, number][] }

export type Ask =
  | { id: number; do: 'setup'; setup: Setup }
  | { id: number; do: 'tile'; tx: number; ty: number; lod: number }
  | { id: number; do: 'horizon' };
export type Answer = { id: number; ok?: unknown; error?: string };
