import * as THREE from 'three';
import type { Landmark } from '../index';
import { bar, box, Facade, flood, group, join, made, type P2, type P3, type Parts, plate, prism, rod, STYLE } from '../kit';

// Three old theatres downtown: the 5th Avenue in the Skinner Building (1926), the Moore (1907) and the Coliseum (1916).
// Outlines from OpenStreetMap, heights measured in free photographs. Every programme on the signs is invented.
// Each model stands where its entrance meets the pavement; the streets fall away from there.

const pi = Math.PI, sides = [-1, 1], GOLD = 0xc79a4a, IRON = 0x2a2825;
const [CUBE, FACES] = ['position', 'normal'].map((k) => box(1, 1, 1).toNonIndexed().getAttribute(k).array as Float32Array);
/** A box around a point. There are hundreds of them, and written down directly they take a tenth of the time. */
function block(w: number, h: number, d: number, x: number, y: number, z: number, c: number) {
  const pos = new Float32Array(108), ink = new Float32Array(108), { r, g, b } = new THREE.Color(c), o = new THREE.BufferGeometry();
  for (let i = 0; i < 108; i += 3) { pos[i] = CUBE[i] * w + x; pos[i + 1] = CUBE[i + 1] * h + y; pos[i + 2] = CUBE[i + 2] * d + z; ink[i] = r; ink[i + 1] = g; ink[i + 2] = b; }
  for (const [k, a] of [['position', pos], ['normal', FACES.slice()], ['color', ink]] as const) o.setAttribute(k, new THREE.BufferAttribute(a, 3)); return o;
}
/** Like dye() of the kit, only without its detours. */
function dye(g: THREE.BufferGeometry, colour: number) {
  const { r, g: green, b } = new THREE.Color(colour), at = g.index?.array, [pos, nor] = ['position', 'normal'].map((k) => g.getAttribute(k).array as Float32Array), n = at ? at.length : pos.length / 3, out = [pos, nor, new Float32Array(n * 3)];
  if (at) for (const j of [0, 1]) { const from = out[j], to = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = at[i] * 3; to[i * 3] = from[k]; to[i * 3 + 1] = from[k + 1]; to[i * 3 + 2] = from[k + 2]; } out[j] = to; }
  for (let i = 0; i < n * 3; i += 3) { out[2][i] = r; out[2][i + 1] = green; out[2][i + 2] = b; }
  const o = new THREE.BufferGeometry(); ['position', 'normal', 'color'].forEach((k, j) => o.setAttribute(k, new THREE.BufferAttribute(out[j], 3))); return o;
}
/** A flat shape without holes, x to the right and y up, its front at z. */
const cutout = (line: P2[], deep: number, z: number, colour: number) => prism(line.map(([u, v]): P2 => [u, -v]), z, z + deep, colour).rotateX(pi / 2);
const beam = (a: P3, b: P3, r: number, c: number, n = 5) => dye(bar(a, b, r, r, n), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => n === 1 ? 0 : (i / (n - 1) - 0.5) * w);
const lerp = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The same outline with every side d metres farther out. */
function wider(p: P2[], d: number): P2[] {
  const n = p.length, out = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
  return p.map((q, i) => { const u = out(p[(i + n - 1) % n], q), v = out(q, p[(i + 1) % n]), k = d / (1 + u[0] * v[0] + u[1] * v[1]); return [q[0] + (u[0] + v[0]) * k, q[1] + (u[1] + v[1]) * k]; });
}
/** Mouldings around a whole outline, one on top of the other: height and how far each stands out. */
function ledge(p: Parts, ring: P2[], y: number, colour: number, steps: P2[]) { for (const [h, d] of steps) { p.push(prism(wider(ring, d), y, y + h, colour)); y += h; } return y; }
/** The side of a house from a to b. What is made for a wall that looks to the front is put there. */
function side(a: P2, b: P2) {
  const turn = Math.atan2(a[1] - b[1], b[0] - a[0]), [x, z] = lerp(a, b, 0.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { l, turn, put: (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z), at: (u: number, v = 0): P2 => [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)] };
}
type Spot = [x: number, y: number, z: number, turn: number];
/** Copies of one part along walls as a single piece, which is far quicker than one by one. What looks into the wall is left out. */
function sown(g: THREE.BufferGeometry, at: Spot[]) {
  const nor = g.getAttribute('normal'), seen = Array.from({ length: nor.count / 3 }, (_, i) => i * 3).filter((i) => Math.min(nor.getZ(i), nor.getZ(i + 1), nor.getZ(i + 2)) < 0.3);
  const from = ['position', 'normal', 'color'].map((k) => { const a = g.getAttribute(k).array as Float32Array, b = new Float32Array(seen.length * 9); seen.forEach((i, n) => b.set(a.subarray(i * 3, i * 3 + 9), n * 9)); return b; }), m = from[0].length, to = from.map(() => new Float32Array(m * at.length)), out = new THREE.BufferGeometry();
  at.forEach(([x, y, z, turn], i) => {
    const c = Math.cos(turn), v = Math.sin(turn), o = i * m; to[2].set(from[2], o);
    for (let k = 0; k < m; k += 3) for (const j of [0, 1]) { const a = from[j][k], b = from[j][k + 2]; to[j][o + k] = a * c + b * v + (j ? 0 : x); to[j][o + k + 1] = from[j][k + 1] + (j ? 0 : y); to[j][o + k + 2] = b * c - a * v + (j ? 0 : z); }
  });
  ['position', 'normal', 'color'].forEach((k, j) => out.setAttribute(k, new THREE.BufferAttribute(to[j], 3)));
  return out;
}
/** Even steps along a line of points, each turned like the wall there. */
function paces(line: P2[], pitch: number, y: number): Spot[] {
  const parts = line.slice(1).map((b, i) => side(line[i], b)), all = parts.reduce((a, e) => a + e.l, 0), n = Math.max(1, Math.round(all / pitch));
  return Array.from({ length: n }, (_, i) => { let t = ((i + 0.5) / n) * all, k = 0; while (k < parts.length - 1 && t > parts[k].l) t -= parts[k++].l; const [x, z] = parts[k].at(t - parts[k].l / 2); return [x, y, z, parts[k].turn]; });
}
/** Blocks in a row along a wall, below a cornice or as dentils. */
const studs = (p: Parts, line: P2[], pitch: number, [w, h, d]: P3, y: number, colour: number) => { p.push(sown(block(w, h, d, 0, 0, -d / 2, colour), paces(line, pitch, y))); };
type Look = Parameters<Facade['ring']>[3];
/** A window: its middle in metres from the start of the wall, its width, sill and head. */
type Win = [at: number, w: number, sill: number, head: number];
/** Walls of the kit with each window where the photographs show it, and between them plain bricks or, with `stones`, smooth cut blocks of that size. */
class Walls extends Facade {
  private n = 0; private count = 0; private laid: { from: number; b: P2; way: P2; grid: (u: number, y: number) => P2; info: number[]; tint: number }[] = [];
  // Every wall of this file is one side of an outline, which is six corners.
  override ring(...o: Parameters<Facade['ring']>) { this.n += 6; return super.ring(...o); }
  /** shift: metres of the same courses that lie behind b. */
  house(a: P2, b: P2, y0: number, y1: number, { colour, stones, seed = stones ? 0.69 : 0.534 }: { colour: number; stones?: P2; seed?: number }, wins: Win[] = [], shift = 0) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), way: P2 = [(a[0] - b[0]) / l, (a[1] - b[1]) / l], style = stones ? 'modern' : 'brick', tint = (STYLE[style] * 16 + (stones ? 0 : 4)) / 255;
    // Where the shader puts a window in its cell: sill, head, half its width, and how much wall around it comes along.
    const [lo, hi, half, rim] = stones ? [0.12, 0.84, 0.38, 0.07] : [0.2, 0.82, 0.2 + 0.06 * ((seed * 7) % 1), 0.03], [W, H] = stones ? [stones[0] * 2, stones[1] * 2] : [1000, 91], size = stones ? 1 : 0.6;
    // u counts from b, as in the kit.
    const lay = (u0: number, u1: number, v0: number, v1: number, grid: (u: number, y: number) => P2, info: number[]) => {
      if (u1 - u0 < 0.051 || v1 - v0 < 0.01) return; this.laid.push({ from: this.n, b, way, grid, info, tint }); wall(this, lerp(b, a, u1 / l), lerp(b, a, u0 / l), v0, v1, { style, colour, bay: 99, floor: 99, seed });
    };
    const bare = (u0: number, u1: number, v0: number, v1: number) => {
      const up = (y: number) => 1 + ((y + 8) * size) / H, info = [W, H, seed, 0]; if (!stones) { lay(u0, u1, v0, v1, (u, y) => [((u + shift) * size + 300) / W, up(y)], info); return; }
      // With this seed the shader keeps one colour for six cells only, so the pattern runs back and forth between them.
      const all = 6 * W; for (let i = Math.floor((u0 + shift) / all); i * all < u1 + shift; i++) lay(Math.max(u0, i * all - shift), Math.min(u1, (i + 1) * all - shift), v0, v1, (u, y) => { const d = (u + shift - i * all) / W; return [16 + (i % 2 ? 6 - d : d), up(y)]; }, info);
    };
    // Windows above each other share their strip of wall.
    const columns = new Map<number, Win[]>(); for (const w of wins) columns.set(w[0], [...(columns.get(w[0]) ?? []), w]); let from = 0;
    for (const [c, stack] of [...columns].sort((p, q) => q[0] - p[0])) {
      const mid = l - c, reach = stack[0][1] / 2 + rim, left = Math.max(from, mid - reach), right = Math.min(l, mid + reach); let y = y0; bare(from, left, y0, y1);
      for (const [, w, s, h] of stack.sort((p, q) => p[2] - q[2])) {
        const bay = w / 2 / half, fh = (h - s) / (hi - lo), k = this.count++, col = [16.5, 17.5, 20.5, 21.5][k % 4], row = 3 + Math.floor(k / 4), v0 = Math.max(y, s - rim), v1 = Math.min(y1, h + rim);
        bare(left, right, y, v0); lay(left, right, v0, v1, (u, v) => [col + (u - mid) / bay, row + lo + (v - s) / fh], [bay, fh, seed, row + 2]); y = v1;
      }
      bare(left, right, y, y1); from = right;
    }
    bare(from, l, y0, y1);
  }
  override mesh() {
    const o = super.mesh(), [at, grid, info, tint] = ['position', 'grid', 'info', 'tint'].map((k) => o.geometry.getAttribute(k) as THREE.BufferAttribute);
    for (const q of this.laid) for (let k = q.from; k < q.from + 6; k++) { grid.setXY(k, ...q.grid((at.getX(k) - q.b[0]) * q.way[0] + (at.getZ(k) - q.b[1]) * q.way[1], at.getY(k))); info.set(q.info, k * 4); tint.setW(k, q.tint); }
    return o;
  }
}
/** A dark frame around each window of a wall from a to b. */
function frames(p: Parts, a: P2, b: P2, wins: Win[], colour: number) {
  const e = side(a, b), put = (u: number, y: number): Spot => { const [x, z] = e.at(u - e.l / 2); return [x, y, z, e.turn]; }, cm = (v: number) => Math.round(v * 100) / 100, high = (w: Win) => cm(w[3] - w[2]), kinds = (k: (w: Win) => number) => [...new Set(wins.map(k))].map((v): [number, Win[]] => [v, wins.filter((w) => k(w) === v)]);
  for (const [h, all] of kinds(high)) p.push(sown(block(0.07, h, 0.05, 0, h / 2, -0.005, colour), all.flatMap(([c, w, s]) => sides.map((u) => put(c + u * (w / 2 - 0.02), s)))));
  for (const [w, all] of kinds((q) => q[1])) p.push(sown(block(w, 0.08, 0.05, 0, -0.03, -0.005, colour), all.map(([c, , , h]) => put(c, h))));
}
/** One wall of windows from a to b. */
function wall(f: Facade, a: P2, b: P2, y0: number, y1: number, o: Look) {
  const s = side(a, b), h = s.l / 2;
  f.ring([s.at(-h), s.at(h), s.at(h, 1), s.at(-h, 1)], y0, y1, { ...o, skip: [1, 2, 3] });
}

type Pen = CanvasRenderingContext2D;
/** A piece of a painted sheet, in pixels: left, top, width, height. */
type Cut = [number, number, number, number];
/** One painted sheet for everything on a house that is written, glazed or lit, and the bulbs around it. All of it is one mesh. */
class Sheet {
  private paper = document.createElement('canvas'); private pen: Pen; private lamp = document.createElement('canvas'); private glow: Pen;
  private flat: { pos: number[]; uv: number[] } = { pos: [], uv: [] }; private bulbs: { at: P3; phase: number; r: number }[] = []; private count = 0;
  /** calm: how much weaker all that is only painted shines than what neon() draws. */
  constructor(private w: number, private h: number, private calm = 1) {
    this.paper.width = w; this.paper.height = h; this.pen = this.paper.getContext('2d')!;
    this.lamp.width = w / 2; this.lamp.height = h / 2; this.glow = this.lamp.getContext('2d')!; this.glow.fillRect(0, 0, w, h);
    // Glass of a bulb that is on, and of one that is off.
    this.paint([w - 16, h - 16, 16, 16], '#ffd27a'); this.paint([w - 32, h - 16, 16, 16], '#4a2c10');
  }
  /** shine: how much of its own light it has, from 0 for bare paint to 1 for a sign. Without ink the ground stays open. */
  paint(cut: Cut, ink: string, how?: (pen: Pen, w: number, h: number) => void, shine = 1): Cut {
    const { pen, glow } = this, [x, y, w, h] = cut;
    pen.save(); pen.beginPath(); pen.rect(x, y, w, h); pen.clip(); pen.translate(x, y); if (ink) { pen.fillStyle = ink; pen.fillRect(0, 0, w, h); } how?.(pen, w, h); pen.restore();
    glow.globalAlpha = shine * this.calm; glow.drawImage(this.paper, x, y, w, h, x / 2, y / 2, w / 2, h / 2);
    return cut;
  }
  /** Paints only the light of a cut, for neon and bulbs that look different at night. */
  neon([x, y, w, h]: Cut, how: (pen: Pen, w: number, h: number) => void) {
    const g = this.glow; g.save(); g.globalAlpha = 1; g.scale(0.5, 0.5); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); how(g, w, h); g.restore();
  }
  /** Four corners as one reads it: bottom left, bottom right, top right, top left. */
  put([x, y, w, h]: Cut, a: P3, b: P3, c: P3, d: P3) {
    const l = (x + 1) / this.w, r = (x + w - 1) / this.w, t = 1 - (y + 1) / this.h, o = 1 - (y + h - 1) / this.h;
    this.flat.pos.push(...a, ...b, ...c, ...a, ...c, ...d); this.flat.uv.push(l, o, r, o, r, t, l, o, r, t, l, t);
  }
  /** Upright around its middle. turn as in rotateY: 0 looks to the front, -pi/2 to +x. */
  face(cut: Cut, w: number, h: number, x: number, y: number, z: number, turn = 0) {
    const u = (w / 2) * Math.cos(turn), v = (w / 2) * Math.sin(turn);
    this.put(cut, [x + u, y - h / 2, z - v], [x - u, y - h / 2, z + v], [x - u, y + h / 2, z + v], [x + u, y + h / 2, z - v]);
  }
  /** Flat overhead, seen from below. */
  under(cut: Cut, w: number, d: number, x: number, y: number, z: number) { w /= 2; d /= 2; this.put(cut, [x + w, y, z + d], [x - w, y, z + d], [x - w, y, z - d], [x + w, y, z - d]); }
  /** Cut out along a line of points, metres to the right and up from the middle of its foot. */
  shaped([cx, cy, cw, ch]: Cut, line: P2[], w: number, h: number, x: number, y: number, z: number, turn: number) {
    const p = line.map(([s, t]) => new THREE.Vector2(s, t)); if (THREE.ShapeUtils.isClockWise(p)) p.reverse();
    for (const k of THREE.ShapeUtils.triangulateShape(p, []).flat()) {
      const { x: s, y: t } = p[k];
      this.flat.pos.push(x - s * Math.cos(turn), y + t, z + s * Math.sin(turn)); this.flat.uv.push((cx + (s / w + 0.5) * cw) / this.w, 1 - (cy + (1 - t / h) * ch) / this.h);
    }
  }
  /** A string of bulbs. The light runs along it, every third one is dark. */
  string(a: P3, b: P3, pitch = 0.3, r = 0.06) {
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / pitch));
    for (let i = 0; i < n; i++) this.bulbs.push({ at: [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * (i + 0.5)) / n) as P3, phase: this.count++ % 3, r });
  }
  /** by day and by night: how much it shines. holes: what was not painted stays open. */
  mesh(day: number, night: number, holes = false) {
    const { pos, uv } = this.flat, own = uv.length, one = new THREE.OctahedronGeometry(1).getAttribute('position'), m = one.count;
    for (const { at, r } of this.bulbs) for (let i = 0; i < m; i++) { pos.push(at[0] + one.getX(i) * r, at[1] + one.getY(i) * r, at[2] + one.getZ(i) * r); uv.push(0, 0); }
    const g = new THREE.BufferGeometry(), [map, emissiveMap] = [this.paper, this.lamp].map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, roughness: 0.45, alphaTest: holes ? 0.5 : 0 }));
    o.material.addEventListener('dispose', () => emissiveMap.dispose());
    const { bulbs, w, h } = this, on = (w - 8) / w, off = (w - 24) / w, high = 8 / h;
    let was = -1, seen = true;
    o.onBeforeRender = () => { seen = true; };
    o.castShadow = o.receiveShadow = true;
    o.userData.play = (time: number, dark: number) => {
      o.material.emissiveIntensity = day + (night - day) * dark;
      const now = Math.floor(time * 6) % 3;
      if (now === was || !seen || !bulbs.length) return;
      const at = g.getAttribute('uv') as THREE.BufferAttribute, a = at.array as Float32Array;
      bulbs.forEach((q, k) => { const u = q.phase === now ? off : on; for (let i = own + k * m * 2, end = i + m * 2; i < end; i += 2) { a[i] = u; a[i + 1] = high; } });
      at.needsUpdate = true; was = now; seen = false;
    };
    return o;
  }
}
type Pool = { at: P3; turn: number; w: number; h: number; colour: number; /** The lamp stands at the lower edge, otherwise in the middle. */ foot?: boolean };
/** Soft pools of light on the walls at night. */
function wash(pools: Pool[], power: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, pos: number[] = [], uv: number[] = [], ink: number[] = []; c.width = 128; c.height = 64;
  for (const [x, y, r] of [[32, 64, 31], [96, 32, 31]]) {
    g.save(); g.beginPath(); g.rect(x - 32, 0, 64, 64); g.clip(); g.translate(x, y); if (y > 32) g.scale(1, 2);
    const k = g.createRadialGradient(0, 0, 0, 0, 0, r); k.addColorStop(0, '#fff'); k.addColorStop(0.2, '#a8a8a8'); k.addColorStop(0.5, '#4a4a4a'); k.addColorStop(0.8, '#141414'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(-32, -64, 64, 128); g.restore();
  }
  for (const { at: [x, y, z], turn, w, h, colour, foot } of pools) {
    const u = (w / 2) * Math.cos(turn), v = (w / 2) * Math.sin(turn), y0 = foot ? y : y - h / 2, o = foot ? 0.004 : 0.504, i = new THREE.Color(colour).toArray(), q = [[x + u, y0, z - v, o, 0], [x - u, y0, z + v, o + 0.492, 0], [x - u, y0 + h, z + v, o + 0.492, 1], [x + u, y0 + h, z - v, o, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k].slice(0, 3)); uv.push(...q[k].slice(3)); ink.push(...i); }
  }
  const b = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
  const o = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  o.visible = false; o.userData.play = (_: number, dark: number) => { o.visible = dark > 0.02; o.material.opacity = dark * power; };
  return o;
}
const play = (o: THREE.Object3D, time: number, night: number) => { for (const m of o.children) m.userData.play?.(time, night); };
/** Words in one line, squeezed if they are wider than they may be. */
function write(pen: Pen, words: string, x: number, y: number, size: number, ink: string, most = 1e4, font = 'bold {}px Arial') {
  pen.font = font.replace('{}', String(size)); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = ink; pen.fillText(words, x, y, most);
}
const SERIF = 'bold {}px Georgia';
/** A cloud that rolls up into itself. */
function curl(pen: Pen, x: number, y: number, r: number, hand = 1) {
  pen.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.36, q = r * (1 - i / 32); pen.lineTo(x - hand * Math.cos(a) * q, y - Math.sin(a) * q); } pen.stroke();
}

// ---------- The 5th Avenue Theatre ----------
// +x runs down 5th Avenue to Union Street. University Street is at -28.
const SAND = 0xd2c3a6, PALE = 0xd6ccb8, TILE = 0xa9492c, BELT = 6.75, STOREY = 3.03, STONE = { colour: SAND, stones: [1.15, 0.52] as P2 }, EAVES = BELT + 4 * STOREY, CROWN = BELT + 6 * STOREY;
const skinner: P2[] = [[-28, 0], [79.3, 0], [79.3, 37.1], [64.4, 37.1], [64.4, 16.5], [52.9, 16.5], [52.9, 37.1], [-28, 37.1]];
/** Two pavilions, the wall between them set back, and the auditorium behind. */
const upper: P2[] = [[-8.7, 0], [8.8, 0], [8.8, 4], [41.7, 4], [41.7, 0], [59.8, 0], [59.8, 16.5], [41.9, 16.5], [41.9, 37.1], [-14.4, 37.1], [-14.4, 16], [-8.7, 16]];
/** The pavement of 5th Avenue at x. */
const FALL: P2[] = [[-28, 1.9], [-22, 1.75], [-16, 1.1], [-8, 0.5], [0, 0], [8, -0.6], [16, -1.1], [32, -1.7], [48, -2.4], [56, -3], [64, -3.6], [80, -4.3]];
function fall(x: number) { const i = Math.max(1, FALL.findIndex(([u]) => u >= x)), [a, y] = FALL[i - 1], [b, v] = FALL[i]; return y + ((v - y) * (x - a)) / (b - a); }
/** The great 5, upright on the top of the sign. */
const FIVE = (() => {
  const s = new THREE.Shape(); s.moveTo(-0.66, 2.85); s.lineTo(1, 2.9); s.lineTo(0.92, 2.36); s.lineTo(-0.3, 2.34); s.lineTo(-0.36, 1.76);
  s.bezierCurveTo(0.2, 2, 1.2, 1.9, 1.2, 1); s.bezierCurveTo(1.2, 0.2, 0.5, 0, -0.1, 0); s.bezierCurveTo(-0.65, 0, -1.1, 0.15, -1.2, 0.55); s.lineTo(-0.92, 0.76);
  s.bezierCurveTo(-0.7, 0.45, -0.4, 0.42, -0.1, 0.42); s.bezierCurveTo(0.3, 0.42, 0.6, 0.6, 0.6, 1.05); s.bezierCurveTo(0.6, 1.5, 0.2, 1.52, -0.1, 1.46); s.bezierCurveTo(-0.4, 1.4, -0.6, 1.3, -0.8, 1.14);
  return s;
})();

function fifthSheet() {
  const s = new Sheet(1024, 1024, 0.45), dots = document.createElement('canvas'), d = dots.getContext('2d')!;
  // Letters are filled with small bulbs.
  dots.width = dots.height = 9; d.fillStyle = '#a89c86'; d.fillRect(0, 0, 9, 9); d.fillStyle = '#fff6d2'; d.beginPath(); d.arc(4.5, 4.5, 2.7, 0, 7); d.fill();
  const lit = (pen: Pen) => pen.createPattern(dots, 'repeat')!;
  const blade = s.paint([0, 0, 160, 974], '#7c0408', (p, w, h) => {
    p.fillStyle = '#940a0c'; for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 * 6; x < w; x += 12) p.fillRect(x, y, 6, 6);
    p.fillStyle = '#e79a1c'; p.fillRect(0, 0, 17, h); p.fillRect(w - 17, 0, 17, h); p.fillStyle = '#e81c10'; p.fillRect(19, 0, 5, h); p.fillRect(w - 24, 0, 5, h);
    p.fillStyle = '#5b0f12'; p.beginPath(); p.ellipse(w / 2, 40, 54, 26, 0, 0, 7); p.fill(); p.strokeStyle = '#f0b030'; p.lineWidth = 5; p.stroke(); p.fillStyle = '#ffd98a'; p.beginPath(); p.arc(w / 2, 40, 7, 0, 7); p.fill();
    [...'AVENUE'].forEach((l, i) => {
      const y = 132 + i * 110; write(p, l, w / 2, y, 92, '#e02014'); p.lineWidth = 9; p.strokeStyle = '#e81c10'; p.strokeText(l, w / 2, y); p.lineWidth = 3; p.strokeStyle = '#7a0b0e'; p.strokeText(l, w / 2, y); p.fillStyle = lit(p); p.fillText(l, w / 2, y);
    });
  }, 0.75);
  const lens = s.paint([164, 0, 260, 104], '#5b1014', (p, w, h) => {
    p.strokeStyle = '#eaa324'; p.lineWidth = 9; p.beginPath(); p.moveTo(2, h / 2); p.quadraticCurveTo(w * 0.24, 3, w / 2, 3); p.quadraticCurveTo(w * 0.76, 3, w - 2, h / 2); p.quadraticCurveTo(w * 0.76, h - 3, w / 2, h - 3); p.quadraticCurveTo(w * 0.24, h - 3, 2, h / 2); p.stroke();
    write(p, 'THEATRE', w / 2, h / 2 + 3, 43, '#fff4e4', w * 0.74);
  });
  const five = s.paint([164, 110, 210, 250], '#c21a1c', (p, w, h) => {
    const k = h / 2.95, line = FIVE.getPoints(8); p.translate(w / 2, h - 2); p.scale(k, -k); p.beginPath(); line.forEach((q) => p.lineTo(q.x, q.y)); p.closePath(); p.fillStyle = '#efe6d2'; p.fill(); p.lineWidth = 0.24; p.strokeStyle = '#d61f20'; p.stroke();
    p.setLineDash([0.001, 0.13]); p.lineCap = 'round'; p.lineWidth = 0.075; p.strokeStyle = '#fff0b4'; p.stroke();
  });
  // By night the letters are full of white bulbs between red tubes, with a yellow line down each edge.
  const bulbs = document.createElement('canvas'), o = bulbs.getContext('2d')!; bulbs.width = bulbs.height = 9; o.fillStyle = '#7a4a1c'; o.fillRect(0, 0, 9, 9); o.fillStyle = '#fff3cf'; o.beginPath(); o.arc(4.5, 4.5, 3.3, 0, 7); o.fill();
  const tube = (p: Pen, ink: string, wide: number, draw: () => void) => { p.strokeStyle = ink; p.lineJoin = 'round'; p.globalAlpha = 0.16; for (const k of [5, 3.4, 2.2]) { p.lineWidth = wide * k; draw(); } p.globalAlpha = 1; p.lineWidth = wide; draw(); };
  const down = (p: Pen, x: number, h: number) => () => { p.beginPath(); p.moveTo(x, 0); p.lineTo(x, h); p.stroke(); };
  s.neon(blade, (p, w, h) => {
    p.fillStyle = '#2a0202'; p.fillRect(0, 0, w, h); p.fillStyle = '#5a3400'; p.fillRect(0, 0, 15, h); p.fillRect(w - 15, 0, 15, h);
    for (const x of [8, w - 8]) tube(p, '#ffae12', 4, down(p, x, h)); for (const x of [24, w - 24]) tube(p, '#f80a04', 6, down(p, x, h));
    tube(p, '#f81006', 5, () => { p.beginPath(); p.ellipse(w / 2, 40, 54, 26, 0, 0, 7); p.stroke(); }); p.fillStyle = '#fff0c0'; p.beginPath(); p.arc(w / 2, 40, 7, 0, 7); p.fill();
    p.font = 'bold 92px Arial'; p.textAlign = 'center'; p.textBaseline = 'middle'; [...'AVENUE'].forEach((l, i) => { const y = 132 + i * 110; tube(p, '#f80a04', 11, () => p.strokeText(l, w / 2, y)); p.lineWidth = 4; p.strokeStyle = '#200000'; p.strokeText(l, w / 2, y); p.fillStyle = p.createPattern(bulbs, 'repeat')!; p.fillText(l, w / 2, y); });
  });
  s.neon(lens, (p, w, h) => { p.fillStyle = '#3a0406'; p.fillRect(0, 0, w, h); tube(p, '#f81006', 6, () => { p.beginPath(); p.moveTo(4, h / 2); p.quadraticCurveTo(w * 0.24, 5, w / 2, 5); p.quadraticCurveTo(w * 0.76, 5, w - 4, h / 2); p.quadraticCurveTo(w * 0.76, h - 5, w / 2, h - 5); p.quadraticCurveTo(w * 0.24, h - 5, 4, h / 2); p.stroke(); }); write(p, 'THEATRE', w / 2, h / 2 + 3, 43, '#eef0ff', w * 0.74); });
  s.neon(five, (p, w, h) => {
    const q = h / 2.95, line = FIVE.getPoints(8); p.fillStyle = '#f80a04'; p.fillRect(0, 0, w, h); p.translate(w / 2, h - 2); p.scale(q, -q); p.beginPath(); line.forEach((c) => p.lineTo(c.x, c.y)); p.closePath(); p.fillStyle = '#c9ab74'; p.fill(); p.save(); p.clip();
    p.fillStyle = '#fff2c4'; for (let y = 0.06; y < 2.95; y += 0.145) for (let x = -1.25; x < 1.25; x += 0.145) { p.beginPath(); p.arc(x, y, 0.045, 0, 7); p.fill(); } p.restore();
    p.beginPath(); line.forEach((c) => p.lineTo(c.x, c.y)); p.closePath(); p.lineWidth = 0.24; p.strokeStyle = '#f80a04'; p.stroke();
  });
  const th = s.paint([380, 110, 64, 44], '#c21a1c', (p, w, h) => write(p, 'TH', w / 2, h / 2 + 2, 34, '#fff0d8'));
  // The show: a ferry in front of a low sun.
  const show = (p: Pen, w: number, h: number, words: boolean) => {
    const sky = p.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#142a55'); sky.addColorStop(0.45, '#c2502f'); sky.addColorStop(0.62, '#f3b04a'); sky.addColorStop(0.63, '#1c3f58'); sky.addColorStop(1, '#0c1d33'); p.fillStyle = sky; p.fillRect(0, 0, w, h);
    p.fillStyle = '#ffdf8c'; p.beginPath(); p.arc(125, h * 0.55, 46, pi, 0); p.fill(); p.fillStyle = '#25324f'; p.beginPath(); p.moveTo(0, h * 0.63); p.lineTo(40, h * 0.5); p.lineTo(74, h * 0.57); p.lineTo(200, h * 0.6); p.lineTo(w, h * 0.63); p.fill();
    p.fillStyle = '#f6f1e2'; p.fillRect(54, h * 0.6, 144, 15); p.fillRect(76, h * 0.52, 100, 16); p.fillRect(108, h * 0.45, 34, 14); p.fillStyle = '#2f6a52'; p.fillRect(48, h * 0.67, 156, 8); p.fillStyle = '#27414e'; for (let x = 60; x < 194; x += 10) p.fillRect(x, h * 0.625, 6, 6);
    if (!words) return;
    const shade = p.createLinearGradient(w * 0.33, 0, w * 0.5, 0); shade.addColorStop(0, '#10204600'); shade.addColorStop(1, '#102046'); p.fillStyle = shade; p.fillRect(w * 0.33, 0, w, h);
    write(p, 'THE LAST', w * 0.69, h * 0.24, 58, '#fff3d6', w * 0.52, SERIF); write(p, 'FERRY HOME', w * 0.69, h * 0.55, 66, '#ffc958', w * 0.56, SERIF); write(p, 'A NEW MUSICAL   ·   NOV 27 – JAN 3', w * 0.67, h * 0.85, 21, '#f3e6c8', w * 0.58);
  };
  const poster = s.paint([430, 0, 590, 208], '#142a55', (p, w, h) => show(p, w, h, true));
  const front = s.paint([430, 212, 300, 208], '#7c1216', (p, w, h) => { p.strokeStyle = '#e4a33a'; p.lineWidth = 6; p.strokeRect(10, 10, w - 20, h - 20); write(p, 'THE LAST', w / 2, 56, 40, '#fff0cf', w * 0.8, SERIF); write(p, 'FERRY HOME', w / 2, 102, 40, '#ffd06a', w * 0.8, SERIF); write(p, 'TONIGHT  8 PM', w / 2, 158, 26, '#fff0cf', w * 0.8); });
  const late = s.paint([430, 470, 300, 40], '#140d0a', (p, w, h) => write(p, 'DOORS 7 PM', w / 2, h / 2 + 2, 26, '#ff9d2e'));
  const ticker = s.paint([430, 424, 590, 40], '#140d0a', (p, w, h) => write(p, 'TICKETS AT THE BOX OFFICE  ·  DOORS OPEN AT SEVEN', w / 2, h / 2 + 2, 26, '#ff9d2e', w * 0.9));
  // Red doors with gold studs and a small diamond of glass in each leaf.
  const doors = s.paint([740, 212, 150, 210], '#7e1a18', (p, w, h) => {
    for (const x of [0, w / 2]) {
      const k = p.createLinearGradient(x, 0, x + w / 2, 0); k.addColorStop(0, '#9b2420'); k.addColorStop(1, '#711614'); p.fillStyle = k; p.fillRect(x + 2, 0, w / 2 - 3, h);
      p.fillStyle = '#e0b559'; for (let y = 14; y < h - 30; y += 17) for (let i = 0; i < 5; i++) { p.beginPath(); p.arc(x + 11 + i * 13.4, y, 2.6, 0, 7); p.fill(); }
      p.fillStyle = '#2a1a10'; p.beginPath(); p.moveTo(x + w / 4, 30); p.lineTo(x + w / 4 + 11, 50); p.lineTo(x + w / 4, 70); p.lineTo(x + w / 4 - 11, 50); p.fill(); p.fillStyle = '#ffd68e'; p.beginPath(); p.moveTo(x + w / 4, 37); p.lineTo(x + w / 4 + 7, 50); p.lineTo(x + w / 4, 63); p.lineTo(x + w / 4 - 7, 50); p.fill();
      p.fillStyle = '#b98a3c'; p.fillRect(x + 3, h - 22, w / 2 - 6, 19);
    }
    p.fillStyle = '#d9b05a'; p.fillRect(w / 2 - 2, 0, 4, h); p.fillStyle = '#efe2bd'; p.fillRect(w / 2 - 12, 100, 5, 30); p.fillRect(w / 2 + 7, 100, 5, 30);
  }, 0.4);
  const till = s.paint([896, 212, 110, 150], '#1d1a18', (p, w, h) => {
    p.strokeStyle = '#b98f45'; p.lineWidth = 4; p.strokeRect(8, 14, w - 16, h - 20); p.fillStyle = '#ffdc9c'; p.fillRect(14, 20, w - 28, h - 32); p.fillStyle = '#8a4c2c'; p.fillRect(14, 96, w - 28, 42); p.fillStyle = '#6d2a22'; p.fillRect(24, 34, 26, 38);
    write(p, 'TICKETS', w / 2, 8, 13, '#e6bf6c'); p.fillStyle = '#d9d4c6'; p.beginPath(); p.arc(w * 0.62, 88, 9, 0, 7); p.fill();
  });
  const card = (cut: Cut, ground: string, a: string, b: string, ink: string) => s.paint(cut, '#c79a4a', (p, w, h) => { p.fillStyle = ground; p.fillRect(5, 5, w - 10, h - 10); p.fillStyle = ink; p.beginPath(); p.arc(w / 2, h * 0.4, w * 0.26, 0, 7); p.fill(); p.fillStyle = ground; p.beginPath(); p.arc(w * 0.6, h * 0.34, w * 0.22, 0, 7); p.fill(); write(p, a, w / 2, h * 0.72, 20, '#fff2d8', w * 0.8, SERIF); write(p, b, w / 2, h * 0.86, 13, '#fff2d8', w * 0.8); }, 0.7);
  const cards = [card([164, 366, 110, 160], '#1f4a4c', 'MOONRISE', 'FEB 4 – 28', '#f3d58a'), card([278, 366, 110, 160], '#5a2347', 'TWELVE GEESE', 'SPRING 2027', '#f0a96a')];
  // Green frames around a blue medallion, after the painted ceilings of old Chinese halls.
  const coffer = s.paint([896, 368, 96, 52], '#1f5a45', (p, w, h) => { p.strokeStyle = '#c2622e'; p.lineWidth = 3; p.strokeRect(4, 4, w - 8, h - 8); p.fillStyle = '#5fa3bd'; p.fillRect(12, 9, w - 24, h - 18); p.fillStyle = '#e8d39a'; p.beginPath(); p.ellipse(w / 2, h / 2, 25, 16, 0, 0, 7); p.fill(); p.fillStyle = '#27557e'; p.beginPath(); p.ellipse(w / 2, h / 2, 21, 13, 0, 0, 7); p.fill(); p.strokeStyle = '#a9cfe0'; p.lineWidth = 2; for (const r of [6, 12]) { p.beginPath(); p.ellipse(w / 2, h / 2, r, r * 0.6, 0, 0, 7); p.stroke(); } }, 0.55);
  const girder = s.paint([164, 532, 600, 60], '#20553f', (p, w, h) => {
    for (const m of [0, 1]) { p.save(); if (m) { p.translate(w, 0); p.scale(-1, 1); } p.fillStyle = '#7b3326'; p.fillRect(0, 0, 30, h); p.fillStyle = '#2c6d90'; for (const x of [44, 76, 108]) { p.beginPath(); p.moveTo(x, 6); p.lineTo(x + 18, h / 2); p.lineTo(x, h - 6); p.lineTo(x - 12, h - 6); p.lineTo(x + 5, h / 2); p.lineTo(x - 12, 6); p.fill(); } p.restore(); }
    p.fillStyle = '#c79a4a'; p.beginPath(); p.ellipse(w / 2, h / 2, 110, 25, 0, 0, 7); p.fill(); p.fillStyle = '#6a3b22'; p.beginPath(); p.ellipse(w / 2, h / 2, 100, 20, 0, 0, 7); p.fill(); p.strokeStyle = '#e4bb62'; p.lineWidth = 2.5; for (let i = -3; i < 4; i++) curl(p, w / 2 + i * 25, h / 2 + (i % 2 ? 3 : -2), 9, i % 2 ? 1 : -1);
  }, 0.45);
  const clouds = s.paint([164, 598, 600, 60], '#1a1816', (p, w) => { p.strokeStyle = '#c9973f'; p.lineWidth = 2.5; p.strokeRect(3, 4, w - 6, 52); for (let i = 0; i < 9; i++) { const x = 34 + i * 66; curl(p, x, 28, 12); curl(p, x + 23, 33, 9, -1); curl(p, x - 19, 35, 7); p.beginPath(); p.moveTo(x - 28, 45); p.quadraticCurveTo(x + 6, 40, x + 34, 45); p.stroke(); } }, 0.5);
  const floor = s.paint([770, 532, 128, 128], '#b9a183', (p) => { p.strokeStyle = '#8e7a62'; p.lineWidth = 1.5; for (const [x, y] of [[0, 0], [64, 64], [128, 0], [0, 128], [128, 128]]) { p.fillStyle = '#5a5150'; p.beginPath(); p.moveTo(x - 21, y); p.lineTo(x, y - 12); p.lineTo(x + 21, y); p.lineTo(x, y + 12); p.fill(); p.beginPath(); p.moveTo(x + 21, y); p.lineTo(x + 43, y); p.moveTo(x, y + 12); p.lineTo(x, y + 52); p.stroke(); } }, 0.42);
  const spot = s.paint([904, 532, 48, 48], '#1a1614', (p) => { p.fillStyle = '#6b4a20'; p.beginPath(); p.arc(24, 24, 21, 0, 7); p.fill(); p.fillStyle = '#fff0c4'; p.beginPath(); p.arc(24, 24, 15, 0, 7); p.fill(); });
  const marble = s.paint([904, 586, 100, 72], '#54403c', (p, w, h) => { p.lineWidth = 1.4; for (let i = 0; i < 46; i++) { const x = (i * 37) % w, y = (i * 53) % h; p.strokeStyle = i % 3 ? '#a9958a' : '#2f2422'; p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + 9, y + ((i * 7) % 13) - 6, x + 13 + (i % 7), y + ((i * 11) % 17) - 5); p.stroke(); } }, 0.25);
  return { s, blade, lens, five, th, poster, front, late, ticker, doors, till, cards, coffer, girder, clouds, floor, spot, marble };
}

/** The open hall in front of the doors: red columns, a painted ceiling, box office windows and studded doors. */
function hall(p: Parts, k: ReturnType<typeof fifthSheet>, s: Sheet) {
  const W = 5.6, D = 6, H = 4.95, red = 0x8e221d, bronze = 0x7b5a34, green = 0x23594a, blue = 0x2f6f92, floor = (x: number) => 0.21 - 0.066 * x;
  // The floor leans with the street.
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const x0 = -W + i * 1.6, x1 = x0 + 1.6, z0 = -0.05 + j * 1.52, z1 = z0 + 1.52; s.put(k.floor, [x1, floor(x1), z0], [x0, floor(x0), z0], [x0, floor(x0), z1], [x1, floor(x1), z1]); }
  p.push(prism([[-W - 0.4, -0.1], [W + 0.4, -0.1], [W + 0.4, D + 0.5], [-W - 0.4, D + 0.5]], -7, -0.35, 0x4d4540), block(2 * W + 1, 4, 0.3, 0, 7, D + 0.6, IRON), block(2 * W + 1, 0.2, D + 0.7, 0, H + 0.12, D / 2, IRON));
  // Doors in three groups between bronze piers.
  for (const [x, w] of [[-3.75, 2.5], [-0.92, 1.84], [0.92, 1.84], [3.75, 2.5]]) s.face(k.doors, w, 2.75, x, floor(x) + 1.38, D - 0.1);
  for (const x of [-5.3, -2.15, 2.15, 5.3]) { p.push(block(0.72, 2.9, 0.6, x, 1.6, D - 0.1, bronze), block(0.34, 1.5, 0.08, x, 2.1, D - 0.44, 0x96703f)); s.face(k.marble, 0.8, 0.75, x, floor(x) + 0.37, D - 0.42); }
  p.push(block(2 * W, 0.62, 0.7, 0, 3.32, D - 0.15, 0x8b6236), block(2 * W, 0.4, 0.4, 0, 3.8, D - 0.1, 0x8c2f3a));
  // Gold, silver and olive panels climb from the doors to the great beam, between scalloped ribs with gold clouds.
  const rib = new THREE.Shape(); rib.moveTo(D - 0.2, 5); rib.lineTo(D - 0.2, 3.62); rib.lineTo(D - 0.5, 3.62); rib.quadraticCurveTo(D - 0.62, 4.02, D - 0.98, 3.93); rib.quadraticCurveTo(D - 1.12, 4.36, D - 1.5, 4.25); rib.quadraticCurveTo(D - 1.68, 4.64, D - 2.1, 4.5); rib.lineTo(D - 2.45, 4.72); rib.lineTo(D - 2.45, 5);
  const twelve = Array.from({ length: 12 }, (_, i) => (i - 5.5) * 0.96), every = (g: THREE.BufferGeometry, xs: number[]) => p.push(sown(g, xs.map((x): Spot => [x, 0, 0, 0])));
  [green, blue].forEach((c, k) => every(plate(rib, 0.13, -0.065, c, 4).rotateY(-pi / 2), twelve.filter((_, i) => i % 2 === k)));
  for (const [v, y] of [[0.74, 3.98], [1.24, 4.27], [1.8, 4.55]]) every(dye(rod(0.12, 0.12, 0.24, 0, -0.12, 0, 8).rotateZ(pi / 2).translate(0, y, D - v), 0xe0b04a), twelve);
  [0xc2a640, 0xb4b6ac, 0x9c8f36].forEach((c, k) => every(dye(box(0.84, 0.05, 2.5).rotateX(0.4).translate(0.48, 4.5, D - 1.3), c), twelve.slice(0, 11).filter((_, i) => i % 3 === k)));
  for (let i = 0; i < 12; i++) {
    const x = twelve[i];
    p.push(block(0.52, 0.13, 0.3, x, 3.68, D - 0.46, i % 2 ? green : blue), block(0.3, 0.13, 0.32, x, 3.56, D - 0.46, 0x3d8296));
  }
  const z = 3.35;
  p.push(block(2 * W, 0.62, 0.55, 0, 4.05, z, 0x20553f)); s.face(k.girder, 2 * W - 0.6, 0.6, 0, 4.05, z - 0.29);
  for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 1.08; p.push(block(0.44, 0.3, 0.5, x, 4.5, z - 0.1, i % 2 ? blue : green), block(0.2, 0.34, 0.62, x, 4.72, z - 0.2, 0x3d8296)); }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const x = (i - 3) * 1.55, a = 0.12 + j; s.under(k.coffer, 1.48, 0.96, x, H, a + 0.48); }
  // Down lights near the doors.
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 1.7; s.under(k.spot, 0.36, 0.36, x, 3.72, D - 2.86); }
  for (const e of sides) {
    const x = e * (W - 0.02), turn = e * pi / 2, y = floor(e * W);
    p.push(block(0.4, 6, D, e * (W + 0.2), 2.4, D / 2, 0x24221f));
    s.face(k.marble, D, 1, x - e * 0.03, y + 0.5, D / 2, turn); s.face(k.clouds, 2.9, 0.62, x - e * 0.03, 3.62, 1.9, turn);
    for (const v of [1.05, 1.95, 2.85]) { if (e > 0) s.face(k.till, 0.78, 1.25, x - 0.04, y + 1.75, v, turn); else if (v !== 1.95) s.face(k.cards[v > 2 ? 0 : 1], 1.05, 1.5, x + 0.04, y + 1.85, v + (v > 2 ? 0.05 : 0.02), turn); p.push(block(0.16, 0.09, 0.8, x - e * 0.08, y + 1.08, v, IRON)); }
    p.push(block(0.5, 0.42, D, e * (W - 0.1), 4.18, D / 2, 0x20553f), block(0.55, 0.12, D, e * (W - 0.12), 3.95, D / 2, 0xa14335));
    for (const v of [0.25, z]) { const u = e * (W - 0.38); p.push(dye(rod(0.29, 0.27, 3.3, u, 0.6, v, 16), red), dye(rod(0.32, 0.32, 0.95, u, -0.4, v, 16), 0x5f4a45), dye(rod(0.33, 0.33, 0.07, u, 0.55, v, 16), GOLD), dye(rod(0.34, 0.34, 0.3, u, 3.72, v, 16), 0x2c3f45)); }
    // Brass posts with a red rope between them.
    for (const v of [0.9, 2.7]) { const u = e * 1.9, y1 = floor(u); p.push(dye(rod(0.04, 0.04, 0.95, u, y1, v, 8), 0xd0a648), dye(rod(0.15, 0.13, 0.04, u, y1, v, 12), 0xd0a648), dye(new THREE.SphereGeometry(0.085, 10, 7).translate(u, y1 + 1.02, v), 0xe4bd5a)); }
    for (let i = 0; i < 6; i++) { const q = (t: number): P3 => [e * 1.9, floor(e * 1.9) + 0.9 - 0.9 * t * (1 - t), 0.9 + 1.8 * t]; p.push(beam(q(i / 6), q((i + 1) / 6), 0.026, 0x8c1a22, 4)); }
  }
}

/** The wedge above the entrance and the tall sign that one reads from either end of the street. */
function fifthSign(p: Parts, k: ReturnType<typeof fifthSheet>, s: Sheet) {
  const lo = 3.75, hi = 6.95, ring: P2[] = [[-1.7, -4.1], [1.7, -4.1], [6.7, 0], [-6.7, 0]];
  p.push(prism(ring, lo, hi, 0x25201d), prism(wider(ring, 0.1), hi - 0.16, hi, 0x3a3029), prism(wider(ring, 0.1), lo, lo + 0.14, 0x3a3029), prism(wider(ring, 0.05), 4.55, 4.66, 0x3a3029));
  const edges: [P2, P2][] = [[ring[0], ring[1]], [ring[1], ring[2]], [ring[3], ring[0]]];
  edges.forEach(([a, b], i) => {
    const e = side(a, b), w = e.l - 0.34, [x, z] = e.at(0, -0.06), at = (u: number, y: number): P3 => { const [q, r] = e.at(u, -0.15); return [q, y, r]; };
    s.face(i ? k.poster : k.front, w, 2.1, x, 5.72, z, e.turn); s.face(i ? k.ticker : k.late, w, 0.38, x, 4.35, z, e.turn);
    for (const y of [hi - 0.08, lo + 0.07]) s.string(at(-w / 2, y), at(w / 2, y), 0.27); for (const u of sides) s.string(at(u * (w / 2 + 0.06), lo + 0.3), at(u * (w / 2 + 0.06), hi - 0.3), 0.27);
  });
  for (const [z, n, w] of [[-3.3, 3, 2.4], [-2.3, 5, 5], [-1.2, 7, 8]]) for (const x of row(n, w)) s.under(k.spot, 0.42, 0.42, x, lo - 0.01, z);
  // The blade stands across the pavement on the middle of the wedge.
  const y = 7.35, z = -2.15, outline: P2[] = [[0, 0], [1.15, 1.75], [1.15, 14], [-1.15, 14], [-1.15, 1.75]], turned = (g: THREE.BufferGeometry, v = z) => g.rotateY(pi / 2).translate(0, y, v);
  const shape = (q: P2[]) => new THREE.Shape(q.map(([a, b]) => new THREE.Vector2(a, b)));
  p.push(turned(plate(shape(outline), 0.5, -0.25, 0x7a4a20)), block(0.6, 0.3, 2.6, 0, y + 14, z, GOLD), block(0.6, 12.6, 0.12, 0, y + 7.8, z + 1.2, 0x2d2622));
  const eye: P2[] = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * pi * 2, c = Math.cos(a), v = Math.sin(a); return [1.68 * c, 2.95 + 0.68 * Math.sign(v) * Math.abs(v) ** 1.25]; });
  p.push(turned(plate(shape(eye), 0.74, -0.37, 0xb97c22)));
  for (const e of sides) {
    const turn = -e * pi / 2; s.shaped(k.blade, outline, 2.3, 14, e * 0.262, y, z, turn); s.shaped(k.lens, eye.map(([a, b]): P2 => [a, b - 2.27]), 3.36, 1.36, e * 0.382, y + 2.27, z, turn);
    for (const v of [-1.06, 1.06]) s.string([e * 0.3, y + 1.9, z + v], [e * 0.3, y + 2.25, z + v], 0.2, 0.05), s.string([e * 0.3, y + 3.7, z + v], [e * 0.3, y + 13.8, z + v], 0.24, 0.05);
    for (const v of sides) p.push(turned(plate(shape([[v * 1.15, 1.75], [v * 1.75, 1.35], [v * 1.6, 0.8], [v * 1, 0.55], [v * 0.45, 0.62]]), 0.4, -0.2, 0xb08a58)));
  }
  // Clouds of dull gold at the point, and scrolls down the outer edge.
  for (const [a, b, r] of [[-1.2, 0.85, 0.42], [-0.72, 0.35, 0.36], [-1.5, 1.35, 0.3], [1.15, 0.9, 0.36], [0.62, 0.35, 0.3]]) p.push(dye(rod(r, r, 0.56, 0, -0.28, 0, 14).rotateZ(pi / 2).translate(0, y + b, z + a), 0xb48c58), dye(rod(r * 0.55, r * 0.55, 0.62, 0, -0.31, 0, 12).rotateZ(pi / 2).translate(0, y + b, z + a), 0x7d5a34));
  [0x8f6a3c, 0xb48c58].forEach((c, k) => p.push(sown(dye(rod(0.13, 0.13, 0.3, 0, -0.15, 0, 7).rotateZ(pi / 2).translate(0, 0, z - 1.2), c), Array.from({ length: 12 }, (_, i): Spot => [0, y + 3.9 + (i * 2 + k) * 0.44, 0, 0]))));
  for (const h of [2.6, 6.2, 9.6, 12.8]) p.push(block(0.12, 0.16, 1.2, 0, y + h, -0.5, 0x4a4642));
  // The 5 is one solid figure: right from Union Street, reversed from University Street.
  const line = FIVE.getPoints(8).map((q): P2 => [q.x, q.y]), top = y + 14.3;
  p.push(plate(shape(line.map(([a, b]): P2 => [a, b])), 0.44, -0.22, 0xb8181a).rotateY(pi / 2).translate(0, top, z));
  s.shaped(k.five, line, 2.52, 2.95, 0.23, top, z, -pi / 2);
  mirrored(s, k.five, line, 2.52, 2.95, -0.23, top, z);
  p.push(block(0.3, 0.5, 0.75, 0, top + 2.1, z - 1.5, 0xb8181a), block(0.14, 0.12, 0.5, 0, top + 2.1, z - 1, 0x4a1512));
  for (const e of sides) s.face(k.th, 0.72, 0.48, e * 0.16, top + 2.1, z - 1.5, -e * pi / 2);
}
/** The back of a figure that is cut through: the same picture, reversed. */
function mirrored(s: Sheet, [cx, cy, cw, ch]: Cut, line: P2[], w: number, h: number, x: number, y: number, z: number) { s.shaped([cx + cw, cy, -cw, ch], line.map(([a, b]): P2 => [-a, b]), w, h, x, y, z, pi / 2); }

/** Shops along a street that falls: each has its own step, and a second row of windows where there is room. */
function shops(f: Walls, p: Parts, a: P2, b: P2, n: number, ground: (t: number) => number, seed: number) {
  for (let i = 0; i < n; i++) {
    const q = lerp(a, b, i / n), r = lerp(a, b, (i + 1) / n), e = side(q, r), g = Math.max(ground(i / n), ground((i + 1) / n)), deep = Math.min(ground(i / n), ground((i + 1) / n)) - 5, two = BELT - g > 8.6, top = two ? BELT - STOREY - 0.45 : BELT - 1.05;
    if (two) f.house(q, r, BELT - STOREY, BELT - 0.2, STONE, [0.27, 0.73].map((u): Win => [u * e.l, 1.2, BELT - 2.6, BELT - 0.85]));
    p.push(e.put(block(e.l, BELT - top - (two ? STOREY : 0.2), 0.5, 0, (top + BELT - (two ? STOREY : 0.2)) / 2, 0.2, SAND)));
    const h = top - g;
    p.push(e.put(block(e.l, g + 0.4 - deep, 0.5, 0, (g + 0.4 + deep) / 2, 0.14, 0x9a917f)));
    if (h < 2.4) { p.push(e.put(block(e.l, h, 0.5, 0, g + h / 2, 0.2, SAND))); continue; }
    wall(f, side(q, r).at(-e.l / 2, 0.28), side(q, r).at(e.l / 2, 0.28), g + 0.1, top, { style: 'plaster', colour: 0x3a3632, bay: 3.2, floor: h, shop: true, seed: seed + i * 0.13 });
    for (const u of sides) p.push(e.put(block(0.85, h + 0.6, 0.62, u * (e.l / 2 - 0.42), g + h / 2, 0.12, SAND)));
    p.push(e.put(block(0.3, h, 0.36, 0, g + h / 2, 0.2, 0x2a2724)), e.put(block(e.l - 1.7, 0.16, 0.16, 0, top + 0.04, -0.12, 0x2a2724)));
    studs(p, [e.at(1 - e.l / 2, -0.08), e.at(e.l / 2 - 1, -0.08)], 0.4, [0.1, 0.2, 0.08], top + 0.2, 0x2a2724);
  }
}
/** The plain edge of the low parts: a fine moulding right on the wall, and a thin line of tiles. lines: where one sees it. */
function brim(p: Parts, t: Parts, ring: P2[], lines: P2[][]) {
  ledge(p, ring, EAVES - 0.62, PALE, [[0.08, 0.06]]); ledge(p, ring, EAVES - 0.3, PALE, [[0.1, 0.12], [0.12, 0.24], [0.08, 0.34]]);
  t.push(prism(wider(ring, 0.38), EAVES, EAVES + 0.08, TILE), prism(wider(ring, 0.4), EAVES + 0.07, EAVES + 0.95, TILE, wider(ring, -2.4))); p.push(prism(wider(ring, -2.3), EAVES + 0.7, EAVES + 1, 0x77736c));
  for (const l of lines) { studs(p, l, 0.36, [0.17, 0.13, 0.12], EAVES - 0.38, PALE); t.push(sown(dye(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 5, 1, true).rotateX(pi / 2).translate(0, EAVES + 0.09, -0.34), TILE), paces(l, 0.4, 0))); }
}
/** A roof of red tiles that leans inwards from the eaves. open: the sides with eaves, of l, f, r and b. */
function eaves(p: Parts, t: Parts, [x0, x1, z0, z1]: [number, number, number, number], y: number, open: string) {
  const has = (k: string) => open.includes(k) ? 1 : 0, at = (d: number): P2[] => [[x0 - d * has('l'), z0 - d * has('f')], [x1 + d * has('r'), z0 - d * has('f')], [x1 + d * has('r'), z1 + d * has('b')], [x0 - d * has('l'), z1 + d * has('b')]];
  p.push(prism(at(0.16), y - 0.6, y - 0.2, PALE), prism(at(0.34), y - 0.2, y, SAND), prism(at(1), y + 0.42, y + 0.62, PALE));
  t.push(prism(at(1.14), y + 0.6, y + 1.85, TILE, at(-2.3)));
  p.push(prism(at(-2.6), y + 1.7, y + 1.95, 0x77736c));
  const c = at(0);
  c.forEach((a, i) => { if (!has('frbl'[i])) return; const line = [a, c[(i + 1) % 4]]; studs(p, line, 0.86, [0.24, 0.3, 0.94], y + 0.27, PALE); studs(p, line, 0.86, [0.2, 0.22, 0.55], y + 0.04, SAND); });
}

function fifth() {
  const f = new Walls(), p: Parts = [], t: Parts = [], in_: Parts = [], k = fifthSheet(), s = k.s, sills: Spot[] = [];
  const [A, B, C, , , , , D] = skinner, even = (n: number, l: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * l);
  /** Some floors of a wall from a to b, with windows at these metres from a. */
  const floors = (a: P2, b: P2, from: number, to: number, at: number[]) => {
    const e = side(a, b), y = (i: number) => BELT + i * STOREY, all = Array.from({ length: to - from }, (_, i) => from + i);
    f.house(a, b, y(from), y(to), STONE, at.flatMap((u) => all.map((i): Win => [u, 1.17, y(i) + 0.65, y(i) + (i === 3 ? 2.27 : 2.42)])));
    for (const u of at) { const [x, z] = e.at(u - e.l / 2); for (const i of all) sills.push([x, y(i) + 0.57, z, e.turn]); }
  };
  // 5th Avenue from University Street to Union Street: wing, pavilion with the theatre, middle, pavilion, wing.
  const wing6 = [0, 1, 2, 3, 4, 5].map((i) => 2.6 + 2.82 * i), l5 = B[0] - A[0];
  floors(A, B, 0, 4, [...wing6, ...even(7, 17.5).map((u) => u + 19.3), ...even(12, 32.9).map((u) => u + 36.8), ...even(7, 18.1).map((u) => u + 69.7), ...[...wing6].reverse().map((u) => l5 - u)]);
  floors([-8.7, 0], [8.8, 0], 4, 6, even(7, 17.5)); floors([41.7, 0], [59.8, 0], 4, 6, even(7, 18.1)); floors([8.8, 4], [41.7, 4], 4, 6, even(12, 32.9));
  // The side streets, the lane behind with its court, and the sides of what rises higher.
  const steep = [2.9, 6.6, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => 6.6 + 2.655 * i), 34.3]; floors(B, C, 0, 4, steep); floors(D, A, 0, 4, [...steep].reverse().map((u) => 37.1 - u));
  for (let i = 2; i < 7; i++) { const a = skinner[i], b = skinner[i + 1], l = side(a, b).l; floors(a, b, 0, 4, even(Math.floor(l / 3.2), l)); f.house(a, b, BELT - 11, BELT, STONE); }
  upper.forEach((a, i) => { const b = upper[(i + 1) % upper.length], l = side(a, b).l; if ((a[1] || b[1]) && i !== 2) floors(a, b, 4, 6, l < 5 ? [] : i === 11 ? [l - 9, l - 3.4] : i === 5 ? [3.4, 9] : even(Math.floor(l / 4.5), l)); });
  p.push(sown(block(1.4, 0.14, 0.12, 0, 0, -0.05, SAND), sills));
  // Shops, and the piers beside the theatre.
  shops(f, p, [-28, 0], [-8.7, 0], 3, (v) => fall(-28 + 19.3 * v), 1); shops(f, p, [8.8, 0], [41.7, 0], 5, (v) => fall(8.8 + 32.9 * v), 3); shops(f, p, [41.7, 0], [59.8, 0], 3, (v) => fall(41.7 + 18.1 * v), 5); shops(f, p, [59.8, 0], [79.3, 0], 3, (v) => fall(59.8 + 19.5 * v), 7);
  shops(f, p, B, C, 6, (v) => -4.3 + 1.7 * v, 9); shops(f, p, D, A, 6, (v) => 4.4 - 2.5 * v, 11);
  for (const e of sides) { const x = e * 7.25; p.push(block(3.4, BELT + 5, 0.7, e * 7.4, (BELT - 5) / 2, 0.3, SAND), block(1.9, 2.7, 0.12, x, 2 - e * 0.45, -0.08, IRON)); s.face(k.cards[e > 0 ? 0 : 1], 1.6, 2.3, x, 2.05 - e * 0.45, -0.16); }
  // The two street corners are solid stone, where the piers of both sides would leave a notch.
  for (const [q, e] of [[A, 1], [B, -1]] as const) p.push(block(1.1, BELT + 9.8, 1.1, q[0] + e * 0.34, (BELT - 10.2) / 2, q[1] + 0.34, SAND));
  p.push(block(12, BELT - 4.6, 0.6, 0, (BELT + 4.6) / 2, 0.32, SAND));
  hall(in_, k, s); fifthSign(in_, k, s);
  // The belt over the shops and the thin lines above it and below the top floor.
  ledge(p, skinner, BELT - 0.85, SAND, [[0.16, 0.08], [0.14, 0.2], [0.18, 0.36], [0.1, 0.42]]); ledge(p, skinner, BELT + 0.22, SAND, [[0.16, 0.07]]); ledge(p, skinner, EAVES - STOREY + 0.1, SAND, [[0.12, 0.08], [0.1, 0.18]]);
  brim(p, t, [[-28, 0], [-9.1, 0], [-9.1, 37.1], [-28, 37.1]], [[D, A], [A, [-8.8, 0]]]); brim(p, t, [[60.2, 0], B, C, [64.4, 37.1], [64.4, 16.5], [60.2, 16.5]], [[[59.9, 0], B], [B, C]]); brim(p, t, [[9.2, 0], [41.3, 0], [41.3, 5], [9.2, 5]], [[[8.9, 0], [41.6, 0]]]);
  eaves(p, t, [-8.7, 8.8, 0, 16], CROWN, 'lfrb'); eaves(p, t, [41.7, 59.8, 0, 16.5], CROWN, 'lfrb'); eaves(p, t, [10, 40.5, 4, 16.5], CROWN, 'f');
  p.push(prism([[41, 16], [52.8, 16], [52.8, 37], [41, 37]], EAVES, EAVES + 0.9, 0x8d8576), prism([[-14.4, 14], [41.9, 14], [41.9, 37.1], [-14.4, 37.1]], CROWN, CROWN + 0.9, 0x8d8576), block(16, 4.2, 9, 14, CROWN + 3, 28, 0xa99f8c));
  // A balcony on heavy consoles in the middle of each pavilion.
  for (const x of [0.05, 50.75]) {
    const y = EAVES - STOREY + 0.05;
    p.push(block(10.6, 0.34, 1.5, x, y, -0.75, PALE), block(10.6, 0.16, 0.34, x, y + 1.1, -1.32, PALE), block(10.6, 0.16, 0.26, x, y + 0.26, -1.32, PALE));
    studs(p, [[x - 5.1, -1.24], [x + 5.1, -1.24]], 0.34, [0.13, 0.72, 0.16], y + 0.67, PALE);
    for (const u of row(4, 9.4)) p.push(block(0.5, 0.5, 1.25, x + u, y - 0.38, -0.62, SAND), block(0.44, 0.55, 0.72, x + u, y - 0.85, -0.36, SAND), block(0.4, 0.4, 0.34, x + u, y - 1.25, -0.17, SAND), block(0.4, 1.1, 0.44, x + u, y + 0.68, -1.32, PALE));
  }
  p.push(dye(rod(0.09, 0.05, 9, 5, CROWN + 1.4, 8, 8), 0xe6e3da), dye(new THREE.SphereGeometry(0.17, 10, 7).translate(5, CROWN + 10.4, 8), 0xd9ab45));
  for (const [x, z, w, d, h] of [[28, 24, 6, 4, 2.2], [35, 31, 4, 4, 1.6], [2, 24, 5, 3, 1.8]]) p.push(block(w, h, d, x, CROWN + 0.9 + h / 2, z, 0x8b8e8c));
  const inside = made(in_, 'paint'); inside.name = 'hall';
  return group(f.mesh(), made(p, 'stone'), made(t, 'tiles'), inside, s.mesh(0.3, 2.1), wash([{ at: [0, 15.5, -0.2], turn: 0, w: 13, h: 23, colour: 0xff2a12 }, { at: [0, 8.2, -0.25], turn: 0, w: 13, h: 5, colour: 0xffb060 }], 0.5));
}

// ---------- The Moore ----------
// +x runs up 2nd Avenue to Virginia Street, whose corner is at 7.05. The street falls to the south.
const GLAZED = 0xe4e2da, CLAY = 0xac6b52, COAL = 0x1b1c21, PLASTER = 0xb9ad99, FOOT = 4.2, LEVEL = [FOOT, 8.2, 11.25, 14.2, 17, 20.3], HEADS = [7.6, 10.7, 13.7, 16.55, 19.32], TOP = 20.2, NORTH = 7.05, SOUTH = -58.35, BACK = 32.9;
const moorePlan: P2[] = [[SOUTH, 0], [NORTH, 0], [NORTH, BACK], [-41.65, BACK], [-41.65, 10.4], [-46.55, 10.4], [-46.55, BACK], [SOUTH, BACK]];
const second = (x: number) => x > -4 ? 0 : x > -34 ? 0.04 * (x + 4) : -1.2 + 0.05 * (x + 34);

function mooreSheet() {
  const s = new Sheet(1024, 1024), black = '#101012', gold = '#f2b01e';
  const name = s.paint([0, 0, 640, 150], black, (p, w) => {
    // Fat round letters in gold tube, the first and last a little taller.
    p.lineJoin = 'round'; p.lineWidth = 5; p.strokeStyle = '#7a4c08';
    for (const [l, x, size] of [['M', 122, 116], ['O', 238, 98], ['O', 334, 98], ['R', 426, 98], ['E', 518, 116]] as [string, number, number][]) { p.font = `bold ${size}px Georgia`; p.textAlign = 'center'; p.textBaseline = 'alphabetic'; p.strokeText(l, x, 133); p.fillStyle = gold; p.fillText(l, x, 133); }
    write(p, 'T H E', w * 0.42, 30, 34, gold, 200, SERIF);
  });
  const board = s.paint([644, 0, 380, 270], '#f4efe0', (p, w) => {
    p.fillStyle = black; p.fillRect(0, 0, w, 62); write(p, 'MOORE THEATRE', w / 2, 33, 40, gold, w * 0.9, SERIF);
    p.strokeStyle = '#c9c2b0'; p.lineWidth = 2; for (let y = 62; y < 270; y += 26) { p.beginPath(); p.moveTo(0, y); p.lineTo(w, y); p.stroke(); }
    write(p, 'TWO NIGHTS ONLY', w / 2, 91, 38, '#17171a', w * 0.8); write(p, 'THE PAPER MOONS', w / 2, 153, 40, '#17171a', w * 0.92); write(p, 'DEC 28 – 29', w * 0.34, 219, 36, '#a3171b', w * 0.5); write(p, '8 PM', w * 0.8, 219, 38, '#17171a');
  });
  const doors = s.paint([0, 188, 400, 170], '#241b16', (p, w, h) => {
    for (let i = 0; i < 8; i++) { const x = i * w / 8; p.fillStyle = '#3c2a1f'; p.fillRect(x + 2, 40, w / 8 - 4, h); const g = p.createLinearGradient(0, 46, 0, h); g.addColorStop(0, '#ffdca0'); g.addColorStop(1, '#a45f34'); p.fillStyle = g; p.fillRect(x + 8, 47, w / 8 - 16, h - 64); p.fillStyle = '#d6a751'; p.fillRect(x + (i % 2 ? 6 : w / 8 - 9), 100, 3, 24); }
    p.fillStyle = '#e0b06a'; for (let i = 0; i < 4; i++) p.fillRect(i * w / 4 + 7, 7, w / 4 - 14, 26); p.fillStyle = '#7d3e2b'; for (let i = 0; i < 8; i++) p.fillRect(i * w / 8 + 12, 118, w / 8 - 24, 22);
  }, 0.85);
  const poster = (cut: Cut, ground: string, a: string, b: string, ink: string) => s.paint(cut, ground, (p, w, h) => { p.fillStyle = ink; for (let i = 0; i < 5; i++) { p.beginPath(); p.arc(w / 2, h * 0.42, w * (0.4 - i * 0.075), 0, 7); p.fillStyle = i % 2 ? ground : ink; p.fill(); } write(p, a, w / 2, h * 0.8, 17, ink, w * 0.88); write(p, b, w / 2, h * 0.91, 12, ink, w * 0.88); }, 0.6);
  const posters = [poster([404, 188, 76, 120], '#d2552b', 'PAPER MOONS', 'DEC 28 – 29', '#fbe7c0'), poster([484, 188, 76, 120], '#23408c', 'OLD RADIO', 'JAN 16', '#e9eefc'), poster([564, 188, 76, 120], '#1f1f24', 'NINE SPARROWS', 'FEB 6 – 8', '#e4c15e')];
  const office = s.paint([404, 312, 236, 46], black, (p, w, h) => write(p, 'BOX OFFICE', w / 2, h / 2 + 2, 34, '#f6f2e8', w * 0.86));
  const till = s.paint([0, 362, 130, 120], '#4a4a4c', (p, w, h) => { for (const x of [6, 70]) { p.fillStyle = '#ffd89a'; p.fillRect(x, 8, 54, h - 34); p.fillStyle = '#9a5b38'; p.fillRect(x, 60, 54, 26); p.fillStyle = '#efe9da'; p.fillRect(x + 8, 16, 18, 24); } p.fillStyle = '#202022'; p.fillRect(0, h - 22, w, 22); }, 0.9);
  // The half round window over the marquee, with curtains.
  const arch = s.paint([134, 362, 300, 124], '#17171a', (p, w, h) => { for (let i = 0; i < 5; i++) { const x = 6 + i * (w - 8) / 5; p.fillStyle = '#4b5358'; p.fillRect(x, 5, (w - 8) / 5 - 7, h - 10); p.fillStyle = '#cfc09c'; p.fillRect(x, 5, 15, h - 10); p.fillRect(x + (w - 8) / 5 - 22, 5, 15, h - 10); } }, 0.45);
  const plaque = s.paint([0, 490, 640, 92], '#bf7d63', (p, w, h) => { for (const [d, ink] of [[3, '#8f5743'], [0, '#d79a80']] as [number, string][]) write(p, 'MOORE  ·  THEATRE  ·  1907', w / 2 + d, h / 2 + 4 + d, 54, ink, w * 0.94, SERIF); }, 0.12);
  const shop = (y: number, words: string, ground: string, ink: string) => s.paint([438, y, 400, 40], ground, (p, w, h) => write(p, words, w / 2, h / 2 + 2, 25, ink, w * 0.9), 0.8);
  const names = [shop(362, 'SECOND AVENUE CAFÉ', '#1c1c1e', '#ffe3ae'), shop(404, 'RECORDS  ·  BOOKS', '#7d2320', '#fff0d2'), shop(446, 'NOODLES', '#1f3f36', '#ffe9b8')];
  const hotel = s.paint([0, 586, 200, 200], '#16161a', (p, w, h) => { const g = p.createRadialGradient(w / 2, 90, 10, w / 2, 100, 120); g.addColorStop(0, '#ffe2aa'); g.addColorStop(1, '#7a4a2c'); p.fillStyle = g; p.fillRect(8, 60, 80, h); p.fillRect(100, 60, 42, h); p.fillRect(150, 60, 42, h); p.fillRect(8, 8, 184, 44); p.fillStyle = '#16161a'; p.fillRect(60, 0, 6, 56); p.fillRect(134, 0, 6, 56); p.fillStyle = '#efe9da'; p.fillRect(136, 120, 4, 26); p.fillRect(153, 120, 4, 26); }, 0.9);
  const blade = (x: number, word: string) => s.paint([x, 586, 60, 214], black, (p, w) => { p.strokeStyle = '#e9e3d2'; p.lineWidth = 3; p.strokeRect(4, 4, w - 8, 206); [...word].forEach((l, i) => write(p, l, w / 2, 29 + i * 39, 33, '#fbf6e6')); });
  const blades = [blade(204, 'MOORE'), blade(268, 'HOTEL')];
  // Old advertisements in white on black, painted on the bricks of the back.
  const wallSign = (cut: Cut, lines: [string, number, number][]) => s.paint(cut, '#1f1d1d', (p, w, h) => { p.strokeStyle = '#a7a196'; p.lineWidth = 4; p.strokeRect(5, 5, w - 10, h - 10); for (const [t, y, size] of lines) write(p, t, w / 2, y * h, size, '#cbc5b8', w * 0.88); }, 0.06);
  const old = [wallSign([332, 586, 240, 214], [['MOORE', 0.32, 74], ['HOTEL', 0.7, 74]]), wallSign([576, 586, 420, 56], [['MOORE THEATRE', 0.53, 46]]), wallSign([576, 646, 200, 200], [['MOORE THEATRE', 0.17, 22], ['CONCERTS', 0.4, 26], ['PLAYS', 0.58, 26], ['LECTURES', 0.76, 26]])];
  const spot = s.paint([642, 274, 40, 40], black, (p) => { p.fillStyle = '#ffe9b8'; p.beginPath(); p.arc(20, 20, 13, 0, 7); p.fill(); });
  return { s, name, board, doors, posters, office, till, arch, plaque, names, hotel, blades, old, spot };
}
/** A round arch on two piers, of blocks in turn of two colours. Middle x, spring y, inner and outer half width and rise. */
function portal(p: Parts, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, x: number, y: number, [a, b, c, d]: [number, number, number, number], foot: number, deep: number, tones: number[], n = 13) {
  for (let i = 0; i < n; i++) {
    const q: P2[] = [], e = i === (n - 1) / 2 ? 0.28 : 0, at = (t: number, u: number, v: number): P2 => [-Math.cos(t * pi) * u, Math.sin(t * pi) * v];
    for (const j of [0, 0.5, 1]) q.push(at((i + j) / n, a, b)); for (const j of [1, 0.5, 0]) q.push(at((i + j) / n, c + e, d + e));
    p.push(put(cutout(q, deep + (i % 2 ? 0 : 0.09) + e * 0.3, -deep - (i % 2 ? 0 : 0.09) - e * 0.3, tones[i % tones.length]).translate(x, y, 0)));
  }
  const m = Math.max(2, Math.round((y - foot) / 0.62)), h = (y - foot) / m;
  for (const u of sides) { for (let i = 0; i < m; i++) p.push(put(block(c - a + (i % 2 ? 0 : 0.14), h, deep + (i % 2 ? 0 : 0.1), x + u * (a + c) / 2, foot + (i + 0.5) * h, -deep / 2, tones[i % tones.length]))); p.push(put(block(c - a + 0.3, 0.2, deep + 0.24, x + u * (a + c) / 2, y - 0.06, -deep / 2, tones[0]))); }
}
/** Iron landings and stairs down the side on Virginia Street. */
function escape(p: Parts, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, x: number) {
  const part = (w: number, h: number, d: number, u: number, y: number, z: number) => p.push(put(block(w, h, d, x + u, y, z, 0x1b1b1d)));
  for (let k = 0; k < 5; k++) {
    const y = HEADS[k] - 1.95, HIGH = (HEADS[k + 1] ?? 0) - HEADS[k];
    for (const z of row(5, 0.95)) part(4.8, 0.05, 0.12, 0, y, z - 0.6); part(4.8, 0.14, 0.05, 0, y, -1.12); for (const u of [-1.9, 1.9]) p.push(put(beam([x + u, y, -1.05], [x + u, y - 0.95, 0], 0.03, 0x1b1b1d, 4)));
    for (const h of [0.5, 1]) { part(4.8, 0.045, 0.045, 0, y + h, -1.12); for (const e of sides) part(0.045, 0.045, 1.1, e * 2.4, y + h, -0.56); }
    for (const u of row(7, 4.76)) part(0.045, 1, 0.045, u, y + 0.5, -1.12);
    if (k === 4) break;
    const e = k % 2 ? 1 : -1, foot = (t: number): P3 => [x + e * (1.5 - 3 * t), y + HIGH * t, 0];
    for (const z of [-0.98, -0.48]) { const [a, b] = [foot(0), foot(1)]; p.push(put(beam([a[0], a[1], z], [b[0], b[1], z], 0.045, 0x1b1b1d, 4)), put(beam([a[0], a[1] + 0.85, z], [b[0], b[1] + 0.85, z], 0.022, 0x1b1b1d, 4))); }
    for (let i = 1; i < 10; i++) { const q = foot(i / 10); p.push(put(block(0.24, 0.035, 0.5, q[0], q[1], -0.73, 0x1b1b1d))); }
  }
  for (const u of [-2.1, -2.5]) p.push(put(beam([x + u, HEADS[4] - 1.95, -0.35], [x + u, TOP + 2.1, -1.1], 0.03, 0x1b1b1d, 4)));
}

function moore() {
  const f = new Walls(), p: Parts = [], q: Parts = [], k = mooreSheet(), s = k.s, bright = 0xbd8069, long = NORTH - SOUTH;
  const bricks = (a: P2, b: P2, y0: number, y1: number, w: Win[], shift: number) => { f.house(a, b, y0, y1, { colour: GLAZED }, w, shift); if (w.length) frames(p, a, b, w, COAL); };
  // The windows of 2nd Avenue, in groups: middle in metres from the corner of Virginia Street, and width.
  const GROUPS: P2[][] = [[[1.74, 1.06]], [[4.79, 1.3], [6.8, 1.33], [8.84, 1.34]], [[12.1, 1.05]], [[15.1, 1.12], [17.2, 1.12], [19.3, 1.12], [21.4, 1.12]], [[25.2, 1.15], [26.95, 1.15]], [[29.35, 1.15], [31.1, 1.15]], [[33.7, 1.2], [35.5, 1.2]], [[38.9, 1.2], [41.1, 1.2], [43.3, 1.2], [45.5, 1.2]], [[48.9, 1.2]], [[52.2, 1.2], [54.8, 1.2], [57.4, 1.2]], [[60.2, 1.1]], [[63.7, 1.1]]];
  const sills = (put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, u0: number, u1: number, y: number, fat = 1) => p.push(put(block(u1 - u0 + 0.26, 0.16 * fat, 0.15, (u0 + u1) / 2, y - 0.08 * fat, -0.075, CLAY)), put(block(u1 - u0 + 0.16, 0.08, 0.1, (u0 + u1) / 2, y - 0.16 * fat - 0.04, -0.05, bright)));
  const own = (g: THREE.BufferGeometry) => g, dark = (put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, u: number, y0: number, y1: number) => p.push(put(block(0.34, y1 - y0, 0.1, u, (y0 + y1) / 2, -0.03, 0xdad8d0)));
  const name = (g: P2[]) => g === GROUPS[1], win = (g: P2[], r: number) => g.map(([t, w]): Win => [t, w, r === 2 && name(g) ? 12.04 : HEADS[r] - 1.8, HEADS[r]]);
  const second_ = (x0: number, x1: number, y0: number, y1: number, w: Win[]) => bricks([x0, 0], [x1, 0], y0, y1, w.map(([t, ...o]): Win => [NORTH - t - x0, ...o]), 7.05 - x1);
  second_(SOUTH, NORTH, LEVEL[1], LEVEL[5], [1, 2, 3, 4].flatMap((r) => GROUPS.flatMap((g) => win(g, r)))); second_(SOUTH, -3.85, FOOT, LEVEL[1], GROUPS.slice(2).flatMap((g) => win(g, 0))); second_(3.85, NORTH, FOOT, LEVEL[1], win(GROUPS[0], 0));
  for (const h of HEADS.slice(0, 4)) for (const g of GROUPS) if (!name(g)) sills(own, NORTH - g[g.length - 1][0] - g[0][1] / 2, NORTH - g[0][0] + g[0][1] / 2, h - 1.8);
  p.push(block(long - 11, 0.2, 0.13, SOUTH + (long - 11) / 2, 5.42, -0.065, CLAY)); sills(own, -2.55, 2.95, 8.9, 1.2);
  for (const t of [3.4, 10.7, 13.8, 23.1, 37.2, 47.4, 50.9, 61.8]) dark(own, NORTH - t, FOOT, 17);
  // The entrance: a round arch of terracotta over the marquee, and the name in a panel two floors up.
  const opening = (half: number, foot: number, spring: number, rise: number, [x0, x1, y0, y1]: [number, number, number, number]) => { const o = new THREE.Shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new THREE.Vector2(x, y))), h = new THREE.Path(); h.moveTo(-half, foot); for (let i = 0; i <= 20; i++) h.lineTo(-Math.cos(i / 20 * pi) * half, spring + Math.sin(i / 20 * pi) * rise); h.lineTo(half, foot); o.holes.push(h); return o; };
  p.push(plate(opening(2.8, 4.5, 5.7, 1.95, [-3.85, 3.85, FOOT, LEVEL[1]]), 0.5, 0, GLAZED, 4)); s.face(k.arch, 5.7, 2.4, 0, 6.6, 0.3); portal(p, own, 0, 5.7, [2.75, 1.9, 3.5, 2.6], 4.2, 0.24, [CLAY, bright], 17);
  p.push(block(5.6, 0.16, 0.34, 0, 5.62, -0.1, bright), block(5.6, 1.1, 0.2, 0, 5.02, 0.02, CLAY)); p.push(sown(archway(0, 0.24, 4.72, 5.44, 0.07, 0.15, bright), row(9, 4.9).map((x): Spot => [x, 0, 0, 0])));
  p.push(block(7.7, 0.98, 0.16, 0, 11.32, -0.08, CLAY), block(7.8, 0.12, 0.3, 0, 10.8, -0.15, bright), block(7.9, 0.12, 0.34, 0, 11.86, -0.17, bright), block(8, 0.1, 0.44, 0, 11.97, -0.22, CLAY)); s.face(k.plaque, 7.3, 0.78, 0, 11.32, -0.17);
  for (const x of row(22, 7.3)) p.push(block(0.14, 0.12, 0.12, x, 11.75, -0.2, bright));
  // Under the marquee: a dark porch with glass doors, posters on one side and the box office on the other.
  const porch = 3.6, deep = 2.7, floor = 0.17;
  p.push(block(2 * porch, 5, deep + 0.4, 0, floor - 2.5, deep / 2 + 0.1, 0x55504a), block(2 * porch, 0.2, deep, 0, 3.1, deep / 2, COAL), block(2 * porch, 1.2, 0.4, 0, 3.6, 0.08, PLASTER)); s.face(k.doors, 2 * porch - 0.1, 2.85, 0, floor + 1.42, deep);
  for (const e of sides) { p.push(block(0.3, 3.6, deep, e * (porch + 0.1), 1.8, deep / 2, 0x4a2a20)); for (const v of [0.8, 1.9]) s.face(k.posters[v > 1 ? 1 : 2], 0.8, 1.26, e * (porch - 0.07), 1.75, v, e * pi / 2); }
  for (const z of [0.6, 1.8]) for (const x of [-2.4, -0.8, 0.8, 2.4]) s.under(k.spot, 0.3, 0.3, x, 2.99, z);
  p.push(block(3.5, 7.4, 0.5, 5.32, 0.5, 0.22, PLASTER), block(3.4, 7.4, 0.5, -5.35, 0.5, 0.22, PLASTER), block(3.3, 0.09, 0.06, 5.42, FOOT, -0.03, COAL), block(0.06, 0.09, 4.4, NORTH + 0.03, FOOT, 2.2, COAL), block(0.6, 7.6, 4.4, NORTH - 0.28, 0.4, 2.2, PLASTER), block(2.9, 2.15, 0.12, 5.3, 1.5, -0.08, COAL)); k.posters.forEach((c, i) => s.face(c, 0.88, 1.4, 4.38 + i * 0.93, 1.72, -0.16));
  p.push(block(2.3, 2, 0.12, -5.25, 1.75, -0.08, COAL), dye(box(2.5, 0.05, 1.05).rotateX(-0.5).translate(-5.25, 2.95, -0.52), COAL)); s.face(k.till, 2.1, 1.65, -5.25, 1.85, -0.16); s.face(k.office, 2.5, 0.42, -5.25, 2.52, -1);
  // The marquee leans out towards the street; bulbs run along its lower edge.
  const lo = 2.95, hi = 4.95, foot: P2[] = [[-4.5, -3], [4.5, -3], [4.15, 0], [-4.15, 0]], head: P2[] = [[-4.7, -3.4], [4.7, -3.4], [4.3, 0], [-4.3, 0]], at = (o: P2[], i: number, y: number, out: number): P3 => { const [x, z] = wider(o, out)[i]; return [x, y, z]; };
  p.push(prism(foot, lo, hi, 0x141416, head), prism(wider(foot, -0.12), lo - 0.14, lo, 0x1f1c1a)); s.put(k.name, at(foot, 1, lo + 0.12, 0.03), at(foot, 0, lo + 0.12, 0.03), at(head, 0, hi - 0.06, 0.03), at(head, 1, hi - 0.06, 0.03));
  s.put(k.board, at(foot, 0, lo + 0.14, 0.03), at(foot, 3, lo + 0.14, 0.03), at(head, 3, hi - 0.06, 0.03), at(head, 0, hi - 0.06, 0.03)); s.put(k.board, at(foot, 2, lo + 0.14, 0.03), at(foot, 1, lo + 0.14, 0.03), at(head, 1, hi - 0.06, 0.03), at(head, 2, hi - 0.06, 0.03));
  for (const [a, b] of [[3, 0], [0, 1], [1, 2]]) s.string(at(foot, a, lo + 0.03, 0.06), at(foot, b, lo + 0.03, 0.06), 0.27); for (const i of [0, 1]) s.string(at(foot, i, lo + 0.3, 0.07), at(head, i, hi - 0.1, 0.07), 0.27);
  for (const z of [-2.4, -1.3]) for (const x of row(5, 6.8)) s.under(k.spot, 0.36, 0.36, x, lo - 0.15, z); for (const x of [-3.6, 3.6]) p.push(beam([x, hi, -3.1], [x, 7.2, -0.12], 0.03, COAL));
  // Shops further down, under a row of low windows; the hotel has an arch of its own.
  const inn = -27.1;
  [[13, 22], [22, 31.4], [36.9, 45.6], [45.6, 54.4], [54.4, 65.4]].forEach(([a, b], i) => {
    const x0 = NORTH - b, x1 = NORTH - a, x = (x0 + x1) / 2, w = b - a, g = second(x1);
    wall(f, [x0, 0], [x1, 0], 2.55, FOOT, { style: 'plaster', colour: PLASTER, bay: w / Math.round(w / 2.2), floor: 1.85, above: true, seed: 0.546 });
    wall(f, [x0, 0.25], [x1, 0.25], g + 0.05, 2.1, { style: 'plaster', colour: [0x2d2b2a, 0x5a2320, 0x2c3a35][i % 3], bay: w / 3, floor: 2.05 - g, shop: true, seed: 0.21 + i * 0.17 });
    p.push(block(w, 0.52, 0.3, x, 2.32, 0.02, [0x1c1c1e, 0x7d2320, 0x1f3f36][i % 3]), block(w, 6, 0.4, x, g - 2.72, 0.2, 0x6d665c)); s.face(k.names[i % 3], 4.2, 0.42, x, 2.32, -0.15);
    for (const u of row(4, w - 0.5)) p.push(block(0.42, 2.2 - g, 0.42, x + u, (2.1 + g) / 2, 0.14, PLASTER));
  });
  p.push(block(2.2, 7.4, 0.4, NORTH - 12, 0.5, 0.2, PLASTER), block(long - 11, 0.14, 0.14, SOUTH + (long - 11) / 2, FOOT, -0.05, CLAY));
  portal(p, (g) => g, inn, 1.95, [2.1, 2.1, 2.85, 2.95], -1.3, 0.34, [0x1a1a1c, 0xe9e5da], 15); p.push(block(5.6, 6, 0.3, inn, 1.6, 0.5, COAL)); s.face(k.hotel, 4.2, 4.6, inn, 0.95, 0.3);
  for (const e of sides) { const x = inn + e * 3.15; p.push(block(0.14, 2.75, 0.84, x, 3.05, -0.75, 0x101012), block(0.06, 0.06, 0.8, x, 4.6, -0.4, COAL)); for (const u of sides) s.face(k.blades[e > 0 ? 0 : 1], 0.8, 2.7, x + u * 0.08, 3.05, -0.75, -u * pi / 2); p.push(dye(rod(0.2, 0.3, 0.5, inn + e * 2.6, -1.05, -0.75, 10), 0x7a4a34), dye(new THREE.IcosahedronGeometry(0.42, 1).scale(1, 1.2, 1).translate(inn + e * 2.6, -0.25, -0.75), 0x4c6a34)); }
  // Pink umbrellas in front of the café.
  for (const x of [-9.4, -12.2, -15]) { const y = second(x) + 0.19; p.push(dye(rod(0.03, 0.03, 2.2, x, y, -2.1, 6), 0xd8d2c4), dye(new THREE.ConeGeometry(1.15, 0.5, 8).translate(x, y + 2.35, -2.1), x === -12.2 ? 0xe9dfd0 : 0xd84f86), dye(rod(0.36, 0.36, 0.04, x, y + 0.72, -2.1, 12), 0x3a3632)); }
  // Virginia Street: white bricks down to a red foot, the fire escape, two iron bays, and an old carriage arch.
  const v = side([NORTH, 0], [NORTH, BACK]), along = (z: number) => z - BACK / 2, L = 20.15, R = 24.05, lay = (z0: number, z1: number, y0: number, y1: number, w: Win[] = []) => bricks([NORTH, z0], [NORTH, z1], y0, y1, w.map(([z, ...o]): Win => [z - z0, ...o]), BACK - z1);
  const upright: P2[] = [[1.82, 1.12], [4.5, 1], [6.25, 1], [8, 1.02], [11.2, 1.02], [14.65, 1.08], [17.6, 1], [19.45, 1], [21.4, 1], [23.3, 1], [25.9, 1.15], [30.2, 1.15]];
  lay(0, BACK, LEVEL[1], LEVEL[5], HEADS.slice(1).flatMap((h) => upright.map(([z, w]): Win => [z, w, h - 1.8, h])));
  for (const r of [1, 2, 3]) { const sill = HEADS[r] - 1.8; for (const i of [0, 4, 5, 11]) sills(v.put, along(upright[i][0] - 0.5), along(upright[i][0] + 0.5), sill); sills(v.put, along(4), along(8.5), sill); sills(v.put, along(17.1), along(23.8), sill); sills(v.put, along(25.2), along(27.6), sill); }
  const S = HEADS[0] - 1.8, H = HEADS[0]; lay(0, L, FOOT, LEVEL[1], [[1.82, 1.12, S, H], [4.5, 1, S, H], [8, 1.02, S, H], [14.85, 1.05, S, H], [19.75, 0.5, 6.35, 7.36]]); lay(L, R, 5.2, LEVEL[1], [[21.85, 0.5, 6.35, 7.36], [23.7, 0.5, 6.35, 7.36]]); lay(R, BACK, FOOT, LEVEL[1], [[26.3, 1.1, S, H]]);
  for (const [z, w, y, fat] of [[1.82, 1.1, S, 1], [4.5, 1.1, S, 2.4], [8, 1.1, S, 2.4], [14.85, 1.5, S, 2.4], [26.3, 1.3, S, 2.4], [19.75, 0.5, 6.35, 1], [21.85, 0.5, 6.35, 1], [23.7, 0.5, 6.35, 1], [12.35, 0.5, 2.8, 1], [30, 0.5, 2.8, 1], [15.5, 0.9, -0.62, 1], [27, 0.9, -0.62, 1]]) sills(v.put, along(z - w / 2), along(z + w / 2), y, fat);
  lay(4.4, L, -7, FOOT, [[12.35, 0.5, 2.8, 3.8], [15.5, 0.9, -0.62, 0.45]]); lay(R, BACK, -7, FOOT, [[27, 0.9, -0.62, 0.45], [30, 0.5, 2.8, 3.8]]);
  for (const z of [3.7, 9.4, 13.2, 16.4, 28.2]) dark(v.put, along(z), z < 10 ? FOOT : -0.5, 17);
  // The carriage arch: louvres in the round top, a panel, and a dark way in below.
  const gate = (L + R) / 2, mid = along(gate), slab = (w: number, h: number, d: number, u: number, y: number, z: number, c: number) => p.push(v.put(block(w, h, d, mid + u, y, z, c)));
  p.push(v.put(plate(opening(1.95, 2.3, 2.5, 2.35, [L - gate, R - gate, 2.2, 5.2]), 0.7, 0, GLAZED, 4).translate(mid, 0, 0))); portal(p, v.put, mid, 2.5, [1.95, 2.35, 2.95, 2.95], 2.05, 0.26, [CLAY, bright], 13); slab(0.62, 1, 0.5, 0, 5.4, -0.25, bright);
  slab(3.9, 9, 0.2, 0, 0.6, 0.62, 0x241b18); for (let i = 0; i < 13; i++) slab(1.9, 0.07, 0.12, 0.4, 2.85 + i * 0.13, 0.48, 0x3a3632); slab(0.14, 2.2, 0.2, -0.6, 3.5, 0.45, CLAY); slab(1.3, 2.3, 0.1, -1.3, 3.4, 0.5, 0x9a5d47); slab(3.9, 0.16, 0.5, 0, 2.6, 0.35, bright); slab(3.9, 1.4, 0.16, 0, 1.85, 0.42, 0xa56a55); slab(3.9, 0.14, 0.3, 0, 1.16, 0.38, CLAY); for (const u of [-1.9, 0, 1.9]) slab(0.12, 0.62, 0.08, u, 1.6, 0.32, bright); slab(3.9, 0.1, 0.08, 0, 1.94, 0.32, bright);
  for (const e of sides) slab(0.12, 6, 0.75, e * 1.99, -0.7, 0.36, 0xd3d0c6); slab(1.1, 2.6, 0.1, -1.2, -0.7, 0.5, 0x6d2a22);
  for (const [z0, z1] of [[9.2, L + 0.04], [R - 0.04, BACK]]) p.push(v.put(block(z1 - z0, 6, 0.5, along((z0 + z1) / 2), -3.55, 0.19, 0x7c2f27)));
  // A door below a stepped ornament, another ornament beside it, a rain pipe, and the iron bays.
  p.push(v.put(block(1.15, 3.2, 0.1, along(5.05), 0.64, -0.03, 0x1f1c1b)), v.put(beam([along(10), -0.7, -0.12], [along(10), 16.9, -0.12], 0.07, 0xb9b7b0, 6)));
  for (const z of [5.05, 8.2]) p.push(v.put(block(1.5, 0.42, 0.14, along(z), 2.5, -0.07, CLAY)), v.put(block(0.5, 0.86, 0.2, along(z), 2.62, -0.1, bright)), v.put(block(1.6, 0.1, 0.2, along(z), 2.74, -0.1, bright)));
  escape(p, v.put, along(6.4));
  for (const z of [12.1, 29.7]) { const b = (w: number, h: number, d: number, y: number, c: number) => p.push(v.put(block(w, h, d, along(z), y, -d / 2, c))); b(2.1, 3.2, 0.8, 6.1, COAL); b(2.4, 0.2, 1, 7.72, 0x1a1a1c); b(1.9, 0.18, 0.8, 7.9, 0x1a1a1c); b(2.25, 0.14, 0.92, 5.85, 0x2b2b30); b(1.5, 0.34, 0.6, 4.4, 0x1a1a1c); b(0.6, 0.3, 0.4, 4.1, 0x1a1a1c); for (const u of [-0.52, 0.52]) p.push(v.put(block(0.86, 1.45, 0.05, along(z) + u, 6.75, -0.81, 0x46525a))); }
  // The dark cornice follows both streets: a thin line under the top windows, a band, small pierced brackets and a slim edge.
  const crest: P2[] = [[SOUTH, 0], [NORTH, 0], [NORTH, BACK], [NORTH - 0.7, BACK], [NORTH - 0.7, 0.8], [SOUTH, 0.8]], runs: P2[][] = [[[SOUTH, 0], [NORTH, 0]], [[NORTH, 0], [NORTH, BACK]]];
  ledge(p, crest, 17.05, COAL, [[0.12, 0.1], [0.2, 0.22], [0.08, 0.14]]); ledge(p, crest, 19.42, COAL, [[0.08, 0.06], [0.1, 0.12]]); ledge(p, crest, 19.84, COAL, [[0.1, 0.12], [0.3, 0.05]]);
  const small = join([block(0.1, 0.32, 0.22, -0.13, 20.06, -0.11, 0x33333a), block(0.1, 0.32, 0.22, 0.13, 20.06, -0.11, 0x33333a), block(0.42, 0.1, 0.44, 0, 20.17, -0.22, 0x33333a), block(0.24, 0.08, 0.16, 0, 19.96, -0.08, 0x33333a)]); for (const line of runs) p.push(sown(small, paces(line, 0.62, 0)));
  ledge(p, crest, 20.2, COAL, [[0.09, 0.56], [0.12, 0.74], [0.08, 0.78]]); ledge(p, crest, 20.49, COAL, [[0.26, 0.3], [0.1, 0.36]]);
  // Red brick at the back, with its painted advertisements.
  const red = 0x84452f;
  q.push(prism([[SOUTH + 0.02, 0.6], [-3.8, 0.6], [-3.8, 3], [3.8, 3], [3.8, 0.6], [NORTH - 0.6, 0.6], [NORTH - 0.6, BACK - 0.02], [-41.65, BACK - 0.02], [-41.65, 10.4], [-46.55, 10.4], [-46.55, BACK - 0.02], [SOUTH + 0.02, BACK - 0.02]], -8, TOP - 0.2, red), block(48.7, 1.2, 0.36, -17.3, TOP + 0.3, BACK - 0.2, red), block(11.8, 1.2, 0.36, -52.45, TOP + 0.3, BACK - 0.2, red), block(0.36, 1.2, BACK, SOUTH + 0.2, TOP + 0.3, BACK / 2, red), block(8, 2.6, 6, -22, TOP + 1, 14, red), block(3, 3.2, 3, 0, TOP + 1.2, 26, red), block(1.4, 2.6, 1.2, -52, TOP + 1, 6, red));
  p.push(prism([[SOUTH + 0.3, 0.8], [NORTH - 0.7, 0.8], [NORTH - 0.7, BACK - 0.4], [-41.9, BACK - 0.4], [-41.9, 10.1], [-46.3, 10.1], [-46.3, BACK - 0.4], [SOUTH + 0.3, BACK - 0.4]], TOP - 0.25, TOP + 0.02, 0x6b6863), block(49, 0.12, 0.5, -17.3, TOP + 0.95, BACK - 0.2, 0xa8a296));
  wall(f, [-41.65, BACK], [-13, BACK], 7.5, TOP - 0.1, { style: 'brick', colour: red, bay: 3.6, floor: 3.65, above: true, seed: 0.534 });
  s.face(k.old[1], 14, 1.85, -1, TOP - 2.2, BACK + 0.06, pi); s.face(k.old[0], 9, 8, -7.4, 10.2, BACK + 0.08, pi); s.face(k.old[2], 5.6, 5.6, 2.6, 6.4, BACK + 0.06, pi);
  return group(f.mesh(), made(p, 'stone'), made(q, 'brick'), s.mesh(0.3, 1.05));
}

// ---------- The Coliseum ----------
// The entrance looks across the corner of 5th Avenue and Pike Street. Pike Street runs to the right as one looks at it, 5th Avenue to the left.
const CREAM = 0xe6dfcf, MILK = 0xf0eadb, STEEL = 0x131d1c, WALL = 14.5, GLAZE = { colour: 0xf0eadb, stones: [0.64, 0.36] as P2 };
/** From metres along the two streets to the frame of the entrance. */
const crossing = (u: number, v: number): P2 => [(u + v) * Math.SQRT1_2, (v - u) * Math.SQRT1_2];
/** The hollow front between the two piers: an angle and a distance from its centre, which lies out in the crossing. GLASS: where the great window ends. */
const BOW = 7, BOWZ = -6.25, WIDE = 0.608, GLASS = 0.532, bow = (a: number, r = BOW): P2 => [r * Math.sin(a), BOWZ + r * Math.cos(a)];
const arc = (from: number, to: number, n: number, r = BOW): P2[] => Array.from({ length: n + 1 }, (_, i) => bow(from + ((to - from) * i) / n, r));
const EAST = crossing(-33.4, -4.6), PIKE: P2 = [-5.55, -0.96], FIFTH: P2 = [5.76, -1.12], hollow: P2[] = [[-4.52, 0.07], ...arc(-WIDE, WIDE, 12), [4.62, 0.04]];
// Metres up 5th Avenue: the end of the high corner, of the wing, and of the shops.
const HIGH5 = 7.7, WING5 = 18.6, END5 = 29.9, on5 = (v: number) => crossing(4.86, v);
const corner: P2[] = [EAST, PIKE, ...hollow, FIFTH, on5(HIGH5), crossing(-3.5, HIGH5), crossing(-3.5, 12), crossing(-33.4, 12)], wing: P2[] = [on5(HIGH5), on5(WING5), crossing(-3.5, WING5), crossing(-3.5, HIGH5)];
const coliseumPlan: P2[] = [EAST, PIKE, ...hollow, FIFTH, on5(END5), crossing(-30, END5), crossing(-30, 21.1), crossing(-33.4, 21.1)];

function coliseumSheet() {
  const s = new Sheet(1024, 512);
  // The great window: five fields of small frosted panes, four by four between the heavy bars.
  const pane = s.paint([0, 0, 500, 330], '#1d2726', (p, w, h) => {
    const W = w / 20, H = h / 16;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 16; j++) { const t = ((i * 7 + j * 13 + ((i * j) % 5) * 3) % 11) / 11; p.fillStyle = `rgb(${150 + t * 36},${170 + t * 30},${156 + t * 28})`; p.fillRect(i * W + 2, j * H + 2, W - 3.4, H - 3.4); }
  }, 0.5);
  const roof = s.paint([504, 0, 360, 110], '#1c2322', (p, w, h) => { for (let i = 0; i < 12; i++) for (const j of [0, 1]) { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fb9ab'); g.addColorStop(1, '#6d897d'); p.fillStyle = g; p.fillRect(3 + i * w / 12, 4 + j * h / 2, w / 12 - 6, h / 2 - 8); } }, 0.4);
  const door = s.paint([504, 114, 300, 170], '#15191a', (p, w, h) => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe3b0'); g.addColorStop(1, '#b87a48'); for (let i = 0; i < 6; i++) { const x = i * 50; p.fillStyle = g; p.fillRect(x + 6, 44, 38, h - 60); p.fillStyle = '#7f563a'; p.fillRect(x + 6, 112, 38, 30); p.fillStyle = '#d7c9a4'; p.fillRect(x + (i % 2 ? 8 : 39), 92, 3, 32); } p.fillStyle = '#ffe9c0'; for (let x = 0; x < w; x += 100) p.fillRect(x + 6, 8, 88, 28); }, 0.9);
  const show = s.paint([808, 114, 100, 170], '#15191a', (p, w, h) => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff0cc'); g.addColorStop(1, '#a5432f'); p.fillStyle = g; p.fillRect(7, 7, w - 14, h - 14); p.fillStyle = '#3f3430'; p.fillRect(26, 108, 48, 53); p.fillStyle = '#e9d9b4'; p.beginPath(); p.arc(w / 2, 86, 22, 0, 7); p.fill(); }, 0.8);
  const small = s.paint([912, 114, 84, 130], '#1b2020', (p) => { for (const x of [7, 45]) for (const y of [7, 48, 89]) { p.fillStyle = y < 40 ? '#7f8f92' : '#59686c'; p.fillRect(x, y, 32, 35); } }, 0.35);
  // Dark bronze against the pale glass by day, golden by night.
  const name = (back: string, face: string) => (p: Pen, w: number) => [...'COLISEUM'].forEach((l, i) => { write(p, l, 44 + i * (w - 88) / 7, 50, 92, back, 86, SERIF); write(p, l, 42 + i * (w - 88) / 7, 47, 92, face, 86, SERIF); });
  const word = s.paint([0, 334, 700, 96], '', name('#1d1308', '#6e4718')); s.neon(word, name('#5a3c14', '#ffcf78'));
  const cut = [...'COLISEUM'].map((l, i) => s.paint([i * 88, 432, 86, 78], '', (p, w) => { write(p, l, w / 2 + 2, 44, 74, '#fffaf0', 84, SERIF); write(p, l, w / 2, 41, 74, '#4a4336', 84, SERIF); }, 0));
  const flag = s.paint([912, 248, 84, 230], '#1f3a36', (p, w, h) => { p.strokeStyle = '#d8b15c'; p.lineWidth = 3; p.strokeRect(6, 6, w - 12, h - 12); p.fillStyle = '#e8c877'; for (let i = 0; i < 9; i++) { p.save(); p.translate(w / 2, h * 0.34); p.rotate(i / 8 * pi - pi / 2); p.fillRect(-2, -30, 4, 20); p.restore(); } p.beginPath(); p.arc(w / 2, h * 0.36, 9, pi, 0); p.fill(); write(p, '5TH', w / 2, h * 0.55, 25, '#f3e9d0'); write(p, '& PIKE', w / 2, h * 0.67, 20, '#f3e9d0', w * 0.8); }, 0.25);
  const spot = s.paint([868, 0, 40, 40], '#1a1f1e', (p) => { p.fillStyle = '#ffedc6'; p.beginPath(); p.arc(20, 20, 14, 0, 7); p.fill(); });
  return { s, pane, roof, door, show, small, word, cut, flag, spot };
}

const bead = (r: number, x: number, y: number, z: number, c: number, tall = 1) => dye((r > 0.2 ? new THREE.IcosahedronGeometry(r, 0) : new THREE.OctahedronGeometry(r * 1.12)).scale(1, tall, 0.7).translate(x, y, z), c);
/** A band around an opening with a round top: middle, half width, foot, top, how wide the band is and how far it stands out. */
function archway(x: number, half: number, y0: number, y1: number, t: number, out: number, c: number) {
  const o = new THREE.Shape(), q = new THREE.Path(), way = (l: THREE.Path, r: number, y: number) => { l.moveTo(-r, y); l.lineTo(r, y); for (let i = 0; i <= 14; i++) l.lineTo(Math.cos(i / 14 * pi) * r, y1 - half + Math.sin(i / 14 * pi) * r); l.closePath(); };
  way(o, half, y0); way(q, half - t, y0 + t); o.holes.push(q); return plate(o, out, -out, c, 4).translate(x, 0, 0);
}
/** Part of a ring, for curved pediments: from one angle to another. */
function hoop(x: number, y: number, r: number, t: number, a0: number, a1: number, out: number, c: number) {
  const o = new THREE.Shape(), n = 10, at = (i: number) => a0 + ((a1 - a0) * i) / n; for (let i = 0; i <= n; i++) o.lineTo(Math.cos(at(i)) * r, Math.sin(at(i)) * r); for (let i = n; i >= 0; i--) o.lineTo(Math.cos(at(i)) * (r - t), Math.sin(at(i)) * (r - t));
  return plate(o, out, -out, c, 1).translate(x, y, 0);
}
/** A pilaster of flowers and fruit. */
const FRUIT = () => join([block(0.5, 7.1, 0.09, 0, 10.05, -0.045, CREAM), block(0.62, 0.2, 0.18, 0, 6.6, -0.09, MILK), block(0.66, 0.24, 0.22, 0, 13.5, -0.11, MILK), ...Array.from({ length: 13 }, (_, i) => bead(i % 3 ? 0.17 : 0.22, (i % 2 ? 1 : -1) * (i % 3 ? 0.07 : 0), 7 + i * 0.5, -0.12, i % 3 ? MILK : CREAM, 1.2))]);
/** A closed bay: a niche with a tall urn over a curved pediment, an oval shield, and a plain base. */
const NICHE = () => {
  const p: Parts = [archway(0, 1.62, 6.62, 13.3, 0.2, 0.2, MILK), archway(0, 1.3, 6.75, 12.98, 0.12, 0.11, CREAM), block(0.34, 0.5, 0.34, 0, 13.25, -0.17, MILK), block(3.7, 0.2, 0.46, 0, 6.52, -0.23, MILK), block(3.4, 0.12, 0.3, 0, 6.36, -0.15, CREAM)];
  for (const [r0, r1, h, y, c] of [[0.46, 0.46, 0.16, 8.5, CREAM], [0.33, 0.17, 0.34, 8.66, MILK], [0.2, 0.62, 0.8, 9, MILK], [0.62, 0.55, 0.38, 9.8, MILK], [0.55, 0.28, 0.27, 10.18, CREAM], [0.28, 0.42, 0.33, 10.45, MILK], [0.33, 0.05, 0.34, 10.78, CREAM]]) p.push(dye(rod(r0, r1, h, 0, 0, 0, 12).scale(1, 1, 0.55).translate(0, y, 0), c));
  p.push(block(1.5, 0.2, 0.3, 0, 8.42, -0.15, MILK), block(0.9, 1.5, 0.14, 0, 7.55, -0.07, CREAM));
  for (const u of sides) for (let i = 0; i < 7; i++) p.push(bead(0.18 - i * 0.012, u * (0.68 + Math.sin(i * 0.6) * 0.14), 10.2 - i * 0.29, -0.12, CREAM));
  // The curved pediment stands on the shield.
  p.push(hoop(0, 5.2, 1.5, 0.2, 0.62, pi - 0.62, 0.42, MILK), dye(rod(0.62, 0.62, 0.16, 0, 0, 0, 20).rotateX(-pi / 2).scale(0.85, 1, 1).translate(0, 5.68, 0), MILK), dye(new THREE.TorusGeometry(0.62, 0.09, 5, 20).scale(0.85, 1, 1).translate(0, 5.68, -0.16), CREAM), bead(0.26, 0, 5.68, -0.16, CREAM));
  for (const u of sides) { p.push(block(0.55, 0.18, 0.42, u * 1.44, 6.07, -0.21, MILK), block(0.26, 1.5, 0.2, u * 1.44, 5.3, -0.1, CREAM)); for (let i = 0; i < 4; i++) p.push(bead(0.19, u * (0.76 + i * 0.05), 6 - i * 0.26, -0.14, CREAM)); }
  // Closed base with a raised frame.
  p.push(block(4.5, 0.12, 0.1, 0, 3.2, -0.05, MILK), block(4.5, 0.12, 0.1, 0, 1.15, -0.05, MILK)); for (const u of sides) p.push(block(0.12, 2.1, 0.1, u * 2.2, 2.17, -0.05, MILK));
  return join(p);
};
/** A disc in a round arch. half: half width of the bay. foot: where the arch begins. */
const DISC = (half: number, r: number, foot: number) => {
  const p: Parts = [archway(0, half, foot, 12.2 + half, 0.2, 0.17, MILK), archway(0, half - 0.2, foot + 0.2, 12.2 + half - 0.2, 0.08, 0.09, CREAM), block(0.36, 0.62, 0.36, 0, 12.2 + half - 0.05, -0.18, MILK), dye(rod(r, r, 0.12, 0, 0, 0, 26).rotateX(-pi / 2).translate(0, 12.2, 0), CREAM), dye(new THREE.TorusGeometry(r, 0.1, 5, 26).translate(0, 12.2, -0.1), MILK), dye(new THREE.TorusGeometry(r * 0.42, 0.06, 4, 16).translate(0, 12.2, -0.13), MILK), bead(0.22, 0, 12.2, -0.18, MILK)];
  for (let i = 0; i < 8; i++) p.push(bead(0.1, Math.cos(i * pi / 4 + 0.39) * r * 0.72, 12.2 + Math.sin(i * pi / 4 + 0.39) * r * 0.72, -0.13, MILK));
  return join(p);
};
/** Stone around a small window: a pediment on two long consoles, and a panel below the sill. */
const PEDIMENT = () => {
  const p: Parts = [block(1.95, 0.16, 0.44, 0, 8.9, -0.22, MILK), block(1.75, 0.16, 0.4, 0, 6.6, -0.2, MILK), block(1.24, 0.9, 0.08, 0, 5.98, -0.04, MILK), block(0.86, 0.56, 0.13, 0, 5.98, -0.065, CREAM), block(1.5, 0.14, 0.26, 0, 5.42, -0.13, MILK)];
  for (const u of sides) p.push(block(0.2, 2.3, 0.22, u * 0.7, 7.75, -0.11, MILK), dye(box(1.1, 0.14, 0.44).rotateZ(-u * 0.4).translate(u * 0.49, 9.16, -0.22), MILK), block(0.24, 1.1, 0.24, u * 0.74, 5.98, -0.12, CREAM), block(0.24, 0.5, 0.4, u * 0.74, 4.86, -0.2, MILK), block(0.2, 0.36, 0.26, u * 0.74, 4.5, -0.13, CREAM));
  return join(p);
};
const BRACKET = () => join([block(0.3, 0.2, 0.86, 0, 19.2, -0.43, MILK), block(0.26, 0.2, 0.62, 0, 19.0, -0.31, CREAM), block(0.24, 0.2, 0.34, 0, 18.82, -0.17, CREAM)]);
const SWAG = () => join([bead(0.24, 0, 15.98, -0.14, MILK), ...[-0.42, -0.3, -0.12, 0.12, 0.3, 0.42].map((u, i) => bead(0.15, u, 15.62 + Math.abs(u) * 0.75, -0.1, i % 2 ? MILK : CREAM))]);

/** What both cornices share: two mouldings, fruit garlands, and dentils under a ledge. */
function garland(p: Parts, ring: P2[], runs: P2[][]) {
  ledge(p, ring, WALL, MILK, [[0.2, 0.1], [0.12, 0.2], [0.06, 0.12]]); ledge(p, ring, 15.36, MILK, [[0.1, 0.09]]); ledge(p, ring, 16.12, MILK, [[0.06, 0.08]]);
  const swag = SWAG(); for (const line of runs) { p.push(sown(swag, paces(line, 0.98, 0))); studs(p, line, 0.3, [0.17, 0.14, 0.1], 15.06, CREAM); studs(p, line, 0.34, [0.18, 0.2, 0.24], 16.28, MILK); }
}

function coliseum() {
  const f = new Walls(), p: Parts = [], q: Parts = [], k = coliseumSheet(), s = k.s, pools: Pool[] = [];
  const stone = (a: P2, b: P2, y0: number, y1: number, shift = 0) => f.house(a, b, y0, y1, GLAZE, [], shift);
  // Bodies just behind the walls; the ground floor lies farther back, behind the shops and doors.
  const rear = (v: number): P2[] => [crossing(-3.5, v), crossing(-3.5, END5 - 0.05), crossing(-30, END5 - 0.05), crossing(-30, 21.1), crossing(-33.35, 21.1)];
  q.push(prism([crossing(-33.35, -3.95), crossing(-3.9, -3.95), ...arc(-WIDE, WIDE, 8, BOW + 0.7), crossing(4.2, 3.95), crossing(4.2, END5 - 0.05), ...rear(END5 - 0.05).slice(2)], -7, 4.15, 0xbcb4a4));
  q.push(prism([crossing(-33.35, -4.52), [-5.5, -0.8], [-4.6, 0.22], ...arc(-WIDE, WIDE, 8, BOW + 0.75), [4.7, 0.2], [5.7, -0.96], crossing(4.78, HIGH5), crossing(-3.5, HIGH5), crossing(-3.5, 12), crossing(-33.35, 12)], 4.1, 19.4, CREAM));
  q.push(prism(wider(wing, -0.07), 4.1, 16.5, CREAM), prism([on5(WING5), on5(END5), crossing(-3.5, END5), crossing(-3.5, WING5)].map(([x, z]): P2 => [x - 0.05, z + 0.05]), 3.5, 4.4, CREAM), prism([crossing(-33.35, 11.9), crossing(-3.6, 11.9), ...rear(12).slice(1)], 4.1, 17.6, 0xc9c1b0));
  // Walls of glazed blocks. The hollow front goes round the great window.
  stone(EAST, PIKE, 4.15, 19.35); stone(PIKE, hollow[0], -1.5, 19.35); stone(hollow[0], hollow[1], -1.5, 19.35); stone(hollow[13], hollow[14], -1.5, 19.35); stone(hollow[14], FIFTH, -1.5, 19.35);
  stone(FIFTH, on5(HIGH5), 4.15, 19.35, 11.3); stone(on5(HIGH5), on5(WING5), 4.15, 16.6); stone(on5(WING5), crossing(-3.5, WING5), 3.5, 16.6); stone(crossing(-33.4, 12), EAST, -3, 19.35);
  const HEAD = 13.85, SILL = 5.5, LINTEL = 3.7, bends = [-WIDE, -GLASS, ...Array.from({ length: 9 }, (_, i) => (i / 5 - 0.8) * GLASS), GLASS, WIDE];
  bends.slice(1).forEach((b, i) => { const a = bends[i], w = (WIDE - b) * BOW; if (i === 0 || i === 11) stone(bow(a), bow(b), LINTEL, 19.35, w); else { stone(bow(a), bow(b), HEAD, 19.35, w); stone(bow(a), bow(b), LINTEL, SILL, w); } });
  const shell = (a: number, b: number, y0: number, y1: number, r0 = BOW, r1 = BOW + 0.72, c = CREAM) => { const n = Math.max(1, Math.round((b - a) * 9)); p.push(prism([...arc(a, b, n, r0), ...arc(b, a, n, r1)], y0, y1, c)); };
  shell(-GLASS, GLASS, HEAD - 0.02, HEAD, BOW); shell(-GLASS, GLASS, -7, 0.12); shell(-GLASS, GLASS, LINTEL - 0.02, LINTEL);
  // Doors in the middle between white piers, and a show window on either side.
  for (const e of sides) { const [a, b] = [0.335 * e, 0.419 * e].sort((x, y) => x - y); shell(a, b, -1, LINTEL, BOW, BOW + 0.7); shell(a, b, -1, 0.75, BOW - 0.04, BOW + 0.1, 0xb9b1a0); for (const [c, d] of [[GLASS, GLASS + 0.02], [GLASS - 0.028, GLASS]]) { const [x, y] = [c * e, d * e].sort((m, n) => m - n); shell(x, y, SILL, HEAD, c < GLASS ? BOW - 0.02 : BOW - 0.1, BOW + 0.4, MILK); } const [c, d] = [0.419 * e, WIDE * e].sort((x, y) => x - y); shell(c, d, -1, 0.5, BOW + 0.02, BOW + 0.6, 0xb9b1a0); s.put(k.show, ...quad(d, c, BOW + 0.3, 0.5, LINTEL)); }
  shell(-GLASS - 0.02, GLASS + 0.02, HEAD, HEAD + 0.2, BOW - 0.1, BOW + 0.1, MILK);
  /** A flat piece across the hollow between two angles, as the sheet wants its corners. */
  function quad(a: number, b: number, r: number, y0: number, y1: number): [P3, P3, P3, P3] { const [x0, z0] = bow(b, r), [x1, z1] = bow(a, r); return [[x1, y0, z1], [x0, y0, z0], [x0, y1, z0], [x1, y1, z1]]; }
  const post = (a: number, r: number, w: number, d: number, y0: number, y1: number, c: number) => { const [x, z] = bow(a, r); p.push(dye(box(w, y1 - y0, d).rotateY(a).translate(x, (y0 + y1) / 2, z), c)); };
  for (let i = 0; i < 4; i++) { const a = (i / 2 - 1) * 0.335, b = a + 0.1675; s.put([k.door[0] + (3 - i) * 75, k.door[1], 75, 170], ...quad(b, a, BOW + 0.5, 0.12, LINTEL)); post(a, BOW + 0.48, 0.12, 0.2, 0.12, LINTEL, STEEL); }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5 * 2 - 1) * GLASS, b = a + 0.4 * GLASS, m = (a + b) / 2, w = 2 * (BOW + 0.24) * Math.tan((b - a) / 2) + 0.05, [cx, cy, cw, ch] = k.pane;
    s.put([cx + (4 - i) * cw / 5, cy, cw / 5, ch], ...quad(b, a, BOW + 0.32, SILL, HEAD)); for (let j = 0; j <= 4; j++) post(m, (BOW + 0.24) * Math.cos((b - a) / 2), w, 0.16, SILL + j * 2.0875 - 0.08, SILL + j * 2.0875 + 0.08, STEEL);
  }
  for (let i = 0; i <= 5; i++) post((i / 5 * 2 - 1) * GLASS, BOW + 0.24, 0.17, 0.26, SILL, HEAD, STEEL);
  // The canopy of glass and steel hangs on two chains from the piers, higher at its front edge, with the name standing on it.
  const half = 4.25, edge = -4.4, rise = 5.3, low = 4.5, back = 0.7;
  s.put(k.roof, [half, rise, edge], [-half, rise, edge], [-half, low, back], [half, low, back]); s.put(k.roof, [half, low - 0.02, back], [-half, low - 0.02, back], [-half, rise - 0.02, edge], [half, rise - 0.02, edge]);
  p.push(block(2 * half + 0.24, 0.33, 0.16, 0, rise, edge, STEEL), block(2 * half + 0.34, 0.07, 0.28, 0, rise + 0.19, edge, 0x35403d), beam([-half, (rise + low) / 2 - 0.04, (edge + back) / 2], [half, (rise + low) / 2 - 0.04, (edge + back) / 2], 0.07, STEEL, 4));
  for (let i = 0; i <= 12; i++) { const x = (i / 6 - 1) * half, wide = i % 12 ? 0.05 : 0.1; p.push(dye(box(wide, 0.13, Math.hypot(back - edge, rise - low)).rotateX(Math.atan2(rise - low, back - edge)).translate(x, (rise + low) / 2 - 0.05, (edge + back) / 2), STEEL)); }
  shell(-WIDE, WIDE, low - 0.34, low + 0.06, BOW - 0.07, BOW + 0.05, STEEL);
  // Four flat iron brackets under it, upright on the wall.
  for (const a of [-0.6, -0.375, 0.375, 0.6]) { const [x, z] = bow(a, BOW - 0.05); for (const [w, h, d, y] of [[0.2, 1.2, 0.1, 3.6], [0.3, 0.16, 0.16, 4.12], [0.28, 0.12, 0.14, 3]] as [number, number, number, number][]) p.push(dye(box(w, h, d).rotateY(a).translate(x, y, z), STEEL)); }
  for (const e of sides) p.push(dye(new THREE.SphereGeometry(0.18, 10, 8).translate(e * 3.95, 7.5, -0.72), STEEL), beam([e * 3.95, 7.5, -0.7], [e * half, rise + 0.14, edge + 0.1], 0.032, STEEL, 4), beam([e * 3.95, 7.5, -0.7], [e * 1.2, rise + 0.14, edge + 0.1], 0.024, STEEL, 4));
  s.face(k.word, 6.6, 0.78, 0, rise + 0.6, edge); s.string([-half - 0.1, rise - 0.08, edge - 0.12], [half + 0.1, rise - 0.08, edge - 0.12], 0.25); s.string([-half - 0.1, rise + 0.14, edge - 0.12], [half + 0.1, rise + 0.14, edge - 0.12], 0.25);
  for (const z of [-3, -1.2]) for (const x of row(5, 6.8)) s.under(k.spot, 0.34, 0.34, x, low + (rise - low) * (back - z) / (back - edge) - 0.09, z);

  // The two streets. t counts metres from the corner.
  const niche = NICHE(), disc = DISC(1.5, 1, 5.36), slim = DISC(1.16, 0.84, 5.36), window_ = PEDIMENT(), fruit = FRUIT();
  const street = (a: P2, b: P2, way: 1 | -1, ground: number, deep: P2) => {
    const e = side(a, b), u = (t: number) => way * (t - e.l / 2), at = (t: number, d = 0) => e.at(u(t), -d), spot = (t: number): Spot => { const [x, z] = at(t); return [x, 0, z, e.turn]; };
    const span = (t0: number, t1: number, y0: number, y1: number) => { const [m, n] = way > 0 ? [t0, t1] : [t1, t0]; stone(at(m), at(n), y0, y1); };
    const slab = (t0: number, t1: number, y0: number, y1: number, out: number, c: number, inside = 0) => p.push(e.put(block(Math.abs(t1 - t0), y1 - y0, out + inside, u((t0 + t1) / 2), (y0 + y1) / 2, (inside - out) / 2, c)));
    const pool = (t: number, y: number, w: number, h: number, foot = true, power = 0xfff0cf) => { const [x, z] = at(t, 0.5); pools.push({ at: [x, y, z], turn: e.turn, w, h, colour: power, foot }); };
    // Shops under one long dark awning that only stops at the closed bays.
    const shops = (t0: number, t1: number, n: number, top: number, seed: number) => {
      const w = (t1 - t0) / n; span(t0, t1, 3.2, 4.15);
      for (let i = 0; i <= n; i++) { const c = t0 + i * w, [m, o] = [i ? c - 0.65 : c, i < n ? c + 0.65 : c]; span(m, o, ground - 2, 3.2); slab(m, o, ground - 2, 3.2, -0.02, CREAM, 0.5); slab(m - 0.03, o + 0.03, ground - 2, ground + 0.5, 0.05, 0xb9b1a0, 0.4); }
      for (let i = 0; i < n; i++) { const c = t0 + (i + 0.5) * w, [m, o] = way > 0 ? [c - w / 2 + 0.6, c + w / 2 - 0.6] : [c + w / 2 - 0.6, c - w / 2 + 0.6]; wall(f, at(m, deep[0]), at(o, deep[0]), ground + 0.28, 3.3, { style: 'plaster', colour: 0x2a2826, bay: (w - 1.2) / 2, floor: 3.02 - ground, shop: true, seed: seed + i * 0.19 }); slab(m, o, ground - 2, ground + 0.3, -0.3, 0xb9b1a0, 0.6); }
      const [x, z] = at((t0 + t1) / 2, 0.68); p.push(dye(box(t1 - t0 - 0.2, 0.05, 1.62).rotateX(-0.56).rotateY(e.turn).translate(x, top - 0.46, z), 0x0e1114)); slab(t0 + 0.1, t1 - 0.1, top - 1.14, top - 0.88, 1.36, 0x0e1114, -1.32); for (const t of [t0 + 0.12, t1 - 0.12]) p.push(e.put(dye(plate(new THREE.Shape([[0, 0], [1.34, -0.9], [0, -0.9]].map(([m, o]) => new THREE.Vector2(m, o))), 0.03, 0, 0x0e1114, 1).rotateY(pi / 2).translate(u(t), top - 0.02, 0), 0x0e1114)));
    };
    const closed = (t: number, t0: number, t1: number) => { p.push(sown(niche, [spot(t)])); span(t0, t1, ground - 2, 4.15); slab(t0, t1, ground - 2, ground + 0.75, 0.06, 0xb9b1a0); slab(t0, t1, 3.95, 4.1, 0.14, MILK); slab(t0, t1, 4.1, 4.3, 0.26, MILK); pool(t, 6.65, 3.4, 5.6); pool(t, 4.35, 2.6, 2.4, true, 0xffe9c0); };
    const banner = (t: number) => { const [bx, bz] = at(t, 2.1), [m, n] = [at(t), at(t, 2.95)]; p.push(beam([m[0], 12.25, m[1]], [n[0], 12.25, n[1]], 0.04, STEEL, 5)); for (const o of sides) s.face(k.flag, 1.4, 2.8, bx + 0.015 * o * Math.cos(e.turn), 10.8, bz - 0.015 * o * Math.sin(e.turn), e.turn + o * pi / 2); };
    return { e, u, at, spot, span, slab, pool, shops, closed, banner };
  };
  // Pike Street: a closed bay at either end, and four with windows.
  const pike = street(EAST, PIKE, -1, 0.15, [-0.36, 0]), bays = [7.5, 12.45, 17.4, 22.35], end = pike.e.l;
  pike.closed(2.75, 0, 5.05); pike.closed(27.5, 25.05, end); pike.shops(5.05, 25.05, 4, 4.2, 0.23);
  p.push(sown(disc, bays.map(pike.spot)), sown(window_, bays.map(pike.spot)), sown(fruit, [0.35, 5, 9.97, 14.92, 19.87, 24.85, end - 0.35].map(pike.spot)));
  for (const t of bays) { const [x, z] = pike.at(t, 0.06); s.face(k.small, 1.16, 2.12, x, 7.76, z, pike.e.turn); pike.banner(t); } for (const t of [5, 9.97, 14.92, 19.87, 24.85]) pike.pool(t, 4.7, 2.3, 5.4);
  pike.slab(5.05, 25.05, 5.12, 5.32, 0.16, MILK);
  // 5th Avenue: the closed bay of the corner, a plain wing with two discs and another closed bay, and shops that go on lower.
  const far = street(FIFTH, on5(END5), 1, -0.35, [-0.36, 0]);
  far.closed(3.05, 0, 6.6); far.shops(6.6, far.e.l, 4, 3.75, 0.61); far.span(WING5 - 3.28, far.e.l, 4.15, 4.4); far.slab(6.6, far.e.l, 4.15, 4.32, 0.14, MILK); far.slab(6.6, far.e.l, 4.32, 4.52, 0.3, MILK); far.slab(8.6, 12.1, 3.86, 4.62, 0.36, CREAM); far.slab(8.5, 12.2, 4.62, 4.76, 0.46, MILK);
  p.push(sown(niche, [far.spot(13.3)]), sown(slim, [far.spot(6.75), far.spot(9.55)]), sown(fruit, [0.35, 5.05, 8.15, 11.1, 15.02].map(far.spot))); far.pool(13.3, 6.65, 3.4, 5.6); for (const t of [5.05, 8.15, 11.1]) far.pool(t, 4.9, 2.3, 5.4);
  for (const t of [6.75, 9.55]) { far.slab(t - 0.7, t + 0.7, 5.9, 9.8, 0.05, MILK); far.slab(t - 0.52, t + 0.52, 6.08, 9.62, 0.08, CREAM); far.banner(t); }

  // The high cornice follows Pike Street, the hollow and the short side on 5th Avenue; the wing has a lower one that begins at the garland.
  const runs = [[EAST, PIKE], [PIKE, hollow[0]], hollow.slice(1, -1), [hollow[14], FIFTH], [FIFTH, on5(HIGH5)]] as P2[][];
  garland(p, corner, runs); ledge(p, corner, 16.38, MILK, [[0.1, 0.3], [0.12, 0.42], [0.06, 0.3]]); ledge(p, corner, 17.86, MILK, [[0.12, 0.08], [0.16, 0.16], [0.1, 0.26]]); ledge(p, corner, 18.24, MILK, [[0.16, 0.1]]);
  const bracket = BRACKET(); for (const line of runs) { p.push(sown(bracket, paces(line, 0.78, 0))); studs(p, line, 0.34, [0.19, 0.2, 0.28], 18.52, MILK); }
  ledge(p, corner, 19.3, MILK, [[0.24, 0.94], [0.12, 0.98], [0.2, 1.06], [0.12, 1]]); q.push(prism(wider(corner, -0.4), 19.4, 19.75, 0x77736c));
  garland(p, wing, [[on5(HIGH5), on5(WING5)], [on5(WING5), crossing(-3.5, WING5)]]); ledge(p, wing, 16.38, MILK, [[0.12, 0.34], [0.2, 0.6], [0.14, 0.66], [0.2, 0.74], [0.1, 0.68]]); q.push(prism(wider(wing, -0.4), 16.6, 16.95, 0x77736c));
  // The name in the frieze over Pike Street, with a wreath at either end; more wreaths on the piers.
  k.cut.forEach((c, i) => { const [x, z] = pike.at(5.2 + (i + 0.5) * 2.5, 0.04); s.face(c, 1.05, 0.95, x, 17.24, z, pike.e.turn); });
  const wreath = new THREE.TorusGeometry(0.36, 0.09, 5, 14), rings: Spot[] = [1.2, 3.6, end - 3.6, end - 1.2].map((t): Spot => { const [x, z] = pike.at(t, 0.05); return [x, 17.24, z, pike.e.turn]; });
  for (const [a, b, t] of [[PIKE, hollow[0], 0.5], [hollow[14], FIFTH, 0.5], [FIFTH, on5(HIGH5), 0.2], [FIFTH, on5(HIGH5), 0.75]] as [P2, P2, number][]) { const e = side(a, b), [x, z] = e.at((t - 0.5) * e.l, -0.05); rings.push([x, 17.24, z, e.turn]); } for (const a of [-0.45, -0.15, 0.15, 0.45]) { const [x, z] = bow(a, BOW - 0.05); rings.push([x, 17.24, z, a]); }
  p.push(sown(dye(wreath, MILK), rings));
  for (const a of [-0.57, 0.57]) { const [x, z] = bow(a, BOW - 0.3); pools.push({ at: [x, 5.5, z], turn: a, w: 1.5, h: 6.5, colour: 0xffeccb, foot: true }); }
  // Flat roofs with a little machinery.
  for (const [u, v, a, b, h, y] of [[-24, 5, 5, 4, 2, 19.7], [-12, 3, 4, 3, 1.5, 19.7], [-18, 18, 6, 5, 2.2, 17.6], [0.5, 14, 3, 3, 1.4, 16.9]]) { const [x, z] = crossing(u, v); q.push(dye(box(a, h, b).rotateY(pi / 4).translate(x, y + h / 2, z), 0x8e9391)); }
  return group(f.mesh(), made(p, 'paint'), made(q, 'stone'), s.mesh(0.14, 1.25, true), wash(pools, 0.62));
}

/** Light from the street up the walls, light in the entrance, and the running bulbs. */
const glow = (colour: number, power: number, reach: number): Landmark['move'] => (o, t, n) => {
  flood(o, n, colour, power, reach); const inside = o.getObjectByName('hall'); if (inside) flood(inside, n, 0xffc890, 0.75, 9); play(o, t, n);
};
export const THEATRES: Landmark[] = [
  { name: '5th Avenue Theatre', lat: 47.609043, lon: -122.333928, look: 238.3, spots: [[25.6, 18.5, 24], [52, 22, 12]], body: [skinner], frontage: { width: 12, noParking: 12 }, build: fifth, move: glow(0xffc27a, 0.13, 7) },
  { name: 'Moore Theatre', lat: 47.611723, lon: -122.341461, look: 221.2, spots: [[-25.6, 16.5, 20]], body: [moorePlan], frontage: { width: 10, noParking: 10 }, build: moore, move: glow(0xffc27a, 0.11, 6) },
  { name: 'Coliseum Theatre', lat: 47.610874, lon: -122.335544, look: 192.7, spots: [[-2, 19, 16]], body: [coliseumPlan], frontage: { width: 10, noParking: 8 }, build: coliseum, move: glow(0xffcb86, 0.13, 9) },
];
