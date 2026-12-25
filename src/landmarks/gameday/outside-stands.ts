import { hash } from '../../shared/geo';
import type { P3 } from '../kit';
import type { Stuff } from './outside-kit';
import type { Pic } from './outside-print';
import { COLOURS } from './types';

// What stands around on a game day, each piece on its own ground: x to the right, y up, -z to the front, in metres.

type Pics = (name: string) => Pic;
const { navy: NAVY, green: GREEN, grey: GREY, white: WHITE } = COLOURS, STEEL = 0xa9afb3, DARK = 0x16181b, SOIL = 0x2b2d30;

/** A flat picture that looks to the front, its foot at y. */
export const face = (s: Stuff, x: number, y: number, z: number, w: number, h: number, pic?: Pic) => s.quad([x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z], pic);
const bar = (s: Stuff, a: P3, b: P3, r = 0.016, n = 5) => s.tube([a, b], r, n);

/** A tent that two people put up in a minute. trim: what is printed on the cloth that hangs from its edge. lamp: how bright it is under it at night. */
export function tent(s: Stuff, w: number, d: number, colour: number, o: { edge?: number; trim?: Pic; lamp?: number; back?: number; sides?: number; high?: number } = {}) {
  const H = o.high ?? 2.12, lamp = o.lamp ?? 0.75, X = w / 2, Z = d / 2;
  s.lamp = lamp * 0.6; s.dye(0xd6dadc, 'metal'); for (const a of [-1, 1]) for (const b of [-1, 1]) { s.box(a * (X - 0.04), 0, b * (Z - 0.04), 0.05, H, 0.05); if (w > 4) s.box(a * (X - 0.04), 0, b * (Z - 0.04), 0.15, 0.015, 0.15); }
  for (const [l, k, yaw] of [[w, Z, 0], [d, X, Math.PI / 2], [w, Z, Math.PI], [d, X, -Math.PI / 2]] as const) s.by(0, 0, 0, yaw, () => {
    s.lamp = lamp * 0.5; s.dye(0xc3c8cb, 'metal'); const n = Math.max(2, Math.round(l / 1.5));
    for (let i = 0; i < n; i++) { const a = -l / 2 + (i / n) * l + 0.04, b = -l / 2 + ((i + 1) / n) * l - 0.04; bar(s, [a, H - 0.32, -k + 0.05], [b, H - 0.03, -k + 0.05], 0.011, 4); bar(s, [a, H - 0.03, -k + 0.06], [b, H - 0.32, -k + 0.06], 0.011, 4); }
    s.lamp = lamp; s.dye(colour, 'lid'); const peak = H + 0.32 * Math.min(w, d) * 0.92, top = (l - Math.min(w, d)) / 2;
    s.sheet(8, 5, (u, v) => { const wide = (l / 2 + 0.03) * (1 - v) + Math.max(0, top) * v; return [wide * (1 - 2 * u), H + (peak - H) * (v - 0.16 * Math.sin(Math.PI * v)) - 0.05 * Math.sin(Math.PI * u) * (1 - v), -(k + 0.03) * (1 - v)]; }, undefined, (_, v) => 0.78 + 0.22 * Math.min(1, v * 3));
    s.lamp = lamp * 0.35; s.dye(o.trim && yaw === 0 ? WHITE : o.edge ?? colour, o.trim && yaw === 0 ? 'print' : 'cloth');
    s.sheet(12, 1, (u, v) => [(l / 2 + 0.035) * (1 - 2 * u), H - 0.31 + 0.31 * v - (o.trim ? 0 : 0.05 * Math.abs(Math.sin(u * Math.PI * Math.round(l * 1.6))) * (1 - v)), -k - 0.035 - 0.018 * Math.sin(u * 21) * (1 - v)], yaw === 0 ? o.trim : undefined, (_, v) => 0.86 + 0.14 * v);
  });
  s.lamp = lamp; if (o.back !== undefined) { s.dye(o.back, 'cloth'); s.sheet(10, 3, (u, v) => [X * (1 - 2 * u), 0.04 + (H - 0.06) * v, Z - 0.05 + 0.03 * Math.sin(u * 17) * (1.1 - v)], undefined, (_, v) => 0.6 + 0.4 * v); }
  if (o.sides !== undefined) { s.dye(o.sides, 'cloth'); for (const a of [-1, 1]) s.sheet(3, 8, (u, v) => [a * (X - 0.05 + 0.03 * Math.sin(v * 15)), 0.04 + (H - 0.06) * u, Z * (1 - 2 * v)], undefined, (u) => 0.6 + 0.4 * u); }
  if (lamp) { s.lamp = 0; s.dye(0xffdca0, 'bulb'); for (const a of w > 4 ? [-w / 4, w / 4] : [0]) { s.ball(a, H - 0.04, 0, 0.07, 0.07, 0.07, 8, 5); } s.dye(DARK, 'rubber'); for (const a of w > 4 ? [-w / 4, w / 4] : [0]) bar(s, [a, H + 0.02, 0], [a, H + 0.5, 0], 0.008, 3); }
}

/** A folding table. cloth: a cover that hangs down in folds, print: one with feathers. */
export function table(s: Stuff, x: number, z: number, w: number, d: number, lamp: number, cloth?: number, print?: Pic, drop = 0.44) {
  s.lamp = lamp; const H = 0.75; s.dye(0xd8d6cd, 'paint'); s.box(x, H - 0.045, z, w, 0.045, d, 0.012);
  s.dye(0x5b6166, 'metal'); for (const a of [-1, 1]) { s.tube([[x + a * (w / 2 - 0.16), 0, z - d / 2 + 0.07], [x + a * (w / 2 - 0.2), H - 0.05, z - d / 2 + 0.1], [x + a * (w / 2 - 0.2), H - 0.05, z + d / 2 - 0.1], [x + a * (w / 2 - 0.16), 0, z + d / 2 - 0.07]], 0.014, 5); }
  if (cloth === undefined) return; s.dye(cloth, print ? 'print' : 'cloth'); const X = w / 2 + 0.012, Z = d / 2 + 0.012, y = H + 0.006, full: [number, number, number, number] = [0, 0, 1, 1];
  s.quad([x + X, y, z - Z], [x - X, y, z - Z], [x - X, y, z + Z], [x + X, y, z + Z], print && cut(print, full));
  for (const [l, k, yaw] of [[X, Z, 0], [Z, X, Math.PI / 2], [X, Z, Math.PI], [Z, X, -Math.PI / 2]] as const) s.by(x, 0, z, yaw, () => s.sheet(Math.round(l * 9), 3, (u, v) => { const f = Math.sin(u * l * 22) * 0.6 + Math.sin(u * l * 9 + 2) * 0.4; return [l * (1 - 2 * u), y - drop * (1 - v), -k - (0.022 + 0.02 * f) * (1 - v)]; }, print, (u, v) => (0.72 + 0.28 * v) * (0.9 + 0.1 * Math.sin(u * l * 22))));
}
const cut = (p: Pic, [a, b, c, d]: [number, number, number, number]): Pic => [p[0] + (p[2] - p[0]) * a, p[1] + (p[3] - p[1]) * b, p[0] + (p[2] - p[0]) * c, p[1] + (p[3] - p[1]) * d];

const bottle = (s: Stuff, x: number, y: number, z: number, colour: number, cap: number, h = 0.21, r = 0.032) => { s.dye(colour, 'shiny'); s.turn(x, y, z, [[r, 0], [r, h * 0.6], [r * 0.4, h * 0.8], [r * 0.36, h * 0.92]], 6); s.dye(cap, 'paint'); s.turn(x, y, z, [[r * 0.46, h * 0.88], [r * 0.4, h], [0, h]], 5); };
const cup = (s: Stuff, x: number, y: number, z: number, colour: number) => { s.dye(colour, 'paint'); s.turn(x, y, z, [[0.028, 0], [0.041, 0.12], [0.027, 0.05]], 7); };
/** Bowls, trays, bottles and cups all over a table. */
export function feast(s: Stuff, x: number, y: number, z: number, w: number, d: number, lamp: number, seed: number) {
  s.lamp = lamp; const n = Math.max(2, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const h = (k: number) => hash(i + j * 11, k, seed), a = x - w / 2 + ((i + 0.5) / n) * w + 0.05 * (h(1) - 0.5), b = z + (j - 0.5) * d * 0.46 + 0.05 * (h(2) - 0.5), k = h(3);
    if (k < 0.24) { s.dye(0xb9bec2, 'metal'); s.box(a, y, b, 0.27, 0.05, 0.2, 0.012); s.dye([0x6b2f16, 0xb0742c, 0xc9912f, 0x7a3b1c][Math.floor(h(4) * 4)], 'food'); s.ball(a, y + 0.05, b, 0.118, 0.035, 0.084, 8, 3); }
    else if (k < 0.42) { s.dye([NAVY, GREEN, WHITE][Math.floor(h(4) * 3)], 'shiny'); s.turn(a, y, b, [[0.05, 0], [0.115, 0.075], [0.1, 0.05]], 10); s.dye([0xe0b45a, 0x5f7d2a, 0xb33a20, 0xe8d9a8][Math.floor(h(5) * 4)], 'food'); s.ball(a, y + 0.05, b, 0.1, 0.05, 0.1, 8, 3); }
    else if (k < 0.58) { for (const [q, c] of [[-0.05, 0xb3231a], [0.02, 0xe0a81c], [0.085, 0x3b2416]] as const) bottle(s, a + q, y, b + 0.03 * h(6), c, WHITE, 0.17 + 0.04 * h(7)); }
    else if (k < 0.78) { for (let q = 0; q < 3; q++) cup(s, a - 0.08 + 0.085 * q, y, b + 0.05 * (hash(q, i, seed) - 0.5), q % 2 ? GREEN : NAVY); }
    else { s.dye([0xc7482c, 0x2c62a8, GREEN][Math.floor(h(4) * 3)], 'shiny'); s.ball(a, y + 0.12, b, 0.1, 0.14, 0.045, 8, 5); }
  }
}

/** A chair that folds into a bag. */
export function chair(s: Stuff, x: number, z: number, yaw: number, colour: number, lamp = 0) {
  s.by(x, 0, z, yaw, () => {
    s.lamp = lamp; s.dye(0x33383d, 'metal'); for (const a of [-1, 1]) { bar(s, [a * 0.27, 0, -0.24], [-a * 0.25, 0.42, -0.22], 0.011, 4); bar(s, [a * 0.25, 0, 0.24], [a * 0.28, 0.92, 0.33], 0.011, 4); bar(s, [a * 0.27, 0, -0.24], [a * 0.25, 0.43, 0.26], 0.011, 4); bar(s, [a * 0.27, 0.6, -0.24], [a * 0.25, 0.42, -0.22], 0.011, 4); s.dye(colour, 'cloth'); s.box(a * 0.28, 0.6, 0.02, 0.07, 0.022, 0.5, 0.01); s.dye(0x33383d, 'metal'); }
    s.dye(colour, 'cloth'); s.sheet(4, 4, (u, v) => [0.25 * (1 - 2 * u), 0.43 - 0.05 * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(Math.PI * v)) - 0.03 * v, -0.24 + 0.46 * v], undefined, (_, v) => 1 - 0.3 * v); s.sheet(4, 4, (u, v) => [0.27 * (1 - 2 * u), 0.4 + 0.52 * v, 0.22 + 0.1 * v + 0.05 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.2 + 0.8 * v))], undefined, (_, v) => 0.7 + 0.3 * v);
  });
}

/** Places where smoke or steam rises: x, y, z in the field's metres above the ground, how much, how dark. */
export type Puff = { x: number; z: number; up: number; much: number };
/** A round grill with sausages over glowing coals. */
export function kettle(s: Stuff, x: number, z: number, colour = 0x101214) {
  s.dye(colour, 'shiny'); s.turn(x, 0.5, z, [[0.03, 0], [0.16, 0.03], [0.26, 0.12], [0.292, 0.25], [0.3, 0.25], [0.275, 0.24], [0.24, 0.13]], 15);
  s.dye(0xb7bcc0, 'metal'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; bar(s, [x + 0.14 * Math.cos(a), 0.54, z + 0.14 * Math.sin(a)], [x + 0.31 * Math.cos(a), 0.02, z + 0.31 * Math.sin(a)], 0.012); } s.turn(x, 0.2, z, [[0.17, 0], [0.18, 0.012], [0, 0.012]], 14);
  s.dye(0xff8030, 'coal'); s.turn(x, 0.64, z, [[0.25, 0], [0.12, 0.018], [0, 0.02]], 14); s.dye(0x878d91, 'metal'); for (let i = -4; i <= 4; i++) { const q = i * 0.057, l = Math.sqrt(0.28 * 0.28 - q * q); bar(s, [x + q, 0.745, z - l], [x + q, 0.745, z + l], 0.004, 3); }
  for (let i = 0; i < 9; i++) { const h = (k: number) => hash(i, k, Math.floor(x * 7)); s.dye(i % 3 ? 0x7c2f16 : 0x54240f, 'food'); s.ball(x - 0.15 + 0.15 * (i % 3), 0.768, z - 0.13 + 0.13 * Math.floor(i / 3) + 0.02 * h(1), 0.062, 0.02, 0.021, 6, 3); }
  s.dye(colour, 'shiny'); s.by(x + 0.33, 0.46, z + 0.04, 0, () => s.turn(0, 0, 0, [[0.012, 0.31], [0.13, 0.28], [0.25, 0.15], [0.295, 0], [0.285, 0], [0.24, 0.13]], 16)); s.dye(DARK, 'rubber'); s.box(x + 0.33, 0.77, z + 0.04, 0.11, 0.03, 0.03, 0.01);
}
/** A gas grill with its lid open. */
export function grill(s: Stuff, x: number, z: number, yaw: number) {
  s.by(x, 0, z, yaw, () => {
    s.dye(0x24272a, 'paint'); s.box(0, 0.1, 0, 0.74, 0.56, 0.48, 0.02, 0.6); s.dye(0xb9bfc3, 'metal'); s.box(0, 0.66, 0, 0.78, 0.2, 0.52, 0.03); for (const a of [-1, 1]) s.box(a * 0.58, 0.82, 0, 0.36, 0.03, 0.42, 0.012); for (let i = -1; i <= 1; i++) { s.dye(DARK, 'paint'); s.ball(i * 0.2, 0.76, -0.27, 0.027, 0.027, 0.02, 8, 5); }
    s.dye(0xff8030, 'coal'); s.quad([0.34, 0.868, -0.22], [-0.34, 0.868, -0.22], [-0.34, 0.868, 0.22], [0.34, 0.868, 0.22]); s.dye(0x6d7276, 'metal'); for (let i = -5; i <= 5; i++) bar(s, [i * 0.064, 0.88, -0.23], [i * 0.064, 0.88, 0.23], 0.006, 3);
    for (let i = 0; i < 8; i++) { s.dye(i % 2 ? 0x4b2412 : 0x6e3216, 'food'); s.ball(-0.25 + 0.165 * (i % 4), 0.895, i < 4 ? -0.1 : 0.09, 0.062, 0.018, 0.058, 7, 3); }
    s.dye(0xc3c9cc, 'metal'); s.sheet(5, 5, (u, v) => { const a = 0.35 + v * 1.55; return [0.39 * (1 - 2 * u), 0.87 + 0.46 * Math.sin(a) * 0.95, 0.24 + 0.26 - 0.3 * Math.cos(a - 0.5) + 0.05]; }, undefined, (_, v) => 0.6 + 0.4 * v); s.dye(DARK, 'rubber'); for (const a of [-1, 1]) s.turn(a * 0.33 - 0.03, 0.07, 0.2, [[0, 0], [0.07, 0], [0.07, 0.05], [0, 0.05]], 10, true);
  });
}
/** A black drum on wheels in which meat hangs in the smoke all night long. */
export function smoker(s: Stuff, x: number, z: number, yaw: number) {
  s.by(x, 0, z, yaw, () => {
    s.dye(0x1c1d1f, 'metal'); s.turn(-1.1, 1.02, 0, [[0, 0], [0.4, 0], [0.42, 0.03], [0.42, 2.17], [0.4, 2.2], [0, 2.2]], 20, true); s.turn(1.12, 0.84, 0, [[0, 0], [0.3, 0], [0.3, 0.62], [0, 0.62]], 16, true); s.turn(-0.92, 1.4, 0, [[0.075, 0], [0.075, 1.15], [0.11, 1.16], [0.02, 1.26]], 10);
    s.dye(0xc7cbce, 'metal'); s.tube([[0.75, 1.13, -0.42], [0.75, 1.13, -0.5], [-0.55, 1.13, -0.5], [-0.55, 1.13, -0.42]], 0.016, 6); s.turn(0.1, 1.3, -0.33, [[0.05, 0], [0.05, 0.03], [0, 0.03]], 10); s.dye(0x7a5534, 'wood'); s.box(0, 0.72, -0.62, 2.1, 0.035, 0.3, 0.01);
    s.dye(0x2b2e31, 'metal'); s.box(0, 0.42, 0, 2.5, 0.08, 0.7, 0.015); for (const a of [-0.8, 0.8]) for (const b of [-0.28, 0.28]) s.box(a, 0.48, b, 0.06, 0.24, 0.06); s.dye(DARK, 'rubber'); for (const b of [-0.46, 0.46]) s.by(0, 0, b, Math.PI / 2, () => s.turn(-0.07, 0.31, 0, [[0.12, 0], [0.29, 0], [0.31, 0.03], [0.31, 0.12], [0.29, 0.15], [0.12, 0.15]], 16, true));
    s.dye(0xff8030, 'coal'); s.quad([1.744, 0.68, 0.14], [1.744, 0.68, -0.14], [1.744, 0.8, -0.14], [1.744, 0.8, 0.14]); s.dye(0x6b4a2c, 'wood'); for (let i = 0; i < 9; i++) s.turn(1.05 + 0.02 * (i % 2), 0.09 + 0.12 * Math.floor(i / 4), 0.75 + 0.13 * (i % 4) + 0.06 * (Math.floor(i / 4) % 2), [[0, 0], [0.058, 0], [0.058, 0.44], [0, 0.44]], 7, true);
  });
}
export function cooler(s: Stuff, x: number, z: number, yaw: number, colour: number, lamp = 0) { s.by(x, 0, z, yaw, () => { s.lamp = lamp; s.dye(colour, 'paint'); s.box(0, 0.02, 0, 0.64, 0.33, 0.37, 0.035, 0.75); s.dye(0xeff0ec, 'paint'); s.box(0, 0.345, 0, 0.67, 0.075, 0.4, 0.03); s.dye(DARK, 'rubber'); s.tube([[0.34, 0.27, 0], [0.4, 0.27, -0.03], [0.4, 0.27, -0.12], [0.34, 0.27, -0.14]], 0.011, 4); s.box(0, 0.31, -0.2, 0.08, 0.07, 0.02, 0.006); }); }
/** Two boards with a hole, for a game with small bags. */
export function toss(s: Stuff, x: number, z: number, yaw: number, pic: Pics) {
  for (const k of [0, 1]) s.by(x, 0, z, yaw + k * Math.PI, () => s.by(0, 0, -3.4, 0, () => {
    const y = (v: number) => 0.09 + 0.23 * v; s.dye(WHITE, 'print'); s.quad([-0.3, y(0), 0.6], [0.3, y(0), 0.6], [0.3, y(1), -0.6], [-0.3, y(1), -0.6], pic('toss')); s.dye(0x8d6842, 'wood'); s.quad([0.3, 0, 0.6], [0.3, 0.02, -0.6], [0.3, y(1), -0.6], [0.3, y(0), 0.6]); s.quad([-0.3, 0.02, -0.6], [-0.3, 0, 0.6], [-0.3, y(0), 0.6], [-0.3, y(1), -0.6]); s.quad([-0.3, 0, 0.6], [0.3, 0, 0.6], [0.3, y(0), 0.6], [-0.3, y(0), 0.6]);
    for (let i = 0; i < 4; i++) { const v = 0.1 + 0.8 * hash(i, k, 3); s.dye(i % 2 ? GREEN : GREY, 'cloth'); if (i === 3) s.ball(0.5, 0.035, 0.3 - v, 0.08, 0.03, 0.08, 8, 4); else s.ball(0.42 * (hash(i, k, 8) - 0.5), y(v) + 0.025, 0.6 - 1.2 * v, 0.078, 0.026, 0.078, 8, 4); }
  }));
}
/** A pole that stands on a plate or in a bucket. */
export function pole(s: Stuff, x: number, z: number, h: number, r = 0.022, foot = true) { s.dye(0xd3d7da, 'metal'); s.tube([[x, 0, z], [x, h * 0.55, z], [x, h, z]], (i) => r * (1 - 0.2 * i), 7); s.ball(x, h + 0.02, z, r * 1.7, r * 1.7, r * 1.7, 8, 5); if (foot) { s.dye(DARK, 'rubber'); s.turn(x, 0, z, [[0.24, 0], [0.25, 0.05], [0.06, 0.08], [0.05, 0.2]], 14); } }
/** Its cloth flies to the side that yaw says. Goes into the mesh that the wind moves. */
export function flies(s: Stuff, y: number, w: number, h: number, pic: Pic, yaw = 0, loose = 0.9) {
  // Two cloths back to back, so that the number can be read from both sides.
  s.by(0, 0, 0, yaw, () => { s.dye(WHITE, 'print'); for (const q of [1, -1]) s.sheet(Math.max(6, Math.round(w * 7)), 4, (a, v) => { const u = q > 0 ? a : 1 - a; return [w * u, y - h * (1 - v) - 0.1 * w * u * u, 0.1 * w * Math.sin(u * 5) * u + 0.008 * q]; }, pic, undefined, (a) => Math.sqrt(q > 0 ? a : 1 - a) * loose * Math.min(1, 0.45 + 0.3 * w)); });
}
/** A tall narrow banner on a bent rod. pole: the rod and its foot, cloth: what the wind moves. */
export function banner(pole_: Stuff, cloth: Stuff, x: number, z: number, yaw: number, pic: Pic, h = 3.5) {
  const w = 0.72, up = (v: number) => 0.55 + (h - 0.55) * v, back = (v: number) => (v < 0.8 ? 0 : w * 0.86 * ((v - 0.8) / 0.2) ** 2);
  pole_.at(x, z, yaw).dye(0x24282c, 'metal'); pole_.tube([[0, 0, 0], [0, h * 0.5, 0], ...Array.from({ length: 6 }, (_, i): P3 => { const v = 0.8 + 0.04 * i; return [-back(v), up(v), 0]; })], (i) => 0.017 - 0.0015 * i, 5); pole_.dye(DARK, 'rubber'); pole_.box(0, 0, 0, 0.5, 0.035, 0.5, 0.012); pole_.ball(0, 0.08, 0, 0.17, 0.07, 0.17, 10, 5);
  cloth.at(x, z, yaw).dye(WHITE, 'print'); for (const q of [1, -1]) cloth.sheet(4, 14, (a, v) => { const u = q > 0 ? a : 1 - a; return [-back(v) - (w - back(v)) * u - 0.01, up(v) - 0.03 * u, 0.02 * Math.sin(v * 9) * u - 0.007 * q]; }, pic, undefined, (a) => 0.62 * (q > 0 ? a : 1 - a) ** 2);
}
/** Small triangles on a string, or bulbs. */
export function string(s: Stuff, a: P3, b: P3, sag: number, what: 'flags' | 'bulbs', n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / (what === 'flags' ? 0.42 : 0.62))) {
  const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l;
  s.dye(DARK, 'rubber'); s.tube(Array.from({ length: Math.max(4, Math.round(l / 1.6)) + 1 }, (_, i, q = Math.max(4, Math.round(l / 1.6))) => at(i / q)), 0.007, 3);
  for (let i = 0; i < n; i++) { const [x, y, z] = at((i + 0.5) / n); if (what === 'bulbs') { s.dye(0xffd590, 'bulb'); s.ball(x, y - 0.06, z, 0.034, 0.045, 0.034, 6, 4); continue; } s.dye([NAVY, GREEN, WHITE][i % 3], 'cloth'); const p = s.point([x - 0.14 * dx, y, z - 0.14 * dz], [-dz, 0, dx], 0, 0, 1, 0), q = s.point([x + 0.14 * dx, y, z + 0.14 * dz], [-dz, 0, dx], 0, 0, 1, 0), r = s.point([x, y - 0.33, z], [-dz, 0, dx], 0, 0, 1, 0.5); s.tri(p, q, r); }
}
export function barrier(s: Stuff, x: number, z: number, yaw: number) {
  s.at(x, z, yaw).dye(STEEL, 'metal'); s.tube([[-1.1, 0.14, 0], [-1.1, 1, 0], [-1.02, 1.08, 0], [1.02, 1.08, 0], [1.1, 1, 0], [1.1, 0.14, 0]], 0.019, 5); bar(s, [-1.1, 0.2, 0], [1.1, 0.2, 0], 0.015, 4); for (let i = 1; i < 14; i++) bar(s, [-1.1 + (i * 2.2) / 14, 0.2, 0], [-1.1 + (i * 2.2) / 14, 1.07, 0], 0.0075, 3); for (const a of [-0.85, 0.85]) s.tube([[a, 0.01, -0.3], [a, 0.14, 0], [a, 0.01, 0.3]], 0.018, 4);
}
export function cone(s: Stuff, x: number, z: number) { s.at(x, z).dye(0xe8501a, 'rubber'); s.box(0, 0, 0, 0.38, 0.035, 0.38, 0.015); s.turn(0, 0.03, 0, [[0.14, 0], [0.101, 0.22]], 12); s.dye(0xf4f4f0, 'paint'); s.turn(0, 0.03, 0, [[0.102, 0.22], [0.075, 0.38]], 12); s.dye(0xe8501a, 'rubber'); s.turn(0, 0.03, 0, [[0.074, 0.38], [0.033, 0.67], [0, 0.68]], 12); }
export function loo(s: Stuff, x: number, z: number, yaw: number, colour: number) {
  s.at(x, z, yaw).dye(colour, 'paint'); s.box(0, 0.1, 0, 1.12, 2.02, 1.16, 0.03, 0.7); s.dye(0xeff0ec, 'paint'); s.box(0, 2.12, 0, 1.18, 0.1, 1.22, 0.05); s.box(0, 2.2, 0.03, 0.9, 0.1, 0.9, 0.05); s.dye(DARK, 'rubber'); s.box(0, 0, 0, 1.18, 0.1, 1.22, 0.01); s.dye(0xd9dcd8, 'paint'); s.box(0, 0.14, -0.585, 0.76, 1.86, 0.03, 0.01); s.dye(colour, 'paint'); s.box(0, 0.2, -0.6, 0.66, 1.72, 0.02, 0.008); s.dye(0x3a3f43, 'metal'); s.box(-0.27, 1.02, -0.62, 0.05, 0.16, 0.03, 0.01); s.dye(GREEN, 'bulb'); s.box(-0.27, 1.22, -0.612, 0.06, 0.03, 0.01); s.dye(0x5b6166, 'paint'); s.turn(0.38, 2.2, 0.42, [[0.045, 0], [0.045, 0.42], [0, 0.42]], 8);
  s.dye(0x24282c, 'paint'); for (let i = 0; i < 5; i++) s.box(0, 1.93 - i * 0.045, -0.612, 0.5, 0.018, 0.01);
}

/** A cart with sausages under a parasol. */
export function cart(s: Stuff, pic: Pics) {
  s.lamp = 0.6; s.dye(0xc9ced1, 'metal'); s.box(0, 0.34, 0, 1.75, 0.6, 0.8, 0.03, 0.7); s.box(0, 0.94, 0, 1.86, 0.04, 0.92, 0.015); s.dye(0x8c2a1c, 'paint'); s.box(0, 0.4, -0.405, 1.6, 0.48, 0.02, 0.008); s.dye(WHITE, 'print'); face(s, 0, 0.47, -0.42, 1.5, 0.3, pic('dogs'));
  s.dye(0x8e9599, 'metal'); s.box(0.35, 0.97, 0.05, 0.8, 0.1, 0.5, 0.02); for (let i = 0; i < 10; i++) { s.dye(i % 2 ? 0xa9441f : 0x8c3517, 'food'); s.ball(0.05 + 0.15 * (i % 5), 1.085, i < 5 ? -0.06 : 0.14, 0.022, 0.022, 0.085, 6, 4); s.dye(0xd8a25a, 'cloth'); if (i < 6) s.ball(-0.45 + 0.13 * (i % 3), 1.0 + 0.06 * Math.floor(i / 3), 0.16, 0.055, 0.04, 0.09, 8, 4); }
  for (const [x, c] of [[-0.75, 0xb3231a], [-0.67, 0xe0a81c], [-0.59, 0x4d7a2a]] as const) bottle(s, x, 0.98, -0.28, c, c, 0.22); s.dye(0xd9e4e8, 'shiny'); s.box(0.35, 1.06, -0.3, 0.86, 0.28, 0.012); s.dye(DARK, 'rubber'); for (const b of [-0.44, 0.44]) s.by(-0.45, 0, b, Math.PI / 2, () => s.turn(-0.03, 0.27, 0, [[0.05, 0], [0.22, 0], [0.27, 0.02], [0.27, 0.05], [0.22, 0.07], [0.05, 0.07]], 16, true)); s.dye(STEEL, 'metal'); s.box(0.7, 0, 0, 0.05, 0.34, 0.05); s.tube([[0.9, 0.86, -0.3], [1.14, 0.88, -0.3], [1.14, 0.88, 0.3], [0.9, 0.86, 0.3]], 0.016, 5);
  parasol(s, 0.02, 0.3, 1.25, 2.35); s.lamp = 0.5; s.dye(WHITE, 'print'); face(s, -1.25, 0.5, -0.3, 0.55, 0.68, pic('menu3')); s.dye(0x3b2a1e, 'wood'); s.box(-1.25, 0, -0.27, 0.6, 1.2, 0.03, 0.008); s.lamp = 0; s.dye(0xffdca0, 'bulb'); s.ball(0.02, 2.05, 0.18, 0.06, 0.07, 0.06, 8, 5);
}
export function parasol(s: Stuff, x: number, z: number, r: number, h: number) {
  s.lamp = 0.4; s.dye(0xdfe2e4, 'metal'); s.tube([[x, 0.9, z], [x, h + 0.42, z]], 0.02, 6); s.lamp = 0.8;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; s.dye(i % 2 ? GREEN : NAVY, 'lid'); s.sheet(3, 4, (u, v) => { const q = b + (a - b) * u, k = (1 - v) * (1 - 0.06 * Math.sin(Math.PI * u) * (1 - v)); return [x + r * k * Math.cos(q), h + 0.42 * (1 - (1 - v) ** 1.7), z + r * k * Math.sin(q)]; }); s.sheet(3, 1, (u, v) => { const q = b + (a - b) * u, k = 1 - 0.06 * Math.sin(Math.PI * u); return [x + r * k * Math.cos(q), h - 0.17 * (1 - v) * (1 - 0.35 * Math.sin(Math.PI * u) * 0), z + r * k * Math.sin(q)]; }, undefined, () => 0.85); }
}

/** A truck that is a kitchen. Whoever sells stands 0.62 m above the street behind the window. */
export function truck(s: Stuff, name: Pic, menu: Pic, body: number, band: number) {
  const L = 5.1, D = 2.25, Z = D / 2, B = 0.46, T = 2.95, a = -1.85, b = 1.35, lo = 1.18, hi = 2.22; // the window from a to b
  s.lamp = 0.6; s.dye(body, 'paint'); s.box(0, B, -Z + 0.04, L, lo - B, 0.08, 0.03); s.box(0, hi, -Z + 0.04, L, T - hi, 0.08, 0.03); s.box((a - L / 2) / 2, lo, -Z + 0.04, a + L / 2, hi - lo, 0.08); s.box((b + L / 2) / 2, lo, -Z + 0.04, L / 2 - b, hi - lo, 0.08); s.lamp = 0; s.box(0, B, Z - 0.04, L, T - B, 0.08, 0.03); for (const x of [-1, 1]) s.box(x * (L / 2 - 0.04), B, 0, 0.08, T - B, D, 0.03); s.box(0, T - 0.06, 0, L, 0.1, D, 0.05);
  s.dye(band, 'paint'); s.lamp = 0.6; s.box(0, B + 0.16, -Z - 0.005, L - 0.1, 0.2, 0.02, 0.006); s.lamp = 0; s.box(0, B + 0.16, Z + 0.005, L - 0.1, 0.2, 0.02, 0.006); s.dye(SOIL, 'paint'); s.box(-0.7, 0.3, 0, L + 1.2, 0.2, D - 0.3, 0.03);
  // The kitchen behind it.
  s.lamp = 1; s.dye(0xd6dadb, 'metal'); s.quad([b, lo, 0.7], [a, lo, 0.7], [a, hi, 0.7], [b, hi, 0.7]); s.dye(0xb9bfc2, 'metal'); s.box((a + b) / 2, 1.05, 0.45, b - a, 0.05, 0.5); s.dye(0x595f63, 'metal'); s.box((a + b) / 2, 1.95, 0.52, b - a - 0.4, 0.2, 0.36, 0.03); for (let i = 0; i < 9; i++) { const x = a + 0.3 + i * 0.34; if (i % 3 === 1) bottle(s, x, 1.1, 0.5, [0xb3231a, 0xe0a81c, 0x3b2416][i % 3], WHITE, 0.24, 0.036); else { s.dye([0xb9bec2, 0x8c2a1c, 0xe7e2d2][i % 3], i % 3 ? 'paint' : 'metal'); s.turn(x, 1.1, 0.48, [[0.1, 0], [0.11, 0.2], [0.09, 0.2], [0, 0.19]], 10); } }
  s.lamp = 0; s.dye(0xfff0cc, 'bulb'); s.box((a + b) / 2, hi - 0.06, -Z + 0.3, b - a - 0.5, 0.03, 0.06);
  // Counter, hatch and boards.
  s.lamp = 0.9; s.dye(0xc9ced1, 'metal'); s.box((a + b) / 2, lo - 0.02, -Z - 0.16, b - a, 0.035, 0.36, 0.01); for (let i = 0; i < 4; i++) bottle(s, a + 0.4 + 0.09 * i, lo + 0.015, -Z - 0.12, [0xb3231a, 0xe0a81c, 0x3b2416, WHITE][i], DARK, 0.18, 0.027); s.dye(0xf0ede2, 'paint'); s.box(b - 0.5, lo + 0.015, -Z - 0.14, 0.2, 0.1, 0.12, 0.01);
  s.lamp = 0.8; s.dye(band, 'paint'); s.quad([b, hi + 0.62, -Z - 1.02], [a, hi + 0.62, -Z - 1.02], [a, hi + 0.06, -Z - 0.02], [b, hi + 0.06, -Z - 0.02]); s.quad([b, hi + 0.6, -Z - 1.02], [b, hi + 0.04, -Z - 0.02], [a, hi + 0.04, -Z - 0.02], [a, hi + 0.6, -Z - 1.02]); s.dye(STEEL, 'metal'); for (const x of [a + 0.06, b - 0.06]) bar(s, [x, hi - 0.35, -Z - 0.03], [x, hi + 0.42, -Z - 0.72], 0.012, 4);
  s.lamp = 0.7; s.dye(WHITE, 'print'); face(s, b + 0.62, 1.12, -Z - 0.012, 0.84, 1.02, menu); s.lamp = 0; s.dye(WHITE, 'sign'); face(s, 0, T + 0.09, -Z + 0.24, 4.1, 0.6, name); s.dye(DARK, 'paint'); s.box(0, T + 0.05, -Z + 0.3, 4.2, 0.68, 0.08, 0.02); s.dye(0xb9bfc2, 'metal'); s.box(1.5, T + 0.04, 0.3, 0.7, 0.36, 0.7, 0.05); s.turn(-1.7, T + 0.03, 0.4, [[0.14, 0], [0.14, 0.35], [0.24, 0.37], [0.03, 0.55]], 12);
  // The cab, to the right of the kitchen.
  const X = -L / 2; s.dye(body, 'paint'); s.box(X - 0.75, B, 0, 1.5, 0.75, D - 0.12, 0.1); s.tube([[X - 0.02, 2.36, -Z + 0.1], [X - 0.72, 2.36, -Z + 0.1], [X - 1.38, 1.2, -Z + 0.1]], 0.05, 5); s.tube([[X - 0.02, 2.36, Z - 0.1], [X - 0.72, 2.36, Z - 0.1], [X - 1.38, 1.2, Z - 0.1]], 0.05, 5); s.box(X - 0.38, 2.32, 0, 0.76, 0.1, D - 0.14, 0.04);
  s.dye(0x141b22, 'shiny'); s.quad([X - 1.4, 1.2, Z - 0.12], [X - 1.4, 1.2, -Z + 0.12], [X - 0.74, 2.34, -Z + 0.12], [X - 0.74, 2.34, Z - 0.12]); for (const q of [-1, 1]) { const z = q * (Z - 0.09), p = [[X, 1.2, z], [X - 1.36, 1.2, z], [X - 0.74, 2.34, z], [X, 2.34, z]] as P3[]; s.quad(p[0], p[1], p[2], p[3]); }
  s.dye(0xf3efe0, 'shiny'); for (const q of [-0.72, 0.72]) s.ball(X - 1.5, 0.86, q, 0.05, 0.1, 0.13, 14, 8); s.dye(0x3a3f43, 'metal'); s.box(X - 1.52, 0.42, 0, 0.14, 0.2, D, 0.04);
  for (const x of [X - 0.72, 1.35]) for (const q of [-1, 1]) s.by(x, 0, q * (Z - 0.14), Math.PI / 2, () => { s.dye(DARK, 'rubber'); s.turn(-0.13, 0.4, 0, [[0.2, 0], [0.37, 0], [0.4, 0.04], [0.4, 0.22], [0.37, 0.26], [0.2, 0.26]], 18, true); s.dye(0xb9bfc2, 'metal'); s.turn(-0.11, 0.4, 0, [[0, 0], [0.21, 0], [0.21, 0.22], [0, 0.22]], 14, true); });
}

/** A tent full of things in blue and green. */
export function shop(s: Stuff, pic: Pics, w: number, seed: number) {
  tent(s, w, 3, NAVY, { edge: GREEN, trim: pic('goods'), lamp: 1, back: 0x1b2430, high: 2.3 }); const shirts = ['shirtN', 'shirtG', 'shirtW', 'shirtS'];
  table(s, 0, -1.05, w - 0.5, 0.75, 1, WHITE, pic('plumes'), 0.68);
  for (let i = 0; i < Math.floor((w - 0.9) / 0.42); i++) { const x = -(w - 0.9) / 2 + 0.21 + i * 0.42, h = (k: number) => hash(i, k, seed); s.lamp = 1;
    if (i % 4 === 3) { for (let q = 0; q < 4; q++) { s.dye([NAVY, GREEN, GREY, WHITE][(q + i) % 4], 'cloth'); const a = x - 0.09 + 0.18 * (q % 2), b = -1.2 + 0.24 * (q >> 1); s.ball(a, 0.82, b, 0.085, 0.09, 0.095, 10, 6); s.dye([GREEN, NAVY, NAVY, GREEN][(q + i) % 4], 'cloth'); s.ball(a, 0.92, b, 0.03, 0.03, 0.03, 6, 4); } }
    else for (let q = 0; q < 3 + Math.floor(3 * h(1)); q++) { s.dye([NAVY, GREEN, NAVY, GREY, WHITE][Math.floor(hash(i, q, seed) * 5)], 'cloth'); s.box(x + 0.012 * (q % 2), 0.765 + q * 0.035, -1.05, 0.3, 0.034, 0.36, 0.014); }
  }
  // Shirts on the back wall in two rows, scarves on a rail at the side, big hands on sticks at the front.
  const many = Math.floor((w - 0.6) / 0.66);
  for (let r = 0; r < 2; r++) for (let i = 0; i < many; i++) { const x = (i - (many - 1) / 2) * 0.66, y = 1.5 - r * 0.72, z = 1.36 - 0.05 * r, name = shirts[(i + r * 2 + seed) % 4], p = pic(name), sleeve = cut(p, [0.02, 0.3, 0.12, 0.6]); s.lamp = 1; s.dye(WHITE, 'print'); face(s, x, y, z, 0.44, 0.6, p); for (const q of [-1, 1]) s.quad([x + q * (q > 0 ? 0.34 : 0.22), y + (q > 0 ? 0.26 : 0.38), z + 0.01], [x + q * (q > 0 ? 0.22 : 0.34), y + (q > 0 ? 0.38 : 0.26), z + 0.01], [x + q * (q > 0 ? 0.22 : 0.3), y + (q > 0 ? 0.6 : 0.42), z + 0.01], [x + q * (q > 0 ? 0.3 : 0.22), y + (q > 0 ? 0.42 : 0.6), z + 0.01], sleeve); }
  s.dye(STEEL, 'metal'); for (const q of [-1, 1]) { const x = q * (w / 2 - 0.2); s.lamp = 0.9; s.dye(STEEL, 'metal'); s.tube([[x, 0, -0.45], [x, 1.62, -0.45], [x, 1.62, 1.1], [x, 0, 1.1]], 0.016, 5); s.dye(WHITE, 'print'); for (let i = 0; i < 9; i++) { const z = -0.36 + i * 0.17, p = pic(`scarf${1 + ((i + seed) % 3)}`); for (const e of [-1, 1]) s.sheet(4, 1, (u, v) => [x + e * (0.024 + 0.012 * Math.sin(u * 7 + i)), 1.64 - 0.62 * u - 0.1 * hash(i, 2, seed) * u, z + 0.15 * v], cut(p, e < 0 ? [0, 0, 0.5, 1] : [0.5, 0, 1, 1])); } }
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.5 + 0.05, y = 1.32 + 0.1 * (i % 2); s.lamp = 0.9; s.dye(0x6b4a2c, 'wood'); bar(s, [x, 0.78, -0.78], [x, y, -0.78], 0.009, 4); s.dye(GREEN, 'cloth'); s.box(x, y, -0.78, 0.24, 0.27, 0.05, 0.022); s.box(x, y + 0.24, -0.78, 0.075, 0.27, 0.045, 0.02); s.box(x - 0.14, y + 0.08, -0.78, 0.07, 0.15, 0.045, 0.02); s.dye(WHITE, 'print'); face(s, x, y + 0.03, -0.807, 0.17, 0.2, cut(pic('hand'), [0.12, 0.42, 0.88, 0.82])); }
}

/** An arch full of air over the way to the stadium. */
export function arch(s: Stuff, pic: Pics, wide: number, high: number) {
  const R = 0.62, n = 22, W = wide / 2 + R, at = (t: number): P3 => { const a = Math.PI * t, c = Math.cos(a), q = Math.sin(a); return [W * Math.sign(c) * Math.abs(c) ** 0.55, high * q ** 0.62 * (q > 0.02 ? 1 : 0), 0]; };
  for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); s.dye(i % 4 === 1 ? GREEN : i === 0 || i === n - 1 ? DARK : NAVY, 'cloth'); s.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], b], (j) => R * (j === 1 ? 1.03 : 0.97), 14, 0.95); }
  for (const f of [0, Math.PI]) s.by(0, 0, 0, f, () => { const board = (back: number) => (u: number, v: number): P3 => [(wide * 0.33) * (1 - 2 * u), high - 0.72 + 1.32 * v, back - R - 0.05 - 0.05 * Math.sin(Math.PI * u)]; s.lamp = 0.8; s.dye(WHITE, 'sign'); s.sheet(6, 1, board(0), pic('welcome')); s.lamp = 0; s.dye(DARK, 'cloth'); s.sheet(6, 1, board(0.02)); });
  s.dye(0xd8dad4, 'cloth'); for (const x of [-1, 1]) for (const z of [-1, 1]) { bar(s, [x * W, high * 0.7, z * 0.4], [x * (W + 0.5), 0.05, z * 3.1], 0.008, 3); s.box(x * (W + 0.5), 0, z * 3.1, 0.4, 0.22, 0.4, 0.04); }
}

/** What one walks through: a lit hall behind a frame in the wall, a roof with a sign, arches that look for metal, and counters. The front of the wall is at z 0. lanes: x of the middle of each. */
export function gate(s: Stuff, pic: Pics, name: string, lanes: number[], wide: number, /** Where there is little room bags are looked at right in front of it. */ tight = false) {
  const w = lanes.length * wide + 1.6, X = w / 2, H = 3.35, D = 1.5, n = Math.max(1, Math.round(w / 3.4));
  s.dye(WHITE, 'hall'); for (let i = 0; i < n; i++) { const a = X - (i / n) * w, b = X - ((i + 1) / n) * w; s.quad([a, 0.02, -0.1], [b, 0.02, -0.1], [b, H, -0.1], [a, H, -0.1], cut(pic('hall'), n > 1 ? [i / n * 0.5, 0, i / n * 0.5 + 0.5, 1] : [0.1, 0, 0.9, 1])); }
  s.lamp = 1; s.dye(0x5f666b, 'paint'); for (const q of [-1, 1]) s.quad([q * X, 0, q > 0 ? -0.1 : -D], [q * X, 0, q > 0 ? -D : -0.1], [q * X, H, q > 0 ? -D : -0.1], [q * X, H, q > 0 ? -0.1 : -D]);
  s.lamp = 0.5; s.dye(NAVY, 'paint'); for (let i = 0; i <= n; i++) { const x = -X + (i / n) * w; if (i === 0 || i === n) s.box(x, 0, -D / 2 + 0.1, 0.36, H, D + 0.5, 0.04, 0.8); else s.box(x, 0, -0.22, 0.14, H, 0.24, 0.03); }
  s.box(0, H, -D / 2 - 0.15, w + 1, 0.34, D + 1, 0.06); s.dye(GREEN, 'sign'); s.box(0, H + 0.05, -D - 0.66, w + 0.9, 0.06, 0.02); s.lamp = 0; s.dye(NAVY, 'paint'); s.box(0, H + 0.34, -D - 0.3, Math.min(w, 9) + 0.5, 1.16, 0.3, 0.04); s.dye(WHITE, 'sign'); face(s, 0, H + 0.42, -D - 0.465, Math.min(w, 9), Math.min(w, 9) * 0.109, pic(name)); s.dye(0xffe6ba, 'bulb'); for (let i = 0; i < n * 2; i++) s.box(-X + ((i + 0.5) / (n * 2)) * w, H - 0.03, -D * 0.6, 0.5, 0.03, 0.16);
  // Four metres ahead of it bags are looked at, another two metres on tickets.
  s.by(0, 0, tight ? 2.6 : 0, 0, () => { for (const x of lanes) { s.lamp = 0.35; s.dye(0xc5cacc, 'paint'); const r = wide / 2 - 0.045; for (const q of [-1, 1]) s.box(x + q * r, 0, -5.2, 0.075, 2.12, 0.5, 0.02); s.box(x, 2.12, -5.2, wide, 0.24, 0.5, 0.03); s.dye(0x2d6bff, 'bulb'); s.box(x, 2.21, -5.46, 0.3, 0.05, 0.01); } });
  lanes.forEach((x, i) => { if (i % 2 || tight) return; const a = x - wide / 2; s.lamp = 0.3; s.dye(0x2a2e33, 'paint'); s.box(a, 0, -8.4, 0.12, 1.02, 0.3, 0.03); s.box(a, 1.02, -8.44, 0.16, 0.2, 0.12, 0.02); s.dye(GREEN, 'sign'); s.box(a, 1.06, -8.51, 0.11, 0.12, 0.01); });
  const E = Math.min(...lanes) - wide / 2 - 0.75; s.by(E, 0, tight ? -2.8 : -5.4, Math.PI / 2, () => { table(s, 0, 0, 1.7, 0.7, 0.4, NAVY); s.dye(0x8b9196, 'paint'); for (const a of [-0.5, 0, 0.5]) { s.box(a, 0.76, 0, 0.42, 0.13, 0.32, 0.02); s.dye([GREEN, 0x3d4247, 0x8b9196][Math.round(a * 2 + 1)], 'paint'); } });
}

/** One side of the little house on the square, dressed for the day: 2 a shop with lit windows, 1 a wall with the name, 0 a narrow end. */
export function clad(s: Stuff, pic: Pics, w: number, kind: number) {
  const H = 5.75, z = -0.24; s.lamp = 0.6; s.dye(NAVY, 'paint'); s.box(0, -0.4, -0.1, w, H + 0.4, 0.24, 0.03, 0.88); s.dye(GREEN, 'sign'); s.box(0, H - 0.12, z, w, 0.1, 0.05);
  if (!kind) { s.dye(WHITE, 'print'); face(s, 0, 0.5, z, 1.06, 4.95, pic('tallG')); return; }
  s.box(0, 3.28, z, w, 0.08, 0.05); s.dye(WHITE, 'sign'); face(s, 0, 3.46, z, 10.9, 2.04, pic('mark'));
  if (kind < 2) { s.dye(WHITE, 'print'); for (const q of [-1, 1]) face(s, q * 3.3, 0.35, z, 5.4, 2.8, pic('plumes')); return; }
  s.lamp = 1; s.dye(WHITE, 'hall'); face(s, 0, 0.02, z, 2.3, 2.5, cut(pic('hall'), [0.3, 0, 0.7, 1])); for (const q of [-1, 1]) face(s, q * 3.95, 0.5, z, 4.1, 2.05, cut(pic('hall'), q > 0 ? [0, 0, 0.7, 1] : [0.3, 0, 1, 1]));
  s.dye(WHITE, 'print'); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) face(s, q * 3.95 + (i - 1.5) * 0.98, 0.72, z - 0.012, 0.72, 0.84, pic(['shirtN', 'shirtG', 'shirtW', 'shirtS'][(i + (q > 0 ? 1 : 0)) % 4]));
  s.dye(0x2a2e33, 'metal'); for (const x of [0, 1.17, 1.88, 3.95, 6.02]) for (const q of x ? [-1, 1] : [0]) s.box(q * x, 0.02, z - 0.02, 0.09, 2.56, 0.07, 0.01); for (const q of [-1, 1]) s.box(q * 3.95, 0.4, z - 0.03, 4.2, 0.1, 0.1, 0.01);
  s.dye(WHITE, 'sign'); face(s, 0, 2.68, z - 0.01, 3.6, 0.52, pic('goods')); s.dye(GREEN, 'cloth');
  for (const q of [-1, 1]) { const a = q * 3.95 + 2.2, b = q * 3.95 - 2.2; s.quad([a, 2.72, -1.35], [b, 2.72, -1.35], [b, 3.2, z], [a, 3.2, z]); s.quad([b, 2.7, -1.35], [a, 2.7, -1.35], [a, 3.18, z], [b, 3.18, z]); s.quad([a, 2.54, -1.36], [b, 2.54, -1.36], [b, 2.72, -1.35], [a, 2.72, -1.35]); }
  s.dye(0xffe6ba, 'bulb'); for (const x of [-5, -3.95, -2.9, -0.7, 0.7, 2.9, 3.95, 5]) s.box(x, 2.6, -0.5, 0.42, 0.04, 0.1);
}
/** The way in for bicycles: a wide frame with the name over it. Its middle is that of the opening, and to the left there is a wall. */
export function portal(s: Stuff, pic: Pics) {
  const H = 5.3, block = (a: number, b: number, y: number, h: number, d = 1.1) => { s.dye(NAVY, 'paint'); s.box((a + b) / 2, y, -d / 2, b - a, h, d, 0.05, 0.85); };
  s.lamp = 0.6; block(-6.6, -5.35, -0.4, H + 0.4); block(5.35, 10.5, -0.4, H + 0.4); block(-6.6, 10.5, H, 2.35, 1.5);
  s.dye(GREEN, 'sign'); s.box(1.95, H + 0.02, -1.51, 17.1, 0.1, 0.03); s.box(1.95, H + 2.2, -1.51, 17.1, 0.1, 0.03); for (const x of [-5.33, 5.33]) s.box(x, 0, -1.1, 0.07, H, 0.07);
  s.dye(WHITE, 'sign'); face(s, 0, H + 0.24, -1.525, 10.2, 1.91, pic('mark')); face(s, 7.95, 3.55, -1.115, 4.7, 0.59, pic('welcome'));
  s.dye(WHITE, 'print'); face(s, 7.95, 0.5, -1.115, 4.7, 2.85, pic('plumes')); face(s, -5.97, 0.35, -1.115, 1, 4.67, pic('tall'));
  s.dye(0xffe6ba, 'bulb'); for (let i = 0; i < 6; i++) s.box(-4.4 + i * 1.76, H - 0.05, -0.8, 0.7, 0.05, 0.2);
}
/** A football as high as two people, made of cloth and air. */
export function balloon(s: Stuff, r = 1.25) {
  s.dye(0x7a3d1c, 'cloth'); const rows = 18; s.sheet(rows, 24, (u, v) => { const a = u * Math.PI, q = Math.sin(a) ** 0.82 * r, b = v * Math.PI * 2; return [-Math.cos(a) * r * 1.72, r + 0.06 + q * Math.cos(b), q * Math.sin(b)]; }, undefined, (_, v) => 0.62 + 0.38 * (0.5 + 0.5 * Math.cos(v * Math.PI * 2)));
  s.dye(WHITE, 'cloth'); for (const x of [-1, 1]) s.sheet(2, 24, (u, v) => { const t = Math.acos(-x * 0.66 - (u - 0.5) * 0.1), q = Math.sin(t) ** 0.82 * r * 1.01, b = v * Math.PI * 2; return [-Math.cos(t) * r * 1.72, r + 0.06 + q * Math.cos(b), q * Math.sin(b)]; });
  for (let i = -3; i <= 3; i++) s.box(i * r * 0.17, r * 1.62, -r * 0.78, r * 0.06, r * 0.05, r * 0.34, 0.02); s.sheet(6, 1, (u, v) => [-r * 0.6 * (1 - 2 * u), r * (1.655 + 0.02 * Math.sin(Math.PI * u)) + r * 0.07 * (v - 0.5), -r * 0.79 - r * 0.02 * v]);
  s.dye(DARK, 'rubber'); s.turn(0, 0, 0, [[r * 0.75, 0], [r * 0.72, 0.18], [r * 0.4, 0.3]], 18);
}
/** The number of the fans as tall as they are. Everybody wants a picture with it. */
export function twelve(s: Stuff, lamp = 0.5) {
  const block = (x: number, y: number, w: number, h: number) => { s.lamp = lamp; s.dye(GREEN, 'paint'); s.box(x, y, 0, w, h, 0.5, 0.04, 0.9); s.dye(WHITE, 'sign'); s.box(x, y + 0.03, -0.255, w - 0.08, h - 0.06, 0.012, 0.004); };
  s.dye(NAVY, 'paint'); s.box(0.05, 0, 0, 3.4, 0.24, 1, 0.04); s.dye(GREEN, 'sign'); s.box(0.05, 0.1, -0.505, 3.3, 0.04, 0.01);
  block(0.98, 0.24, 0.46, 2.3); block(1.34, 1.9, 0.3, 0.42); const x = -0.5; block(x, 0.24, 1.42, 0.42); block(x + 0.5, 0.66, 0.42, 0.72); block(x, 1.18, 1.42, 0.42); block(x - 0.5, 1.6, 0.42, 0.94); block(x + 0.21, 2.12, 1, 0.42);
}
/** A lamp on wheels that sends its light into the clouds. */
export function searchlight(s: Stuff) { s.dye(0x2b3036, 'metal'); s.box(0, 0.16, 0, 1.1, 0.3, 1.1, 0.05); s.turn(0, 0.46, 0, [[0.3, 0], [0.3, 0.12], [0, 0.12]], 14); for (const q of [-1, 1]) s.box(q * 0.5, 0.5, 0, 0.07, 0.75, 0.16, 0.02); s.turn(0, 0.72, 0, [[0, 0], [0.4, 0], [0.44, 0.1], [0.44, 0.66], [0.4, 0.7]], 18); s.dye(0xe9f2ff, 'bulb'); s.turn(0, 1.32, 0, [[0.4, 0], [0, 0.03]], 16); s.dye(DARK, 'rubber'); for (const a of [-0.4, 0.4]) for (const b of [-0.5, 0.5]) s.turn(a - 0.05, 0.14, b, [[0, 0], [0.14, 0], [0.14, 0.1], [0, 0.1]], 10, true); }
/** The frame around a big screen. The picture itself hangs at z -0.3, its foot at 1.5. */
export function screen(s: Stuff, w: number, h: number) {
  const X = w / 2 + 0.34; s.dye(0xb9bfc3, 'metal'); for (const x of [-X, X]) { for (const [a, b] of [[-0.14, -0.14], [0.14, -0.14], [0.14, 0.14], [-0.14, 0.14]]) bar(s, [x + a, 0.1, b], [x + a, h + 2.5, b], 0.024, 5); for (let i = 0; i < Math.floor((h + 2.2) / 0.4); i++) { const y = 0.2 + i * 0.4, q = i % 2 ? 0.14 : -0.14; for (const b of [-0.14, 0.14]) { bar(s, [x - q, y, b], [x + q, y + 0.4, b], 0.012, 3); bar(s, [x + b, y, -q], [x + b, y + 0.4, q], 0.012, 3); } } }
  s.dye(DARK, 'paint'); s.box(0, 1.38, -0.12, w + 0.24, h + 0.24, 0.3, 0.03); s.dye(0x1f2226, 'rubber'); for (const x of [-X, X]) { s.box(x, 0, 0, 0.9, 0.14, 1.6, 0.03); s.box(x, 0.14, 0.5, 0.7, 0.4, 0.5, 0.03); } for (const x of [-X - 0.62, X + 0.62]) for (let i = 0; i < 4; i++) { s.box(x, 0.4 + i * 0.62, -0.1, 0.72, 0.58, 0.5, 0.03); }
  s.dye(NAVY, 'cloth'); s.sheet(16, 2, (u, v) => [(w / 2 + 0.1) * (1 - 2 * u), 0.05 + 1.3 * v, -0.2 + 0.03 * Math.sin(u * 40) * (1 - v)], undefined, (_, v) => 0.6 + 0.4 * v);
}
/** A tent with walls. People come out between its two front curtains. */
export function marquee(s: Stuff, pic: Pics, w: number, d: number) {
  tent(s, w, d, WHITE, { edge: NAVY, trim: pic('lot'), lamp: 1, back: WHITE, sides: WHITE, high: 2.5 }); s.lamp = 0.6; s.dye(NAVY, 'cloth'); const Z = -d / 2 + 0.04;
  for (const q of [-1, 1]) s.sheet(6, 6, (u, v) => { const open = 0.62 + 0.5 * (1 - Math.abs(v - 0.45)) * 0.6, a = q * (w / 2 - 0.04), b = q * open; return [a + (b - a) * u, 0.03 + 2.4 * v, Z + 0.05 * Math.sin(u * 19)]; }, undefined, (_, v) => 0.7 + 0.3 * v);
  s.dye(0x20262d, 'cloth'); s.quad([1.8, 0, d / 2 - 0.3], [-1.8, 0, d / 2 - 0.3], [-1.8, 2.15, d / 2 - 0.3], [1.8, 2.15, d / 2 - 0.3]);
}
