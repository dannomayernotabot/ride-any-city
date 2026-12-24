import * as THREE from 'three';
import { Bowl, lamps } from './stadium';
import type { Landmark } from './index';
import { Facade, flood, group, lights, made, ngon, prism, rect, shine, type P2, type P3, type Parts } from './kit';
import { hash } from '../shared/geo';

const pi = Math.PI, { sin, cos } = Math, iron = 0x293530, brass = 0xb79457, cream = 0xd4be98;
const row = (n: number, span: number) => Array.from({ length: n }, (_, i) => ((i + .5) / n - .5) * span);

// Cut the stonework and ironwork in place. A local frame lets the same tools
// work on a straight shopfront, a corner bay or a curved stadium wall.
class Work {
  p: number[] = [];
  c: number[] = [];
  tint = new THREE.Color();
  x = 0; z = 0; u = 1; v = 0;
  at(x = 0, z = 0, a = 0) { this.x = x; this.z = z; this.u = cos(a); this.v = sin(a); return this; }
  plan(x: number, z: number): P2 { return [this.x + x * this.u - z * this.v, this.z + x * this.v + z * this.u]; }
  face(col: number, a: P3, b: P3, c: P3, d?: P3) {
    const { r, g, b: blue } = this.tint.setHex(col);
    for (const [x, y, z] of d ? [a, b, c, a, c, d] : [a, b, c]) {
      this.p.push(this.x + this.u * x - this.v * z, y, this.z + this.v * x + this.u * z);
      this.c.push(r, g, blue);
    }
  }
  solid(col: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const l = x - w / 2, r = l + w, a = y - h / 2, b = a + h, f = z - d / 2, t = f + d;
    this.face(col, [l, a, f], [l, b, f], [r, b, f], [r, a, f]);
    this.face(col, [l, a, t], [r, a, t], [r, b, t], [l, b, t]);
    this.face(col, [l, a, f], [r, a, f], [r, a, t], [l, a, t]);
    this.face(col, [l, b, f], [l, b, t], [r, b, t], [r, b, f]);
    this.face(col, [l, a, f], [l, a, t], [l, b, t], [l, b, f]);
    this.face(col, [r, a, f], [r, b, f], [r, b, t], [r, a, t]);
  }
  // Tapered beams with a polygonal section.
  beam(col: number, a: P3, b: P3, r: number, s = r, n = 5, capped = true) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(...(Math.abs(dir.y) > .95 ? [1, 0, 0] : [0, 1, 0])).cross(dir).normalize();
    const v = dir.clone().cross(u);
    const point = (p: P3, rad: number, k: number): P3 => {
      const m = cos(k * 2 * pi / n) * rad, l = sin(k * 2 * pi / n) * rad;
      return [p[0] + u.x * m + v.x * l, p[1] + u.y * m + v.y * l, p[2] + u.z * m + v.z * l];
    };
    let l = point(a, r, 0), h = point(b, s, 0);
    for (let i = 1; i <= n; i++) {
      const q = point(a, r, i), t = point(b, s, i);
      this.face(col, l, q, t, h);
      if (capped) { this.face(col, a, q, l); this.face(col, b, h, t); }
      l = q; h = t;
    }
  }
  post(col: number, x: number, z: number, y0: number, y1: number, r: number, s = r, n = 10) {
    this.beam(col, [x, y0, z], [x, y1, z], r, s, n);
  }
  parts(): Parts {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    return [g];
  }
}

function inscription(text: string, w: number, h: number, x: number, y: number, z: number, ink = '#e7d6ab', angle = 0) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 126px Georgia, serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = ink;
  ctx.translate(512, 86);
  ctx.scale(Math.min(2.35, 990 / ctx.measureText(text).width), 1);
  ctx.fillText(text, 0, 0);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(pi - angle).translate(x, y, z),
    new THREE.MeshStandardMaterial({ map, alphaTest: .35, emissive: ink, emissiveIntensity: .16 }));
  m.material.addEventListener('dispose', () => map.dispose());
  return m;
}

// Concentric archivolts, cut into wedges. Spring height is independent of rise.
function arch(p: Work, col: number, x: number, y: number, z: number, r: number, rise: number, width: number, depth: number, n = 16) {
  const pt = (a: number, t: number, d: number): P3 => [x + cos(a) * (r + t), y + sin(a) * (rise + t), z + d];
  for (let i = 0; i < n; i++) {
    const a = pi * i / n, b = pi * (i + 1) / n, c = i % 4 ? col : col - 0x070606;
    const l = pt(a, 0, 0), h = pt(a, width, 0), q = pt(b, 0, 0), t = pt(b, width, 0);
    p.face(c, l, q, t, h); p.face(c, l, pt(a, 0, depth), pt(b, 0, depth), q);
    p.face(c, h, t, pt(b, width, depth), pt(a, width, depth));
  }
}

const warm = (o: THREE.Object3D, _: number, night: number) => { shine(o, night, 1.85); flood(o, night, 0xffcf95, .26, 14); };
type Block = {
  name: string; lat: number; lon: number; look: number; w: number; d: number; h: number; floors: number;
  brick: number; stone: number; bays: number[]; entry: number; label?: string;
};

// The street elevations are numbered clockwise on the map, starting with the address.
const blocks: Block[] = [
  { name: 'Pioneer Building', lat: 47.60219, lon: -122.33349, look: 238.2, w: 37.2, d: 33.5, h: 28, floors: 6, brick: 0x984738, stone: 0xb99175, bays: [7, 0, 0, 6], entry: 3, label: 'PIONEER BUILDING' },
  { name: 'Mutual Life Building', lat: 47.601976, lon: -122.334523, look: 90, w: 30.8, d: 25.6, h: 27, floors: 6, brick: 0xb79870, stone: 0x9c624e, bays: [5, 4, 0, 4], entry: 2, label: 'MUTUAL LIFE' },
  { name: 'Maynard Building', lat: 47.601061, lon: -122.334577, look: 90, w: 18.7, d: 33.6, h: 29.6, floors: 5, brick: 0xa0543e, stone: 0xbd9479, bays: [6, 10, 0, 0], entry: 4, label: 'MAYNARD' },
  { name: 'Grand Central Block', lat: 47.600336, lon: -122.333788, look: 270, w: 44.7, d: 33.5, h: 19.5, floors: 4, brick: 0x955342, stone: 0xba9f81, bays: [8, 0, 8, 5], entry: 2, label: 'GRAND CENTRAL' },
  { name: 'Interurban Building', lat: 47.60147, lon: -122.332479, look: 0, w: 33.5, d: 35.4, h: 31.5, floors: 6, brick: 0x934938, stone: 0xa96d53, bays: [6, 0, 0, 6], entry: -1 },
  { name: 'Merchants Cafe', lat: 47.601548, lon: -122.333429, look: 0, w: 9.5, d: 18.3, h: 14.7, floors: 3, brick: 0xa15743, stone: 0xba9d7d, bays: [2, 0, 0, 4], entry: 0, label: "MERCHANTS CAFE" },
  { name: 'Globe Building', lat: 47.599788, lon: -122.333786, look: 270, w: 35.5, d: 33.1, h: 21.3, floors: 4, brick: 0x944639, stone: 0xab8970, bays: [8, 8, 0, 0], entry: 7, label: 'GLOBE' },
  { name: 'Occidental Square – Buttnick and City Loan', lat: 47.600664, lon: -122.333787, look: 90, w: 28.1, d: 33.6, h: 21.8, floors: 3, brick: 0x884536, stone: 0xbca585, bays: [5, 0, 5, 6], entry: 1 },
  { name: 'Occidental Square – Union Trust and Annex', lat: 47.599793, lon: -122.333287, look: 0, w: 32.6, d: 36.7, h: 20.7, floors: 4, brick: 0x944333, stone: 0xad8466, bays: [6, 7, 0, 0], entry: 4, label: 'UNION TRUST' },
  { name: 'Occidental Square – State Building', lat: 47.599792, lon: -122.332482, look: 270, w: 35.4, d: 33.6, h: 27.7, floors: 5, brick: 0x854333, stone: 0xb99970, bays: [6, 6, 0, 0], entry: 4 },
];

function portal(p: Work, frame: Work, light: Work, x: number, w: number, high: number, col: number) {
  const r = w * .34, rise = Math.min(r, high * .39), y = high - rise - .76;
  arch(p, col, x, y, -.85, r, rise, .54, 1, 23);
  arch(p, cream, x, y, -.91, r + .32, rise + .32, .085, .18, 23);
  arch(p, col, x, y, -.93, r - .09, rise - .09, .13, .28, 23);
  for (const s of [-1, 1]) {
    const u = x + s * (r + .26);
    p.solid(col, u, (y - 2) / 2, -.27, .76, y + 2, .88);
    for (const t of [-.17, .17]) {
      p.post(0xad7666, u + t, -.78, .44, y - .28, .155, .137);
      for (const [a, b, c] of [[.22, .48, .22], [.48, .59, .184], [y - .4, y - .23, .18], [y - .24, y, .22]]) p.post(col, u + t, -.78, a, b, c);
    }
    p.solid(cream, u, y - .04, -.6, .94, .12, 1.03);
    frame.solid(iron, x + s * .91, 1.54, -.18, .16, 3.12, .23);
    frame.solid(brass, x + s * .14, 1.2, -.32, .042, .53, .08);
    for (const h of [.94, 1.46]) frame.solid(brass, x + s * .14, h, -.19, .049, .05, .27);
    frame.solid(iron, x + s * .46, .19, -.16, .91, .38, .23);
    frame.solid(brass, x + s * .46, .21, -.28, .71, .17, .027);
    frame.solid(iron, u, y + .44, -.96, .1, .64, .45);
    light.solid(0xffdfa4, u, y + .4, -1.23, .26, .44, .23);
    for (const dy of [.15, .65]) frame.solid(iron, u, y + dy, -1.23, .35, .07, .33);
  }
  frame.solid(iron, x, 1.49, -.16, .1, 3.12, .22);
  frame.solid(iron, x, 2.96, -.16, w - .68, .14, .23);
  frame.solid(iron, x, y, -.13, 2 * r + .3, .087, .18);
  frame.beam(brass, [x, y, -.09], [x, y, -.26], .16, .113, 12);
  arch(p, col, x, y, -.29, r + .5, rise + .5, .21, .33);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const a = i * pi / 16, b = (i + 1) * pi / 16;
    const u = x + s * (r + .55) * cos(a), v = x + s * (r + .55) * cos(b);
    p.face(col, [u, y + (rise + .55) * sin(a), -.25], [v, y + (rise + .55) * sin(b), -.25], [v, high, -.25], [u, high, -.25]);
  }
  for (let i = 1; i <= 7; i++) frame.beam(iron, [x, y, -.11], [x + r * cos(i * pi / 8), y + rise * sin(i * pi / 8), -.11], .037);
  p.solid(col, x, high - .47, -.64, .4, .7, .64);
}

function oldBlock(b: Block, id: number): Landmark {
  const { w, d, h, floors, brick, stone, entry } = b, a = w / 2, f = d / 2;
  const pioneer = id === 0, mutual = id === 1, maynard = id === 2, grand = id === 3, bank = id === 4, cafe = id === 5, globe = id === 6;
  const corner = bank ? 3.25 : 0, ring = rect(w, d);
  if (bank) ring.splice(0, 1, ...ngon(corner, 24, pi, -a + corner, -f + corner).slice(0, 7));
  const passage = -w / 16;
  const body = grand ? [rect(a + passage - 1.9, d, (-a + passage - 1.9) / 2), rect(a - passage - 1.9, d, (a + passage + 1.9) / 2)] : [ring];
  return { name: b.name, lat: b.lat, lon: b.lon, look: b.look, clear: id === 7 || id === 8 ? 13 : cafe ? 5 : 10, body, move: warm, build() {
    const walls = new Facade(), p = new Work(), metal = new Work(), glass = new Work(), lamps = new Work(), clay = new Work(), greens = new Work();
    const base = Math.min(6.25, h / floors * 1.23), top = h - .92, fh = (top - base) / (floors - 1), sign: THREE.Mesh[] = [];
    const trim = mutual ? 0xa86d55 : stone, dark = cafe ? 0x572722 : grand ? 0x27483b : 0x352f28;
    const roof = [prism(ring, top - .08, h - .23, brick), prism(ring, h - .22, h - .18, 0x514e48)];
    // The arcade through Grand Central is open from First all the way to the park.
    if (grand) {
      for (const q of body) roof.push(prism(q.map(([x, z]) => [x * .995, z * .98] as P2), -2, base, 0x693a30));
      p.solid(0x5b4940, passage, base, 0, 4, .32, d);
      for (let j = -2; j <= 2; j++) {
        lamps.solid(cream, passage, base - .2, j * 6, .44, .2, .44);
        p.solid(0x564841, passage, base - .24, j * 6 + 1.2, 4, .21, .33);
        for (const s of [-1, 1]) {
          const x = passage + s * 1.84;
          metal.solid(iron, x, 1.48, j * 6, .18, 3.32, 3.87);
          glass.solid(0x4c534c, x - s * .1, 1.58, j * 6, .075, 2.83, 3.44);
          for (const t of [-1, 0, 1]) metal.solid(iron, x - s * .15, 1.58, j * 6 + t * .89, .11, 2.83, .08);
          p.solid(stone, x - s * .06, 3.22, j * 6, .32, .26, 4.04);
        }
      }
    } else roof.push(prism(ring.map(([x, z]): P2 => [x * .988, z * .988]), -2, base, 0x45352e));
    for (let side = 0; side < 4; side++) {
      const n = b.bays[side], len = side % 2 ? d : w, offset = side % 2 ? a : f, angle = side * pi / 2;
      const width = len - (bank && n ? corner : 0), shift = (len - width) * (side ? -.5 : .5), bay = width / (n || 1);
      for (const part of [p, metal, glass, lamps, clay, greens]) part.at(offset * sin(angle) + shift * cos(angle), -offset * cos(angle) + shift * sin(angle), angle);
      const path = (l: number, r: number, z = 0) => [p.plan(l, z), p.plan(r, z), p.plan(r, z + .6), p.plan(l, z + .6)];
      const elevation = (l: number, r: number, y: number, end: number, count: number, levels: number, style: 'brick'|'hall'|'loft'|'glass', colour = brick) =>
        walls.ring(path(l, r), y, end, { style, colour, bay:(r - l) / count, floor:(end - y) / levels, above: true, seed: .13 + id * .073, skip: [1, 2, 3] });
      const L = width / 2, split = (id === 7 || id === 8) && !(side % 2), cut = id === 7 ? 10 : 15;
      const annexLeft = (side === 0) === (id === 8), seam = annexLeft ? -L + cut : L - cut;
      if (!n) {
        elevation(-L, L, .2, top, Math.round(len / 2.84), floors, 'brick', brick - 0x140908);
        p.solid(0x62554c, 0, -.7, 0, width, 2.6, .31);
      } else {
        const panes = maynard ? 1 : (grand && side !== 2 || mutual) ? 3 : 2;
        // Ivy on the park wall runs along the stone courses, then down the piers.
        if (grand && side === 2) {
          for (let i = 0; i <= n; i++) {
            const height = 4 + hash(i, 5) * 11;
            for (let j = 0; j < height * 2; j++) {
              const x = i * bay - L + .24 * sin(j * .9), y = top - j * .52;
              leaves(greens, x, y, -.41, .53 + hash(i, j) * .52, i * 70 + j, [0x4a5529, 0x63542a, 0x763b29, 0x475729][i % 4]);
            }
          }
          for (let i = 0; i < 65; i++) leaves(greens, -L + i * width / 65, h - .48, -.55, .86, i + 1, 0x52632e);
        }
        for (let j = 0; j < floors - 1; j++) {
          const arched = maynard ? j === 2 : bank ? j === 2 || j === 3 : mutual ? j === 3 : j === floors - 2;
          elevation(split && annexLeft ? seam : -L, split && !annexLeft ? seam : L, base + j * fh, base + (j + 1) * fh, (split ? n - 2 : n) * panes, 1, arched ? 'hall' : (id === 9 || grand && j === 0) ? 'loft' : 'brick');
        }
        for (let i = 0; i <= n; i++) {
          const x = -L + i * bay, double = maynard && !side && i === entry + 1, pier = maynard ? .38 : .57;
          if (!double) {
            p.solid(stone, x, (base - 2) / 2, -.14, pier + .13, base + 2, .62);
            p.solid(0x6e594b, x, -.51, -.17, pier + .24, 2.32, .75);
            for (const [y, thick, reach] of [[.68, .16, .74], [base - .73, .19, .7], [base - .47, .34, .82], [base - .26, .1, .88]])
              p.solid(stone, x, y, -.16, pier + .28, thick, reach);
          }
          clay.solid(brick, x, (base + top) / 2, -.045, pier, top - base, .32);
          for (const y of [base + .29, top - .27]) p.solid(trim, x, y, -.15, pier + .19, .44, .39);
          if (i === n) continue;
          const u = x + bay / 2, special = (!side && i === entry) || (pioneer && side === 3 && i === 2) || (globe && side === 1 && i === 3);
          const through = grand && ((side === 0 && i === 3) || (side === 2 && i === 4));
          const shop = !special && !double;
          if (!through) {
            glass.solid([0x384648, 0x586763, 0x485351, 0x665747][(i + id * 3 + side) % 4], u, base / 2 - .25, -.014, bay - .04, base + .54, .08);
            const count = bay < 3.6 ? 2 : 4;
            if (shop || cafe) {
              for (const y of [2.98, base - .88]) metal.solid(dark, u, y, -.12, bay - .35, .16, .2);
              for (let k = 1; k < count; k++) metal.solid(dark, x + bay * k / count, base * .45, -.105, .094, base * 1.08, .145);
            }
            if (shop) {
              metal.solid(dark, u, -.41, -.1, bay - .41, 1.91, .25);
              metal.solid(brass, u, .58, -.137, bay - .4, .055, .26);
              // Painted kick panels, transom lights, and a paper notice behind the glass.
              for (const dx of row(count, bay - .54)) {
                metal.solid(dark + 0x0d0d0c, u + dx, .27, -.25, (bay - .54) / count - .13, .35, .06);
                metal.solid(dark, u + dx, (base + 2.16) / 2, -.106, .041, base - 3.81, .12);
              }
              metal.solid(brass, u, 2.82, -.147, bay - .55, .044, .135);
              if ((i + side) % 3 === 0) {
                metal.solid(0xb6aa8d, u + .39, 1.65, -.071, .43, .58, .025);
                for (let j = 0; j < 5; j++) metal.solid(0x645c50, u + .39, 1.82 - j * .07, -.09, j ? .24 : .33, j ? .014 : .052, .016);
              }
              if ((i + side + id) % 3 === 1 && !bank && !maynard) {
                const awning = [0x304d43, 0x773c33, 0x4a5240][(id + side) % 3];
                metal.face(awning, [x + .25, 4.14, -.18], [x + bay - .25, 4.14, -.18], [x + bay - .25, 3.36, -1.76], [x + .25, 3.36, -1.76]);
                metal.solid(awning, u, 3.22, -1.74, bay - .5, .31, .09);
                for (const s of [-1, 1]) metal.beam(iron, [u + s * (bay / 2 - .32), 3.38, -1.72], [u + s * (bay / 2 - .32), 3.3, 0], .04);
              }
            }
          }
          metal.solid(dark, u, base - .53, -.105, bay - .26, .85, .29);
          if (shop && !through && !cafe) {
            const y = base - .53;
            for (const s of [-1, 1]) metal.solid(0x886c4d, u, y + s * .28, -.261, bay - .77, .043, .042);
            for (const s of [-1, 1]) metal.solid(0x886c4d, u + s * (bay - .77) / 2, y, -.261, .043, .58, .044);
            if ((i + id) % 2 === 0) {
              metal.solid(0x402e21, u, 1.98, -.15, .95, .46, .144);
              metal.solid(0xc5ac7d, u, 1.98, -.23, .79, .28, .02);
              for (const s of [-1, 1]) metal.beam(brass, [u, 2.77, -.14], [u + s * .39, 2.18, -.14], .018);
            }
          }
          if (special && !cafe) {
            const wide = maynard && !side ? bay * 2 : bay, cx = x + wide / 2;
            portal(p, metal, lamps, cx, wide, base, stone);
            if (b.label && !side) {
              metal.solid(dark, cx, base + .13, pioneer ? -1.28 : -.55, wide, .69, .37);
              sign.push(inscription(b.label, wide * .91, .6, cx, base + .12, -f - (pioneer ? 1.49 : .75)));
            }
          }
          if (bank || mutual || maynard && shop || through || id === 8 && shop) {
            const tall = bank || mutual, y = base + (tall ? fh : 0) - bay * .43 - .35;
            arch(p, trim, u, y, -.44, bay * .41, bay * .41, .34, .47);
            for (const s of [-1, 1]) p.solid(trim, u + s * (bay * .41 + .16), y / 2, -.24, .33, y, .38);
          }
          if (grand && side !== 2 || globe && (special || i === 0 || i === n - 1) || mutual) {
            const y = base + fh * (mutual ? 4 : grand ? 2 : 1) - bay * .34 - .45;
            arch(p, trim, u, y, -.32, bay * .422, bay * .34, .24, .36);
          }
          for (let j = 1; j < floors - 1; j++) {
            const y = base + fh * j;
            p.solid(trim, u, y + .12, -.061, bay - .29, .18, .33);
            if (maynard || pioneer || globe) for (const dx of row(maynard ? 6 : 3, bay - .55))
              clay.solid(brick + 0x0d0a07, u + dx, y - .15, -.068, maynard ? .23 : .54, .25, .18);
          }
          if (pioneer && (special || !side && (i === 0 || i === 6))) {
            const oriel = [p.plan(u - bay * .42, 0), p.plan(u - bay * .29, -1.16), p.plan(u + bay * .29, -1.16), p.plan(u + bay * .42, 0)];
            walls.ring(oriel, base + .48, top - .14, { style: 'glass', colour: 0x493635, bay: 1.12, floor: fh, above: true, skip: [3] });
            for (let j = 0; j < floors; j++) {
              const y = base + j * fh;
              roof.push(prism(oriel, y - .11, y + .57, 0x653432));
              for (const dx of row(4, bay * .6)) metal.solid(0x86493d, u + dx, y + .25, -1.19, .55, .42, .17);
            }
            for (const dx of [-.29, -.1, .1, .29]) metal.solid(0x653632, u + dx * bay, (base + top) / 2, -1.14, .14, top - base, .24);
            for (const s of [-1, 1]) p.solid(stone, u + s * bay * .44, (base + h) / 2, -.25, .52, h - base, .64);
          }
        }
        if (bank || id === 9 || pioneer) {
          for (const x of row(n * panes, width)) {
            const r = Math.min(1.15, bay / panes * .24);
            const y = top - (bank ? fh : 0) - fh * .16 - r;
            arch(p, bank ? stone : brick + 0x160d0a, x, y, -.21, r, r, .18, .26, 11);
          }
        }
        if (cafe && !side) {
          for (const x of row(2, 2.1)) {
            metal.solid(dark, x - bay / 2, 1.4, -.19, .145, 2.85, .21);
            for (const y of [.87, 1.33]) metal.solid(brass, x / 4 - bay / 2, y, -.19, .064, .054, .33);
            metal.solid(brass, x / 4 - bay / 2, 1.1, -.29, .055, .47, .12);
          }
          metal.solid(dark, -bay / 2, .32, -.23, 2.1, .65, .19);
          for (const x of row(16, w - .48)) lamps.solid(0xffdb9a, x, 3.42, -.47, .09, .12, .12);
          metal.solid(0x612422, 0, 4.06, -.42, w, 1.22, .41);
          sign.push(inscription(b.label!, w * .94, 1.05, 0, 4.04, -f - .64));
          for (const s of [-1, 1]) lamps.solid(0xffc57e, 0, 4.06 + s * .52, -.64, w - .3, .04, .07);
        }
        if (maynard && !side) {
          p.post(stone, a, 0, -2, h + .55, .52, .41, 16);
          for (const y of [1, base, top, h + .46]) p.post(trim, a, 0, y - .24, y + .15, .69, .74, 16);
          p.post(stone, a, 0, h + .5, h + 1.68, .62, .05, 16);
        }
        if (pioneer || maynard || grand || cafe) {
          for (const dx of row(n * panes, width)) {
            const r = Math.min(1.15, bay / panes * .24);
            const y = top - (maynard ? fh : 0) - fh * .16 - r;
            if (!pioneer) arch(p, trim, dx, y, -.195, r, r, .13, .24, 12);
            p.solid(stone, dx, (maynard ? top - 2 * fh : top - fh) + fh * .19, -.112, 2 * r + .38, .13, .32);
          }
        }
        for (const x of row(n * 5, width)) p.solid(trim, x, top + .26, -.25, .21, .32, .42);
      }
      for (const [y, t, z, col] of [[base, .22, .5, stone], [base + .24, .19, .36, trim], [top, .23, .34, trim], [top + .53, .26, .62, trim], [h - .04, .18, .73, stone]])
        p.solid(col, 0, y, -z * .38, width + .14, t, z * 1.36);
      if (split) {
        const span = cut, x = (annexLeft ? -1 : 1) * (L - span / 2);
        elevation(x - span / 2, x + span / 2, base, h + 1.1, id === 7 ? 4 : 6, id === 7 ? 4 : 3, 'loft', 0x9a604a);
        clay.solid(0x92503f, x, h + .7, 0, span, 1.4, .3);
        p.solid(stone, x, h + 1.42, 0, span + .36, .22, .67);
        if (!side) {
          roof.push(prism(rect(span - .08, d - .24, x), h - .26, h + 1.29, 0x92503f), prism(rect(span - .57, d - .57, x), h + 1.29, h + 1.32, 0x534c48));
        }
      }
    }
    if (bank) {
      const x = -a + corner, z = -f + corner;
      walls.ring(ngon(corner, 20, 0, x, z), base, top, { style: 'hall', colour: brick, bay: 2.12, floor: fh, above: true });
      p.at(); p.post(stone, x, z, top, h + .1, 3.46, 3.51, 24);
      for (const y of [base, base + fh, top - fh]) p.post(stone, x, z, y - .19, y + .18, 3.39, 3.45, 24);
      for (const part of [p, metal, lamps, glass]) part.at(x - 2.42, z - 2.42, -pi / 4);
      glass.solid(0x484d48, 0, base / 2, 0, 4.6, base, .32);
      portal(p, metal, lamps, 0, 5.3, base, stone);
      // Carved keystone on the old bank door.
      for (let j = 0; j < 13; j++) {
        const t = j * pi * 2 / 13;
        p.beam(stone, [.23 * cos(t), base - .42 + .28 * sin(t), -.92], [.49 * cos(t), base - .42 + .47 * sin(t), -1.12], .133, .072, 6);
      }
      p.beam(0xbc8162, [0, base - .43, -.87], [0, base - .51, -1.32], .29, .18, 9);
      for (const s of [-1, 1]) p.post(0x654434, s * .12, -1.27, base - .42, base - .37, .047);
    }
    p.at();
    for (const s of [-1, 1]) {
      p.solid(brick, s * (a - .22), h - .01, corner / 2, .45, .49, d - corner);
      p.solid(brick, corner / 2, h - .01, s * (f - .22), w - .45 - corner, .49, .44);
    }
    for (const [x, z] of [[a * .4, 1], [-a * .5, f * .4]]) {
      p.solid(0x756e62, x, h + .41, z, 3.2, 1.47, 3.6);
      p.solid(0x56544a, x, h + 1.21, z, 3.6, .17, 3.96);
      for (let j = 0; j < 6; j++) p.solid(0x3b3935, x, h + .27 + j * .14, z - 1.81, 2.6, .073, .08);
      p.post(0x756c61, x, z, h + 1.25, h + 1.72, .45);
      p.post(0x433f37, x, z, h + 1.72, h + 1.85, .6);
    }
    for (const s of [-1, 1]) {
      p.solid(brick, s * a * .71, h + .3, f * .72, 1.02, 2.48, .94);
      p.solid(stone, s * a * .71, h + 1.59, f * .72, 1.21, .22, 1.12);
    }
    return group(walls.mesh(), made([...clay.parts(), ...roof], 'brick'), made(p.parts(), 'ashlar'), made(metal.parts(), 'paint'), made(glass.parts(), 'glass'),
      ...(greens.p.length ? [foliage(greens)] : []), ...(lamps.p.length ? [lights(lamps.parts(), 0xffc285)] : []), ...sign);
  }};
}

export const PIONEER: Landmark[] = blocks.map(oldBlock);

// Perforate the outside of each spray. Project the same leaf pattern on
// both sides, so gaps stay put as the rider passes underneath.
function foliage(work: Work) {
  const m = made(work.parts(), 'grass'), mat = m.material as THREE.MeshStandardMaterial;
  const compile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'pioneer-leaves';
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('diffuseColor.rgb = tone;', `
      vec2 twig = (vAt.xz + vec2(.53, -.74) * vAt.y);
      float tuft = vnoise(twig * 2.5);
      float detail = 1. - smoothstep(35., 130., dist);
      float holes = mix(tuft, .42 * tuft + .58 * vnoise(twig * 12.), detail);
      if (holes < .45) discard;
      tone *= (.57 + 1.04 * holes) * (.58 + .65 * smoothstep(3., 15., vAt.y));
      sGlow += .19 * tone * (1. - uNight);
      diffuseColor.rgb = tone;
    `);
  };
  return m;
}

// A broken crown of leaf clusters, with smaller sprays out beyond the main boughs.
function leaves(p: Work, x: number, y: number, z: number, r: number, seed: number, color: number, flat = .76) {
  const ring: P3[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * pi * 2 / 7 + seed, size = r * (.69 + .5 * hash(i, seed));
    ring.push([x + cos(a) * size, y + (hash(i, seed, 6) - .5) * r * flat, z + sin(a) * size]);
  }
  for (let i = 0; i < 7; i++) {
    const l = ring[i], h = ring[(i + 1) % 7];
    p.face(color, l, [x + .24 * r, y + r * flat, z], h);
    p.face(color - 0x16160c, l, h, [x - .12 * r, y - r * flat * .81, z]);
    if (!(i % 2)) {
      const [u, v, w] = l;
      p.face(color, [u - r * .32, v - .13 * r, w], [u + .24 * r, v + .42 * r, w - .31 * r], [u + .37 * r, v - .23 * r, w + .34 * r]);
    }
  }
}

const poles: P2[] = [[-3, -19], [2, 13], [-17, 26], [-20, 24]];
function square() {
  // The trees between the poles come from the game.
  const bench = new Work(), brick = new Work(), ironwork = new Work(), lamp = new Work(), cedar = new Work();
  brick.solid(0x905841, 0, -1, 0, 56, 2.34, 71.4);
  for (let i = -3; i <= 3; i++) brick.solid(0x67453a, 0, .18, i * 10, 56, .04, .33);
  for (const x of [-25, -13, 8, 12]) brick.solid(0x6a4a3d, x, .18, 0, .34, .034, 71);
  // Carvings in red cedar. Deep brows and beaks project beyond the shaft.
  poles.forEach(([x, z], i) => {
    const high = [10.8, 8.7, 5.1, 4.7][i], red = 0x8f4128, brown = 0x69391f, black = 0x322724;
    cedar.at(x, z, pi + i * .82); cedar.post(brown, 0, 0, -2, high, .49, .38, 14);
    for (let j = 0; j < Math.floor(high / 1.7); j++) {
      const y = high - j * 1.66 - .92;
      cedar.post(j % 2 ? red : 0x995531, 0, -.18, y - .65, y + .51, .36, .44, 10);
      for (const s of [-1, 1]) {
        cedar.beam(black, [0, y + .21, -.6], [s * .45, y + .36, -.33], .105, .17);
        cedar.beam(0xc09063, [s * .22, y, -.49], [s * .22, y, -.62], .161, .14, 9);
        cedar.beam(black, [s * .22, y, -.58], [s * .22, y, -.66], .085);
        cedar.beam(red, [s * .34, y - .41, -.37], [s * .47, y - .73, -.36], .14, .09);
      }
      cedar.beam(brown, [0, y - .05, -.5], [0, y - .36, j % 2 ? -.73 : -1.05], .18, .09);
      cedar.solid(black, 0, y - .51, -.53, .51, .085, .1);
    }
    if (i === 0) for (const s of [-1, 1]) {
      cedar.beam(brown, [0, high - .38, 0], [s * 2.43, high + .19, 0], .36, .11);
      for (let j = 1; j < 7; j++) cedar.beam(j % 2 ? red : black, [s * j * .34, high - .32 + j * .08, 0], [s * (.3 + j * .34), high - 1 + j * .11, 0], .18, .1);
    }
  });
  for (const x of [-9, 6]) for (const z of [-24, 0, 23]) {
    ironwork.post(iron, x, z, -2, 4.56, .111, .073);
    ironwork.post(iron, x, z, .2, .82, .21, .146);
    lamp.post(cream, x, z, 4.4, 5, .24, .35);
    ironwork.post(iron, x, z, 5, 5.29, .4, .05);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++) bench.solid(0x925937, x + j * .11, .65, z + s * 3, .097, .086, 2.7);
      for (const d of [-.95, .95]) ironwork.solid(iron, x + .2, .39, z + s * 3 + d, .62, .46, .105);
    }
  }
  return group(made(brick.parts(), 'brick'), made(bench.parts(), 'wood'), made(ironwork.parts(), 'paint'), made(cedar.parts(), 'wood'), lights(lamp.parts(), 0xffd393));
}
PIONEER.push({ name: 'Occidental Square', lat: 47.600462, lon: -122.333137, look: 0, clear: 34,
  body: poles.map(([x, z]) => ngon(.47, 6, 0, x, z)), build: square, move: warm });

function garden() {
  const stone = new Work(), wood = new Work(), shrub = new Work(), metal = new Work(), pool = new Work(), spray = new Work();
  const rocks: Parts = [];
  stone.solid(0x998979, 0, -1.03, 0, 32, 2.4, 16.6);
  for (const x of [-15.7, 15.7]) stone.solid(0x706154, x, .8, 0, .62, 5.6, 16.6);
  stone.solid(0x655444, 0, 2.4, 7.9, 32, 8.8, .85);
  pool.solid(0x587878, 9, .47, 0, 11, .52, 12);
  for (let j = 0; j < 55; j++) {
    const x = 9.4 + hash(j, 1) * 5, z = hash(j, 2) * 12 - 6, y = hash(j, 3) * 5.5;
    const shape = ngon(1.4 + hash(j, 6), 7, j, x, z);
    rocks.push(prism(shape, y - 1.7, y + 1.5, [0x695e53, 0x544b41, 0x796f62, 0x777064][j % 4], shape.map(([u, v]) => [u * .7 + x * .3 + .4, v * .71 + z * .29])));
  }
  // Broken sheets of water, with a second layer of falling streaks.
  for (let j = 0; j < 78; j++) {
    const z = -5.3 + 10.6 * hash(j), x = 9.43 + hash(j, 4) * .79 + .54 * sin(z * 2), y = 5.4 + 1.29 * hash(j, 8), end = x - 2.1 - hash(j, 3);
    if (j % 3 === 0) {
      const r = .58 + hash(j, 19) * .83;
      rocks.push(prism(ngon(r, 6, j, end, .95 * z), .52, .88 + r * .89, 0x4d5047, ngon(r * .64, 6, j + .37, end + .33, z)));
      leaves(shrub, end + .33, 1.18 + r * .61, z, .63, j, 0x53652e, .36);
    }
    rocks.push(prism(rect(.95, .39, x + .23, z), .44, y - .04, 0x5e5a48, rect(.82, .39, x + .19, z)));
    // The stream accelerates as it clears the lip and widens as it breaks up.
    const edge = (k: number, s: number): P3 => {
      const t = k / 10, wide = .07 + .11 * t + .045 * hash(k, j, 17);
      return [x + (end - x) * t + s * .064 * sin(k + j), y - (y - .65) * t * t, z + t * .11 * sin(j) + s * wide];
    };
    for (let k = 0; k < 10; k++) {
      pool.face(0xbcd9de, edge(k, -1), edge(k + 1, -1), edge(k + 1, 1), edge(k, 1));
      if (j % 3 === 1) spray.beam(0xd7e5e4, edge(k, 1), edge(k + 1, 1), .026, .019, 4, false);
    }
    for (let i = 0; i < 4; i++) {
      const t = (i + hash(i, j, 5)) / 4, u = x + (end - x) * Math.sqrt(1 - t) - .06;
      spray.beam(0xe9f3e8, [u, .8 + (y - 1.17) * t, z], [u + .12, 1.23 + (y - 1.17) * t, z], .035, .017);
    }
    spray.post(0xc3dcda, end, z, .52, 1 + hash(j, 9) * .47, .56, .05);
  }
  for (const s of [-1, 1]) {
    stone.solid(0x86786b, 9, .42, s * 6.1, 12, 1, .41);
    stone.solid(0x837565, s * 9.7, -.5, -8.1, 12.6, 2.67, .53);
    for (const x of row(37, 12.4)) metal.post(iron, s * 9.7 + x, -8.1, .73, 3.23, .042);
    metal.solid(iron, s * 9.7, 3.13, -8.1, 12.8, .15, .13);
    for (let j = 0; j < 4; j++) metal.post(iron, -14 + j * 5, s * 5.4, 0, 5, .17);
    metal.solid(iron, -6.5, 4.92, s * 5.4, 16, .31, .28);
    for (let j = 0; j < 3; j++) {
      const x = -11 + j * 5, z = s * 3;
      metal.post(iron, x, z, 0, 1, .1);
      metal.post(0x8d8978, x, z, 1, 1.08, .79, .79, 16);
      for (const d of [-1, 1]) {
        metal.post(iron, x + d * 1.21, z, 0, .63, .062);
        wood.post(0x925c3d, x + d * 1.21, z, .61, .7, .36);
        metal.solid(iron, x + d * 1.47, 1, z, .065, .62, .52);
      }
    }
  }
  stone.solid(0x867262, 3.32, .37, 0, .48, 1.34, 12.56);
  for (const x of row(26, 15.7)) metal.solid(0x39504a, x - 6.5, 5.09, 0, .13, .23, 11.6);
  for (let j = 0; j < 82; j++) {
    const x = hash(j) * 28 - 14;
    if (Math.abs(x) < 4.4 && !(j % 2)) continue;
    leaves(shrub, x, .62 + hash(j, 2) * 1.1, (j % 2 ? -1 : 1) * (6.1 + hash(j, 9)), 1.19, j, 0x4c632e);
  }
  const water = made(pool.parts(), 'stone'), mat = water.material as THREE.MeshStandardMaterial;
  const compile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'pioneer-cascade';
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('diffuseColor.rgb = tone;', `
      vec2 stream = vec2(vAt.z * 7.+vAt.x * 1.8, vAt.y * 1.7 + uTime * 6.);
      float froth = vnoise(stream) * .55 + vnoise(stream * 3.5) * .45;
      float spray = smoothstep(.24, .78, froth + .17 * (1.-smoothstep(.8, 1.6, vAt.y)));
      tone = mix(vec3(.055, .14, .16), vec3(.91, .97, .95), spray);
      sGlow += tone * .19;
      sRough = .34;
      diffuseColor.rgb = tone;`);
  };
  const foam = made(spray.parts(), 'stone'); foam.name = 'spray';
  return group(made([...stone.parts(), ...rocks], 'stone'), made(wood.parts(), 'wood'), foliage(shrub), made(metal.parts(), 'paint'), water, foam);
}
PIONEER.push({ name: 'Waterfall Garden', lat: 47.600214, lon: -122.331975, look: 180, clear: 14,
  body: [rect(12.6, .56, -9.7, -8.1), rect(12.6, .56, 9.7, -8.1), rect(12.6, 12.6, 9.6), rect(.63, 16.6, -15.7), rect(.63, 16.6, 15.7), rect(32, .86, 0, 7.9)],
  build: garden, move(o, t, n) { o.getObjectByName('spray')!.position.y = -.26 * ((t * 3) % 1); flood(o, n, 0xffdeb4, .32, 7); } });

const lumen: P2[] = [[-114, -61], [-102, -85], [-78, -108], [-47, -126], [-33, -128], [33, -128], [47, -126], [78, -108], [102, -85], [111, -46], [114, 0], [110, 50], [102, 77], [81, 100], [53, 117], [22, 126], [0, 128], [-24, 126], [-55, 116], [-82, 99], [-103, 78], [-114, 61]];
const ballpark: P2[] = [[-103, -84], [-64, -84], [-48, -97], [131, -97], [92, 105], [-86, 105], [-97, 101], [-104, 94], [-106, 86], [-103, 74]];
const blue = 0x254363, concrete = 0xb1aea4, rail = 0x405156, white = 0xd8d9d3, teal = 0x264845;

// Public concourses and the exposed ramps around the bowl. Trays of seats
// get lighter toward the front edge. Leave the north end open to downtown.
function stands(baseball: boolean) {
  const walls = new Facade(), p = new Work(), frame = new Work(), glass = new Work(), light = new Work(), field = new Work();
  const outline = baseball ? ballpark : lumen, skin = baseball ? teal : rail, brick = baseball ? 0x924936 : 0x935b47;
  walls.ring(outline, -2, 9, {style: 'loft', colour: brick, bay: 5.3, floor: 6, shop: true})
    .ring(outline, 9, 16, {style: baseball ? 'loft' : 'bands', colour: brick, bay: 5.2, floor: 6, above: true});
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length], len = Math.hypot(u - x, v - z), angle = Math.atan2(v - z, u - x);
    const count = Math.ceil(len / 9.5), bay = len / count;
    for (const part of [p, frame, glass, light]) part.at((x + u) / 2, (z + v) / 2, angle);
    const cap = baseball ? (z < -70 && v < -70 ? 23 : 31) : (Math.abs(x) > 90 ? 36 : 24);
    p.solid(0x675e52, 0, -1, 0, len, 3.6, 1);
    for (const y of [8.85, 16, cap]) p.solid(concrete, 0, y, .44, len + .15, .64, 3.4);
    glass.solid(0x293536, 0, (16 + cap) / 2, 2.5, len, cap - 16, 1.5);
    for (let j = 0; j < count; j++) {
      const dx = -len / 2 + j * bay;
      p.solid(brick, dx, 7.4, 0, 1.21, 18.8, 1.28);
      p.solid(concrete, dx, .46, -.25, 1.52, 2.08, 1.64);
      frame.solid(skin, dx, (cap + 15) / 2, 0, .56, cap - 14, .74);
      frame.beam(skin, [dx, 16, .2], [dx + bay, cap, .2], .27, .27, 4, false);
      if (j % 2) frame.beam(skin, [dx + bay, 16, .2], [dx, cap, .2], .24, .24, 4, false);
      if (baseball && len > 12) arch(p, 0xb8785a, dx + bay / 2, 12.9, -.54, bay * .43, 2.48, .42, .68, 10);
      if (j % 3 === 0) light.solid(cream, dx + bay / 2, 17.2, -.06, bay * .85, .26, .17);
      // Ticket booths under the canopy. Four lanes of steel gates face the north plaza.
      if ((z === v && z < -90) || (x === u && x < -95)) {
        const center = dx + bay / 2, entry = z < -90 && Math.abs(center + (x + u) / 2) < 33;
        glass.solid(0x2c444a, center, 2.46, -.56, bay - 1.18, 5.62, .16);
        for (const y of [3.09, 4.29]) frame.solid(skin, center, y, -.68, bay - 1.19, .16, .26);
        frame.solid(skin, center, 4.87, -.59, bay - 1.14, 1.05, .46);
        light.solid(cream, center, 4.33, -.87, bay - 1.37, .085, .14);
        for (const t of row(5, (bay - 1.24) * 1.25)) frame.solid(skin, center + t, 1.92, -.75, .128, 4.79, .23);
        if (entry) {
          for (const t of row(4, bay - 1.39)) {
            frame.solid(white, center + t, 1.13, -.88, (bay - 1.48) / 4, .083, .106);
            frame.solid(skin, center + t, .11, -.72, (bay - 1.48) / 4, .38, .23);
          }
        } else p.solid(concrete, center, .58, -.72, bay - 1.41, 1.41, .54);
      }
    }
    if (len > 15) {
      frame.solid(skin, 0, 5.58, -1.7, len, .32, 3.55);
      for (const q of row(count, len)) frame.beam(skin, [q, 8.4, -.25], [q, 5.58, -3.3], .095);
      light.solid(cream, 0, 5.32, -2.93, len - .62, .16, .18);
    }
  });
  for (const g of [p, frame, glass, light]) g.at();
  const outer = baseball ? 92 : 106, inner = baseball ? 67 : 32;
  const sections = 56;
  for (let i = 0; i < sections; i++) {
    const a = pi * 2 * i / sections, b = pi * 2 * (i + 1) / sections, end = !baseball && Math.abs(sin((a + b) / 2)) > .75, north = sin((a + b) / 2) < -.7;
    const point = (angle: number, k: number, y: number): P3 => {
      const u = cos(angle), v = sin(angle), edge = baseball ? 1 / Math.max(Math.abs(u), Math.abs(v), .84) : 1;
      const x = baseball ? 4 + u * (inner + (outer - inner) * k) * edge : Math.sign(u) * Math.abs(u) ** .79 * (inner + (outer - inner) * k);
      const z = baseball ? v * (68 + 25 * k) * edge : Math.sign(v) * Math.abs(v) ** .79 * (61 + 60 * k);
      return [x, y, z];
    };
    const strip = (g: Work, c: number, k: number, y: number, l: number, h: number) => g.face(c, point(a, k, y), point(b, k, y), point(b, l, h), point(a, l, h));
    // Close the gap between the last row and the street wall.
    const edge = (j: number): P3 => {
      const [x, , z] = point(j, 1, 16);
      let scale = Infinity;
      outline.forEach(([u, v], k) => {
        const [q, r] = outline[(k + 1) % outline.length], dx = q - u, dz = r - v;
        const t = (u * dz - v * dx) / (x * dz - z * dx);
        if (t > 0 && (x * t - u) * (x * t - q) <= .001 && (z * t - v) * (z * t - r) <= .001) scale = Math.min(scale, t);
      });
      return [x * (isFinite(scale) ? scale : 1), 16, z * (isFinite(scale) ? scale : 1)];
    };
    p.face(0x716e65, point(a, 1, 16), point(b, 1, 16), edge(b), edge(a));
    const levels = baseball && north ? 1 : end ? 2 : 3;
    for (let j = 0; j < levels; j++) {
      const lo = j === 0 ? 0 : j === 1 ? .36 : .56, hi = j === 0 ? .45 : j === 1 ? .66 : .99;
      const bottom = j === 0 ? 2.3 : j === 1 ? 17 : 28;
      const top = j === 0 ? 13.5 : j === 1 ? 25 : baseball ? 41.5 : 48.4 - 10 * Math.abs(sin(a)) ** 3;
      strip(frame, skin, lo, bottom - 2.2, lo, bottom);
      strip(light, j ? 0x91adc1 : cream, lo - .002, bottom - .5, lo - .002, bottom - .15);
      for (let m = 0; m < 8; m++) {
        const k = lo + (hi - lo) * m / 8, y = bottom + (top - bottom) * m / 8;
        strip(frame, (baseball ? 0x25423f : blue) + (m % 2 ? 0x0b0b0b : 0), k, y, k + (hi - lo) / 8, y + (top - bottom) / 8);
      }
      strip(p, concrete, hi, top, hi, top - 2);
      strip(p, 0x605f59, hi, top - 2, lo, bottom - 2.2);
      p.beam(concrete, point(a, lo, bottom + .1), point(a, hi, top + .1), .39, .39, 4, false);
      if (j + 1 === levels) strip(frame, rail, hi, top - 2, 1, 15);
      else strip(glass, 0x374750, hi, top, .99, top + 8);
    }
  }
  field.solid(0x41703c, 0, .22, 0, baseball ? 149 : 101, .35, baseball ? 148 : 140);
  if (!baseball) {
    for (let i = -10; i <= 10; i++) {
      const z = i * 4.572;
      field.solid(white, 0, .43, z, 48.8, .05, .13);
      for (const x of [-2.8, 2.8]) for (let j = 1; j < 5; j++) field.solid(white, x, .43, z + j * .914, .59, .04, .1);
    }
    for (const s of [-1, 1]) {
      field.solid(white, 24.38 * s, .43, 0, .16, .05, 110);
      field.solid(blue, 0, .42, s * 50.3, 48.68, .035, 9.01);
      frame.post(0xebc949, 0, s * 55, .3, 3.5, .115);
      frame.solid(0xebc949, 0, 3.5, s * 55, 5.7, .13, .14);
      for (const x of [-2.83, 2.83]) frame.post(0xebc949, x, s * 55, 3.5, 13, .082);
    }
  } else {
    field.at(-22, 48, .25);
    field.post(0xa86b48, 0, -24, .4, .49, 29, 29, 40);
    field.face(0x527a40, [0, .52, -1], [18.5, .52, -19.4], [0, .52, -37.9], [-18.5, .52, -19.4]);
    field.post(0xb27653, 0, -18.44, .52, .7, 2.72, 2.72, 16);
    for (const s of [-1, 1]) {
      field.beam(white, [0, .63, 0], [s * 73, .63, -73], .116);
      field.solid(white, 19.4 * s, .62, -19.4, .54, .14, .54);
    }
  }
  return { walls, p, frame, glass, light, field };
}

// The service tunnel between two lower sections stays open right through the concourse.
function decks(bowl: Bowl, outline: P2[], baseball = false) {
  const skin = baseball ? teal : blue;
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length], n = Math.ceil(Math.hypot(u - x, v - z) / 9);
    const p = (j: number, y: number): P3 => [x + (u - x) * j / n, y, z + (v - z) * j / n];
    const top = baseball ? z < -65 ? 21 : 30 : Math.abs(x) > 90 ? 36 : 24;
    for (let j = 0; j < n; j++) {
      const [a, , b] = p(j + .5, 0), door = baseball ? a > 70 && Math.abs(b) < 13 : b > 89 && Math.abs(a) < 13;
      bowl.wall(p(j, door ? 6 : -5), p(j + 1, door ? 6 : -5), p(j + 1, 16), p(j, 16));
      bowl.face(0x253544, p(j, 16), p(j + 1, 16), p(j + 1, top), p(j, top));
      bowl.beam(skin, p(j, 16), p(j + 1, top), .3);
      bowl.beam(0xb36b53, p(j, -4), p(j, top), .59);
      if (j % 2) bowl.beam(0xede8ce, p(j, 15.8), p(j + 1, 15.8), .14, 0xfeb974);
    }
    for (const y of [8, 16, top]) bowl.beam(concrete, p(0, y), p(n, y), .49);
  });
  const count = 48, angle = pi * 2 / count;
  for (let i = 0; i < count; i++) {
    const a = (i + .5) * angle, north = sin(a) < -.75;
    const at = (j: number, k: number, y: number): P3 => {
      const u = cos(j * angle), v = sin(j * angle);
      const x = Math.sign(u) * Math.abs(u) ** .54, z = Math.sign(v) * Math.abs(v) ** .54;
      return baseball ? [x * (74 + 20 * k), y, z * (72 + 21 * k)] : [x * (35 + 71 * k), y, z * (66 + 54 * k)];
    };
    const band = (c: number, k: number, y: number, l: number, h: number, lit = 0) =>
      bowl.face(c, at(i, k, y), at(i + 1, k, y), at(i + 1, l, h), at(i, l, h), lit);
    const door = baseball ? i === 0 : i === 11;
    const levels = baseball && north ? 1 : !baseball && Math.abs(sin(a)) > .77 ? 2 : 3;
    for (let j = 0; j < levels; j++) {
      const lo = [0, .36, .58][j], hi = [.42, .66, 1][j], y = [2.5, 17, 28][j];
      const top = j === 0 ? 14 : j === 1 ? 25 : baseball ? 40 : 48 - 10 * Math.abs(sin(a)) ** 3;
      if (door && j === 0) continue;
      if (!j) band(skin, lo, -2, lo, y);
      bowl.terrace(at(i, lo, y), at(i + 1, lo, y), at(i + 1, hi, top), at(i, hi, top));
      band(skin, lo, y - 1.5, hi, top - 1.6);
      band(0xb5eaff, lo - .004, y - 1.3, lo - .004, y - .74, 0x418ec2);
      band(j + 1 < levels ? 0x304150 : rail, hi, top, 1, j + 1 < levels ? top + 6 : 15);
    }
  }
}

function football() {
  const bowl = new Bowl('Lumen Field', '#1c497b', '#a6dd53');
  decks(bowl, lumen); bowl.football(true);
  // Two white crescents with a trussed spine and the ribs hung from it.
  for (const s of [-1, 1]) {
    const at = (i: number, side: number, y = 0): P3 => {
      const t = (i - 16) / 16, k = Math.max(0, 1 - t * t);
      const x = side === 0 ? 52 + 4 * t * t : side === 1 ? 57 + 57 * k ** .62 : 57 + 26 * k;
      return [s * x, 35 + 26 * k + (side === 1 ? -4 : 0) + y, t * 111 - 2];
    };
    for (let i = 0; i < 32; i++) {
      for (const j of [0, 1]) {
        bowl.face(i % 4 ? 0xe5e4db : 0xd7d8d5, at(i, j), at(i + 1, j), at(i + 1, 2), at(i, 2), 0x063272);
        bowl.face(concrete, at(i, j), at(i, j, -1.4), at(i + 1, j, -1.4), at(i + 1, j), 0x206edf);
        bowl.beam(white, at(i, j), at(i, 2), .26);
      }
      const rise = (k: number) => 2 + 9.1 * (1 - ((k - 16) / 16) ** 2);
      bowl.beam(white, at(i, 2, rise(i)), at(i + 1, 2, rise(i + 1)), .88, 0x3295ff);
      bowl.beam(white, at(i, 2), at(i + 1, 2), .66, 0x7ada28);
      bowl.beam(white, at(i, 2, i % 2 ? 0 : rise(i)), at(i + 1, 2, i % 2 ? rise(i + 1) : 0), .37, 0x57aa3d);
      if (i % 2 === 0) for (const j of [0, 1]) bowl.beam(rail, at(i, 2, rise(i)), at(i, j), .13);
      if (i % 3 === 1) bowl.beam(white, at(i, 0, -1.55), at(i + 1, 0, -1.55), .44, lamps);
    }
    for (const z of [-113, 109]) {
      bowl.box(concrete, s * 57, 17, z, 5.7, 39, 5.7);
      bowl.beam(white, [s * 57, 19, z], [s * 81, 43, z * .78], 1.02);
    }
  }
  // The north tower over the wedge of seats, and the wide board at the south end.
  bowl.box(0x935748, 0, 31, -105, 20, 57, 12);
  for (const s of [-1, 1]) {
    bowl.beam(white, [s * 13, 3, -112], [s * 8, 60, -110], .88);
    bowl.beam(concrete, [s * 26, 8, -77], [s * 7, 45, -107], 2.7);
    bowl.beam(white, [s * 8, 59, -110], [s * 8, 68, -110], .17);
  }
  for (let j = 0; j < 18; j++) bowl.box(blue, 0, 12 + j * .87, -78 - j * 1.47, 53 - j * 1.67, .95, 1.65);
  bowl.box(iron, 0, 39, -99, 17, 28, 4);
  bowl.board(0, 40, -96.9, 16, 10, 0);
  bowl.box(blue, 0, 55.9, -111, 31, 6, 2);
  bowl.board(0, 56, -112.1, 30, 5, pi, true);
  bowl.box(rail, 0, 37, 109, 53, 20, 5);
  bowl.board(0, 37, 106.4, 51, 18, pi);
  return bowl.finish();
}
PIONEER.push({ name: 'Lumen Field', lat: 47.595158, lon: -122.33163, look: 0, clear: 131, build: football,
  stadium: { outline: lumen, floor: [36, 67] }, body: [rect(74, 150, 73, 0), rect(74, 150, -73, 0), rect(114, 55, 0, -94), rect(51, 56, -26, 94), rect(35, 56, 38, 94)] });

function baseball() {
  const { walls, p, frame, glass, light, field } = stands(true), roof = new Work();
  const ox = 6;
  // Closed for rain. All three panels run on rails extending east over the tracks.
  for (const z of [-95, 107]) {
    const end = z < 0 ? 182 : 155;
    for (let i = 0; i <= 9; i++) {
      const x = -86 + (end + 86) * i / 9;
      p.post(concrete, x, z, -2, 22, 1.48, 1.21, 8);
      for (const s of [-1, 1]) frame.beam(teal, [x, z < 0 ? 17 : 20, z], [x + s * 6, 38, z], .81);
      frame.solid(teal, x, 37, z, 12.5, 1.1, 2);
    }
    for (const y of [38, 43]) frame.solid(teal, (end - 86) / 2, y, z, end + 101, .84, 2.74);
    for (let i = 0; i < 42; i++) {
      const x = -93 + (end + 100) * i / 42;
      frame.beam(teal, [x, i % 2 ? 38 : 43, z], [x + (end + 100) / 42, i % 2 ? 43 : 38, z], .39);
    }
  }
  for (const j of [-1, 0, 1]) {
    const width = j ? 68 : 80, steps = j ? 15 : 24;
    const at = (s: number, i: number, dy = 0): P3 => {
      const t = i / steps, z = -95 + 202 * t;
      const height = j ? 48.5 + 12 * 4 * t * (1 - t) : 51.5 + 14.5 * 4 * t * (1 - t);
      return [ox - z * .064 + s * width / 2 + j * 71, height + dy, z];
    };
    for (let i = 0; i < steps; i++) {
      roof.face(i % 3 ? 0xafb9b8 : 0x99a6a6, at(-1, i), at(-1, i + 1), at(1, i + 1), at(1, i));
      frame.beam(teal, at(-1, i), at(1, i), .44, .44, 5, false);
      for (const s of [-1, 0, 1]) {
        for (const y of [0, -5.6]) frame.beam(teal, at(s, i, y), at(s, i + 1, y), .62, .62, 5, false);
        frame.beam(teal, at(s, i, i % 2 ? 0 : -5.6), at(s, i + 1, i % 2 ? -5.6 : 0), .39, .39, 5, false);
        frame.beam(teal, at(s, i), at(s, i, -5.6), .31, .31, 5, false);
      }
      if (!j && i % 2 === 0) light.beam(0xffedbb, at(-1, i, -5.6), at(1, i, -5.6), .19);
    }
  }
  for (const z of [-95, 107]) for (const x of row(10, 210)) {
    frame.solid(teal, ox + x - z * .064, 47, z, 2.1, 8, 2.65);
    frame.solid(rail, ox + x - z * .064, 44, z, 8, 2.3, 4);
  }
  // Home plate rotunda at the southwest corner, and the deep scoreboard in left field.
  const x = -85, z = 84;
  const drum = ngon(20.7, 32, 0, x, z);
  walls.ring(drum, -2, 15, {style: 'hall', colour: 0x934937, bay: 5.6, floor: 17})
    .ring(drum, 15, 29, {style: 'loft', colour: 0x965442, bay: 5.6, floor: 6.8, above: true});
  for (const y of [14.8, 28.9, 31]) frame.post(teal, x, z, y, y + .76, 21.42, 21.62, 36);
  glass.post(0x4b5750, x, z, 28.9, 31, 20.8, 20.8, 36);
  for (let i = 0; i < 24; i++) {
    const a = i * pi / 12;
    frame.beam(teal, [x + 21 * cos(a), 31.6, z + 21 * sin(a)], [x, 36, z], .37);
    p.post(0xa96b52, x + 20.6 * cos(a), z + 20.6 * sin(a), -2, 29, .52);
  }
  frame.solid(teal, 3, 34, -81, 69, 22, 4);
  glass.solid(0x212e33, 3, 34, -78.67, 64, 17, .71);
  for (const q of [-25, 31]) frame.post(teal, q, -81, 0, 45, 1.22);
  frame.solid(teal, -12, 16.2, -100, 50, 6, 3.8);
  const all = group(walls.mesh(), made(p.parts(), 'concrete'), made(frame.parts(), 'paint'), made(glass.parts(), 'glass'), made(field.parts(), 'grass'),
    made(roof.parts(), 'copper'), lights(light.parts(), 0xffefcb), inscription('T-MOBILE PARK', 45, 4.9, -12, 16.2, -101.98));
  all.position.x = -21;
  return group(all);
}
PIONEER.push({ name: 'T-Mobile Park', lat: 47.5914, lon: -122.33232, look: 0, clear: 146, body: [ballpark.map(([x, z]) => [x - 21, z])],
  build: baseball, move(o, _, night) { flood(o, night, 0xffebcd, .54, 65); shine(o, night); } });

// The Jackson Street gable stands proud of the two hipped wings.
function station() {
  const brick = 0x91473a, lime = 0xcbb898, roof = 0x81402c, f = -35.4;
  const p = new Work(), wall = new Work(), frame = new Work(), glass = new Work(), lamp = new Work(), windows = new Facade(), tile: Parts = [];
  windows.ring(rect(43.3, 56, 0, -6.8), .46, 14.7, {style: 'brick', colour: brick, bay: 3.15, floor: 4.75, above: true});
  p.solid(0x827463, 0, -.84, 0, 43.5, 3.5, 70.3);
  for (const s of [-1, 1]) {
    const x = 16.8 * s;
    tile.push(prism(rect(11, 57.8, x, -6.9), 14.8, 17.53, roof, rect(.28, 48, x, -6.9)));
    for (let j = 0; j < 2; j++) for (const dx of [-4.6, 4.6])
      wall.solid(brick, x + dx, 7.95, j ? 21.2 : f + .58, .85, 14.1, .69);
    for (let i = 0; i <= 9; i++) {
      const z = -34.3 + 6.08 * i;
      wall.solid(brick, s * 21.72, 7.86, z, .62, 14.12, .83);
      p.solid(lime, s * 21.82, 1.42, z, .93, 1.23, 1.16);
      p.solid(lime, s * 21.82, 13.82, z, .92, .69, 1.16);
    }
    for (let i = 0; i < 64; i++) p.solid(lime, s * 21.88, 14.26, -34.46 + i * .875, .97, .42, .31);
  }
  for (const [y, h, w] of [[1, .31, 44.3], [9.93, .58, 44.35], [10.44, .27, 44.8], [14.64, .64, 44.7], [15, .23, 45.04]])
    p.solid(lime, 0, y, -6.8, w, h, 56.7);
  wall.solid(brick, 0, 8.3, -6.9, 24.5, 16.56, 56.97);
  wall.face(brick, [-12.25, 16.5, f], [0, 20.6, f], [12.25, 16.5, f]);
  wall.face(brick, [-12.25, 16.5, 21.59], [0, 20.6, 21.59], [12.25, 16.5, 21.59]);
  tile.push(prism(rect(26, 56.87, 0, -6.95), 16.52, 20.87, roof, rect(.32, 56.87, 0, -6.95)));
  for (const s of [-1, 1]) {
    p.beam(lime, [0, 20.68, f - .51], [s * 13.2, 16.27, f - .51], .43, .43, 6);
    p.solid(lime, s * 12.42, 16.42, -6.8, 1.17, .71, 58);
    for (let i = s < 0 ? 1 : 0; i < 25; i++) p.solid(lime, s * i * .5, 20.02 - i * .165, f - .25, .25, .42, .55);
    p.solid(lime, 0, 10.17, s * 28.53 - 6.9, 25.4, .68, 1.02);
  }
  // Nine doors, the suspended canopy, and scrolls of the balcony rail.
  for (const x of [-5.05, 0, 5.05]) {
    glass.solid(0x444f4a, x, 2.28, f - .09, 4.59, 4.91, .24);
    for (const dx of [-2.19, -.73, .73, 2.19]) frame.solid(iron, x + dx, 2.25, f - .29, .13, 5, .21);
    for (const y of [.27, 2.82, 3.29, 4.55]) frame.solid(iron, x, y, f - .29, 4.53, .18, .2);
    for (const dx of [-1.45, 0, 1.45]) frame.solid(brass, x + dx, 1.08, f - .43, .74, .067, .1);
    lamp.solid(cream, x, 4.88, f - 2, 3.7, .133, .28);
  }
  windows.ring(rect(15.15, .34, 0, f - .11), 5.18, 9.82, {style: 'brick', colour: brick, bay: 2.525, floor: 4.64, above: true, skip: [1, 2, 3]});
  for (const x of [-7.57, -2.52, 2.52, 7.57]) {
    frame.beam(iron, [x, 8.39, f - .2], [x, 5.35, f - 3.7], .062);
    wall.solid(brick, x, 5.3, f - .19, .51, 8.96, .5);
    p.solid(lime, x, 1, f - .21, .73, 2.4, .63);
  }
  for (const s of [-1, 1]) {
    windows.ring(rect(4.33, .21, s * 10, f - .043), .97, 9.81, {style: 'brick', colour: brick, bay: 4.33, floor: 4.42, above: true, skip: [1, 2, 3]});
    for (let i = 0; i < 22; i++) wall.solid(0x844134, s * 11.93, 1.23 + i * .39, f - .18, .94, .34, .4);
  }
  frame.solid(0x35473e, 0, 5.19, f - 1.94, 16.92, .56, 4.15);
  frame.solid(brass, 0, 5.52, f - 2, 17.14, .09, 4.32);
  p.solid(lime, 0, 10.51, f - .68, 16.7, .34, 1.74);
  for (const y of [10.77, 11.81]) frame.solid(iron, 0, y, f - 1.45, 16.23, .083, .09);
  for (const x of row(21, 16.07)) {
    for (const s of [-1, 1]) frame.beam(iron, [x + s * .38, 10.77, f - 1.45], [x - s * .38, 11.81, f - 1.45], .043);
  }
  for (const [r, z, c] of [[2.38, -.27, lime], [2, -.43, iron], [1.81, -.56, 0xd3c4a0]]) p.beam(c, [0, 14.6, f], [0, 14.6, f + z], r, r, 48);
  for (let i = 0; i < 12; i++) {
    const a = pi * i / 6;
    frame.beam(iron, [sin(a) * 1.37, 14.6 + cos(a) * 1.37, f - .61], [sin(a) * 1.69, 14.6 + cos(a) * 1.69, f - .61], .058);
  }
  frame.beam(iron, [0, 14.6, f - .65], [.91, 15.16, f - .65], .093);
  frame.beam(iron, [0, 14.6, f - .65], [-.67, 15.92, f - .65], .075);
  // The great lunette lights the waiting room from the south.
  arch(p, lime, 0, 8.67, 21.95, 8, 8, .54, -.62, 30);
  for (let i = 0; i < 24; i++) {
    const rim = (j: number): P3 => [8.02 * cos(j * pi / 24), 8.67 + 8.02 * sin(j * pi / 24), 21.7];
    glass.face(0x525e58, [0, 8.67, 21.7], rim(i), rim(i + 1));
    if (!(i % 2)) frame.beam(iron, [0, 8.67, 21.88], rim(i), .081);
  }
  windows.ring(rect(41.1, 14, 0, 28.11), .8, 7.92, {style: 'hall', colour: brick, bay: 4.5, floor: 7, above: true});
  for (const z of [24.73, 31.57]) arch(p.at(-20.55, z, -pi / 2), lime, 0, 4.44, -.42, 2.83, 2.82, .42, .76);
  p.at();
  p.solid(lime, 0, 7.91, 28, 41.62, .47, 14.81);
  return group(windows.mesh(), made(wall.parts(), 'brick'), made(tile, 'tiles'), made(p.parts(), 'ashlar'), made(frame.parts(), 'paint'),
    made(glass.parts(), 'glass'), lights(lamp.parts(), 0xffdda7), inscription('UNION STATION', 6.57, .59, 0, 5.18, f - 4.05));
}
PIONEER.push({ name: 'Union Station', lat: 47.598607, lon: -122.328539, look: 0, clear: 17,
  body: [rect(43.3, 70.4)], build: station, move: warm });

const cinnabar = 0xb02d20, jade = 0x147071, indigo = 0x1e4059, ochre = 0xe7a744;

// Sweep each slope to a short ridge. The last few courses turn up at the hips.
function eaves(tile: Work, beam: Work, x: number, y: number, w: number, d: number, height: number) {
  const ridge = Math.max(.09, (w - d * .85) / 2);
  for (let i = 0; i < 4; i++) {
    const end = i % 2, n = Math.ceil((end ? d : w) / .255), side = i < 2 ? 1 : -1;
    const at = (k: number, j: number, dy = 0): P3 => {
      const t = j / 5, u = 2 * k / n - 1, b = end ? 1 : u, l = end ? u : -1;
      return [x + side * b * ((1 - t) * w / 2 + t * ridge), y + dy + height * (.23 * t + .77 * t * t + .38 * Math.abs(u) ** 4 * (1 - t) ** 3), side * l * d / 2 * (1 - t)];
    };
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < 5; j++) {
        const color = k % 2 ? 0xc27526 : 0xd28426;
        if (end && j === 4) tile.face(color, at(k, j), at(k, j + 1), at(k + 1, j));
        else tile.face(color, at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k + 1, j));
        tile.beam(k ? 0xe5a435 : ochre, at(k, j, .034), at(k, j + 1, .034), k ? .046 : .116, k ? .05 : .09, 4, false);
      }
      beam.face(cinnabar, at(k, 0), at(k + 1, 0), at(k + 1, 0, -.21), at(k, 0, -.21));
      beam.face(jade, at(k, 0, -.21), at(k + 1, 0, -.21), [x, y - .22, 0]);
      tile.beam(ochre, at(k, 0, .05), at(k, 0, -.09), .082, .069, 5);
    }
    for (let j = 0; j < 4; j++) {
      const [u, v, z] = at(0, j);
      tile.post(ochre, u, z, v + .04, v + .24 + (3 - j) * .08, .106, .031, 6);
    }
  }
  tile.solid(0xc97f2c, x, y + height + .09, 0, ridge * 2 + .28, .22, .24);
  for (const s of [-1, 1]) {
    const u = x + s * ridge;
    tile.beam(ochre, [u - s * .3, y + height + .11, 0], [u + s * .16, y + height + .48, 0], .129, .074);
    tile.post(0xd88b24, u, 0, y + height + .11, y + height + .54, .16, .038);
  }
}

function frieze(b: Work, gold: Work, x: number, y: number, z: number, w: number, h: number) {
  b.solid(indigo, x, y, z, w, h, .37);
  for (const s of [-1, 1]) {
    b.solid(jade, x, y + s * h * .44, z, w + .21, .16, .48);
    gold.solid(ochre, x, y + s * h * .33, z, w, .042, .42);
  }
  for (const u of row(Math.ceil(w / .9), w - .15)) {
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      gold.beam(ochre, [x + u, y + s * h * .29, z - .23], [x + u + t * .36, y, z - .23], .031, .031, 4);
    }
    b.beam(0x4b9b8b, [x + u, y, z - .2], [x + u, y, z - .267], h * .15, h * .12, 8);
  }
  for (const u of row(Math.ceil(w / 1.42), w - .12)) {
    for (let j = 0; j < 3; j++) b.solid([cinnabar, jade, indigo][j], x + u, y + h / 2 + .074 + j * .148, z - .061 * j, .24 + .25 * j, .15, .6 + j * .19);
  }
}
function pillar(p: Work, timber: Work, x: number, z: number, y: number, r: number) {
  p.solid(0x847f73, x, -.85, z, r * 3.81, 2.48, r * 3.81);
  for (const [a, b, c, d] of [[.39, .58, 1.83, 1.86], [.58, .78, 1.83, 1.42], [.78, 1.03, 1.4, 1.19], [1.03, 1.13, 1.35, 1.35]])
    p.post(0xbcb4a3, x, z, a, b, r * c, r * d, 12);
  timber.post(cinnabar, x, z, 1.1, y, r, r * .91, 16);
  for (const h of [1.16, y - .93, y - .72]) timber.post(ochre, x, z, h, h + .065, r * 1.055, r * 1.055, 16);
}
function lantern(b: Work, lamp: Work, x: number, y: number, z: number) {
  b.post(iron, x, z, y, y + .79, .021);
  lamp.post(0xd7391d, x, z, y - .37, y - .12, .19, .32, 12);
  lamp.beam(0xc22214, [x, y - .12, z], [x, y + .19, z], .32, .29, 12, false);
  lamp.post(0xda4124, x, z, y + .19, y + .36, .29, .17, 12);
  for (const h of [y - .42, y + .34]) b.post(ochre, x, z, h, h + .093, .18);
  b.post(cinnabar, x, z, y - .89, y - .4, .071, .031);
}
function gate() {
  const tile = new Work(), b = new Work(), gold = new Work(), p = new Work(), lamp = new Work();
  for (const s of [-1, 1]) {
    pillar(p, b, s * 5.65, 0, 10.44, .49);
    pillar(p, b, s * 8.28, 0, 7.28, .31);
    for (const t of [-1, 1]) {
      p.solid(0xada79b, s * 5.65, .02, t * 1.14, 1.18, 1.91, 1.21);
      p.beam(0xb1aa9c, [s * 5.65, 2.5, t * .3], [s * 5.65, .94, t * 1.61], .37, .55, 8);
      lantern(b, lamp, s * 4.17, 5.8, t * .61);
    }
    frieze(b, gold, s * 7.12, 6.31, 0, 3.2, .94);
    eaves(tile, b, s * 7.19, 7.48, 4.81, 3.55, 1.08);
  }
  for (const s of [-1, 1]) {
    b.at(0, 0, s === 1 ? 0 : pi); gold.at(0, 0, s === 1 ? 0 : pi);
    frieze(b, gold, 0, 7.26, -.46, 11.74, 1.03);
    frieze(b, gold, 0, 9.57, -.55, 12.35, 1.18);
    for (const x of row(15, 11.2)) {
      b.solid(cinnabar, x, 8.47, -.45, .131, 1.44, .17);
      b.solid(jade, x, 8.53, -.46, .46, .19, .24);
      gold.solid(ochre, x, 8.53, -.63, .27, .23, .12);
    }
    b.solid(indigo, 0, 8.66, -.87, 3.71, 1.61, .31);
    for (const t of [-1, 1]) {
      gold.solid(ochre, 0, 8.66 + t * .78, -1.04, 3.91, .12, .11);
      gold.solid(ochre, t * 1.89, 8.66, -1.04, .13, 1.68, .11);
      b.beam(jade, [t * 5.59, 5.06, -.29], [t * 3.73, 6.89, -.29], .18);
      gold.beam(ochre, [t * 5.59, 5.06, -.5], [t * 3.73, 6.89, -.5], .049);
    }
  }
  b.at();
  eaves(tile, b, 0, 10.72, 14.4, 6.85, 2.3);
  return group(made(tile.parts(), 'tiles'), made(b.parts(), 'paint'), made(p.parts(), 'stone'), made(gold.parts(), 'paint'), lights(lamp.parts(), 0xff401b),
    inscription('中華門', 3.21, 1.4, 0, 8.65, -1.12, '#ffd26f'), inscription('中華門', 3.21, 1.4, 0, 8.65, 1.12, '#ffd26f', pi));
}

function pavilion() {
  const tile = new Work(), b = new Work(), gold = new Work(), p = new Work(), lamp = new Work();
  for (let i = 0; i < 3; i++) p.solid(0xab9e8c, 0, -.95 + i * .163, 0, 11.5 - i * .48, 2.19, 6.69 - i * .51);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      pillar(p, b, s * 1.89, t * 1.86, 4.86, .193);
      pillar(p, b, s * 4.63, t * 1.51, 3.57, .145);
      lantern(b, lamp, s * 1.34, 3.11, t * 1.87);
    }
    eaves(tile, b, s * 3.58, 3.72, 3.95, 4.35, 1.06);
    p.solid(0x997052, s * 3.51, .86, 1.63, 2.51, .62, .37);
    for (let j = 0; j < 9; j++) b.solid(cinnabar, s * (2.3 + j * .297), 1.51, 1.62, .073, .74, .11);
    b.solid(cinnabar, s * 3.43, 1.92, 1.62, 2.84, .11, .16);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * pi / 2; b.at(0, 0, a); gold.at(0, 0, a);
    frieze(b, gold, 0, 4.02, -1.87, 4.03, .69);
    for (const s of [-1, 1]) {
      b.beam(jade, [s * 1.85, 2.86, -1.86], [s * .96, 3.78, -1.86], .114);
      gold.beam(ochre, [s * 1.85, 2.86, -1.99], [s * .96, 3.78, -1.99], .028);
    }
  }
  b.at();
  for (const z of [-1.5, 1.5]) for (const s of [-1, 1]) frieze(b, gold.at(), s * 3.28, 3.03, z, 2.88, .43);
  eaves(tile, b, 0, 4.94, 5.91, 5.78, 1.49);
  tile.post(ochre, 0, 0, 6.62, 7.25, .184, .022);
  return group(made(tile.parts(), 'tiles'), made(b.parts(), 'paint'), made(p.parts(), 'stone'), made(gold.parts(), 'paint'), lights(lamp.parts(), 0xff4219));
}
PIONEER.push(
  { name: 'Chinatown Gate', lat: 47.598357, lon: -122.327367, look: 270, clear: 5, body: [-1, 1].flatMap(s => [rect(1.82, 3.5, s * 5.65), rect(1.17, 1.17, s * 8.28)]), build: gate, move: warm },
  { name: 'Hing Hay Park pavilion', lat: 47.5986, lon: -122.325538, look: 270, clear: 5, body: [-1, 1].flatMap(s => [rect(3.32, .7, s * 3.28, 1.65), rect(.72, .72, s * 1.89, -1.86), rect(.58, .58, s * 4.63, -1.51)]), build: pavilion, move: warm }
);
