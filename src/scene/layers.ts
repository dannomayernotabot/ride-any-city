import * as THREE from 'three';

/** Names that are no longer needed stay in the picture until their layer is wanted. */
export class Layers {
  readonly map: THREE.DataArrayTexture;
  protected g: CanvasRenderingContext2D;
  private at = new Map<string, number>(); private used: number[] = []; private keys: string[] = []; private turn = 0; private fresh = 0;
  constructor(w: number, h: number, readonly most: number, colour = false) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    this.g = c.getContext('2d', { willReadFrequently: true })!;
    this.map = new THREE.DataArrayTexture(new Uint8Array(w * h * most * (colour ? 4 : 1)), w, h, most);
    if (colour) this.map.colorSpace = THREE.SRGBColorSpace;
    else this.map.format = THREE.RedFormat;
    Object.assign(this.map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  }
  layer(key: string) { return this.at.get(key) ?? -1; }
  find(key: string) { const i = this.at.get(key); if (i === undefined) return -1; this.used[i] = this.turn; return i; }
  next() { this.turn++; }
  /** Write into the layer that has not been wanted for the longest time. */
  protected write(key: string, draw: () => void): boolean {
    let i = this.keys.length;
    if (i >= this.most) { i = 0; for (let k = 1; k < this.most; k++) if (this.used[k] < this.used[i]) i = k; if (this.used[i] === this.turn) return false; }
    draw();
    const { width, height } = this.g.canvas, from = this.g.getImageData(0, 0, width, height).data, to = this.map.image.data as Uint8Array;
    if (this.map.format === THREE.RedFormat) {
      const bytes = width * height;
      for (let k = 0, o = i * bytes; k < bytes; k++) to[o + k] = from[k * 4];
    } else to.set(from, i * from.length);
    this.at.delete(this.keys[i]); this.keys[i] = key; this.at.set(key, i); this.used[i] = this.turn;
    this.map.addLayerUpdate(i); this.fresh++;
    return true;
  }
  send() { if (!this.fresh) return false; this.fresh = 0; this.map.needsUpdate = true; return true; }
}
