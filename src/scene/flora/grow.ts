import * as THREE from 'three';
import { BARK, Body, CARD, dice, type Rect, V } from './body';

/** How much of a plant is there: every leaf, what one sees from across the street, or from the next block. */
export type Level = 0 | 1 | 2;

/** A conifer. All sizes in metres. */
export interface Fir {
  high: number; /** Radius of its crown. */ wide: number; /** Up to here the trunk is bare. */ bare: number; girth: number; bark: number;
  boughs: Rect[]; hang: Rect; /** Boughs on each metre of the trunk. */ dense: number;
  /** Slope of a bough where it leaves the trunk, at the bottom and at the top of the crown. */ rise: [number, number]; /** How much it bends down on its way, and then up again. */ sag: number; lift: number;
  /** How wide a bough is, and how far twigs hang from it, as a share of its length. */ flat: number; skirt: number;
  /** Radius of the crown at a part of its height. */ form: (t: number) => number; /** How uneven the boughs are. */ wild: number; /** The top bends over. */ nod?: number; seed: number;
}
/** How much light a trunk gets at this height: little inside the crown. */
const within = (bare: number, high: number) => (y: number) => 0.8 - 0.62 * Math.min(1, Math.max(0, (y - bare) / (high - bare) / 0.16));
export function conifer(f: Fir, level: Level): Body {
  const b = new Body(), r = dice(f.seed), crown = f.high - f.bare, every = [1, 1.4, 2.5][level], fat = [1, 1.5, 2.12][level], n = Math.round(crown * f.dense);
  const lean = [r(-1, 1), r(-1, 1)], mid = (y: number) => { const t = y / f.high; return V(lean[0] * 0.012 * f.high * t * t + (f.nod ?? 0) * Math.max(0, t - 0.9) ** 2 * f.high * 6, y, lean[1] * 0.012 * f.high * t * t); };
  const steps = [9, 4, 2][level], low = f.bare + crown * 0.16, stem = [V(0, -0.5), V(0, 0.25), ...[...Array.from({ length: steps }, (_, i) => 0.9 + (f.high - 1.2) * ((i / (steps - 1)) ** 0.9)), ...(level && f.bare > 1.6 ? [f.bare, low] : [])].sort((x, y) => x - y).map(mid)];
  const thick = (y: number) => f.girth * (1 - y / f.high) ** 0.82 + 0.015;
  b.tube(level ? stem.slice(1) : stem, (t) => { const i = t * (stem.length - (level ? 2 : 1)), k = Math.min(stem.length - 1, Math.floor(i) + (level ? 1 : 0)), a = stem[k], c = stem[Math.min(stem.length - 1, k + 1)]; return thick(Math.max(0, a.y + (c.y - a.y) * (i % 1))); }, [14, 7, 4][level], f.bark, { light: within(f.bare, f.high), flare: level ? 0.25 : 0.75, around: Math.max(1, Math.round(f.girth * 4.2)), up: 0.62, foot: f.girth });
  // Boughs that got no more light and broke off.
  if (!level) for (let i = 0; i < f.bare * 1.3; i++) { const y = f.bare * (0.45 + 0.55 * r()), a = r(0, 6.283), l = r(0.08, 0.42) * Math.min(1, f.girth * 2.4), o = mid(y), d = V(Math.cos(a), r(-0.35, 0.1), Math.sin(a)); b.tube([o.clone().addScaledVector(d, thick(y) * 0.8), o.clone().addScaledVector(d, thick(y) + l)], (t) => 0.028 * (1 - t * 0.8), 3, f.bark, { light: 0.6 }); }
  let turn = r(0, 6.283), kept = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(0.995, ((i + r()) / n) ** 0.96), own = (turn += 2.39996 + r(-0.35, 0.35)), a = level < 2 ? own : kept * 2.39996, y = f.bare + t * crown, size = r(1 - f.wild, 1 + f.wild * 0.45), beat = r(), card = f.boughs[Math.floor(r() * f.boughs.length)], roll = r(-0.3, 0.3), gap = r();
    if (level && i % every >= 1) continue;
    kept++; // Of the few boughs seen from far each goes another way again. In their old places they would wind around the trunk like a stair.
    if (gap < f.wild * 0.22 && t < 0.8) continue;
    const L = Math.max(0.35, f.wide * f.form(t) * size), out = V(Math.cos(a), 0, Math.sin(a)), across = V(-out.z, 0, out.x), k = [3, 2, 1][level], from = mid(y);
    let slope = f.rise[0] + (f.rise[1] - f.rise[0]) * t + r(-0.12, 0.12);
    const path = [from.clone().addScaledVector(out, thick(y) * 0.6)], sides: THREE.Vector3[] = [], down: THREE.Vector3[] = [], half = L * f.flat * fat * 0.5;
    for (let j = 0; j < k; j++) { path.push(path[j].clone().add(V(out.x * Math.cos(slope), Math.sin(slope), out.z * Math.cos(slope)).multiplyScalar(L / k))); slope += (j < k - 1 || k === 1 ? -f.sag : f.lift) / Math.max(1, k - 1); }
    for (let j = 0; j <= k; j++) { sides.push(across.clone().multiplyScalar(Math.cos(roll) * half).setY(Math.sin(roll) * half)); down.push(V(0, L * f.skirt * fat * 0.5, 0)); }
    // The lower boughs lie in the shade of the upper ones, and near the trunk it is dark.
    const low = 0.62 + 0.38 * t, light: [number, number] = [0.16 * low + 0.05 * t, 0.96 * (low * 0.55 + 0.45)], sway: [number, number] = [0, Math.min(1, L * 0.22)];
    const up = V(out.x * 0.55, 0.85, out.z * 0.55), left = V(out.x * 0.5 + across.x * 0.5, 0.7, out.z * 0.5 + across.z * 0.5), right = V(out.x * 0.5 - across.x * 0.5, 0.7, out.z * 0.5 - across.z * 0.5);
    if (!level) {
      // Two halves that fall away from the middle like a roof.
      for (const s of [1, -1]) { const fall = sides.map((v) => v.clone().multiplyScalar(s).add(V(0, -half * 0.34))); b.ribbon(card, path, fall.map((v) => v), () => (s > 0 ? left : right), light, sway, beat, [0, 0.5]); }
    } else b.ribbon(card, path, sides, () => up, light, sway, beat);
    // Close by, smaller sprays on both sides hang down each in its own way.
    if (!level) for (let q = 0; q < 6; q++) {
      const t1 = 0.28 + 0.62 * ((q + r()) / 6), s = q % 2 ? 1 : -1, w = r(0.45, 1.0), i0 = Math.min(k - 1, Math.floor(t1 * k)), p0 = path[i0].clone().lerp(path[i0 + 1], t1 * k - i0), dip = r(0.1, 0.75) + f.skirt * 0.6, l = L * f.flat * r(0.5, 0.85) * (1.15 - t1 * 0.6);
      const d = V(out.x * Math.cos(w) + across.x * s * Math.sin(w), -Math.sin(dip), out.z * Math.cos(w) + across.z * s * Math.sin(w)).normalize(), e = p0.clone().addScaledVector(d, l * 0.55), end = e.clone().addScaledVector(V(d.x, d.y - 0.35, d.z).normalize(), l * 0.45), wd = d.clone().cross(V(0, 1, 0)).normalize().addScaledVector(V(0, 1), r(-0.5, 0.5)).normalize().multiplyScalar(l * 0.24);
      b.ribbon(f.boughs[(q + i) % f.boughs.length], [p0, e, end], [wd, wd, wd], () => V(d.x * 0.5, 0.75, d.z * 0.5), [light[0] + (light[1] - light[0]) * t1 * 0.75, light[1] * r(0.75, 1.05)], [sway[1] * t1, sway[1] * 1.3], beat);
    }
    // What hangs from it closes the crown when one looks at it from the side.
    if (f.skirt) { const hung = path.map((p) => p.clone().add(V(0, -L * f.skirt * fat * 0.26))), n1 = V(out.x * 0.75 + across.x * 0.45, 0.42, out.z * 0.75 + across.z * 0.45), n2 = V(out.x * 0.75 - across.x * 0.45, 0.42, out.z * 0.75 - across.z * 0.45); b.ribbon(f.hang, hung, down, (_, s) => (s > 0 ? n1 : n2), [light[0] * 0.8, light[1] * 0.82], sway, beat); }
  }
  // The youngest shoot at the very top.
  const tip = mid(f.high - 0.5 - f.wide * 0.16), top = mid(f.high).sub(tip).multiplyScalar(1.1);
  for (let i = 0; i < (level ? 2 : 3); i++) { const a = (i * Math.PI) / (level ? 2 : 3); b.card(f.boughs[0], tip, top, V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.1 + f.wide * 0.035), V(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3), [0.7, 1], [0.1, 0.3], 0.5); }
  return b;
}

/** A tree or shrub with leaves. */
export interface Broad {
  high: number; wide: number; bare: number; girth: number; bark: number; /** Trunks that stand together. */ stems: number; /** How far they lean apart. */ apart: number;
  limbs: number; /** Bunches of leaves on the ends of the branches, and how large each is. */ bunches: number; bunch: number; /** Sprays in a bunch. */ sprays: number;
  cards: Rect[]; /** Size of a spray. */ spray: number; /** Radius of the crown at a part of its height. */ form: (t: number) => number; /** 1: sprays hang down, -1: they point up. */ hang: number; seed: number;
}
export function broadleaf(f: Broad, level: Level): Body {
  const b = new Body(), r = dice(f.seed), crown = f.high - f.bare, heart = V(0, f.bare + crown * 0.42), up = V(0, 1);
  // Where the bunches are: near the outside of the crown, evenly around, with air between them.
  const bunches: { at: THREE.Vector3; size: number; stem: number; far: number }[] = [];
  for (let i = 0; i < f.bunches; i++) {
    const t = (i + 0.5) / f.bunches, y = 0.08 + 0.86 * t, a = i * 2.39996 + r(-0.3, 0.3), inner = i % 5 === 4, far = inner ? r(0.2, 0.45) : r(0.62, 0.86), R = f.wide * f.form(y);
    bunches.push({ at: V(Math.cos(a) * R * far, f.bare + y * crown + r(-0.05, 0.05) * crown, Math.sin(a) * R * far), size: f.bunch * r(0.78, 1.22) * (0.7 + 0.3 * f.form(y)), stem: Math.floor((((a % 6.283) + 6.283) % 6.283) / 6.283 * f.stems) % f.stems, far });
  }
  // The trunks, and the points on them from which limbs may start.
  const joints: { at: THREE.Vector3; r: number; stem: number }[] = [];
  for (let s = 0; s < f.stems; s++) {
    const a = ((s + 0.5) / f.stems) * 6.283 + r(-0.3, 0.3), out = f.stems > 1 ? f.apart : f.apart * r(0.4, 1), end = f.bare + crown * (f.stems > 1 ? 0.62 : 0.74), n = [8, 4, 2][level], path = [V(0, -0.4), V(Math.cos(a) * 0.02, 0.12, Math.sin(a) * 0.02)], girth = f.girth / Math.sqrt(f.stems) * (f.stems > 1 ? 1.15 : 1), bend = [r(-1, 1), r(-1, 1)];
    for (let i = 1; i <= n; i++) { const t = i / n, y = 0.12 + (end - 0.12) * t, w = out * t ** 1.15; path.push(V(Math.cos(a) * w + bend[0] * Math.sin(t * 5) * f.high * 0.012, y, Math.sin(a) * w + bend[1] * Math.sin(t * 4 + 1) * f.high * 0.012)); }
    const shrink = (t: number) => girth * (1 - t * 0.72);
    b.tube(level ? path.slice(1) : path, shrink, [12, 6, 4][level], f.bark, { light: within(f.bare + crown * 0.06, f.high), flare: level ? 0.2 : 0.5, around: Math.max(1, Math.round(girth * 5)), up: 0.62, foot: girth });
    for (let i = 0; i < 40; i++) { const t = i / 39, k = Math.min(path.length - 2, Math.floor(t * (path.length - 1))), p = path[k].clone().lerp(path[k + 1], t * (path.length - 1) - k); if (p.y > f.bare * 0.72) joints.push({ at: p, r: shrink(t), stem: s }); }
  }
  const curve = (p: THREE.Vector3, q: THREE.Vector3, n: number, sag: number) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return p.clone().lerp(q, t).add(V(0, Math.sin(t * Math.PI) * sag)); });
  // Limbs lead to the farthest bunches, and the others branch off from them.
  const order = bunches.map((_, i) => i).sort((i, j) => bunches[j].at.distanceTo(heart) - bunches[i].at.distanceTo(heart)), spread = order.filter((_, i) => i % Math.max(1, Math.floor(order.length / f.limbs)) === 0).slice(0, f.limbs), main = new Set(spread);
  const reach = (q: THREE.Vector3, stem: number, steep: number) => { let best = joints[0], least = 1e9; for (const j of joints) { if (j.stem !== stem) continue; const d = j.at.distanceTo(q) + Math.max(0, j.at.y + Math.hypot(q.x - j.at.x, q.z - j.at.z) * steep - q.y) * 2.2; if (d < least) { least = d; best = j; } } return best; };
  for (const i of [...spread, ...order.filter((i) => !main.has(i))]) {
    const { at, stem } = bunches[i], j = reach(at, stem, main.has(i) ? 0.5 : 0.25), l = j.at.distanceTo(at), big = main.has(i), w = Math.min(j.r * 0.72, (big ? 0.03 : 0.02) * (l + 0.6) * (0.6 + f.girth * 1.6)), beat = r();
    if (level === 2 && !big) continue;
    const path = curve(j.at, at, level ? 2 : 4, l * (big ? 0.08 : 0.04));
    b.tube(path, (t) => w * (1 - t * 0.62), level === 0 ? (big ? 7 : 5) : 3, f.bark, { sway: [0, 0.25], beat, light: 0.55, up: 0.7 });
    path.forEach((p, k) => { if (k) joints.push({ at: p, r: w * (1 - (k / path.length) * 0.62), stem }); });
  }
  for (const [i, c] of bunches.entries()) {
    const beat = (i * 0.618) % 1, away = c.at.clone().sub(heart); away.y *= 1.1; away.normalize();
    const keep = [1, 4.6, 14.5][level], fat = [1, 1.85, 2.65][level], total = f.sprays;
    for (let k = 0; k < total; k++) {
      // Around the bunch, more of them on its outer side.
      const lat = 1 - (2 * (k + 0.5)) / total, a = k * 2.39996 + i, q = Math.sqrt(1 - lat * lat), d = V(Math.cos(a) * q, lat, Math.sin(a) * q).addScaledVector(away, 0.45).add(V(r(-0.3, 0.3), r(-0.3, 0.3) - f.hang * 0.45, r(-0.3, 0.3))).normalize(), size = f.spray * r(0.75, 1.2), start = r(0.02, 0.42), card = f.cards[Math.floor(r() * f.cards.length)], tw = V(r(-1, 1), r(-1, 1), r(-1, 1)), dark = r(0.9, 1.08);
      if (level && k % keep >= 1) continue;
      const S = size * fat, p = c.at.clone().addScaledVector(d, c.size * start - S * [0, 0.25, 0.4][level]), wide = d.clone().cross(tw).normalize().multiplyScalar(S * 0.5), along = d.clone().multiplyScalar(S), mid = p.clone().addScaledVector(along, 0.62);
      const rim = mid.clone().sub(heart), hull = Math.min(1.1, Math.hypot(rim.x, rim.z) / (f.wide * f.form(Math.min(0.98, Math.max(0.02, (mid.y - f.bare) / crown))) + 0.01)), deep = Math.max(hull ** 1.6, Math.max(0, (mid.y - f.bare) / crown - 0.55) * 2);
      const light = Math.min(1, (0.2 + 0.62 * Math.min(1, deep) + 0.26 * Math.max(-0.5, d.y) + 0.12 * Math.max(0, d.dot(away))) * dark), n = away.clone().multiplyScalar(0.62).addScaledVector(d, 0.7).addScaledVector(up, 0.22).normalize();
      b.hold = p;
      if (level) b.card(card, p, along, wide, n, [light * 0.8, light], [0.3, 0.6], beat);
      else { const bend = V(0, -S * 0.1 * (1 + f.hang)), m = p.clone().addScaledVector(along, 0.55), e = p.clone().add(along).add(bend); b.ribbon(card, [p, m, e], [wide, wide, wide], () => n, [light * 0.78, light], [0.25, 0.85], beat); }
    }
  }
  b.hold = null;
  return b;
}

/** A sword fern: fronds that rise from one spot and bow outward. */
export function fern(high: number, wide: number, fronds: number, level: Level, seed: number): Body {
  const b = new Body(), r = dice(seed), n = [fronds, Math.round(fronds * 0.6), 6][level], k = [4, 2, 2][level];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r(-0.3, 0.3), t = (i + 0.5) / n, out = V(Math.cos(a), 0, Math.sin(a)), across = V(-out.z, 0, out.x), L = Math.hypot(high, wide) * (0.75 + 0.35 * r()) * (1 - 0.25 * (1 - t)), beat = r(), half = L * 0.105 * [1, 1.5, 2.1][level];
    let slope = 1.38 - t * 0.75;
    const path = [V(out.x * 0.04, 0, out.z * 0.04)], side: THREE.Vector3[] = [], normals: THREE.Vector3[] = [];
    for (let j = 0; j <= k; j++) {
      if (j < k) path.push(path[j].clone().add(V(out.x * Math.cos(slope), Math.sin(slope), out.z * Math.cos(slope)).multiplyScalar(L / k)));
      side.push(across.clone().multiplyScalar(half)); normals.push(V(-out.x * Math.sin(slope) + out.x * 0.35, Math.max(0.35, Math.cos(slope)) + 0.3, -out.z * Math.sin(slope) + out.z * 0.35).normalize());
      slope -= ((0.95 + t * 0.7) / k) * (0.6 + (j / k) * 0.9);
    }
    b.ribbon(i % 2 ? CARD.frondA : CARD.frondB, path, side, (j) => normals[j], [0.25, 0.95], [0, 0.4], beat);
  }
  return b;
}

const bell = (a: number, low = 0.55) => (t: number) => Math.min(1, low + (1 - low) * Math.sin(Math.min(1, t / a) * 1.5708)) * (t > a ? Math.cos(((t - a) / (1 - a)) * 1.45) ** 0.6 : 1);
/** Crowns like cones, a little rounded near the ground. blunt: 1 a straight cone, less for one that keeps its width longer. */
const cone = (blunt: number, foot = 0.12) => (t: number) => Math.min(1, 0.55 + (t / foot) * 0.45) * (1 - t) ** blunt + 0.02;

/** One way a plant can look. tall: height that it is made for; reach: its radius. tint: colour of its leaves as light, turned: in autumn. wood: colour of its bark against the picture. moss: how much grows on it. */
export interface Look { high: number; wide: number; /** How thick a trunk is at its foot, from the middle, and how many there are. */ girth?: number; stems?: number; /** Colour, as light, of the patches where bark has peeled off, and how much of it they are. */ peel?: [number, number, number, number]; grow: (l: Level) => Body; tint: number[]; turned?: number[]; wood?: number; moss?: number; /** Not drawn beyond this many metres. */ end?: number; /** Leaves that shine. */ gloss?: number }
const F = (f: Omit<Fir, 'seed'> & { seed?: number }, more: Omit<Look, 'high' | 'wide' | 'grow'>): Look => ({ high: f.high, wide: f.wide, girth: f.girth, stems: 1, grow: (l) => conifer({ seed: 1, ...f }, l), ...more });
const B = (f: Omit<Broad, 'seed'> & { seed?: number }, more: Omit<Look, 'high' | 'wide' | 'grow'>): Look => ({ high: f.high, wide: f.wide, girth: f.girth, stems: f.stems, grow: (l) => broadleaf({ seed: 1, ...f }, l), ...more });

const fir = { bark: BARK.fir, boughs: [CARD.firA, CARD.firB], hang: CARD.firSide, sag: 0.45, lift: 0.5, flat: 0.56, skirt: 0.3 }, big = [CARD.bigA, CARD.bigB], lobed = [CARD.lobedA, CARD.lobedB], oval = [CARD.ovalA, CARD.ovalB];
const FIR = [0x36482b, 0x3c4e2c, 0x33442b, 0x40542f], YELLOW = [0x9c7420, 0x8f691e, 0xa57f2a, 0x826425], ORANGE = [0x7c4d27, 0x84592a, 0x704426], RED = [0x6e3727, 0x7b412b, 0x60352a];
/** All looks. The order counts: far pictures are kept by it. */
export const LOOKS = {
  // Old firs and cedars of the Pacific northwest, bare far up.
  oldFir: F({ ...fir, high: 44, wide: 5.6, bare: 17, girth: 0.62, dense: 4.6, rise: [-0.12, 0.75], form: cone(0.62, 0.2), wild: 0.5, seed: 3 }, { tint: FIR, moss: 0.5 }),
  tallFir: F({ ...fir, high: 27, wide: 4.4, bare: 8.5, girth: 0.36, dense: 6.4, rise: [-0.08, 0.8], form: cone(0.72, 0.16), wild: 0.38, seed: 5 }, { tint: FIR, moss: 0.25 }),
  slimFir: F({ ...fir, high: 24, wide: 3.4, bare: 6.5, girth: 0.28, dense: 6.6, rise: [-0.15, 0.7], form: cone(0.8, 0.14), wild: 0.42, seed: 8 }, { tint: FIR, moss: 0.25 }),
  youngFir: F({ ...fir, high: 11, wide: 2.9, bare: 0.5, girth: 0.16, dense: 13, rise: [0.05, 0.85], form: cone(0.92, 0.06), wild: 0.24, seed: 9 }, { tint: [0x394c2a, 0x3f522e, 0x344628] }),
  cedar: F({ high: 26, wide: 4.6, bare: 3.2, girth: 0.52, bark: BARK.cedar, boughs: [CARD.cedar], hang: CARD.cedar, dense: 8.6, rise: [-0.25, 0.35], sag: 0.5, lift: 0.75, flat: 0.33, skirt: 0.36, form: cone(0.78, 0.1), wild: 0.26, seed: 12 }, { tint: [0x3e5025, 0x435528, 0x384a25], moss: 0.3 }),
  hemlock: F({ high: 28, wide: 4.2, bare: 6, girth: 0.34, bark: BARK.fir, boughs: [CARD.hemlock, CARD.firB], hang: CARD.hemlock, dense: 7.6, rise: [0.05, 0.6], sag: 0.8, lift: 0.1, flat: 0.44, skirt: 0.24, form: cone(0.7, 0.14), wild: 0.32, nod: 1, seed: 15 }, { tint: [0x3a4c2b, 0x40542e, 0x36472a], moss: 0.35 }),
  pine: F({ high: 15, wide: 4.2, bare: 4.4, girth: 0.24, bark: BARK.fir, boughs: [CARD.firA], hang: CARD.firSide, dense: 7, rise: [0.1, 0.9], sag: 0.05, lift: 0.5, flat: 0.62, skirt: 0.34, form: (t) => Math.min(1, 0.75 + t) * (1 - t ** 2.2) + 0.1, wild: 0.5, seed: 18 }, { tint: [0x3c4e32, 0x435436, 0x374630], wood: 0xd6c6ba }),
  bigleaf: B({ high: 19, wide: 7.4, bare: 3.2, girth: 0.52, bark: BARK.rough, stems: 2, apart: 1.9, limbs: 9, bunches: 50, bunch: 1.6, sprays: 30, cards: big, spray: 1.5, form: bell(0.5), hang: 0.35, seed: 21 }, { tint: [0x3e5420, 0x384d1e, 0x465b23], turned: YELLOW, moss: 1 }),
  plane: B({ high: 15, wide: 5.6, bare: 3.6, girth: 0.3, bark: BARK.smooth, stems: 1, apart: 0.5, limbs: 9, bunches: 46, bunch: 1.3, sprays: 32, cards: lobed, spray: 1.08, form: bell(0.45), hang: 0.15, seed: 24 }, { tint: [0x435626, 0x4a5e2a, 0x3d5023], turned: [0x826628, 0x725a26, 0x8a6f2f], wood: 0xd4f4f6, peel: [0.33, 0.31, 0.22, 0.75] }),
  maple: B({ high: 11, wide: 4.4, bare: 2.7, girth: 0.2, bark: BARK.rough, stems: 1, apart: 0.35, limbs: 8, bunches: 42, bunch: 1.08, sprays: 30, cards: lobed, spray: 0.94, form: bell(0.42, 0.7), hang: 0.05, seed: 27 }, { tint: [0x395020, 0x3f5723, 0x34491d], turned: [...ORANGE, ...RED] }),
  round: B({ high: 12, wide: 4.8, bare: 2.6, girth: 0.22, bark: BARK.rough, stems: 1, apart: 0.5, limbs: 9, bunches: 44, bunch: 1.15, sprays: 32, cards: oval, spray: 0.94, form: bell(0.46, 0.62), hang: 0.1, seed: 30 }, { tint: [0x3a5121, 0x415925, 0x344a1e], turned: [...YELLOW, ORANGE[1]] }),
  upright: B({ high: 13, wide: 2.7, bare: 2.4, girth: 0.18, bark: BARK.rough, stems: 1, apart: 0.15, limbs: 10, bunches: 40, bunch: 0.9, sprays: 28, cards: oval, spray: 0.85, form: bell(0.35, 0.7), hang: -0.35, seed: 33 }, { tint: [0x395022, 0x405826, 0x34491f], turned: [...YELLOW, ...RED] }),
  airy: B({ high: 15, wide: 3.6, bare: 3.4, girth: 0.17, bark: BARK.smooth, stems: 1, apart: 0.6, limbs: 10, bunches: 38, bunch: 1.0, sprays: 20, cards: oval, spray: 0.9, form: bell(0.45, 0.45), hang: 0.4, seed: 36 }, { tint: [0x455a28, 0x4b612c, 0x3f5325], turned: YELLOW, moss: 0.4 }),
  cherry: B({ high: 6.5, wide: 3.5, bare: 1.7, girth: 0.17, bark: BARK.smooth, stems: 1, apart: 0.35, limbs: 7, bunches: 32, bunch: 0.85, sprays: 26, cards: oval, spray: 0.76, form: bell(0.62, 0.45), hang: 0, seed: 39 }, { tint: [0x3a4f23, 0x405726], turned: [...ORANGE, 0x7d5422], wood: 0x9c8a84 }),
  madrona: B({ high: 11, wide: 4.4, bare: 3.4, girth: 0.3, bark: BARK.smooth, stems: 3, apart: 2.1, limbs: 11, bunches: 26, bunch: 0.82, sprays: 21, cards: [CARD.glossy], spray: 0.74, form: bell(0.62, 0.42), hang: -0.35, seed: 42 }, { tint: [0x3c4f1f, 0x445723, 0x36481d], wood: 0xeea070, peel: [0.42, 0.24, 0.12, 0.8], gloss: 1 }),
  shrub: B({ high: 2.1, wide: 1.35, bare: 0.12, girth: 0.05, bark: BARK.smooth, stems: 3, apart: 0.45, limbs: 6, bunches: 15, bunch: 0.42, sprays: 13, cards: [CARD.glossy], spray: 0.62, form: bell(0.45, 0.85), hang: -0.2, seed: 45 }, { tint: [0x2e4321, 0x344a25, 0x283b1f], end: 240, gloss: 1 }),
  bush: B({ high: 1.7, wide: 1.15, bare: 0.06, girth: 0.03, bark: BARK.rough, stems: 4, apart: 0.4, limbs: 5, bunches: 15, bunch: 0.4, sprays: 12, cards: oval, spray: 0.62, form: bell(0.45, 0.85), hang: 0, seed: 48 }, { tint: [0x384d22, 0x405626, 0x31441e], turned: RED, end: 240 }),
  // Trees planted a few years ago: a thin trunk and a small, close crown of leaves that are as large as those of an old tree.
  young: B({ high: 4.6, wide: 1.2, bare: 1.5, girth: 0.045, bark: BARK.smooth, stems: 1, apart: 0.08, limbs: 7, bunches: 24, bunch: 0.42, sprays: 15, cards: lobed, spray: 0.56, form: bell(0.4, 0.62), hang: -0.3, seed: 54 }, { tint: [0x3b5222, 0x425a26, 0x364b1f], turned: [...ORANGE, ...RED, YELLOW[1]] }),
  slip: B({ high: 4.6, wide: 1.25, bare: 1.4, girth: 0.045, bark: BARK.smooth, stems: 1, apart: 0.1, limbs: 7, bunches: 24, bunch: 0.42, sprays: 16, cards: oval, spray: 0.5, form: bell(0.45, 0.6), hang: -0.25, seed: 57 }, { tint: [0x3b5123, 0x435a28, 0x354a1f], turned: [...YELLOW, ORANGE[0]] }),
  // Sweetgums keep one straight trunk and a crown like a pyramid.
  sweetgum: B({ high: 15, wide: 4, bare: 2.5, girth: 0.21, bark: BARK.rough, stems: 1, apart: 0.12, limbs: 11, bunches: 48, bunch: 1.0, sprays: 30, cards: lobed, spray: 0.86, form: (t) => Math.min(1, 0.6 + t * 2.4) * (1 - t) ** 0.62 + 0.05, hang: -0.05, seed: 60 }, { tint: [0x3c5222, 0x445b27], turned: RED }),
  // Conifers that stand alone keep their boughs down to the ground: slim ones in gardens, and cedars on lawns.
  spire: F({ high: 7, wide: 1.05, bare: 0.12, girth: 0.09, bark: BARK.cedar, boughs: [CARD.cedar], hang: CARD.cedar, dense: 20, rise: [0.75, 1.15], sag: 0.1, lift: 0.3, flat: 0.62, skirt: 0.3, form: cone(0.6, 0.08), wild: 0.16, seed: 63 }, { tint: [0x3a4e2b, 0x435634] }),
  lawnCedar: F({ high: 12, wide: 3, bare: 0.15, girth: 0.24, bark: BARK.cedar, boughs: [CARD.cedar], hang: CARD.cedar, dense: 15, rise: [-0.12, 0.55], sag: 0.45, lift: 0.7, flat: 0.28, skirt: 0.36, form: cone(0.8, 0.08), wild: 0.2, seed: 66 }, { tint: [0x394929, 0x3e502d, 0x354528] }),
  fern: { high: 0.95, wide: 0.95, grow: (l: Level) => fern(0.95, 0.95, 22, l, 51), tint: [0x334b20, 0x3a5425, 0x2d431d], end: 110 } as Look,
};
export type LookName = keyof typeof LOOKS;
export const NAMES = Object.keys(LOOKS) as LookName[];
/** What makes the three coarser versions look like the first, so that one sees no change: how bright their leaves are, how much sun comes through them, then how much of its shadow the second version and the picture keep. Fewer, larger leaves hide more of the dark inside. Worked out by shots/change.mjs. */
export const EVEN: Partial<Record<LookName, readonly number[]>> = {
  oldFir: [1.02, 1.07, 1.12, 1, 1, 0.75, 1, 1],
  tallFir: [1.01, 1, 1.11, 0.84, 0.95, 0.68, 1, 1],
  slimFir: [1.05, 1.07, 1.18, 1, 1, 0.83, 1, 1],
  youngFir: [0.99, 0.99, 1.09, 0.8, 0.96, 0.45, 1, 1],
  cedar: [0.99, 0.98, 1.43, 0.69, 0.34, 0.52, 0.99, 0.89],
  hemlock: [1.03, 0.99, 1.13, 1, 1, 0.9, 1, 1],
  pine: [1.03, 1.06, 1.12, 0.52, 0.74, 0.38, 0.81, 0.66],
  bigleaf: [0.96, 0.94, 1.11, 0.64, 0.25, 0.27, 0.84, 0.89],
  plane: [0.95, 0.93, 1.06, 0.48, 0.31, 0.28, 0.89, 0.69],
  maple: [0.96, 0.93, 1.04, 0.49, 0.2, 0.29, 0.93, 0.73],
  round: [0.97, 0.99, 0.99, 0.66, 0.49, 0.4, 0.97, 0.97],
  upright: [0.98, 0.91, 0.98, 0.61, 0.38, 0.38, 1, 1],
  airy: [0.97, 0.94, 1.06, 0.71, 0.63, 0.48, 1, 0.96],
  cherry: [0.98, 0.9, 0.98, 0.82, 0.43, 0.43, 1, 1],
  madrona: [0.92, 0.9, 0.97, 0.63, 0.35, 0.57, 1, 0.88],
  young: [0.94, 0.8, 0.93, 0.83, 0.45, 0.48, 1, 1],
  slip: [0.97, 0.96, 0.9, 0.66, 0.6, 0.48, 0.97, 1],
  sweetgum: [0.98, 0.91, 1, 0.54, 0.35, 0.35, 1, 1],
  spire: [0.9, 0.94, 1.35, 0.99, 0.78, 0.5, 0.83, 0.52],
  lawnCedar: [0.97, 0.97, 1.39, 0.79, 0.41, 0.44, 1, 0.8],
};
