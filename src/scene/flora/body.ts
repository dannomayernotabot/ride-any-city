import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Rect = readonly [u0: number, v0: number, u1: number, v1: number];
const at = (x: number, y: number, w: number, h: number): Rect => [(x + 2) / 2048, (y + 2) / 2048, (x + w - 2) / 2048, (y + h - 2) / 2048];
/** Where each card lies on the picture that tools/plants/cards.mjs makes. Everything grows from left to right. */
export const CARD = {
  firA: at(0, 0, 1024, 512), firB: at(0, 512, 1024, 512), firSide: at(0, 1024, 1024, 384), cedar: at(0, 1408, 1024, 320), hemlock: at(0, 1728, 1024, 320),
  bigA: at(1024, 0, 512, 512), bigB: at(1536, 0, 512, 512), lobedA: at(1024, 512, 512, 512), lobedB: at(1536, 512, 512, 512), ovalA: at(1024, 1024, 512, 512), ovalB: at(1536, 1024, 512, 512),
  glossy: at(1024, 1536, 512, 512), frondA: at(1536, 1536, 512, 128), frondB: at(1536, 1664, 512, 128), fern: at(1536, 1792, 512, 256),
};
/** The kinds of bark on the other picture. 0 is a leaf. */
export const BARK = { fir: 1, cedar: 2, rough: 3, smooth: 4 };

/** A number between 0 and 1 for each call, always the same row for the same seed. */
export function dice(seed: number) { let s = (seed * 7919 + 13) % 2147483647; return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + ((b - a) * s) / 2147483647; }; }

/** Collects the corners of a plant: leaf cards and wood in one mesh, so that a plant is drawn in one go. */
export class Body {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private leaf: number[] = []; private from: number[] = []; private idx: number[] = [];
  /** Where the leaves that follow are fixed to their twig. From there they keep their shape when a plant is slimmer than its model: see WIND in skin.ts. */ hold: THREE.Vector3 | null = null;
  get tris() { return this.idx.length / 3; }
  /** light: 0 deep inside, 1 outside. sway: how far the wind moves it. beat: when. bark: see BARK. */
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, light: number, sway: number, beat: number, bark = 0): number {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.leaf.push(light, sway, beat, bark / 8);
    const m = this.hold ?? p; this.from.push(m.x, m.y, m.z, 0);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  /**
   * A card that follows a path. side: from its middle to one edge at each point. from, to: the part of the card's height that is used, 0.5 is its middle line.
   * light and sway go from the first to the second number along it.
   */
  ribbon(card: Rect, path: THREE.Vector3[], side: THREE.Vector3[], normal: (i: number, s: number) => THREE.Vector3, light: [number, number], sway: [number, number], beat: number, [from, to]: [number, number] = [0, 1]) {
    const n = path.length - 1, q = V(); let last = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = card[0] + (card[2] - card[0]) * t, l = light[0] + (light[1] - light[0]) * t, w = sway[0] + (sway[1] - sway[0]) * t * t;
      const a = this.vert(q.copy(path[i]).addScaledVector(side[i], 1 - from * 2), normal(i, 1), u, card[1] + (card[3] - card[1]) * from, l, w, beat), b = this.vert(q.copy(path[i]).addScaledVector(side[i], 1 - to * 2), normal(i, -1), u, card[1] + (card[3] - card[1]) * to, l, w, beat);
      if (i) { this.tri(last, last + 1, a); this.tri(a, last + 1, b); }
      last = a;
    }
  }
  /** One flat card that grows from p along `along`, as wide as twice `wide`. */
  card(card: Rect, p: THREE.Vector3, along: THREE.Vector3, wide: THREE.Vector3, n: THREE.Vector3, light: [number, number], sway: [number, number], beat: number) {
    const q = p.clone().add(along);
    this.ribbon(card, [p, q], [wide, wide], () => n, light, sway, beat);
  }
  /** A trunk or a branch along some points. rough: how uneven it is. around, up: how often the bark repeats around it and in a metre. */
  tube(path: THREE.Vector3[], radius: (t: number) => number, sides: number, bark: number, { sway = [0, 0] as [number, number], beat = 0, light = 0.8 as number | ((y: number) => number), around = 1, up = 0.5, flare = 0, /** Only for trunks, which don't sway: how thick it is at the foot. So each plant can have a trunk of its own thickness: see WIND in skin.ts. */ foot = 0 } = {}) {
    const n = path.length - 1, side = V(1), d = V(), other = V(), c = V(), p = V(); let first = -1, far = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, r = radius(t);
      d.copy(path[Math.min(i + 1, n)]).sub(path[Math.max(i - 1, 0)]).normalize();
      side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(d, -d.z);
      side.normalize(); other.copy(d).cross(side);
      if (i) far += path[i].distanceTo(path[i - 1]);
      let row = -1;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, wider = flare && i < 3 ? 1 + flare * [1, 0.32, 0.06][i] * (0.55 + 0.45 * Math.sin(a * 5 + 1) * Math.sin(a * 2 + 0.4)) : 1;
        c.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        const v = this.vert(p.copy(path[i]).addScaledVector(c, r * wider), c, (j / sides) * around, far * up, typeof light === 'number' ? light : light(path[i].y), sway[0] + (sway[1] - sway[0]) * t, foot ? r / foot : beat, bark);
        if (!j) row = v;
      }
      if (i) for (let j = 0; j < sides; j++) { const a = first + j, b = row + j; this.tri(a, b, a + 1); this.tri(a + 1, b, b + 1); }
      first = row;
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), small = (a: number[]) => Int8Array.from(a, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), byte = (a: number[]) => Uint8Array.from(a, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
    const nor = new Float32Array(this.nor.length * 4 / 3);
    for (let i = 0; i < this.nor.length / 3; i++) { const [x, y, z] = [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]], l = Math.hypot(x, y, z) || 1; nor[i * 4] = x / l; nor[i * 4 + 1] = y / l; nor[i * 4 + 2] = z / l; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(small([...nor]), 4, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('leaf', new THREE.BufferAttribute(byte(this.leaf), 4, true));
    g.setAttribute('root', new THREE.BufferAttribute(Int16Array.from(this.from, (v) => Math.round((v / 64) * 32767)), 4, true));
    // Leaves first and wood after them, because light falls through one and not through the other.
    const parts: number[][] = [[], []];
    for (let i = 0; i < this.idx.length; i += 3) parts[this.leaf[this.idx[i] * 4 + 3] > 0 ? 1 : 0].push(this.idx[i], this.idx[i + 1], this.idx[i + 2]);
    const all = [...parts[0], ...parts[1]];
    g.setIndex(this.pos.length / 3 > 65535 ? all : new THREE.BufferAttribute(new Uint16Array(all), 1));
    if (parts[0].length) g.addGroup(0, parts[0].length, 0);
    if (parts[1].length) g.addGroup(parts[0].length, parts[1].length, 1);
    return g;
  }
}
