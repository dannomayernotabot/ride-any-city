import type { Board } from '../shared/types';
import { clamp, hash } from '../shared/geo';
import { CAST, DIRT, GRAVEL, GROWN, type Ground, HOUSE, type Mask, MESH, PAINT, PLAIN, ROAD, STAND, type Surf, WATER, WOOD } from './geom';
import { face, type Rim, type Spans } from './spans';
import { type Line, lineOf, type Names, spot, WHITE, yawOf } from './streets';
import { EXT, RAIL, type Way } from './ways';

// What stands along American highways and below them: signs over the lanes with the exits of the map, lamps, noise walls with ivy,
// walls where the road lies in a cut, the mouths of tunnels; cars and fences in the shade of a viaduct.

export interface Exit { x: number; z: number; /** Its number, like 164A. */ ref: string }
export interface Route { /** Like I-5. */ name: string; no: number; pts: number[] }
/** The end of a tunnel, and the way into it. */
export interface Mouth { x: number; z: number; dx: number; dz: number; half: number }
interface Site {
  lines: Line[]; bridges: Way[]; rims: Rim[]; spans: Spans; exits: Exit[]; routes: Route[]; mouths: Mouth[]; names: Names; g: Ground; mask: Mask;
  tx: number; ty: number; k: number; x0: number; z0: number; size: number; seed: number; deck: Surf; roof: Surf; use: Surf;
  props: { cars: number[]; lamps: number[]; posts: number[] };
}
interface High { l: Line; ramp: boolean; y(s: number): number; deck: boolean }

const GREEN = 0x0c5a3c, GREY = 0x8b9088, WALL = 0xa5a498, BAY = 2.7, /** Arrows, as letters and not as little pictures. */ ASIDE = '\u2197\ufe0e', DOWN = '\u2193\ufe0e';

/** A box: the middle of its foot, the direction of its length, and its length, width and height. */
function box(s: Surf, x: number, y: number, z: number, dx: number, dz: number, l: number, w: number, h: number, rgb: number, kind = PLAIN) {
  const X = (dx * l) / 2, Z = (dz * l) / 2, P = (-dz * w) / 2, Q = (dx * w) / 2;
  for (const e of [-1, 1]) {
    face(s, x - X + P * e, y, z - Z + Q * e, x + X + P * e, y, z + Z + Q * e, x + X + P * e, y + h, z + Z + Q * e, x - X + P * e, y + h, z - Z + Q * e, P * e, 0, Q * e, 0, l, 0, 0, h, h, rgb, kind);
    face(s, x + X * e - P, y, z + Z * e - Q, x + X * e + P, y, z + Z * e + Q, x + X * e + P, y + h, z + Z * e + Q, x + X * e - P, y + h, z + Z * e - Q, dx * e, 0, dz * e, 0, w, 0, 0, h, h, rgb, kind);
    const v = e > 0 ? y + h : y;
    face(s, x - X - P, v, z - Z - Q, x + X - P, v, z + Z - Q, x + X + P, v, z + Z + Q, x - X + P, v, z - Z + Q, 0, e, 0, 0, l, 0, 0, w, w, rgb, kind);
  }
}

export function furnishFreeways(site: Site): { boards: Board[]; solid: number[] } {
  const { lines, bridges, rims, spans, exits, routes, mouths, names, g, mask, tx, ty, k, x0, z0, size, seed, deck, roof, use, props } = site, boards: Board[] = [], solid: number[] = [];
  const high = (r: number) => r > 5 && r !== RAIL, all: High[] = [];
  for (const l of lines) if (high(l.rank) && l.len > 1) all.push({ l, ramp: l.half < 3.3, deck: false, y: (s) => { const q = spot(l, s); return g.height(q.x, q.z) + 0.06; } });
  for (const w of bridges) if (high(w.rank) && w.y) {
    const l = lineOf({ ...w, p: w.p.map((v, i) => v - (i % 2 ? ty : tx) * EXT) }, k), y = w.y;
    all.push({ l, ramp: w.half < 3.3, deck: true, y: (s) => { let i = 1; while (i < l.s.length - 1 && l.s[i] < s) i++; const t = clamp((s - l.s[i - 1]) / (l.s[i] - l.s[i - 1] || 1), 0, 1); return y[i - 1] + (y[i] - y[i - 1]) * t + 0.08; } });
  }
  if (!all.length) return { boards, solid };
  const inside = (x: number, z: number) => x > 0 && z > 0 && x < size && z < size, id = (x: number, z: number, c: number) => Math.floor(x / c) * 65536 + Math.floor(z / c);
  /** Where highways lie, on the ground or above it. */
  const paved = new Set<number>();
  for (const { l } of all) for (let s = 0; s <= l.len; s += 5) for (let o = -l.half - 3; o <= l.half + 3; o += 4) { const q = spot(l, s, o); paved.add(id(q.x, q.z, 6)); }

  signs();
  for (const h of all) if (!h.deck) { lamps(h); if (!h.ramp) for (const side of [-1, 1]) walls(h, side); }
  for (const m of mouths) mouth(m);
  shade();
  return { boards, solid };

  /** The name of the highway that runs through a point, and the way one goes on it. */
  function routeAt(x: number, z: number, dx: number, dz: number, reach = 12): string {
    let best = reach, out = '';
    for (const r of routes) for (let i = 2; i < r.pts.length; i += 2) {
      const ax = r.pts[i - 2], az = r.pts[i - 1], ux = r.pts[i] - ax, uz = r.pts[i + 1] - az, l = Math.hypot(ux, uz) || 1;
      if (Math.abs(ux * dx + uz * dz) < 0.8 * l) continue;
      const t = clamp(((x - ax) * ux + (z - az) * uz) / (l * l), 0, 1), d = Math.hypot(ax + ux * t - x, az + uz * t - z);
      // Odd numbers run north and south, even ones east and west.
      if (d < best) { best = d; out = `${r.name} ${r.no % 2 ? (dz < 0 ? 'NORTH' : 'SOUTH') : dx > 0 ? 'EAST' : 'WEST'}`; }
    }
    return out;
  }
  /** Follows a ramp to the street or the highway it leads to. */
  function leads(from: High, own: string): string {
    const seen = new Set([from]), next = [from];
    for (let n = 0; next.length && n < 14; n++) {
      const { l } = next.shift()!, q = spot(l, l.len - 0.01);
      const road = names.at(q.x, q.z, -q.dz, q.dx, 13) || names.at(q.x, q.z, q.dx, q.dz, 9);
      if (road) return road;
      for (const h of all) {
        const [ax, az] = h.l.p;
        if (!h.ramp || seen.has(h)) continue;
        // It goes on at the end of this one or leaves it halfway.
        let on = false; for (let i = 0; i < l.p.length && !on; i += 2) on = Math.hypot(ax - l.p[i], az - l.p[i + 1]) < 1.5;
        if (on) { seen.add(h); next.push(h); }
      }
      const r = routeAt(q.x, q.z, q.dx, q.dz, 9);
      if (r && r.split(' ', 1)[0] + r.split(' ')[1] !== own.split(' ', 1)[0] + own.split(' ')[1]) return r;
    }
    return '';
  }
  function signs() {
    const done = new Set<number>();
    for (const e of exits) {
      if (!inside(e.x, e.z) || done.has(id(e.x, e.z, 40))) continue;
      const ramp = all.find((h) => h.ramp && Math.hypot(h.l.p[0] - e.x, h.l.p[1] - e.z) < 3);
      // The carriageway that ends or goes on at the exit.
      let best: { h: High; s: number } | null = null, near = 9;
      for (const h of all) if (!h.ramp && h.l.oneway) for (let i = 0; i < h.l.s.length; i++) { const d = Math.hypot(h.l.p[i * 2] - e.x, h.l.p[i * 2 + 1] - e.z) - h.l.s[i] * 1e-4; if (d < near) { near = d; best = { h, s: h.l.s[i] }; } }
      if (!best) continue;
      const { h, s } = best, { l } = h, c = spot(l, s), name = ramp ? leads(ramp, routeAt(c.x, c.z, c.dx, c.dz)) : '';
      for (let at = Math.max(2, s - 70); at < Math.max(3, s - 5); at += 22) {
        const q = spot(l, at), y = h.y(at);
        if (!inside(q.x, q.z) || spans.over(q.x, q.z, 3) < y + 10 && spans.over(q.x, q.z, 3) > y + 1) continue;
        done.add(id(e.x, e.z, 40));
        gantry(l, at, y, e.ref, name, routeAt(q.x, q.z, q.dx, q.dz));
        break;
      }
    }
  }
  /** Two posts, a beam of steel tubes across the lanes, and the green boards on it. */
  function gantry(l: Line, s: number, y: number, ref: string, name: string, route: string) {
    const q = spot(l, s), wide = l.half + 1, ax = -q.dz, az = q.dx, top = y + 7.9;
    for (const e of [-1, 1]) {
      const p = spot(l, s, wide * e);
      box(deck, p.x, y - 0.4, p.z, q.dx, q.dz, 0.34, 0.34, 8.5, GREY); box(deck, p.x, y - 0.4, p.z, q.dx, q.dz, 0.9, 0.9, 0.9, WALL, STAND);
      props.posts.push(p.x + x0, p.z + z0, 0.45, 8);
    }
    for (const u of [0, 1.15]) for (const o of [-0.4, 0.4]) box(deck, q.x + q.dx * o, top - u, q.z + q.dz * o, ax, az, wide * 2, 0.1, 0.1, GREY);
    for (let o = -wide; o < wide; o += 1.2) for (const e of [-0.4, 0.4]) { const a = spot(l, s + e, o), b = spot(l, s + e, Math.min(wide, o + 1.2)), up = Math.round((o + wide) / 1.2) % 2; strut(a.x, top - (up ? 1.1 : 0), a.z, b.x, top - (up ? 0 : 1.1), b.z); }
    const board = (o: number, w: number, rows: [string, number][], tab = '') => {
      const h = rows.reduce((a, r) => a + r[1], 0), foot = y + 7.4 - h / 2, p = { x: q.x - q.dz * o - q.dx * 0.62, z: q.z + q.dx * o - q.dz * 0.62 }, put = (dx: number, up: number, bw: number, bh: number, text: string) => boards.push({ x: p.x - q.dz * dx - q.dx * 0.07 + x0, y: up, z: p.z + q.dx * dx - q.dz * 0.07 + z0, nx: -q.dx, nz: -q.dz, w: bw, h: bh, text });
      box(deck, p.x, foot - 0.05, p.z, ax, az, w + 0.1, 0.08, h + 0.1, 0xdfe4df); box(deck, p.x - q.dx * 0.01, foot, p.z - q.dz * 0.01, ax, az, w, 0.09, h, GREEN);
      let at = foot + h;
      for (const [text, tall] of rows) { at -= tall; put(0, at + tall / 2, w, tall, text); }
      if (tab) { const tw = 0.7 + tab.length * 0.19, dx = w / 2 - tw / 2; box(deck, p.x + ax * dx, foot + h + 0.05, p.z + az * dx, ax, az, tw + 0.08, 0.08, 0.66, 0xdfe4df); put(dx, foot + h + 0.37, tw, 0.58, tab); }
    };
    // The exit hangs over the right-hand lanes, the way straight on over the others.
    const text = name.toUpperCase() === name ? name : name.replace(/^(North|South|East|West|Northeast|Northwest|Southeast|Southwest) /, (m) => ({ north: 'N ', south: 'S ', east: 'E ', west: 'W ', northeast: 'NE ', northwest: 'NW ', southeast: 'SE ', southwest: 'SW ' })[m.trim().toLowerCase()]!).replace(/ Street\b/, ' St').replace(/ Avenue\b/, ' Ave').replace(/ Boulevard\b/, ' Blvd');
    const w = clamp(1.3 + text.length * 0.25, 2.8, 6.4), v = clamp(1.3 + route.length * 0.25, 2.8, 4.6);
    board(l.half + 0.4 - w / 2, w, text ? [[text, 0.95], [ASIDE, 0.8]] : [[ASIDE, 1.1]], `EXIT ${ref}`);
    if (route && w + v + 0.5 < l.half * 2 + 0.6) board(-l.half - 0.2 + v / 2, v, [[route, 0.95], [DOWN, 0.7]]);
  }
  /** A thin slanting bar. */
  function strut(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const l = Math.hypot(bx - ax, bz - az) || 1, px = (-(bz - az) / l) * 0.03, pz = ((bx - ax) / l) * 0.03;
    for (const e of [-1, 1]) face(deck, ax + px * e, ay - 0.03, az + pz * e, bx + px * e, by - 0.03, bz + pz * e, bx + px * e, by + 0.05, bz + pz * e, ax + px * e, ay + 0.05, az + pz * e, px * e, 0, pz * e, 0, l, 0, 0, 0.08, 0.08, GREY, PLAIN);
  }

  function lamps({ l, y }: High) {
    for (const side of l.oneway ? [1] : [-1, 1]) for (let s = 20 + side * 9; s < l.len - 4; s += 52) {
      const q = spot(l, s, side * (l.half + 1.1)), out = spot(l, s, side * (l.half + 2.4));
      if (!inside(q.x, q.z) || mask.at(out.x, out.z) & (ROAD | HOUSE | WATER) || spans.over(q.x, q.z, 1.5) < y(s) + 9) continue;
      props.lamps.push(q.x + x0, g.height(q.x, q.z), q.z + z0, yawOf(q.dz * side, -q.dx * side), -1); props.posts.push(q.x + x0, q.z + z0, 0.17, 9);
    }
  }

  /** Beside houses a wall against the noise, and in a cut one that holds the hill. */
  function walls({ l }: High, side: number) {
    const D = 4, off = l.half + 4.6, run: { x: number; z: number; y: number; h: number; dx: number; dz: number }[] = [];
    const end = () => {
      if (run.length > 6) for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], n = [-a.dz * side, a.dx * side], ivy = hash(seed + Math.floor(i / 11), Math.round(l.len) + side) < 0.55, kind = ivy ? GROWN : STAND, top = [Math.max(a.y, b.y) + Math.max(a.h, b.h)];
        for (const [e, o] of [[-1, 0], [1, 0.3]]) face(deck, a.x + n[0] * o, a.y - 0.6, a.z + n[1] * o, b.x + n[0] * o, b.y - 0.6, b.z + n[1] * o, b.x + n[0] * o, top[0], b.z + n[1] * o, a.x + n[0] * o, top[0], a.z + n[1] * o, n[0] * e, 0, n[1] * e, i * D, i * D + D, -0.6, -0.6, top[0] - b.y, top[0] - a.y, WALL, kind);
        face(deck, a.x, top[0], a.z, b.x, top[0], b.z, b.x + n[0] * 0.3, top[0], b.z + n[1] * 0.3, a.x + n[0] * 0.3, top[0], a.z + n[1] * 0.3, 0, 1, 0, i * D, i * D + D, 0, 0, 0.3, 0.3, WALL, CAST);
        // A post between two panels.
        box(deck, a.x + n[0] * 0.12, a.y - 0.6, a.z + n[1] * 0.12, a.dx, a.dz, 0.36, 0.5, top[0] - a.y + 0.72, 0x9b9a8f, STAND);
        solid.push(a.x, a.z, b.x, b.z);
      }
      run.length = 0;
    };
    for (let s = 2; s < l.len - 2; s += D) {
      const q = spot(l, s, side * off), far = (o: number) => spot(l, s, side * (off + o)), y = g.height(q.x, q.z);
      let shut = !inside(q.x, q.z) || [-1.6, 0, 1.4].some((o) => { const p = far(o); return mask.at(p.x, p.z) & (ROAD | HOUSE | WATER); }) || spans.over(q.x, q.z, 1) < y + 7, homes = 0;
      if (!shut) for (const o of [6, 12, 20, 28, 38]) { const p = far(o); if (paved.has(id(p.x, p.z, 6))) { shut = true; break; } if (mask.at(p.x, p.z) & HOUSE) homes++; }
      const c = spot(l, s), up = far(6), rise = g.height(up.x, up.z) - g.height(c.x, c.z), cut = rise > 1.8 ? Math.min(7.5, rise - (y - g.height(c.x, c.z)) + 0.9) : 0, h = shut ? 0 : Math.max(homes ? 4.2 : 0, Math.ceil(cut / 0.6) * 0.6);
      if (h > 1) run.push({ x: q.x, z: q.z, y, h, dx: q.dx, dz: q.dz }); else end();
    }
    end();
  }

  /** Where a highway goes below ground: a frame of concrete around the dark, with a planter on top. */
  function mouth({ x, z, dx, dz, half }: Mouth) {
    if (!inside(x, z)) return;
    const y = g.height(x, z), w = half + 0.9, px = -dz, pz = dx, at = (o: number, d: number): [number, number] => [x + px * o + dx * d, z + pz * o + dz * d], H = 5.6;
    for (const e of [-1, 1]) { const [ax, az] = at((w + 0.45) * e, 5); box(deck, ax, y - 1, az, dx, dz, 12, 0.9, H + 1, WALL, GROWN); }
    { const [ax, az] = at(0, 5); box(deck, ax, y + H, az, dx, dz, 12, w * 2 + 1.8, 1.7, WALL, CAST); box(deck, ax, y + H + 1.7, az, dx, dz, 11, w * 2 + 1.2, 0.5, 0x4c5a33, PLAIN); }
    // Lamps at the ceiling are all one sees of the inside.
    { const [ax, az] = at(-w, 1.4), [bx, bz] = at(w, 1.4); face(deck, ax, y - 0.5, az, bx, y - 0.5, bz, bx, y + H, bz, ax, y + H, az, -dx, 0, -dz, 0, w * 2, 0, 0, H, H, 0x0b0b0a, PLAIN); solid.push(ax, az, bx, bz); }
  }

  /** Parked cars, their bays and wire fences below the decks, where the ground is level and nothing else is there. */
  function shade() {
    const full = new Set<number>(), piers = new Set<number>(), bad = HOUSE | WATER | ROAD | WOOD;
    for (let i = 0; i < spans.posts.length; i += 4) for (const a of [-1.6, 0, 1.6]) for (const b of [-1.6, 0, 1.6]) piers.add(id(spans.posts[i] + a, spans.posts[i + 1] + b, 1.6));
    const line = (ax: number, az: number, bx: number, bz: number) => { const l = Math.hypot(bx - ax, bz - az), X = (-(bz - az) / l) * 0.05, Z = ((bx - ax) / l) * 0.05; g.drape(use, [ax + X, az + Z, ax - X, az - Z, bx - X, bz - Z, bx + X, bz + Z], WHITE, PAINT, 0.02); };
    const rough = (x: number, z: number) => hash(seed + 9, Math.floor(x / 90) * 977 + Math.floor(z / 90)) < 0.3;
    all.forEach(({ l, y, deck: up, ramp }, n) => {
      if (!up || ramp) return;
      // The photo shows the deck, not what lies below it: bare earth on slopes, and gravel along some stretches.
      for (let s = 0; s < l.len; s += 14) {
        const e = Math.min(l.len, s + 14), [a, b, c, d] = [spot(l, s, -l.half - 4), spot(l, e, -l.half - 4), spot(l, e, l.half + 4), spot(l, s, l.half + 4)], hs = [a, b, c, d].map((p) => g.height(p.x, p.z)), steep = Math.max(Math.abs(hs[0] - hs[3]) / (l.half * 2 + 8), Math.abs(hs[0] - hs[1]) / 14) > 0.07;
        if ((steep || rough(a.x, a.z)) && y(s) - hs[0] > 2.5) g.drape(use, [a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z], steep ? 0x6e6552 : 0x7d7a70, steep ? DIRT : GRAVEL, 0.03, undefined, true);
      }
      for (const side of [-1, 1]) {
        const mid = Math.max(2.9, l.half - 3.2), at = (s: number, o: number) => spot(l, s, side * (mid + o));
        let first = true;
        for (let s = 3; s + BAY < l.len - 2; s += BAY) {
          const q = at(s + BAY / 2, 0), h = g.height(q.x, q.z), a = at(s + BAY / 2, -2.5), b = at(s + BAY / 2, 2.5);
          const open = hash(seed + n * 3 + side, Math.floor(s / 38)) < 0.62 && inside(q.x, q.z) && !rough(q.x, q.z) && y(s) - h > 4.2 && [q, a, b].every((p) => !(mask.at(p.x, p.z) & bad) && !full.has(id(p.x, p.z, 2.2))) && !piers.has(id(q.x, q.z, 1.6)) && !piers.has(id(a.x, a.z, 1.6)) && !piers.has(id(b.x, b.z, 1.6)) && Math.abs(g.height(a.x, a.z) - g.height(b.x, b.z)) < 0.5 && Math.abs(g.height(at(s, 0).x, at(s, 0).z) - g.height(at(s + BAY, 0).x, at(s + BAY, 0).z)) < 0.3;
          if (!open) { first = true; continue; }
          for (const p of [q, a, b]) full.add(id(p.x, p.z, 2.2));
          for (const e of first ? [0, BAY] : [BAY]) { const c = at(s + e, -2.5), d = at(s + e, 2.5); line(c.x, c.z, d.x, d.z); }
          first = false;
          const r = hash(seed + n, Math.round(s * 10) + side);
          if (r > 0.6) continue;
          const nose = r < 0.42 ? 1 : -1, dx = -q.dz * side * nose, dz = q.dx * side * nose, S = Math.sin(yawOf(dx, dz)), C = -Math.cos(yawOf(dx, dz));
          props.cars.push(q.x + x0, h + 0.01, q.z + z0, yawOf(dx, dz) + (r - 0.3) * 0.08, Math.atan2(g.height(q.x + S * 1.4, q.z + C * 1.4) - g.height(q.x - S * 1.4, q.z - C * 1.4), 2.8), hash(seed + n * 7, Math.round(s) * 2 + side), Math.atan2(g.height(q.x - C * 0.8, q.z + S * 0.8) - g.height(q.x + C * 0.8, q.z - S * 0.8), 1.6));
        }
      }
    });
    // A fence below the edge of the deck, along some stretches and never across a street.
    for (const r of rims) if (high(r.rank) && r.tall > 4) {
      const len = Math.hypot(r.bx - r.ax, r.bz - r.az), n = Math.max(1, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const ax = r.ax + ((r.bx - r.ax) * i) / n, az = r.az + ((r.bz - r.az) * i) / n, bx = r.ax + ((r.bx - r.ax) * (i + 1)) / n, bz = r.az + ((r.bz - r.az) * (i + 1)) / n;
        if (hash(seed + 5, Math.floor(ax / 70) * 977 + Math.floor(az / 70)) > 0.45 || !inside(ax, az) || !inside(bx, bz) || [[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]].some(([x, z]) => mask.at(x, z) & (HOUSE | WATER | ROAD) || spans.over(x + r.nx * 3, z + r.nz * 3, 0) < g.height(x, z) + 3)) continue;
        const u = r.s + (len * i) / n, ya = g.height(ax, az), yb = g.height(bx, bz);
        face(roof, ax, ya, az, bx, yb, bz, bx, yb + 1.97, bz, ax, ya + 1.97, az, r.nx, 0, r.nz, u, u + len / n, 0, 0, 1.97, 1.97, GREY, MESH); solid.push(ax, az, bx, bz);
      }
    }
  }
}
