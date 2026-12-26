import * as THREE from 'three';
import type { TileData } from '../shared/types';
import { small } from './pack';

/** So many squares of the map can show their ground as the aerial photo has it. The nearest ones always do. */
export const PLOTS = small() ? 6 : 12;
/** The mesh of the ground keeps the number of its layer. Should another square take the layer over, the shader sees that its points lie outside of it. */
interface Plot { land: THREE.BufferGeometry; x: number; z: number }
const plots: (Plot | null)[] = Array(PLOTS).fill(null);
export const ALPINE_REACH = 405;
export const cover = {
  /** The offset and scale from rider metres to the grid used for ground textures. */
  uGroundGrid: { value: new THREE.Vector3(0, 0, 1) },
  /** Short tree range on steep ground. Crowns beyond it belong to the forest floor. */
  uTreeRange: { value: 0 },
  uPlots: { value: null as THREE.DataArrayTexture | null },
  /** Corner of each square, inverse size and paving type. */
  uPlot: { value: Array.from({ length: PLOTS }, () => new THREE.Vector4()) },
};

function make(): THREE.DataArrayTexture {
  if (cover.uPlots.value) return cover.uPlots.value;
  const n = small() ? 512 : 1024, t = new THREE.DataArrayTexture(new Uint8Array(n * n * 2 * PLOTS), n, n, PLOTS);
  Object.assign(t, { format: THREE.RGFormat, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return (cover.uPlots.value = t);
}
/** Puts the ground of a square on the graphics card. If there is no room, the farthest one goes back to being plain. */
export function lay(d: TileData, land: THREE.BufferGeometry) {
  const from = d.cover;
  if (!from) return;
  const t = make(), n = t.image.width, m = Math.round(Math.sqrt(from.length / 2)), step = m / n, to = t.image.data as Uint8Array;
  let i = plots.indexOf(null);
  if (i < 0) i = plots.reduce((best, p, k) => (Math.hypot(p!.x - d.x, p!.z - d.z) > Math.hypot(plots[best]!.x - d.x, plots[best]!.z - d.z) ? k : best), 0);
  plots[i] = { land, x: d.x, z: d.z };
  if (step === 1) to.set(from, i * n * n * 2);
  else for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const c of [0, 1]) to[(i * n * n + y * n + x) * 2 + c] = from[(Math.floor(y * step) * m + Math.floor(x * step)) * 2 + c];
  t.addLayerUpdate(i); t.needsUpdate = true;
  // The aerial photo and procedural ground use the same metres, including in the overhead grass pass.
  const { x, y, z: k } = cover.uGroundGrid.value;
  cover.uPlot.value[i].set(d.x * k + x, d.z * k + y, 1 / (d.size * k), d.paving);
  const grid = land.getAttribute('grid') as THREE.BufferAttribute;
  for (let k = 0; k < grid.count; k++) grid.setY(k, i + 1);
  d.cover = undefined;
}
export function lift(land: THREE.BufferGeometry) { const i = plots.findIndex((p) => p?.land === land); if (i >= 0) plots[i] = null; }
