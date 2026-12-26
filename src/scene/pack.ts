import * as THREE from 'three';
import { phone } from '../machine';
import { ask, turn } from '../shared/ask';

// Reads what tools/people.mjs and tools/cars.mjs write: a short description, then all arrays in one piece.

export type Piece = [at: number, length: number];
type Kind<T> = new (b: ArrayBuffer, at: number, n: number) => T;
export async function unpack<H>(url: string): Promise<{ head: H; view: <T>(kind: Kind<T>, p: Piece) => T }> {
  const file = await ask(url, (res) => {
    if (!res.body) throw new Error(`${url} is empty`);
    return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }, { priority: 'low' });
  const n = new DataView(file).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as H, view: (kind, [at, length]) => new kind(file, 4 + n + at, length) };
}

/** A picture with an alpha channel that means something else than how solid it is. size: smaller than it is, for phones. */
export async function sheet(url: string, size?: [number, number]): Promise<THREE.Texture> {
  const blob = await ask(url, (r) => r.blob(), { priority: 'low' });
  const t = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(size ? { resizeWidth: size[0], resizeHeight: size[1], resizeQuality: 'medium' as const } : {}) }));
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** Phones have little memory for pictures. */
export const small = () => phone;
/** Keeps what was fetched for every city, and asks again after a failure. The first ride does not wait for it. wanted: a computer that cannot carry it never asks. */
export function once<T>(make: () => Promise<T>, wanted = true) {
  let coming: Promise<T> | null = null;
  return (show: (v: T) => void) => {
    if (!wanted) return () => {};
    let timer: ReturnType<typeof setTimeout>, closed = false, pause = 1500;
    const load = () => {
      coming ??= turn(make).catch((e) => { coming = null; throw e; });
      coming.then((v) => show(v), (e) => {
        if (closed) return;
        console.warn('models', e);
        timer = setTimeout(load, pause);
        pause = Math.min(30000, pause * 2);
      });
    };
    load();
    // A city may close before the first ride ever starts. Release its scene now.
    return () => { closed = true; clearTimeout(timer); show = () => {}; };
  };
}
