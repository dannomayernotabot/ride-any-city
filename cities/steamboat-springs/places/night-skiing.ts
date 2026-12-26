import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, shine, type P2, type Parts } from '../../../src/landmarks/kit';
import { hash } from '../../../src/landmarks/outdoors';
import { beams } from '../../../src/scene/lamps';

// Night skiing on the two hills of Steamboat: Howelsen above the end of Ninth Street, and Christie Peak above the mountain
// village. The lit runs are those tagged lit=yes on OpenStreetMap. Where each mast stands, how high it is and what its lamps look like is an estimate.

/** Metres east and south of the middle, and the compass bearing its lamps look to. */
type Mast = [x: number, z: number, aim: number];
/** Half a width, then a line from the top to the foot. */
type Run = [number, ...P2[]];
interface Hill {
  name: string; lat: number; lon: number; masts: Mast[]; runs: Run[]; /** Height of the lamps. */ high: number; /** The square of light under a mast is worked out as if the lamps hung this high. */ spread: number;
  /** Over how many metres the light fades beside a run. */ soft: number; /** Braces and a switch box, for masts that people come close to. */ close?: boolean;
  /** Ski jumps with lamps along the in-run: take-off, and the K point, from which jump() in landmarks.ts shapes the track. */ jumps?: [x: number, z: number, k: number][];
  /** Where a run is open and the map has trees. */ bare?: Run[];
}

const HILLS: Hill[] = [{
  name: 'Howelsen Hill night skiing', lat: 40.4815, lon: -106.839, high: 13, spread: 24, soft: 30, close: true,
  masts: [
    // Up the west side of the Poma, down the edge of the wood across the Face, and the foot of the Barrows lift.
    [23, -183, 128], [-7, -127, 98], [-37, -70, 92], [-67, -14, 86], [-98, 43, 88], [-128, 99, 84],
    [68, -150, 318], [59, -86, 304], [44, -24, 294], [4, 34, 330], [-50, 80, 338], [-88, 128, 330], [161, -74, 330], [114, -28, 344],
    // Beside the landing hills of the two large jumps, clear of everybody who jumps there.
    [-70, -120, 352], [-33, -161, 340], [-114, -139, 84], [-70, -188, 100],
  ],
  runs: [[42, [-129, 157], [-73, 86], [12, -10], [42, -192]], [15, [-133, 130], [38, -190]], [17, [70, 0], [175, -105]], [15, [-112, -95], [-28, -199]], [12, [-111, -124], [-46, -204]]],
  jumps: [[-112.6, -94.6, 90], [-110.9, -123.6, 68]],
}, {
  name: 'Christie Peak night skiing', lat: 40.458, lon: -106.796, high: 9.1, spread: 18, soft: 22,
  masts: [
    // Sitz, See Me, All Out, Vogue.
    [690, 278, 310], [652, 235, 29], [655, 178, 277], [606, 148, 23], [598, 93, 269], [545, 71, 15],
    [504, 42, 347], [476, -10, 241], [420, 6, 338], [385, -43, 232], [330, -18, 338], [294, -67, 232], [239, -43, 338], [203, -92, 232], [148, -67, 338], [113, -116, 232], [57, -92, 338], [22, -145, 232], [-36, -107, 338], [-68, -141, 235],
    [211, 14, 349], [170, -1, 349], [30, -70, 349], [-10, -90, 349], [103, -58, 242], [140, -47, 236],
    [614, 197, 335], [562, 167, 340], [540, 110, 246], [498, 120, 338], [485, 62, 236], [443, 103, 338], [429, 45, 236], [388, 85, 338], [374, 27, 236], [333, 68, 338], [319, 12, 236], [274, 53, 342], [284, -3, 238],
    [528, -9, 293], [487, -48, 40], [504, -102, 291], [455, -119, 11], [446, -184, 264], [386, -186, 353], [359, -235, 247], [303, -233, 353], [267, -275, 228], [221, -249, 310], [167, -267, 203], [128, -227, 310],
    // Stampede, Lil’ Rodeo and Wild Blue Way, down to the square.
    [-104, -93, 303], [-163, -111, 205], [-204, -70, 311], [-260, -47, 296], [-307, -25, 296], [-355, -3, 296], [-403, 20, 301], [-453, 37, 313], [-505, 46, 313], [-556, 55, 313],
    [-249, -96, 209], [-316, -76, 199], [-367, -62, 199], [-417, -48, 199], [-466, -32, 199], [-516, -17, 199], [-565, -1, 199],
    [-251, -132, 212], [-307, -120, 205], [-362, -110, 207], [-417, -97, 202], [-468, -104, 222], [-524, -99, 222], [-584, -104, 204],
  ],
  runs: [
    [17, [669, 295], [678, 271], [670, 242], [649, 196], [617, 139], [581, 94], [535, 34]], [25, [535, 34], [436, -9], [-38, -137]],
    [17, [649, 196], [560, 149], [520, 104]], [29, [520, 98], [415, 66], [330, 40], [257, 26]], [17, [257, 26], [41, -78], [-13, -103], [-58, -127]], [14, [522, 66], [425, 28], [262, -14], [120, -62]],
    [17, [535, 34], [514, -3], [504, -42], [498, -69], [483, -121], [432, -176], [297, -254], [230, -266], [117, -239]],
    [22, [-38, -137], [-91, -114], [-122, -102], [-220, -81], [-380, -1], [-455, 25], [-604, 50]], [19, [-220, -81], [-279, -78], [-323, -64], [-506, -6], [-605, 25]],
    [15, [-210, -123], [-253, -120], [-324, -104], [-429, -81], [-528, -87], [-616, -84]],
  ],
  bare: [[29, [520, 98], [415, 66], [330, 40], [257, 26]], [17, [649, 196], [560, 149], [520, 118]], [15, [250, 24], [50, -74]], [14, [674, 262], [670, 242], [649, 196]], [20, [430, -12], [60, -112]], [15, [500, -60], [483, -121], [432, -176], [330, -236]]],
}];

const steel = 0x6b747d, dark = 0x3a4149, concrete = 0x8d9092, glass = 0xe9f1f8;
const RAD = Math.PI / 180, FAN = [-52, -17, 17, 52], DOWN = 36 * RAD;
/** How far the light lies above the ground: over paths and roads, below everybody's knees. */
const LIFT = .09;
const block = (colour: number, ...p: Parameters<typeof box>) => dye(box(...p), colour);
/** A box without its underside, which a pane of glass covers. */
const lid = (...p: Parameters<typeof box>) => { const g = box(...p), i = Array.from(g.index!.array); i.splice(18, 6); g.setIndex(i); return dye(g, dark); };

/** One mast whose lamps look to the front, as two meshes: what is of steel and what shines. */
function mast(high: number, close = false): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const n = close ? 8 : 5, p: Parts = [
    dye(new THREE.CylinderGeometry(close ? .1 : .085, close ? .19 : .15, high + 1.2, n, 1, true).translate(0, high / 2 - .6, 0), steel),
    dye(new THREE.CylinderGeometry(.42, .46, 1.7, n, 1, true).translate(0, -.4, 0), concrete), dye(new THREE.CircleGeometry(.42, n).rotateX(-Math.PI / 2).translate(0, .45, 0), concrete),
    block(dark, 3.1, .13, .13, 0, high - .12, 0),
  ], lens: Parts = [];
  if (close) p.push(
    ...[-1, 1].map((s) => dye(bar([0, high - 1.15, 0], [s * 1.05, high - .18, 0], .035, .035, 4), dark)),
    block(dark, .34, .52, .2, 0, 1.75, .24),
  );
  FAN.forEach((turn, i) => {
    // A flat box, tilted towards the snow and turned a little away from its neighbour.
    const set = (g: THREE.BufferGeometry) => g.rotateX((Math.PI / 2 - DOWN) * .62).rotateY(-turn * RAD).translate((i - 1.5) * .94, high + .14, -.1);
    p.push(set(lid(.6, .17, .44)));
    lens.push(set(dye(new THREE.PlaneGeometry(.5, .34).rotateX(Math.PI / 2).translate(0, -.092, 0), glass)));
  });
  return [join(p), join(lens)];
}

/** Many copies in one geometry, much quicker than joining them one by one. */
function stamp(g: THREE.BufferGeometry, at: Mast[]) {
  const names = ['position', 'normal', 'color'] as const, n = g.attributes.position.count, out = new THREE.BufferGeometry();
  for (const name of names) {
    const a = g.attributes[name].array, b = new Float32Array(n * 3 * at.length);
    at.forEach(([x, z, aim], k) => {
      const c = Math.cos(-aim * RAD), s = Math.sin(-aim * RAD), place = name === 'position';
      for (let i = 0, o = k * n * 3; i < n; i++, o += 3) {
        const u = a[i * 3], w = a[i * 3 + 2];
        if (name === 'color') { b[o] = u; b[o + 2] = w; } else { b[o] = u * c + w * s + (place ? x : 0); b[o + 2] = w * c - u * s + (place ? z : 0); }
        b[o + 1] = a[i * 3 + 1];
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(b, 3));
  }
  return out;
}

const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The nearest point of a run: how far along it, how far to its right, and how far from it. */
const near: [along: number, right: number, away: number] = [0, 0, 0];
function beside([, ...p]: Run, x: number, z: number) {
  near[2] = 1e9;
  for (let i = 1, done = 0; i < p.length; i++) {
    const [a, b] = p[i - 1], u = p[i][0] - a, v = p[i][1] - b, l = Math.hypot(u, v), along = ((x - a) * u + (z - b) * v) / l, right = ((z - b) * u - (x - a) * v) / l, t = Math.min(l, Math.max(0, along)), d = Math.hypot(right, along - t);
    if (d < near[2]) {
      // Continue the last grooming pass straight through the apron. Distance
      // to the endpoint would turn the ribs in a fan under the last light.
      const beyond = (i === 1 && along < 0) || (i === p.length - 1 && along > l);
      near[0] = done + (beyond ? along : t); near[1] = beyond ? right : Math.sign(right) * d; near[2] = d;
    }
    done += l;
  }
  return near;
}

/** The light on the snow: a picture of it from above, and the squares of the game's own ground (128 steps to a map tile) that get any. On the lines of that ground both have the same slopes, so nothing
 * flickers, and no rim of light stands above the edge of a slope. The picture is four times as fine, so its edges are soft whichever way they run. work() fills everything in small steps. */
const FINE = 4;
function snowlight(h: Hill) {
  const s = Math.sin(h.lat * RAD), all = 2 ** 21, cell = (40075016.68557849 * Math.cos(h.lat * RAD)) / all, u = ((h.lon + 180) / 360) * all, v = (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * all;
  const far = h.spread * 3.2, xs = h.masts.map((m) => m[0]), zs = h.masts.map((m) => m[1]), i0 = Math.floor(u + (Math.min(...xs) - far) / cell), j0 = Math.floor(v + (Math.min(...zs) - far) / cell);
  const nx = Math.ceil(u + (Math.max(...xs) + far) / cell) - i0, nz = Math.ceil(v + (Math.max(...zs) + far) / cell) - j0, w = nx * FINE, d = nz * FINE, step = cell / FINE, x0 = (i0 - u) * cell + step / 2, z0 = (j0 - v) * cell + step / 2;
  /** Which points of the picture lie between two places. */
  const span = (from: number, to: number, at: number, most: number) => [Math.max(0, Math.ceil((from - at) / step)), Math.min(most - 1, Math.floor((to - at) / step))];
  // Two rows more hold an even light, for the tracks of the jumps.
  const data = new Uint8Array(w * (d + 2) * 2).fill(150), picture = new THREE.DataTexture(data, w, d + 2, THREE.RGFormat), pos: number[] = [], uv: number[] = [], comb: number[] = [], squares: number[] = [];
  picture.minFilter = picture.magFilter = THREE.LinearFilter;
  function* work() {
    const sum = new Float32Array(w * d), open = new Float32Array(w * d), sin = Math.sin(DOWN), cos = Math.cos(DOWN), wide = Math.cos(52 * RAD), rest = Math.sin(52 * RAD);
    for (const [x, z, aim] of h.masts) {
      const ax = Math.sin(aim * RAD), az = -Math.cos(aim * RAD), [a, b] = span(x - far, x + far, x0, w), [c, e] = span(z - far, z + far, z0, d);
      for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) {
        // As lamps do it: less with the square of the distance, less at a flat angle, and most within the fan of the four beams. A share goes
        // to all sides, because bright snow lights the snow around it; it joins the pools to one ribbon.
        const p = (x0 + i * step - x) / h.spread, q = (z0 + j * step - z) / h.spread, g = p * p + q * q, r2 = g + 1;
        if (r2 > 11.2) continue;
        const r = Math.sqrt(g), k = p * ax + q * az, within = k > r * wide ? r : k * wide + Math.sqrt(Math.max(0, g - k * k)) * rest, one = 1 / Math.sqrt(r2), beam = Math.max(0, (within * cos + sin) * one);
        sum[j * w + i] += (1.9 * beam * beam * beam * beam * one + .55) * one * one * (1 - ease(6, 11.2, r2));
      }
      yield;
    }
    // All of it on the runs, and less and less under the trees beside them. Where two runs fade side by side the light of both adds up.
    const own = new Float32Array(w * d);
    for (const [half, ...p] of h.runs) {
      let from = d, to = -1;
      for (let k = 1; k < p.length; k++) {
        const [[ax, az], [bx, bz]] = [p[k - 1], p[k]], m = bx - ax, n = bz - az, l2 = m * m + n * n, out = half + h.soft + 3, [a, b] = span(Math.min(ax, bx) - out, Math.max(ax, bx) + out, x0, w), [c, e] = span(Math.min(az, bz) - out, Math.max(az, bz) + out, z0, d);
        for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) {
          const x = x0 + i * step - ax, z = z0 + j * step - az, t = Math.min(1, Math.max(0, (x * m + z * n) / l2)), f = x - m * t, g = z - n * t, r2 = f * f + g * g;
          if (r2 < out * out) { const o = j * w + i, y = 1 - ease(half - 8, half + h.soft - 8, Math.sqrt(r2) + 3 * Math.sin((x + ax) * .083 + (z + az) * .057)); if (y > own[o]) own[o] = y; }
        }
        from = Math.min(from, c); to = Math.max(to, e);
        yield;
      }
      for (let o = from * w; o < (to + 1) * w; o++) if (own[o]) { open[o] += own[o] * (1 - open[o]); own[o] = 0; }
    }
    // Under an in-run lies its shadow. Without it the track would get the light of the ground as well as its own.
    for (const [x, z, k] of h.jumps ?? []) {
      const s = Math.sin(39 * RAD), c = Math.cos(39 * RAD), long = .89 * k, [a, b] = span(x - s * long - 8, x + 8, x0, w), [e, g] = span(z - 8, z + c * long + 8, z0, d);
      for (let j = e; j <= g; j++) for (let i = a; i <= b; i++) { const p = x0 + i * step - x, q = z0 + j * step - z, back = Math.min(long, Math.max(0, q * c - p * s)); open[j * w + i] *= ease(2.5, 7, Math.hypot(p + s * back, q - c * back)); }
    }
    for (let j = 0; j < d; j++) {
      for (let o = j * w; o < (j + 1) * w; o++) data[o * 2 + 1] = open[o] && sum[o] ? Math.max(0, (1 - Math.exp(-1.9 * sum[o])) * open[o] - .012) * 255 : 0;
      if (!(j % 16)) yield;
    }
    picture.needsUpdate = true;
    const at = new Map<number, number>();
    /** A corner of a square. Where two runs meet there are two on one spot, because each is groomed its own way. */
    const point = (i: number, j: number, run: number) => {
      const key = (j * (nx + 1) + i) * 16 + run, had = at.get(key), n = pos.length / 3; if (had !== undefined) return had;
      const x = (i0 + i - u) * cell, z = (j0 + j - v) * cell, [along, right] = beside(h.runs[run], x, z);
      pos.push(x, 0, z); uv.push(i / nx, (j * FINE) / (d + 2)); comb.push(right / WIDE, along / LONG); at.set(key, n);
      return n;
    };
    for (let j = 0; j < nz; j++) {
      yield;
      for (let i = 0; i < nx; i++) {
        let most = 0;
        for (let b = Math.max(0, j * FINE - 1), e = Math.min(d - 1, (j + 1) * FINE); b <= e; b++) for (let a = Math.max(0, i * FINE - 1), c = Math.min(w - 1, (i + 1) * FINE); a <= c; a++) most = Math.max(most, data[(b * w + a) * 2 + 1]);
        if (most < 3) continue;
        let run = 0, best = 1e9; h.runs.forEach((r, k) => { const off = beside(r, (i0 + i + .5 - u) * cell, (j0 + j + .5 - v) * cell)[2] - r[0]; if (off < best) { best = off; run = k; } });
        squares.push(point(i, j, run), point(i, j + 1, run), point(i + 1, j, run), point(i + 1, j + 1, run));
      }
    }
  }
  /** How much of the light falls on a place, from 0 to 1. */
  const lit = (x: number, z: number) => { const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step); return i < 0 || j < 0 || i >= w || j >= d ? 0 : data[(j * w + i) * 2 + 1] / 255; };
  return { pos, uv, comb, squares, picture, even: (d + 1) / (d + 2), work, lit };
}

/** What the lamps show on the snow, because they stand low: the ribs that the groomer leaves, the seams between its passes, and the tracks of a few skiers. So many metres are in the picture, and it repeats. */
const WIDE = 12, LONG = 24;
let groomed: { snow: THREE.DataTexture; job: Generator<void> } | undefined;
/** One picture for both hills, and one job: whoever comes next goes on where the other stopped. */
function grooming() {
  if (groomed) return groomed;
  const w = 1024, h = 512, out = new Uint32Array(w * h), snow = new THREE.DataTexture(new Uint8Array(out.buffer), w, h);
  snow.wrapS = snow.wrapT = THREE.RepeatWrapping; snow.minFilter = THREE.LinearMipmapLinearFilter; snow.magFilter = THREE.LinearFilter; snow.generateMipmaps = true; snow.anisotropy = 8; snow.channel = 1;
  function* groom() {
    const light = new Uint8Array(w * h), row = Uint8Array.from({ length: w }, (_, x) => {
      const off = ((x + w / 4) % (w / 2)) - w / 4;
      return Math.min(255, 255 * (.85 + .1 * Math.cos((x / w) * Math.PI * 2 * 144) + .03 * Math.sin((x / w) * Math.PI * 4 + 1) + .15 * Math.exp(-(((off - 5) / 5) ** 2)) - .24 * Math.exp(-(((off + 6) / 6) ** 2))));
    });
    for (let y = 0; y < h; y++) light.set(row, y * w);
    for (let k = 0; k < 9; k++) {
      const from = hash(k, 1) * w, sway = 40 + 130 * hash(k, 2), turns = 1 + (k % 2), start = hash(k, 3) * 6.28, apart = 11 + 5 * hash(k, 4);
      for (let y = 0; y < h; y++) {
        // In the middle of a turn the skis slide and brush the ribs away.
        const bend = Math.sin((y / h) * Math.PI * 2 * turns + start), mid = from + sway * bend, slide = 3 + 9 * bend * bend * (sway / 170), most = Math.ceil(slide) + 2, side = bend > 0 ? 1 : -1;
        for (const ski of [-apart, apart]) for (let q = -most; q <= most; q++) {
          const o = y * w + ((Math.round(mid + ski + q) + w * 4) % w), on = Math.min(1, Math.max(0, (slide + 2 - Math.abs(q)) / 3)), edge = Math.max(-1, Math.min(1, (q * side) / slide));
          light[o] += (212 + 33 * edge * edge * edge - light[o]) * on * .8;
        }
        if (y % 128 === 127) yield;
      }
    }
    // Where a rib turns away from the lamps the blue of the night stays in it.
    const tint = Uint32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return ((255 << 24) | (i << 16) | (Math.round(i * (.92 + .08 * v)) << 8) | Math.round(i * (.8 + .2 * v))) >>> 0; });
    for (let y = 0; y < h; y++) { for (let o = y * w; o < (y + 1) * w; o++) out[o] = tint[light[o]]; if (y % 64 === 63) yield; }
    snow.needsUpdate = true;
  }
  return (groomed = { snow, job: groom() });
}

/** The picture of a halo: a small core, and a veil that is gone at the rim. */
function halo() {
  const n = 64, a = new Uint16Array(n * n * 4).fill(THREE.DataUtils.toHalfFloat(1));
  for (let i = 0; i < n * n; i++) { const r = Math.min(1, Math.hypot((i % n) + .5 - n / 2, Math.floor(i / n) + .5 - n / 2) / (n / 2)); a[i * 4 + 3] = THREE.DataUtils.toHalfFloat((.62 * Math.exp(-r * r * 40) + .14 * Math.exp(-r * r * 9) + .035 * (1 - r)) * (1 - ease(.55, 1, r))); }
  const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** One halo: where it hangs above its foot, the way its lamp looks, how wide it is, how much wider it gets with each metre of distance, and how bright. */
interface Glow { x: number; y: number; z: number; aim: number; foot: number; size: number; grow: number; power: number }

/** Whatever has a foot on the ground moves up and down with it: which points, and which foot. */
interface Piece { a: THREE.BufferAttribute; rest: Float32Array; from: number; to: number; foot: number }
type Land = (x: number, z: number) => number | null;
/** A place on the ground, or a height above the lower end of an in-run. */
type Foot = { x: number; z: number } | { track: number; up: number };

function hill(h: Hill): Landmark {
  const range = Math.max(...h.masts.map(([x, z]) => Math.hypot(x, z))) + 60;
  const marked = new WeakSet();
  return {
    name: h.name, lat: h.lat, lon: h.lon,
    // Nothing grows on the open runs. The discs overlap by a third.
    spots: h.bare?.flatMap(([r, ...p]) => p.slice(1).flatMap((b, k) => { const a = p[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (r * 1.1)); return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, r]); })),
    build() {
      const pieces: Piece[] = [], feet: Foot[] = h.masts.map(([x, z]) => ({ x, z })), tracks: ((land: Land) => number | null)[] = [];
      const [pole, lens] = mast(h.high, h.close), shining: Parts = [stamp(lens, h.masts)];
      const { pos, uv, comb, squares, picture, even, work, lit } = snowlight(h), groom = grooming(), extra: number[] = [], strips: [number, number][] = [];
      const glows: Glow[] = h.masts.map(([x, z, aim], foot) => ({ x: x + Math.sin(aim * RAD) * .35, y: h.high, z: z - Math.cos(aim * RAD) * .35, aim, foot, size: 2.4, grow: .0078, power: 1 }));
      // The in-runs: a lamp every five metres on both rails, and the light that they throw on the track.
      const rail: number[] = [];
      for (const [x, z, k] of h.jumps ?? []) {
        const s = Math.sin(39 * RAD), c = Math.cos(39 * RAD), long = .89 * k, n = Math.round(long / 5), low = Math.max(1.3, k * .036), full = long * .6;
        const line = (d: number) => low + d * (.18 + .54 * Math.min(1, d / full)) - .27 * Math.min(d, full) * Math.min(1, d / full);
        const spot = (side: number, back: number): P2 => [x + c * side - s * back, z + s * side + c * back], bulbs: Parts = [];
        // The same line as jump() in landmarks.ts, which lifts the track clear of the ground.
        const track = tracks.push((land) => {
          const base = land(x, z); if (base === null) return null;
          let lift = 0;
          for (let q = 1; q <= 18; q++) { const d = (q * long) / 18, y = land(...spot(0, d)); if (y === null) return null; lift = Math.max(lift, y - base - line(d) + .65); }
          return base + lift;
        }) - 1;
        for (let i = 0; i <= n; i++) {
          const back = (i / n) * long, foot = feet.push({ track, up: line(back) }) - 1, from = pos.length / 3;
          for (const side of [-1.58, 1.58]) { const [a, b] = spot(side, back); pos.push(a, .1, b); uv.push(.5, even); comb.push((side + 3) / WIDE, back / LONG); }
          if (i) extra.push(from - 2, from - 1, from, from, from - 1, from + 1);
          strips.push([from, foot]);
          for (const side of [-1.65, 1.65]) { const [a, b] = spot(side, back); bulbs.push(dye(new THREE.CylinderGeometry(.07, .12, .22, 4, 1, true).translate(a, .67, b), glass)); rail.push(foot); glows.push({ x: a + s * .1, y: .7, z: b - c * .1, aim: 39, foot, size: 1, grow: .0042, power: .45 }); }
        }
        shining.push(join(bulbs));
      }

      const poles = made([stamp(pole, h.masts)], 'paint'), lamps = lights(shining, 0xf0f6ff), g = new THREE.BufferGeometry(), first = pos.length / 3;
      /** The mesh of the light. Called again when all squares are known. */
      const fill = () => { g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(comb, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(squares.length * 1.5 + extra.length), 1)); };
      fill();
      // The light does not lie on the snow like paint: it makes what is there so many times brighter, so that the grain, the shade and the darker roads stay.
      const pool = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        map: groom.snow, alphaMap: picture, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2.9, polygonOffsetUnits: -44,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }));
      pool.material.addEventListener('dispose', () => picture.dispose());
      const f = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(glows.length * 12), 3).setUsage(THREE.DynamicDrawUsage), tone = new THREE.BufferAttribute(new Float32Array(glows.length * 16).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
      f.setAttribute('position', at); f.setAttribute('color', tone); f.setAttribute('uv', new THREE.Float32BufferAttribute(glows.flatMap(() => [0, 0, 1, 0, 0, 1, 1, 1]), 2)); f.setIndex(glows.flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)));
      const halos = new THREE.Mesh(f, new THREE.MeshBasicMaterial({ map: halo(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
      // The streets have their own push towards the eye, see STEP in world.ts, and this one goes just beyond it. The game draws the land as the last of all solid things, with 8. The light comes right
      // after it, and only then the masts, so that no foot of a mast gets the light twice.
      pool.renderOrder = 8.5; poles.renderOrder = lamps.renderOrder = 9; halos.renderOrder = 2; pool.visible = halos.visible = false; pool.userData.light = 1; halos.userData.light = 2;
      for (const m of [pool, halos, lamps]) (m.material as THREE.Material).userData.frosted = true;
      lamps.castShadow = lamps.receiveShadow = false;

      const take = (o: THREE.Mesh) => { const a = o.geometry.attributes.position as THREE.BufferAttribute; return { a, rest: Float32Array.from(a.array) }; };
      const p = take(poles), l = take(lamps), np = pole.attributes.position.count, nl = lens.attributes.position.count, bulb = 24;
      h.masts.forEach((_, i) => pieces.push({ ...p, from: i * np, to: (i + 1) * np, foot: i }, { ...l, from: i * nl, to: (i + 1) * nl, foot: i }));
      rail.forEach((foot, i) => { const from = h.masts.length * nl + i * bulb; pieces.push({ ...l, from, to: from + bulb, foot }); });

      const o = group(poles, lamps, pool, halos), was = new Float32Array(feet.length).fill(NaN), eye = new THREE.Vector3(0, 2, 0), seen = new THREE.Vector3(Infinity, 0, 0);
      o.userData.lit = lit; o.userData.masts = h.masts;
      let filmed = false, known = new Float32Array(0), late: Land = () => 0;
      const jobs = [work(), groom.job];
      /** Goes on with the light for so many milliseconds, so that no picture has to wait for all of it. */
      o.userData.work = (ms: number) => {
        for (const until = performance.now() + ms; jobs.length && performance.now() < until;) if (jobs[0].next().done) {
          jobs.shift(); if (jobs.length) continue;
          fill(); known = new Float32Array(pos.length / 3 - first).fill(NaN);
          const q = take(pool); for (const [from, foot] of strips) pieces.push({ ...q, from, to: from + 2, foot });
          o.userData.whole = false; pool.visible = o.userData.on > .02; o.userData.fit(late);
        }
      };
      halos.onBeforeRender = (_r, _s, camera) => { if (camera instanceof THREE.PerspectiveCamera) { eye.setFromMatrixPosition(camera.matrixWorld).sub(o.position); filmed = true; } };
      /** Turns the halos to the eye. With the distance they grow, more slowly when seen from across the valley, so that a lamp never gets smaller than a point or two of the picture, and brighter than the snow. They stand a little in front of
       * the lamp, so that no twig behind it cuts through them. From behind one sees only what the hoods let through. */
      o.userData.face = (x: number, z: number) => {
        if (!filmed) eye.set(x, 2, z);
        if (eye.distanceToSquared(seen) < .0025) return;
        seen.copy(eye);
        glows.forEach(({ x, y, z, aim, foot, size, grow, power }, i) => {
          const u = eye.x - x, v = eye.y - y - was[foot], w = eye.z - z, d = Math.hypot(u, v, w) || 1, flat = Math.hypot(u, w) || 1, a = u / d, b = v / d, c = w / d, e = flat / d, rx = w / flat, rz = -u / flat, big = was[foot] === was[foot] ? Math.max(size, (d < 700 ? d : 420 + d * .4) * grow) : 0, on = Math.min(d * .3, size * .8 + (big - size) * 1.2);
          const front = (u * Math.sin(aim * RAD) - w * Math.cos(aim * RAD)) / flat, bright = power * (.5 + .5 * ease(-.4, .45, front)) * (1 + 6 * ease(50, 420, d));
          for (let k = 0; k < 4; k++) {
            const s = k & 1 ? big : -big, t = k & 2 ? big : -big;
            at.setXYZ(i * 4 + k, big && x + a * on + rx * s - ((b * a) / e) * t, big && y + was[foot] + b * on + e * t, big && z + c * on + rz * s - ((b * c) / e) * t); tone.setW(i * 4 + k, bright);
          }
        });
        at.needsUpdate = tone.needsUpdate = true;
      };
      /** Puts everything on the ground as far as that is known. What stands on an unknown tile shrinks to nothing until a later call. */
      o.userData.fit = (land: Land) => {
        late = land;
        let moved = false, open = false;
        const low = tracks.map((t) => t(land));
        feet.forEach((f, i) => { const b = 'x' in f ? land(f.x, f.z) : low[f.track], y = b !== null && 'up' in f ? b + f.up : b; if (y === null) { if (was[i] !== was[i]) open = true; } else if (!(Math.abs(y - was[i]) < .02)) { was[i] = y; moved = true; } });
        if (!moved && !open && o.userData.whole) return;
        for (const { a, rest, from, to, foot } of pieces) {
          const y = was[foot], on = y === y;
          for (let i = from * 3; i < to * 3; i += 3) { a.array[i] = on ? rest[i] : 0; a.array[i + 1] = on ? rest[i + 1] + y : 0; a.array[i + 2] = on ? rest[i + 2] : 0; }
        }
        let whole = !jobs.length, n = 0;
        const a = g.attributes.position, index = g.index!;
        for (let i = 0, k = first; i < known.length; i++, k++) { const y = land(pos[k * 3], pos[k * 3 + 2]); if (y !== null) known[i] = y; if (known[i] !== known[i]) whole = false; else a.array[k * 3 + 1] = known[i] + LIFT; }
        for (let i = 0; i < squares.length && known.length; i += 4) {
          const [a, b, c, d] = [squares[i], squares[i + 1], squares[i + 2], squares[i + 3]], sum = known[a - first] + known[b - first] + known[c - first] + known[d - first];
          if (sum === sum) { index.array[n++] = a; index.array[n++] = b; index.array[n++] = c; index.array[n++] = c; index.array[n++] = b; index.array[n++] = d; }
        }
        for (const i of extra) index.array[n++] = i;
        g.setDrawRange(0, n);
        o.userData.whole = whole; seen.x = Infinity;
        index.needsUpdate = p.a.needsUpdate = l.a.needsUpdate = a.needsUpdate = true;
        for (const m of [poles, lamps, pool, halos]) m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), range + 260);
      };
      o.userData.fit(late);
      o.userData.work(5);
      was.fill(NaN); known.fill(NaN); o.userData.whole = false;
      return o;
    },
    fit(o, land) { const { x, y, z } = o.position; o.userData.fit((a: number, b: number) => { const v = land(x + a, z + b); return v === null ? null : v - y; }); },
    move(o, _time, night) { o.userData.work(3); glowing(o, night); if (o.userData.on > .02) o.userData.face(0, 60); },
    visit(o, _time, night, x, z, world) {
      // Round feet like tree trunks. A phone may build this hill more than once.
      if (!marked.has(world)) {
        for (const [u, v] of h.masts) {
          const x = o.position.x + u, z = o.position.z + v;
          world.bystanders.push({ x, z, bodies: [x, z, .46] });
        }
        marked.add(world);
      }
      o.userData.summer = !world.region.snow; glowing(o, night);
      if (o.userData.on > .02) { o.userData.face(x, z); outshine(o); }
      return false;
    },
  };
}

/** How many times brighter the snow gets under the lamps. */
const BRIGHT = 26;
/** The layer of light would make the spot of a bicycle's or a car's lamp as many times brighter as the snow. So the spot gets as many times weaker first: then it adds to the light as it should, and one hardly sees it.
 * life.ts writes the list anew for each picture, before the landmarks have their turn. */
function outshine(o: THREE.Object3D) {
  for (let i = 0; i < beams.length; i += 4) { const x = beams[i] - o.position.x, z = beams[i + 1] - o.position.z, s = Math.sin(beams[i + 2]), c = -Math.cos(beams[i + 2]); beams[i + 3] /= 1 + BRIGHT * o.userData.on * Math.max(o.userData.lit(x + s * 5, z + c * 5), o.userData.lit(x + s * 11, z + c * 11)); }
}

/** The lifts stop for the summer, and so does the light. */
function glowing(o: THREE.Object3D, night: number) {
  const on = o.userData.summer ? 0 : night;
  if (o.userData.on === on) return;
  o.userData.on = on;
  shine(o, on, 7); flood(o, on, 0xeaf2ff, 1.5, 1e6);
  for (const m of o.children) if (m.userData.light) {
    const c = ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color; m.visible = on > .02;
    // The snow is blue at night. This much more red and less blue makes it the white of the lamps.
    if (m.userData.light === 1) c.setRGB(1.3, 1.05, .74).multiplyScalar(on * BRIGHT); else c.setRGB(.9, .96, 1).multiplyScalar(on);
  }
}

export default HILLS.map(hill) satisfies Landmark[];
