import * as THREE from 'three';
import { phone } from '../machine';

// The graphics card has a copy of its own of every shape and every picture. A phone has no room for ours as well, so ours goes as soon as the card has got it.
// If the card loses its copy, a phone starts anew anyway (see main.ts).

const NOTHING = new Float32Array(0), SHADED = ['normal', 'color', 'uv'];
/** Arrays that somebody still reads after the card has its copy. */
const read = new WeakSet<ArrayBufferView>();
export const keep = (...all: ArrayBufferView[]) => { for (const a of all) read.add(a); };
/** Gives the memory of an array back at once. Otherwise it is free only when the browser tidies up, and a phone may have ended the page by then. */
export function free(a: ArrayBufferView) {
  const b = a.buffer as ArrayBuffer & { transfer?(n: number): ArrayBuffer };
  if (!phone || read.has(a) || a.byteLength !== b.byteLength) return;
  try { b.transfer?.(0); } catch { /* not this one */ }
}
/** Takes our copy of a shape away once the card has its own. Points that are moved before the first picture are moved in every one, like a flag, and stay. */
function lend(a: THREE.BufferAttribute, points: THREE.BufferAttribute) {
  const still = points.version;
  a.onUpload(() => {
    a.onUpload(() => {});
    if (points.version !== still) return;
    const { length } = a.array, Kind = a.array.constructor as new (n: number) => THREE.TypedArray;
    a.array = NOTHING;
    // Whoever moves them later after all, like the hands of a clock, gets an array again. What was written into the empty one is lost, so it goes to the card only the next time.
    Object.defineProperty(a, 'needsUpdate', { configurable: true, set: () => { delete (a as { needsUpdate?: boolean }).needsUpdate; a.array = new Kind(length); } });
  });
}
/** For what stays as it is: only has to know where its points are, for its size and for whoever lands on it. Large painted signs get half as wide. shapes: false if somebody moves them point by point. */
export function slim(o: THREE.Object3D, shapes = true) {
  const small = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  const shrink = (t: unknown) => {
    if (!(t instanceof THREE.CanvasTexture)) return;
    const c = t.image as HTMLCanvasElement;
    if (c.width * c.height < 300000) return;
    let s = small.get(c);
    if (!s) { small.set(c, s = document.createElement('canvas')); s.width = c.width >> 1; s.height = c.height >> 1; s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height); }
    t.image = s; t.needsUpdate = true;
  };
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const g = m.geometry as THREE.BufferGeometry, points = g.getAttribute('position');
    if (shapes && points instanceof THREE.BufferAttribute) for (const k of SHADED) { const a = g.getAttribute(k); if (a instanceof THREE.BufferAttribute) lend(a, points); }
    for (const t of pictures(m)) shrink(t);
  });
  for (const c of small.keys()) c.width = c.height = 1;
}
function pictures(m: THREE.Mesh): unknown[] {
  return ((Array.isArray(m.material) ? m.material : [m.material]) as (THREE.Material & { map?: unknown; uniforms?: Record<string, THREE.IUniform> })[]).flatMap((l) => [l.map, ...Object.values(l.uniforms ?? {}).map((u) => u.value)]);
}

/** Empties large canvases under o whose pictures are on the card. They are all painted once. */
export function drain(r: THREE.WebGLRenderer, o: THREE.Object3D) {
  const sheets = new Map<HTMLCanvasElement, boolean>();
  const see = (t: unknown) => {
    if (!(t instanceof THREE.CanvasTexture)) return;
    const c = t.image as HTMLCanvasElement;
    if (c.width * c.height > 100000) sheets.set(c, sheets.get(c) !== false && (r.properties.get(t) as { __version?: number }).__version === t.version);
  };
  o.traverse((m) => { if (m instanceof THREE.Mesh) pictures(m).forEach(see); });
  for (const [c, sent] of sheets) if (sent) c.width = c.height = 1;
}
