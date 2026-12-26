// Packs lists of whole numbers small. A file is gzip; inside are the length of the head (4 bytes), the head as JSON {name: [how many numbers, how many bytes]}, then
// the lists one after another. A number is written in pieces of 7 bits, the lowest first; the sign is its lowest bit.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { SIZE } from './shape.mjs';

/** So many steps make up the side of a square: about 2.5 cm per step in Seattle. */
export const STEPS = 65536;
export class Pack {
  constructor(size = SIZE) { this.size = size; this.k = STEPS / size; }
  lists = new Map();
  empty = true;
  sizes = {};
  list(name) { let l = this.lists.get(name); if (!l) this.lists.set(name, (l = [])); return l; }
  /** Rings or lines: name.n says how long each is, name.x and name.z are the steps from point to point. */
  shapes(name, list) {
    const n = this.list(`${name}.n`), xs = this.list(`${name}.x`), zs = this.list(`${name}.z`);
    let px = 0, pz = 0, sx = 0, sz = 0;
    for (const p of list) {
      n.push(p.length);
      px = sx; pz = sz;
      p.forEach(([x, z], i) => { const u = Math.round(x * this.k), v = Math.round(z * this.k); xs.push(u - px); zs.push(v - pz); px = u; pz = v; if (!i) { sx = u; sz = v; } });
      this.empty = false;
    }
  }
  /** Things: x and z, and what else is known of each, one list for each kind of number. Sorted by place, so that steps are short. coarse: how many steps make one here. */
  spots(name, list, more = {}, coarse = 1) {
    const s = [...list].filter((o) => o.x >= 0 && o.z >= 0 && o.x < this.size && o.z < this.size).sort((a, b) => Math.floor(a.z / 50) - Math.floor(b.z / 50) || a.x - b.x), xs = this.list(`${name}.x`), zs = this.list(`${name}.z`);
    let px = 0, pz = 0;
    for (const o of s) { const u = Math.round((o.x * this.k) / coarse), v = Math.round((o.z * this.k) / coarse); xs.push(u - px); zs.push(v - pz); px = u; pz = v; this.empty = false; }
    for (const [k, f] of Object.entries(more)) { const l = this.list(`${name}.${k}`); for (const o of s) l.push(Math.round(f(o))); }
  }
  done() {
    const head = {}, parts = [];
    for (const [k, l] of this.lists) {
      const b = [];
      for (const v of l) { let u = v < 0 ? -v * 2 - 1 : v * 2; while (u > 127) { b.push((u & 127) | 128); u = Math.floor(u / 128); } b.push(u); }
      const buf = Buffer.from(b), z = zlib.gzipSync(buf, { level: 9 }).length, name = k.split('.')[0];
      head[k] = [l.length, buf.length];
      this.sizes[name] = (this.sizes[name] ?? 0) + z;
      parts.push(buf);
    }
    const h = Buffer.from(JSON.stringify(head)), n = Buffer.alloc(4);
    n.writeUInt32LE(h.length);
    return zlib.gzipSync(Buffer.concat([n, h, ...parts]), { level: 9 });
  }
}

/** Which squares there are, so that the game never asks for one in vain. */
export function indexOfSquares(dir) {
  const all = fs.readdirSync(dir).filter((f) => /^s-((streets|trees|heights)-\d+-\d+\.bin|book-\d+-\d+\.json)$/.test(f)).map((f) => f.slice(2, f.indexOf('.'))).sort();
  fs.writeFileSync(dir + 's-index.json', JSON.stringify(all));
}
