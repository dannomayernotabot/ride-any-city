import * as THREE from 'three';
import { hash } from '../shared/geo';
import { PLOT } from '../shared/types';
import { box, dye, join } from './models';
import { Cards, DENSE, FEATHER, LEAFY, SPRAY, TWIGS, V } from './trees';

// What grows and stands around homes. White parts take the colour of the one object. Pieces of a row point to -z and are LONG metres long.

export const LONG = { hedge: 1.5, fence: 2.4, picket: 2.4, wall: 2 };

/** A shrub that reaches down to the ground, a metre high and a little wider. */
function bush(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 78 : 15, l = near ? 0.42 : 0.8;
  for (let i = 0; i < n; i++) {
    const up = 0.02 + 0.98 * ((i + 0.5) / n), a = i * 2.39996, r = Math.sqrt(1 - up * up), bump = 1 + 0.13 * Math.sin(a * 3 + up * 5), d = V(Math.cos(a) * r, up * 0.95 + 0.06, Math.sin(a) * r).normalize(), at = V(Math.cos(a) * r * 0.4 * bump, 0.04 + up * 0.52 * bump, Math.sin(a) * r * 0.4 * bump);
    const dir = d.clone().add(V(hash(i, 91) - 0.5, hash(i, 92) * 0.5, hash(i, 93) - 0.5)).normalize();
    c.put(at, dir.clone().multiplyScalar(l * (0.8 + hash(i, 94) * 0.4)), dir.clone().cross(V(hash(i, 95) - 0.5, hash(i, 96), hash(i, 97) - 0.5)).normalize().multiplyScalar(l * 0.5), V(d.x, Math.max(0.3, d.y), d.z).normalize(), 0.34 + up * 0.25, 0.68 + up * 0.36, TWIGS[i % 3]);
  }
  c.core(-0.05, 0.42, 0.42, 0.42, 0.2, LEAFY); c.core(0.42, 0.68, 0.42, 0.05, 0.35, LEAFY);
  return c.done();
}
/** Heads of flowers on the same shrub. */
function blossoms(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) { const up = 0.3 + 0.7 * ((i + 0.5) / 14), a = i * 2.39996 + 0.5, r = Math.sqrt(1 - up * up), s = 0.05 + hash(i, 98) * 0.035; parts.push(dye(new THREE.IcosahedronGeometry(s, 1).scale(1.1, 0.75, 1.1).translate(Math.cos(a) * r * 0.68, 0.1 + up * 0.78, Math.sin(a) * r * 0.68), i % 3 ? 0xffffff : 0xdcdcdc)); }
  return join(parts);
}
/** The sword fern of the woods of the Pacific Northwest. */
function fern(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), n = near ? 23 : 10, parts = near ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, t = (i + 0.5) / n, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).multiplyScalar(near ? 0.1 : 0.17), l = 0.85 + hash(i, 99) * 0.4;
    let p = V(out.x * 0.04, 0, out.z * 0.04), slope = 1.3 - t * 0.75;
    for (let k = 0; k < parts; k++) {
      const along = V(out.x * Math.cos(slope), Math.sin(slope), out.z * Math.cos(slope)).multiplyScalar(l / parts);
      c.put(p, along, side, V(out.x * 0.5, 0.8, out.z * 0.5).normalize(), 0.5 + (0.45 * k) / parts, 0.5 + (0.45 * (k + 1)) / parts, [k / parts, 0, (k + 1) / parts, 1]);
      p = p.clone().add(along); slope -= 1.7 / parts;
    }
  }
  return c.done();
}
/** A rosette of thick pointed leaves for dry gardens. */
function agave(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], P = (p: THREE.Vector3, l: number) => { pos.push(p.x, p.y, p.z); col.push(l, l, l * 0.96); };
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26, a = i * 2.39996, up = 1.4 - t * 1.15, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), l = 0.5 + 0.28 * Math.sin(t * 3), d = V(out.x * Math.cos(up), Math.sin(up), out.z * Math.cos(up));
    const root = V(0, 0.04), mid = d.clone().multiplyScalar(l * 0.45), tip = d.clone().multiplyScalar(l).add(V(0, 0.03)), deep = d.clone().cross(side).multiplyScalar(0.035);
    for (const s of [-1, 1]) for (const f of [[root, mid.clone().addScaledVector(side, s * 0.065), mid.clone().add(deep)], [mid.clone().add(deep), mid.clone().addScaledVector(side, s * 0.065), tip]]) { const q = s > 0 ? f : [f[0], f[2], f[1]]; for (const p of q) P(p, p === tip ? 1 : p === root ? 0.35 : 0.8); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
/** A piece of clipped hedge, a metre high. */
function hedge(near: boolean): THREE.BufferGeometry {
  const c = new Cards(), L = LONG.hedge / 2 + 0.08, W = 0.36, n = near ? 7 : 2;
  // Smooth sides of leaves without gaps, and loose twigs that break up every edge.
  for (const [p, along, wide, out] of [[V(W, 0, -L), V(0, 0, 2 * L), V(0, 0.5), V(1, 0.25)], [V(-W, 0, -L), V(0, 0, 2 * L), V(0, 0.5), V(-1, 0.25)]]) c.put(p.setY(0.46), along, wide, out.normalize(), 0.5, 0.5, LEAFY);
  c.put(V(0, 0.95, -L), V(0, 0, 2 * L), V(W), V(0, 1), 0.85, 0.85, LEAFY);
  for (const s of [-1, 1]) c.put(V(0, 0, s * L), V(0, 0.95), V(W), V(0, 0.2, s).normalize(), 0.3, 0.8, LEAFY);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const z = -L + (2 * L * (i + 0.5)) / n, l = near ? 0.3 : 0.75;
    for (const y of near ? [0.12, 0.4, 0.68, 0.92] : [0.3, 0.85]) { const k = i * 9 + y * 50 + s, d = V(s * (y > 0.9 ? 0.5 : 1), 0.35 + hash(k, 51) * 0.5, (hash(k, 52) - 0.5) * 1.2).normalize(); c.put(V(s * W * 0.72, y - 0.06, z + (hash(k, 53) - 0.5) * 0.2), d.clone().multiplyScalar(l * (0.8 + hash(k, 54) * 0.4)), d.clone().cross(V(hash(k, 55) - 0.5, 0.3, hash(k, 56) - 0.5)).normalize().multiplyScalar(l * 0.55), V(s, 0.5).normalize(), 0.35 + y * 0.25, 0.55 + y * 0.4, near ? TWIGS[(i + (s > 0 ? 1 : 0)) % 3] : DENSE); }
    if (near) { const d = V((hash(i, 57 + s) - 0.5) * 0.7, 1, (hash(i, 58 + s) - 0.5) * 0.9).normalize(); c.put(V(s * W * 0.42, 0.82, z), d.clone().multiplyScalar(0.27), d.clone().cross(V(0.3 * s, 0, 1)).normalize().multiplyScalar(0.16), V(0, 1), 0.7, 1, TWIGS[i % 3]); }
  }
  return c.done();
}
/** Boards of cedar side by side between two posts, with a rail on top. */
function fence(near: boolean): THREE.BufferGeometry {
  const L = LONG.fence, parts = [dye(box(0.09, 1.86, 0.09, 0, 0.88, -L / 2), 0xd9d9d9), dye(box(0.1, 0.045, L, 0, 1.8, 0), 0xf0f0f0)], n = near ? 16 : 1;
  for (let i = 0; i < n; i++) { const w = L / n, k = near ? 0.72 + hash(i, 59) * 0.28 : 0.86; parts.push(dye(box(0.022, 1.95, w * (near ? 0.965 : 1), (i % 2) * 0.004, 0.79, -L / 2 + w * (i + 0.5)), new THREE.Color(k, k * 0.985, k * 0.96).getHex())); }
  if (near) for (const y of [0.35, 1.45]) parts.push(dye(box(0.05, 0.09, L, -0.035, y, 0), 0xc4c4c4));
  return join(parts);
}
/** White pickets, waist high. */
function picket(near: boolean): THREE.BufferGeometry {
  const L = LONG.picket, n = near ? 17 : 8, parts = [dye(box(0.1, 1.12, 0.1, 0, 0.5, -L / 2), 0xffffff), dye(box(0.13, 0.04, 0.13, 0, 1.07, -L / 2), 0xffffff)];
  for (const y of [0.24, 0.74]) parts.push(dye(box(0.035, 0.07, L, -0.025, y, 0), 0xf0f0f0));
  for (let i = 0; i < n; i++) { const z = -L / 2 + (L * (i + 0.5)) / n, w = near ? 0.075 : 0.13; parts.push(dye(box(0.02, 0.98, w, 0, 0.45, z), 0xffffff)); if (near) parts.push(dye(new THREE.CylinderGeometry(0, w * 0.7, 0.07, 4, 1).rotateY(Math.PI / 4).scale(0.22, 1, 1).translate(0, 0.975, z), 0xffffff)); }
  return join(parts);
}
/** A piece of garden wall, a metre high, with a coping. The skin counts in metres along it and up. */
function wall(): THREE.BufferGeometry {
  const L = LONG.wall, g = join([dye(box(0.22, 1.3, L + 0.02, 0, 0.33, 0), 0xffffff), dye(box(0.3, 0.06, L + 0.03, 0, 1, 0), 0xe4e0d6)]), p = g.attributes.position, n = g.attributes.normal, s = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { s[i * 2] = Math.abs(n.getZ(i)) > 0.5 ? p.getX(i) : p.getZ(i); s[i * 2 + 1] = Math.abs(n.getY(i)) > 0.5 ? p.getX(i) : p.getY(i); }
  g.setAttribute('skin', new THREE.BufferAttribute(s, 2));
  return g;
}

export interface Plant { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; /** Which picture is on its leaves. It has none if it is made of wood, stone or something thick. */ leaves?: number; stone?: boolean; most: number; /** How far off it is still drawn. */ reach: number }
/** Everything in the order of PLOT, and the flowers. */
export function plotShapes(): { plants: Plant[]; blossoms: THREE.BufferGeometry } {
  const green = { near: bush(true), far: bush(false), leaves: SPRAY, most: 420, reach: 125 }, all: Record<keyof typeof PLOT, Plant> = {
    bush: green, bloom: { ...green, near: bush(true), far: bush(false), most: 160 }, fern: { near: fern(true), far: fern(false), leaves: FEATHER, most: 420, reach: 85 }, agave: { near: agave(), far: null, most: 160, reach: 80 },
    hedge: { near: hedge(true), far: hedge(false), leaves: SPRAY, most: 420, reach: 150 }, fence: { near: fence(true), far: fence(false), most: 420, reach: 190 }, picket: { near: picket(true), far: picket(false), most: 260, reach: 150 }, wall: { near: wall(), far: null, stone: true, most: 700, reach: 190 },
  };
  return { plants: (Object.keys(PLOT) as (keyof typeof PLOT)[]).map((k) => all[k]), blossoms: blossoms() };
}
