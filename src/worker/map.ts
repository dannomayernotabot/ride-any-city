import type { VectorTile, VectorTileFeature } from '@mapbox/vector-tile';
import { clamp, mix, tileAt, tileCorner, tileSize, toLocal } from '../shared/geo';
import { habitsNear } from './survey';
import type { MapAsk, MapName, MapPlace, MapSheet } from '../shared/types';
import type { Site } from './build';
import type { Pistes } from './pistes';
import { runsNear } from '../shared/ski';
import { within } from './pull';
import { mapTags, MapTiles } from './sources';
import { isWater } from './terrain';

type Tags = VectorTileFeature['properties'];
type Point = { x: number; y: number };
type Pin = Point & { text: string };
type Pen = OffscreenCanvasRenderingContext2D;
interface Square extends Point { tile: VectorTile; paint: boolean }
/** paths: the streets of a whole city in one stroke would hold up the worker, so they are laid in pieces. room: how many points the last piece still takes. */
interface Road { rank: number; width: number; kind: string; paths: Path2D[]; room: number }
const PIECE = 2500;
const RIVER = 9;
interface Street { text: string; rank: number; ref: boolean; line: Point[]; length: number; along: number[]; grade?: number }
const LAND = '#ece8df', GRASS = '#cbd9b1', WOOD = '#b3c797', WATER = '#9ac0ce', PAVED = '#f4f1ea';
const cover = new Map(Object.entries({ grass: GRASS, wood: WOOD, sand: '#eadfba', rock: '#dbd7cd', wetland: '#b9ceba', ice: '#f2f6f7', farmland: '#dfdfbc' }));
const green = new Set(['pitch', 'playground', 'cemetery', 'stadium', 'track', 'zoo', 'park', 'garden', 'recreation_ground', 'golf_course']);
/** The law protects more than nature: the middle of Paris, offices, the land of a tribe with its towns. */
const isNature = (q: Tags) => !/protected_area|historic|heritage|administration|engineers|aboriginal|reservation|military/i.test(`${q.class} ${q.name}`);
/** Which come first, how large they are written (4 to 0), and between which scales, in pixels per metre. */
const places = new Map<string, [order: number, size: number, from: number, to: number]>(Object.entries({
  city: [1, 3, 0, .5], town: [2, 3, 0, .8], suburb: [3, 0, .025, 9], island: [4, 1, .03, .5], village: [5, 1, .04, 9], quarter: [6, 0, .2, 9], neighbourhood: [7, 0, .2, 9], hamlet: [8, 1, .13, 9],
}));
const towns = new Set(['suburb', 'quarter', 'neighbourhood', 'town', 'village', 'hamlet']);
// Rank, half widths in metres (two-way and one-way), minimum width on paper.
const ways = new Map<string, number[]>(Object.entries({
  motorway: [7, 11, 6.6, 4.6], trunk: [6, 9, 6.4, 4.6], primary: [5, 7, 5.6, 4.4], secondary: [4, 6.3, 5.2, 3.8],
  tertiary: [3, 5.2, 4.4, 3.2], minor: [2, 4.1, 3.5, 2.4], busway: [2, 3.6, 2.6, 2.4], service: [1, 2.3, 2.1, 1.2],
  track: [1, 1.6, 1.6, 1.2], path: [0, 1.2, 1.2, .8], pier: [0, 2, 2, 2], rail: [-1, 0, 0, .9], transit: [-1, 0, 0, .9], ferry: [-2, 0, 0, 1],
}));
/** From how many pixels per metre on a road of this rank is shown, and named. */
const shownFrom = [.24, .4, .09, .05, 0, 0, 0, 0], namedFrom = [.4, .6, .42, .19, .09, .09, 0, 0];
const english = new Set(['us', 'ca', 'au', 'nz', 'gb', 'ie']);
const short = new Map(Object.entries({ Street: 'St', Avenue: 'Ave', Boulevard: 'Blvd', Road: 'Rd', Drive: 'Dr', Parkway: 'Pkwy', Highway: 'Hwy' }));
const compass = new Map(Object.entries({ North: 'N', Northeast: 'NE', East: 'E', Southeast: 'SE', South: 'S', Southwest: 'SW', West: 'W', Northwest: 'NW' }));
function shorten(name: string) {
  const words = name.split(/\s+/), last = words.length - 1;
  if (!last) return name;
  if (last >= 2) words[0] = compass.get(words[0]) ?? words[0];
  words[last] = compass.get(words[last]) ?? words[last];
  const end = /^(?:N|NE|E|SE|S|SW|W|NW)$/.test(words[last]) ? last - 1 : last;
  if (end) words[end] = short.get(words[end]) ?? words[end];
  return words.join(' ');
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const below = (q: Tags) => q.brunnel === 'tunnel' || Number(q.layer) < 0;
const distance2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
// A fill closes every outline by itself. closePath gets slower with each outline that is there already, up to five seconds for Paris.
function trace(path: Path2D, lines: Point[][]) {
  for (const line of lines) if (line.length) {
    path.moveTo(line[0].x, line[0].y);
    for (let j = 1; j < line.length; j++) path.lineTo(line[j].x, line[j].y);
  }
}

/** The sheets keep their own squares, so that a look at the whole city does not push out those of the streets around the rider. */
const kept = new MapTiles(24, true);
/** The finest squares of which a picture this large needs no more than about sixteen. Only the finest know the parks and the smaller neighbourhoods. */
function levelFor(site: Site, k: number, width: number, height: number) {
  for (let level = 14; level > 5; level--) { const s = tileSize(site.origin, level) * k; if (((width + 120)/s + 1) * ((height + 120)/s + 1) <= 16) return level; }
  return 5;
}
const squareAt = ({ origin: o }: Site, x: number, z: number, level: number) => [Math.floor((x / o.scale + o.x) * 2 ** level), Math.floor((z / o.scale + o.y) * 2 ** level)];
/** The worker builds streets as well. Whatever waits for it may go on between two steps of the picture. */
const pause = () => new Promise<void>(ok => { setTimeout(ok); });

async function squares(site: Site, a: MapAsk) {
  const k = a.k / a.dpr, level = levelFor(site, k, a.w / a.dpr, a.h / a.dpr), size = tileSize(site.origin, level), pad = 60 / k, right = a.x + a.w / a.k, bottom = a.z + a.h / a.k;
  const [l, t] = squareAt(site, a.x - pad, a.z - pad, level), [r, b] = squareAt(site, right + pad, bottom + pad, level), wanted: Omit<Square, 'tile'>[] = [], jobs: (() => Promise<VectorTile | null | undefined>)[] = [];
  for (let j = Math.max(0, t); j <= Math.min(b, 2 ** level - 1); j++) for (let i = l; i <= r; i++) {
    const [x, z] = tileCorner(site.origin, i, j, level);
    wanted.push({ paint: x + size > a.x && z + size > a.z && x < right && z < bottom, x: (x - a.x) * k, y: (z - a.z) * k });
    jobs.push(() => within(kept.get(level, i, j).then(tile => ({ tile })).catch(() => null), 8000).then(v => v?.tile));
  }
  // Six at a time leave lines free for the streets.
  const tiles: (VectorTile | null | undefined)[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < jobs.length) { const i = next++; tiles[i] = await jobs[i](); } }));
  // null: there is nothing on this square. undefined: it did not come.
  const all = wanted.flatMap((s, i): Square[] => tiles[i] === undefined ? [] : [{ ...s, tile: tiles[i] ?? { layers: {} } as VectorTile }]);
  if (!all.some(s => s.paint)) throw new Error('No map tiles arrived.');
  return { all, whole: all.length === jobs.length, size: size * k, level };
}

/** What the coarse grid knows about a cell. Water gets a number above one as soon as it is asked for. */
const SEA = 1, LAKE = -2, LAWN = -1;
// A four-pixel grid keeps shore tests off the canvas. Join water across tile boundaries.
class Mask {
  /** The numbers of the waters that are lakes. */ lakes = new Set<number>();
  private stride: number; private cells: Int32Array; private left: number; private top: number; private side: number;
  /** ox, oy: where the sheet lies on the paper of the whole city. The grid is tied to that paper, so that the next sheet decides the same. */
  constructor(tiles: Square[], size: number, private ox: number, private oy: number) {
    // Keep the rest of each lake too. Its name point can be far off the sheet. Close up a square is so large that the grid has to be coarser.
    const c = this.side = 4 * Math.ceil(size/2400), xs = tiles.map(t => t.x + ox), ys = tiles.map(t => t.y + oy);
    this.left = Math.floor(Math.min(...xs)/c) - 1; this.top = Math.floor(Math.min(...ys)/c) - 1;
    this.stride = Math.ceil((Math.max(...xs)+size)/c) - this.left + 1;
    this.cells = new Int32Array(this.stride * (Math.ceil((Math.max(...ys)+size)/c) - this.top + 1));
  }
  private index(x: number, y: number) {
    const i = Math.floor((x + this.ox) / this.side) - this.left;
    return i < 0 || i >= this.stride ? -1 : (Math.floor((y + this.oy) / this.side) - this.top) * this.stride + i;
  }
  at(x: number, y: number) { return this.cells[this.index(x, y)] ?? 0; }
  fill(rings: Point[][], value: number) {
    const cuts = new Map<number, number[]>(), n = this.stride, { side: c, ox, oy } = this;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      const start = Math.max(this.top+1, Math.ceil((Math.min(a.y, b.y) + oy) / c - .5)), end = Math.min(this.top+this.cells.length/n-1, Math.ceil((Math.max(a.y, b.y) + oy) / c - .5));
      for (let row = start; row < end; row++) {
        const x = a.x + ox + ((row + .5) * c - oy - a.y) * (b.x - a.x) / (b.y - a.y);
        const xs = cuts.get(row);
        if (xs) xs.push(x); else cuts.set(row, [x]);
      }
    }
    for (const [row, xs] of cuts) {
      xs.sort((a, b) => a - b);
      const base = (row - this.top) * n - this.left;
      for (let i = 1; i < xs.length; i += 2) {
        const left = Math.max(this.left+1, Math.round(xs[i-1] / c)), right = Math.min(this.left+n-1, Math.round(xs[i] / c));
        if (left < right) this.cells.fill(value, base + left, base + right);
      }
    }
  }
  water(x: number, y: number) {
    const i = this.index(x, y), cells = this.cells, n = this.stride;
    if (cells[i] === SEA || cells[i] === LAKE) {
      const kind = cells[i], id = i + 2, stack = [i], steps = [-1, 1, -n, n];
      cells[i] = id;
      if (kind === LAKE) this.lakes.add(id);
      while (stack.length) {
        const p = stack.pop()!;
        for (const step of steps) if (cells[p+step] === kind) { cells[p+step] = id; stack.push(p+step); }
      }
    }
    return cells[i] > 1 ? cells[i] : 0;
  }
  around(x: number, y: number, value: number) {
    let score = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (this.at(x + 10*i, y + 10*j) === value) score++;
    return score;
  }
  fits(x: number, y: number, width: number, height: number, id: number) {
    const c = this.side, right = x+width/2+7, bottom = y+height/2+7;
    for (let v = y-height/2-7; v < bottom+c; v += c) for (let u = x-width/2-7; u < right+c; u += c) if (this.at(Math.min(u, right), Math.min(v, bottom)) !== id) return false;
    return true;
  }
}

function roadFor(levels: Map<number, Map<string, Road>>, q: Tags, k: number) {
  const kind = String(q.class), way = ways.get(kind), under = below(q);
  if (!way || q.subclass === 'corridor' || (q.subclass === 'subway' && q.brunnel !== 'bridge')) return;
  const [rank, two, one, least] = way, layer = Math.max(Number(q.layer) || 0, +(q.brunnel === 'bridge')), ramp = +q.ramp === 1;
  // A freeway that ended at each tunnel would look broken from afar.
  if ((k < shownFrom[rank] && kind !== 'pier') || (under && (rank < 6 || ramp || k > .5))) return;
  const half = ramp ? 3 : q.subclass === 'pedestrian' ? 2.8 : q.subclass === 'steps' ? 1.4 : +q.oneway ? one : two;
  // From afar the lines get thinner, or the freeways would cover the city.
  const near = clamp(Math.log2(k / .025) / 4.5, 0, 1), min = least * mix(rank < 0 ? .7 : .4, 1, near) * (ramp ? mix(.5, 1, near) : 1);
  const width = Math.max(min, 2 * half * k), key = kind + width, height = under ? -9 : layer;
  let group = levels.get(height);
  if (!group) levels.set(height, group = new Map());
  let road = group.get(key);
  if (!road) group.set(key, road = under ? { rank: 0, width: width * .8, kind: 'tunnel', paths: [], room: 0 } : { rank, width, kind, paths: [], room: 0 });
  return road;
}
function lay(road: Road, lines: Point[][]) {
  for (const line of lines) {
    if (road.room <= 0) { road.paths.push(new Path2D()); road.room = PIECE; }
    trace(road.paths[road.paths.length-1], [line]); road.room -= line.length;
  }
}
async function roads(g: Pen, levels: Map<number, Map<string, Road>>) {
  for (const level of [...levels.keys()].sort((a, b) => a-b)) {
    await pause();
    const lines = [...levels.get(level)!.values()].sort((a, b) => a.rank-b.rank);
    let points = 0;
    for (const casing of [true, false]) for (const { paths, room, width, rank, kind } of lines) {
      if (casing && (rank <= 0 || width < 2)) continue;
      g.lineWidth = width + (casing ? 1.1 : 0);
      g.strokeStyle = casing ? (rank > 5 ? '#dcb680' : '#d2ccbf') : rank > 5 ? '#f7d193' : rank > 0 ? '#fff' :
        kind === 'pier' ? PAVED : kind === 'tunnel' ? '#efdcb9' : rank === 0 ? '#f8f5ef' : rank === -1 ? '#c9c2b4' : '#6b97aa';
      if (kind === 'ferry') g.setLineDash([4, 4]);
      for (const path of paths) {
        g.stroke(path);
        points += path === paths[paths.length-1] ? PIECE - room : PIECE;
        if (points >= PIECE) { points = 0; await pause(); }
      }
      if (kind === 'ferry') g.setLineDash([]);
    }
  }
}

type Kind = MapName['kind'];
const fonts: Record<Kind, [string, string, string]> = {
  sight: ['650 11.5px', '#14181f', '#fff'], stop: ['550 10.5px', '#14181f', '#fff'],
  area: ['650 10.5px', '#6d6559', LAND], water: ['italic 500 12px', '#2f6277', '#9ac0cecc'],
  park: ['550 10.5px', '#47703f', '#e3ead3'], street: ['500 10.5px', '#4a5160', '#fff'], ref: ['600 9.5px', '#4a5160', '#fff'],
};
/** Neighbourhoods are written in small capitals. Rank 1 to 4 of an area: village or island, airport, town, great city. */
const sizes: [string, number][] = [[fonts.area[0], 13], ['600 11.5px', 14], ['600 11px', 13], ['650 13px', 16], ['700 18px', 22]];
interface Label { text: string; kind: Kind; rank?: number; grade?: number; lines: string[]; widths: number[]; width: number; height: number; line: number; font: string }
interface Circle extends Point { r: number; gap: number }

class Names {
  readonly placed: MapName[] = [];
  private measured = new Map<string, Label>();
  private cells = new Map<number, Circle[]>();
  private seen = new Map<string, Point[]>();
  private k: number;
  constructor(private g: Pen, private a: MapAsk, private piste?: Pistes) {
    this.k = a.k / a.dpr;
    g.textAlign = 'center'; g.textBaseline = 'middle';
  }
  private font(kind: Kind, font: string, rank?: number) {
    this.g.font = font;
    if ('letterSpacing' in this.g) this.g.letterSpacing = kind === 'area' && !rank ? '0.08em' : '0px';
  }
  label(kind: Kind, text: string, rank?: number, grade?: number) {
    const key = kind + rank + '/' + (grade || 0) + ':' + text, known = this.measured.get(key);
    if (known) return known;
    const main = rank === 4 || rank === 5, [usual, line] = kind === 'area' ? sizes[rank ?? 0] : [fonts[kind][0], kind === 'ref' ? 16 : 13];
    // Close up the streets are wide enough for larger names.
    const face = kind !== 'street' ? usual : this.k > 1.4 ? main ? '550 12.5px' : '500 11.5px' : main ? '550 11px' : usual;
    const font = face + ' system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    this.font(kind, font, rank);
    const size = (t: string) => this.g.measureText(t).width;
    let lines = [text], width = size(text);
    if (width > (kind === 'water' ? 130 : 100) && kind !== 'street' && kind !== 'ref') {
      let best = Infinity;
      for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
        const left = text.slice(0, i), right = text.slice(i + 1), w = Math.max(size(left), size(right));
        if (w < best) { best = width = w; lines = [left, right.replace(/^[·|/–-] /, '')]; }
      }
    }
    const pad = kind === 'ref' ? 10 : grade && this.piste ? this.piste.signWidth(grade) : 0;
    const label = { text, kind, rank, grade, font, line, lines, widths: lines.map(t => size(t) + pad), width: width + pad, height: lines.length * line };
    this.measured.set(key, label);
    return label;
  }
  reserve(c: Circle) {
    const key = Math.floor(c.x / 48) * 65536 + Math.floor(c.y / 48), cell = this.cells.get(key);
    if (cell) cell.push(c); else this.cells.set(key, [c]);
  }
  private taken(x: number, y: number, r: number, gap: number) {
    const key = Math.floor(x / 48) * 65536 + Math.floor(y / 48);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cell = this.cells.get(key + i * 65536 + j);
      if (cell) for (const c of cell) {
        const space = c.gap ? Math.max(c.gap, gap) : 1;
        if ((x-c.x)**2 + (y-c.y)**2 < (r+c.r+space)**2) return true;
      }
    }
    return false;
  }
  keep() {
    for (const n of this.a.keep) this.put(this.label(n.kind, n.text, n.rank, n.grade), (n.x-this.a.x)*this.k, (n.z-this.a.z)*this.k, n.turn, n.side, n);
  }
  /** side: 1 for a name to the right of its dot, whose lines begin below each other, -1 for one to the left. */
  put(label: Label, x: number, y: number, turn = 0, side = 0, kept?: MapName) {
    const { a, g } = this, { text, kind, width, height, rank, line, lines, widths } = label, cos = Math.cos(turn), sin = Math.sin(turn);
    const dx = (width*Math.abs(cos) + height*Math.abs(sin))/2 + 2, dy = (width*Math.abs(sin) + height*Math.abs(cos))/2 + 2;
    if (x < -dx || x > a.w/a.dpr+dx || y < -dy || y > a.h/a.dpr+dy) return false;
    // The picture is a little larger than the window. A street may run out of it, but of any other name most has to be there.
    if (kind !== 'street' && kind !== 'ref' && Math.min(x, y, a.w/a.dpr-x, a.h/a.dpr-y) < 60) return false;
    // Quarters keep their distance from each other, whatever they are called. Tokyo has one for every block.
    const key = kind === 'area' ? '#' : fold(text), seen = this.seen.get(key), repeat = kind === 'area' ? 120 : kind === 'water' ? 1300 : 250;
    if (!kept && seen?.some(p => (x-p.x)**2 + (y-p.y)**2 < repeat*repeat)) return false;
    const gap = kind === 'street' && (rank ?? 0) <= 2 ? 14 : 9, r = line/2, circles: Circle[] = [];
    for (let j = 0; j < lines.length; j++) {
      const span = Math.max(0, widths[j] - 2*r + 2), count = Math.max(1, Math.ceil(span / 7)), down = (j - (lines.length-1)/2)*line, off = side*(widths[j]-width)/2;
      for (let i = 0; i <= count; i++) {
        const along = off + span * (i/count - .5), u = x + cos*along - sin*down, v = y + sin*along + cos*down;
        if (this.taken(u, v, r, gap)) return false;
        circles.push({ x: u, y: v, r, gap });
      }
    }
    for (const c of circles) this.reserve(c);
    if (seen) seen.push({ x, y }); else this.seen.set(key, [{ x, y }]);
    if (kind === 'area') this.seen.set('#' + fold(text), [{ x, y }]);
    this.placed.push(kept ?? { text, kind, x: a.x + x/this.k, z: a.z + y/this.k, turn, rank, side, grade: label.grade });
    const snap = (v: number) => Math.round(v * a.dpr) / a.dpr;
    g.save(); this.font(kind, label.font, rank);
    if (turn) { g.translate(x, y); g.rotate(turn); x = y = 0; }
    else x = snap(x - side*width/2);
    g.textAlign = side ? side > 0 ? 'left' : 'right' : 'center';
    if (label.grade && this.piste) {
      this.piste.sign(g, label.grade, x-width/2, y, turn);
      x += this.piste.signWidth(label.grade)/2;
    }
    if (kind === 'ref') {
      g.beginPath(); g.roundRect(snap(x-width/2), snap(y-height/2), width, height, 3);
      g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#c9c2b4'; g.stroke();
    }
    g.fillStyle = fonts[kind][1]; g.strokeStyle = fonts[kind][2]; g.lineWidth = 3;
    for (let i = 0; i < lines.length; i++) {
      const v = snap(y + (i - (lines.length-1)/2)*line);
      if (kind !== 'ref') g.strokeText(lines[i], x, v);
      g.fillText(lines[i], x, v);
    }
    g.restore();
    return true;
  }
  dot(x: number, y: number, small: boolean) {
    const { g } = this, r = small ? 2.8 : 3.6;
    this.reserve({ x, y, r: r + 1.5, gap: 0 });
    g.beginPath(); g.arc(x, y, r + .75, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#e0562f'; g.fill();
  }
  sight({ text, x, y }: Pin, small: boolean) {
    const l = this.label(small ? 'stop' : 'sight', text), dx = l.width/2 + (small ? 8 : 9), dy = l.height/2 + (small ? 9 : 10);
    for (const up of [0, -l.height*.7, l.height*.7]) for (const side of [1, -1]) if (this.put(l, x + side*dx, y + up, 0, side)) return true;
    return this.put(l, x, y-dy) || this.put(l, x, y+dy);
  }
  /** Whether something of the same name is written close by. */
  beside({ text, x, y }: Pin) { return !!this.seen.get('#' + fold(text))?.some(p => (x-p.x)**2 + (y-p.y)**2 < 200**2); }
  has(text: string) { return this.placed.some(n => n.kind === 'sight' && n.text === text); }
  /** Whether a dot has room here. */
  open(x: number, y: number) { return !this.taken(x, y, 5, 4); }
  near(kind: 'area' | 'park', { text, x, y }: Pin, rank?: number) {
    const l = this.label(kind, text, rank);
    if (this.put(l, x, y)) return;
    for (let r = 12; r <= (kind === 'area' ? 40 : 24); r += 12) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (this.put(l, x + r*Math.sin(a), y - r*Math.cos(a))) return;
    }
  }
}

// Work out both ends of each possible inscription, including bends between them.
function nameStreet(names: Names, s: Street, mask: Mask) {
  const { line, length, rank, ref, along } = s, label = names.label(ref ? 'ref' : rank === RIVER ? 'water' : 'street', s.text, rank, s.grade);
  // Let the symbol hang past the bend. The full inscription still reserves space.
  const width = label.width - (s.grade ? 14 : 0), half = width/2 + 2, step = s.grade ? 12 : 30;
  if (length < 2*half) return;
  function at(d: number) {
    let lo = 0, hi = line.length-1;
    while (hi > lo+1) { const mid = (lo+hi) >> 1; if (along[mid] < d) lo = mid; else hi = mid; }
    const a = line[lo], b = line[hi], t = (d-along[lo]) / (along[hi]-along[lo] || 1);
    return { x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t, hi };
  }
  const middle = length/2;
  for (let i = 0; i <= 2*Math.floor((middle-half)/step); i++) {
    const d = middle + (i % 2 ? -1 : 1)*Math.ceil(i/2)*step;
    const a = at(d-half), b = at(d+half), dx = b.x-a.x, dy = b.y-a.y, span = Math.hypot(dx, dy);
    if (span < width) continue;
    let straight = true;
    for (let i = a.hi; i < b.hi; i++) if (Math.abs((line[i].x-a.x)*dy - (line[i].y-a.y)*dx) > (s.grade ? 3 : 2.5)*span) { straight = false; break; }
    // Many a river of the map runs under the streets.
    const x = (a.x+b.x)/2, y = (a.y+b.y)/2, id = rank === RIVER && mask.water(x, y);
    // And a canal goes on as a line out on the sea.
    if (!straight || (rank === RIVER && !(id && mask.water(a.x, a.y) && mask.water(b.x, b.y) && (mask.lakes.has(id) || mask.around(x, y, id) < 65)))) continue;
    const angle = dx < 0 || (!dx && dy > 0) ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
    names.put(label, x, y, ref ? 0 : angle);
  }
}

/** id: the water it belongs to, or 0 for any part of the sea. A bay is only part of a larger water, so its name must stay within so many pixels. */
interface WaterName { text: string; line: Point[]; id: number; reach: number }
/** The square of the distance from a point to a line of points. */
function away(x: number, y: number, line: Point[]) {
  let best = Infinity, p = line[0];
  for (const q of line) {
    const dx = q.x-p.x, dy = q.y-p.y, t = clamp(((x-p.x)*dx + (y-p.y)*dy)/(dx*dx+dy*dy || 1), 0, 1);
    best = Math.min(best, (x-p.x-t*dx)**2 + (y-p.y-t*dy)**2);
    p = q;
  }
  return best;
}
function nameWater(names: Names, mask: Mask, waters: WaterName[], a: MapAsk) {
  if (!waters.length) return;
  const k = a.k / a.dpr, spots: (Pin & { score: number })[] = [];
  const start = (v: number) => Math.ceil(v*k/30)*30 - v*k;
  for (let y = start(a.z); y < a.h/a.dpr; y += 30) for (let x = start(a.x); x < a.w/a.dpr; x += 30) {
    const id = mask.water(x, y);
    if (!id) continue;
    let best = Infinity, text = '', off = 0;
    for (const w of waters) {
      if (w.id ? w.id !== id : mask.lakes.has(id)) continue;
      const d = away(x, y, w.line);
      if (d < best && d < w.reach**2) { best = d; text = w.text; off = Math.sqrt(d) / w.reach; }
    }
    if (!text) continue;
    const l = names.label('water', text);
    // In the open, but not far from where the map has the name.
    if (mask.fits(x, y, l.width, l.height, id)) spots.push({ x, y, text, score: mask.around(x, y, id) - 60*off });
  }
  spots.sort((a, b) => b.score - a.score);
  for (const p of spots) names.put(names.label('water', p.text), p.x, p.y);
}
/** The open map has no name for this one, which everybody in Seattle would miss. */
const puget = ({ origin }: Site) => [[47.93, -122.5], [47.8, -122.43], [47.7, -122.465], [47.6, -122.475], [47.55, -122.46], [47.4, -122.37]].map(([lat, lon]) => { const [x, y] = toLocal(origin, lat, lon); return { x, y }; });

/** The parks that Seattle looks for: where, and how many metres they reach. Only the finest squares have parks at all, and there only the square with the middle of one. */
const parksOf = ({ origin }: Site) => ([
  ['Golden Gardens', 47.6915, -122.4032, 450], ['Discovery Park', 47.6605, -122.415, 1650], ['Ballard Locks', 47.6668, -122.3972, 250], ['Carkeek Park', 47.7125, -122.3765, 600],
  ['Woodland Park', 47.6682, -122.346, 500], ['Ravenna Park', 47.6715, -122.3055, 450], ['Magnuson Park', 47.6815, -122.2565, 900], ['Matthews Beach', 47.6965, -122.2728, 250],
  ['Volunteer Park', 47.6303, -122.3152, 350], ['Arboretum', 47.637, -122.295, 900], ['Seattle Center', 47.6215, -122.351, 300], ['Jefferson Park', 47.569, -122.3085, 600],
  ['Seward Park', 47.556, -122.2505, 800], ['Lincoln Park', 47.531, -122.3955, 600], ['Alki Beach', 47.5795, -122.41, 900], ['Luther Burbank Park', 47.591, -122.2262, 450],
] as [string, number, number, number][]).map(([text, lat, lon, reach]) => { const [x, z] = toLocal(origin, lat, lon); return { text, x, z, reach }; });

/** Freeways by their number: I-5, SR 99. */
function numbered(q: Tags) {
  const text = String(q.ref).split(';')[0].trim();
  if (!/^us-/.test(String(q.network)) && !/^I \d/.test(text)) return text;
  const no = /\d+/.exec(text)?.[0];
  return no ? (q.network === 'us-interstate' || text[0] === 'I' ? 'I-' : q.network === 'us-highway' ? 'US ' : 'SR ') + no : text;
}

export async function drawMapSheet(site: Site, ask: MapAsk): Promise<MapSheet> {
  const [{ all, whole, size, level }, piste] = await Promise.all([squares(site, ask), runsNear(site.origin, site.region.snow)]);
  const fine = level === 14;
  const { w, h, dpr } = ask, width = w/dpr, height = h/dpr, k = ask.k/dpr, close = k > .3;
  // Without the graphics card, which needs half a second for the first thousand houses. The ride would stand still for so long.
  const canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.scale(dpr, dpr); g.lineCap = g.lineJoin = 'round';
  // Where a square is missing the picture stays clear. The edges lie on whole pixels, so that no line shows between two squares.
  const edge = (v: number) => Math.round(v * dpr) / dpr;
  g.fillStyle = LAND;
  for (const { x, y, paint } of all) if (paint) g.fillRect(edge(x), edge(y), edge(x+size) - edge(x), edge(y+size) - edge(y));
  const mask = new Mask(all, size, ask.x*k, ask.z*k), lakes: Point[][][] = [], levels = new Map<number, Map<string, Road>>();
  const areas: (Pin & { order: number; size: number })[] = [], parks: (Pin & { score: number })[] = [], waters: WaterName[] = [], streets: Street[] = [];
  const dots = ask.sights.map(s => ({ text: s.name, x: (s.x-ask.x)*k, y: (s.z-ask.z)*k, small: !!s.small }));
  const wanted = new Map(dots.map(p => [fold(p.text), { p, x: p.x, y: p.y, best: (400*k)**2 }]));

  function each(layer: string, labels: boolean, use: (q: Tags, type: number, read: () => Point[][], paint: boolean, mine: (p: Point) => boolean) => void, some = all) {
    for (const { tile, x, y, paint } of some) {
      const l = tile.layers[layer];
      if (!l || (!paint && !labels)) continue;
      const scale = size / l.extent, pad = labels ? 60 : 0;
      const partial = x < -pad || y < -pad || x+size > width+pad || y+size > height+pad;
      // Points close to an edge lie on both squares. Only one of them may count, or the next sheet decides otherwise.
      const mine = (p: Point) => p.x >= x && p.y >= y && p.x < x+size && p.y < y+size;
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        use(mapTags(f.properties), f.type, () => {
          if (partial && f.type !== 1 && layer !== 'water_name' && layer !== 'water') {
            const [left, top, right, bottom] = f.bbox();
            if (x+right*scale < -pad || y+bottom*scale < -pad || x+left*scale > width+pad || y+top*scale > height+pad) return [];
          }
          const lines = f.loadGeometry();
          for (const r of lines) for (const p of r) { p.x = x + p.x*scale; p.y = y + p.y*scale; }
          return lines;
        }, paint, mine);
      }
    }
  }

  // Vector tile holes run the opposite way to their outlines. Nonzero fill also keeps overlapping buffers solid.
  async function paint(layer: string, colour: (q: Tags) => string | undefined) {
    const paths = new Map<string, Path2D>();
    each(layer, layer === 'water', (q, type, read, visible) => {
      if (type !== 3) return;
      const fill = colour(q);
      if (!fill) return;
      const rings = read();
      if (!rings.length) return;
      // A harbour basin with a name of its own is no part of the sea around it.
      if (fill === WATER && q.class !== 'ocean') lakes.push(rings);
      else if (fill === WATER || fill === WOOD || fill === GRASS) mask.fill(rings, fill === WATER ? SEA : LAWN);
      if (!visible) return;
      let path = paths.get(fill);
      if (!path) paths.set(fill, path = new Path2D());
      trace(path, rings);
    });
    for (const [fill, path] of paths) { g.fillStyle = fill; g.fill(path); }
    await pause();
  }
  await paint('park', q => isNature(q) ? GRASS : undefined);
  await paint('landcover', q => cover.get(String(q.class)));
  await paint('landuse', q => green.has(String(q.class)) ? GRASS : undefined);
  await paint('water', q => isWater(q) ? WATER : undefined);
  for (const rings of lakes) mask.fill(rings, LAKE);
  if (k > .5) await paint('building', q => below(q) ? undefined : '#e3ded3');
  const winter = (kind: string, lines: Point[][]) => !piste || !['service','track','path'].includes(kind) ? lines : lines.flatMap(line =>
    piste.outside(line.flatMap(p => [p.x, p.y]), ask.x, ask.z, 1/k).map(points => {
      const result: Point[] = [];
      for (let i = 0; i < points.length; i += 2) result.push({ x: points[i], y: points[i+1] });
      return result;
    }));
  const runways = new Path2D();
  each('aeroway', false, (q, type, read) => { if (type === 2 && q.class === 'runway') trace(runways, read()); });
  for (const square of all) {
    const squaresAndPiers = new Path2D();
    each('transportation', false, (q, type, read) => {
      if (type === 3 && k > .15 && !below(q)) trace(squaresAndPiers, read());
      if (type !== 2) return;
      const road = roadFor(levels, q, k);
      if (!road) return;
      // Pavements and crossings would double every street in town. In a park the paths are the streets.
      const onFoot = q.class === 'path' && (q.subclass === 'footway' || q.subclass === 'steps');
      lay(road, winter(String(q.class), onFoot ? read().filter(r => { const p = r[r.length >> 1]; return mask.at(p.x, p.y) === LAWN; }) : read()));
    }, [square]);
    g.fillStyle = PAVED; g.fill(squaresAndPiers);
    await pause();
  }
  g.lineCap = 'butt'; g.lineWidth = Math.max(1.5, 45*k); g.strokeStyle = PAVED; g.stroke(runways); g.lineCap = 'round';
  piste?.draw(g, ask.x, ask.z, k, width, height);
  await roads(g, levels);
  await pause();
  if (ask.bare) return { picture: canvas.transferToImageBitmap(), names: [], whole, dots: [] };

  if (fine) each('poi', true, (q, type, read) => {
    if (type !== 1 || !q.name) return;
    const text = String(q.name).trim(), sight = wanted.size && wanted.get(fold(text));
    const park = (q.class === 'park' || q.class === 'garden') && Number(q.rank ?? 0) <= 20;
    if (!sight && !park) return;
    for (const r of read()) for (const p of r) {
      if (sight) {
        const d = distance2(sight, p);
        if (d <= sight.best) { sight.best = d; sight.p.x = p.x; sight.p.y = p.y; }
      } else if (park) parks.push({ text, x: p.x, y: p.y, score: mask.around(p.x, p.y, LAWN) });
    }
  });
  else if (k > .05) each('park', true, (q, type, read, _, mine) => {
    if (type === 1 && q.name && isNature(q)) for (const r of read()) for (const p of r) if (mine(p)) parks.push({ text: String(q.name), x: p.x, y: p.y, score: 100 - Number(q.rank ?? 90) });
  });
  if (!fine && k > .025) for (const { text, x, z } of parksOf(site)) parks.push({ text, x: (x-ask.x)*k, y: (z-ask.z)*k, score: 200 });
  each('place', true, (q, type, read, _, mine) => {
    const kind = places.get(String(q.class)), rank = Number(q.rank ?? 99), great = q.class === 'city' && rank <= 10;
    if (type !== 1 || !q.name || !kind || k < kind[2] || k > (great ? .35 : kind[3])) return;
    const text = String(q.name);
    for (const r of read()) for (const p of r) if (mine(p)) areas.push({ text: kind[1] ? text : text.toUpperCase(), x: p.x, y: p.y, size: great ? 4 : kind[1], order: (great ? 0 : kind[0])*100 + rank });
  });
  if (k > .03 && k < .8) each('aerodrome_label', true, (q, type, read, _, mine) => {
    if (type === 1 && q.name && q.iata && q.icao && (k > .08 || q.class === 'international')) for (const r of read()) for (const p of r) if (mine(p)) areas.push({ text: String(q.name), x: p.x, y: p.y, size: 2, order: 250 });
  });
  each('water_name', true, (q, type, read) => {
    if (!q.name || (type !== 1 && type !== 2)) return;
    const text = String(q.name), lake = q.class === 'lake';
    for (const line of read()) {
      if (type === 2) {
        const ids = new Set(line.map(p => mask.water(p.x, p.y)).filter(id => mask.lakes.has(id)));
        if (!lake) ids.add(0);
        for (const id of ids) waters.push({ text, line, id, reach: Math.max(lake ? 400 : 90, 1500*k) });
      }
      else for (const p of line) {
        const id = mask.water(p.x, p.y);
        // Many a dock in the sea is called a lake.
        if (id && (!lake || mask.lakes.has(id))) waters.push({ text, line: [p], id, reach: lake ? Infinity : Math.max(60, 250*k) });
      }
    }
  });
  waters.push({ text: 'Puget Sound', line: puget(site).map(p => ({ x: (p.x-ask.x)*k, y: (p.y-ask.z)*k })), id: 0, reach: 2600*k });
  await pause();
  function add(text: string, rank: number, ref: boolean, line: Point[], grade?: number) {
    const along = [0];
    for (let j = 1; j < line.length; j++) along.push(along[j-1] + Math.sqrt(distance2(line[j-1], line[j])));
    const length = along[along.length-1];
    if (length > 12) streets.push({ text, rank, ref, line, length, along, grade });
  }
  const abbreviate = english.has(site.region.cc);
  each('transportation_name', true, (q, type, read) => {
    if (type !== 2 || below(q)) return;
    const kind = String(q.class), rank = ways.get(kind)?.[0];
    if (rank === undefined || rank < 0 || kind === 'track' || kind === 'busway' || k < namedFrom[rank]) return;
    // Trails and piers have room for a name when one is close.
    if (!rank && k < 1 && q.subclass !== 'pedestrian') return;
    if (q.subclass === 'steps' || q.subclass === 'corridor' || q.subclass === 'platform') return;
    const ref = !!q.ref && rank >= 6 && !(q.name && close);
    if (!ref && (!q.name || (rank > 5 && k < .3))) return;
    let text = ref ? numbered(q) : String(q.name).split(';')[0].trim();
    // A bicycle lane is called after the street it runs in.
    if (!text || (kind === 'path' && /;|cycle ?(track|lane|path)|bike lane/i.test(String(q.name)))) return;
    // The street on top of a tunnel is not the tunnel.
    if (rank > 5 && /\btunnel$/i.test(text)) return;
    if (!ref && abbreviate) text = shorten(text);
    for (const line of winter(kind, read())) add(text, rank, ref, line);
  });
  if (piste && k > .15) for (const { name, kind, area, grade, p } of piste.within(ask.x, ask.z, width/k, height/k)) {
    if (!name || area || (kind !== 'run' && k < .5)) continue;
    const line: Point[] = [];
    for (let i = 0; i < p.length; i += 2) line.push({ x: (p[i]-ask.x)*k, y: (p[i+1]-ask.z)*k });
    add(name, 3, false, line, kind === 'run' || kind === 'nordic' ? grade : undefined);
  }
  each('waterway', true, (q, type, read) => {
    if (type !== 2 || !q.name || below(q) || (q.class !== 'river' && q.class !== 'canal')) return;
    for (const line of read()) add(String(q.name), RIVER, false, line);
  });
  await pause();

  const names = new Names(g, ask, piste), far = k < .09, shown = far ? [] : dots.filter(p => !p.small || k > .25);
  const nameAreas = () => {
    const said = new Map<string, Point[]>();
    for (const p of areas.sort((a, b) => a.order-b.order)) {
      // Mercer Island is a town and an island.
      const key = fold(p.text), others = said.get(key);
      if (others?.some(o => distance2(o, p) < (4000*k)**2)) continue;
      if (others) others.push(p); else said.set(key, [p]);
      names.near('area', p, p.size || undefined);
    }
    nameWater(names, mask, waters, ask);
  };
  const nameStreets = async (which: (s: Street) => boolean) => {
    // The canvas writes them only at the next pause, so a clock would not see how long that takes.
    let last = names.placed.length;
    for (const s of streets) if (which(s)) {
      nameStreet(names, s, mask);
      if (names.placed.length > last + 15) { last = names.placed.length; await pause(); }
    }
  };
  streets.sort((a, b) => b.rank - a.rank || b.length - a.length);
  for (const { x, y, small } of shown) names.dot(x, y, small || k < .25);
  // Nothing is written below the rider or the buttons.
  for (const [x, z, r] of ask.free) names.reserve({ x: (x-ask.x)*k, y: (z-ask.z)*k, r, gap: 0 });
  names.keep();
  if (!close) { nameAreas(); await nameStreets(s => s.ref); }
  for (const p of shown) if (!p.small) names.sight(p, false);
  // From afar only a sight whose name finds room has a dot.
  if (far) for (const p of dots) if (!p.small && (names.has(p.text) || (names.open(p.x, p.y) && names.sight(p, false)))) { names.dot(p.x, p.y, true); shown.push(p); }
  if (close) nameAreas();
  await pause();
  await nameStreets(s => !s.ref && s.rank >= 4);
  // A neighbourhood is often called after its park.
  for (const p of parks.sort((a, b) => b.score-a.score)) if (p.score > (k < .8 ? 8 : 1) && !names.beside(p)) names.near('park', p);
  for (const p of shown) if (p.small) names.sight(p, true);
  await pause();
  await nameStreets(s => !s.ref && s.rank < 4);
  if (close) await nameStreets(s => s.ref);
  return { picture: canvas.transferToImageBitmap(), names: names.placed, whole, dots: shown.map(p => ({ name: p.text, x: ask.x + p.x/k, z: ask.z + p.y/k })) };
}

/** Everything in units of the square, 0 to 1 across. */
interface Shape { q: Tags; type: number; lines: Point[][]; box: [number, number, number, number] }
/** The squares somebody pointed at last, taken apart. */
const apart = new Map<VectorTile, Map<string, Shape[]>>();
function shapesOf(tile: VectorTile, layer: string): Shape[] {
  let layers = apart.get(tile);
  if (!layers) {
    apart.set(tile, layers = new Map());
    if (apart.size > 6) apart.delete(apart.keys().next().value!);
  }
  const have = layers.get(layer), l = tile.layers[layer], out: Shape[] = [];
  if (have) return have;
  if (l) for (let i = 0; i < l.length; i++) {
    const f = l.feature(i), lines = f.loadGeometry(), box: Shape['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const line of lines) for (const p of line) {
      p.x /= l.extent; p.y /= l.extent;
      box[0] = Math.min(box[0], p.x); box[1] = Math.min(box[1], p.y); box[2] = Math.max(box[2], p.x); box[3] = Math.max(box[3], p.y);
    }
    out.push({ q: mapTags(f.properties), type: f.type, lines, box });
  }
  layers.set(layer, out);
  return out;
}
/** Whether a point lies in an outline and not in one of its holes. */
function has({ type, lines, box }: Shape, u: number, v: number) {
  if (type !== 3 || u < box[0] || v < box[1] || u > box[2] || v > box[3]) return false;
  let odd = false;
  for (const r of lines) for (let i = 0, j = r.length-1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if (a.y > v !== b.y > v && u < (b.x-a.x)*(v-a.y)/(b.y-a.y) + a.x) odd = !odd;
  }
  return odd;
}

/** What is at this point. k: as well as the picture at so many pixels per metre can tell. Without: as well as the map knows. rest: somebody points at it for a while, so it may take longer. */
export async function placeAt(site: Site, x: number, z: number, k?: number, rest = false): Promise<MapPlace> {
  let level = k ? clamp(Math.floor(Math.log2(site.origin.scale * k / 440)), 11, 14) : 14, tile: VectorTile | null = null;
  const get = (store: MapTiles, level: number) => { const [i, j] = squareAt(site, x, z, level); return store.get(level, i, j); };
  // The finest square knows every street and park. While it is on its way, the one of the picture has to do.
  if (level < 14 && (rest || k! > .18)) { tile = await within(get(kept, 14).catch(() => null), rest ? 5000 : 250); if (tile) level = 14; }
  tile ??= await get(k ? kept : site.tiles, level);
  const out: MapPlace = { wet: false, inside: false };
  if (!tile) return out;
  const read = (tile: VectorTile, level: number) => {
    const size = tileSize(site.origin, level), [i, j] = squareAt(site, x, z, level), [left, top] = tileCorner(site.origin, i, j, level), u = (x-left)/size, v = (z-top)/size;
    const shapes = (layer: string) => shapesOf(tile, layer);
    /** The points or lines of a layer, each with its distance in metres. */
    const each = (layer: string, type: number, use: (q: Tags, d: number, p: Point) => void) => {
      for (const s of shapes(layer)) if (s.type === type) for (const line of s.lines) use(s.q, Math.sqrt(away(u, v, line))*size, line[0]);
    };
    return { u, v, shapes, each };
  };
  const { u, v, shapes, each } = read(tile, level);
  const water = shapes('water').filter(s => isWater(s.q)), pool = water.find(s => has(s, u, v));
  // Nobody gets wet on a bridge or a pier.
  out.wet = !!pool && !shapes('transportation').some(s => has(s, u, v));
  if (out.wet) each('transportation', 2, (q, d) => { const way = ways.get(String(q.class)); if (way && way[0] >= 0 && (q.brunnel === 'bridge' || q.class === 'pier') && d < way[1]) out.wet = false; });
  // A drop on a lock wall must stay there even before the ride has loaded its floors.
  if (out.wet) {
    const [i, j] = squareAt(site, x, z, 14);
    if (i === 2621 && (j === 5717 || j === 5718)) {
      const { LAT, LON, inward, gateAt, floorAt } = await import('../landmarks/locks/plan');
      const [a, b] = toLocal(site.origin, LAT, LON), [u, v] = inward(x - a, z - b);
      if (!gateAt(u, v) && floorAt(u, v, Infinity, () => false, 0) !== undefined) out.wet = false;
    }
  }
  out.inside = shapes('building').some(s => !below(s.q) && has(s, u, v));

  const piste = await runsNear(site.origin, site.region.snow), hill = piste?.hill(x, z), run = piste?.at(x, z);
  let best = k ? clamp(12/k, 30, 90) : 30;
  each('transportation_name', 2, (q, d) => {
    const rank = ways.get(String(q.class))?.[0];
    if (rank === undefined || rank < 0 || below(q) || q.subclass === 'corridor' || q.subclass === 'platform' || (!q.name && !q.ref) || /\btunnel$/i.test(String(q.name))) return;
    // From afar nobody can point at a small one.
    if (k && k < .085 && rank < 4) return;
    // The street is a better answer than the path or the driveway beside it.
    if (hill && rank < 2) return;
    if (rank < 2) d += 6;
    if (d < best) { best = d; out.street = q.name ? String(q.name).split(';')[0].trim() : numbered(q); }
  });

  // As the ride does it: the nearest name, but one on the other shore is hardly ever the right one.
  let near = 2200;
  each('place', 1, (q, d, p) => {
    if (q.class === 'hamlet') d *= 1.5;
    if (!q.name || !towns.has(String(q.class)) || d >= near) return;
    let over = 0;
    if (!pool) for (let n = 1; n < 12; n++) if (water.some(s => has(s, mix(u, p.x, n/12), mix(v, p.y, n/12)))) over++;
    if (over*d/12 > 120) d += 1200;
    if (d < near) { near = d; out.area = String(q.name); }
  });
  const local = await habitsNear(...tileAt(site.origin, x, z))?.catch(() => undefined);
  for (const a of local?.areas ?? []) {
    const [ax, az] = toLocal(site.origin, a.lat, a.lon), d = Math.hypot(x - ax, z - az);
    if (d < near && d < a.reach) { near = d; out.area = a.name; }
  }
  // Where none is close, a wider square knows the city. A large one reaches farther than the small town beside it.
  const wide = out.area ? null : await within(get(kept, 11).catch(() => null), 3000);
  near = 30000;
  if (wide) read(wide, 11).each('place', 1, (q, d) => {
    const kind = String(q.class), great = Number(q.rank ?? 99) <= 4;
    if (!q.name || !(towns.has(kind) || kind === 'city' || kind === 'island') || (kind === 'suburb' && d > 4500)) return;
    d *= kind === 'city' ? (great ? .4 : .8) : kind === 'island' && great ? .6 : kind === 'hamlet' ? 2 : 1;
    if (d < near) { near = d; out.area = String(q.name); }
  });

  const grounds = [...shapes('landcover'), ...shapes('landuse').filter(s => green.has(String(s.q.class))), ...shapes('park')].filter(s => has(s, u, v));
  let close = Infinity;
  for (const s of grounds) if (green.has(String(s.q.subclass)) || green.has(String(s.q.class))) each('poi', 1, (q, d, p) => {
    const kind = String(q.class);
    // The park, not the flower bed or the tennis court in it.
    if (kind !== 'park') d += 1e4;
    if (q.name && d < close && (green.has(kind) || green.has(String(q.subclass))) && !/pitch|playground|track/.test(kind) && has(s, p.x, p.y)) { close = d; out.park = String(q.name); }
  });
  let part = 1;
  if (grounds.length && close > 1e4) for (const p of parksOf(site)) { const d = Math.hypot(x-p.x, z-p.z) / p.reach; if (d < part) { part = d; out.park = p.text; } }
  out.park ??= grounds.find(s => s.q.name && isNature(s.q))?.q.name as string | undefined;

  if (out.wet && pool!.q.class !== 'swimming_pool') {
    const sea = pool!.q.class === 'ocean', sound = Math.sqrt(away(x, z, puget(site)));
    let best = 3000;
    if (sea && sound < 3500) { best = Math.min(best, sound); out.water = 'Puget Sound'; }
    each('water_name', 2, (q, d) => { if (q.name && d < best && (q.class === 'lake') !== sea) { best = d; out.water = String(q.name); } });
    each('waterway', 2, (q, d) => { if (q.name && d < Math.min(best, 150) && !below(q)) { best = d; out.water = String(q.name); } });
    each('water_name', 1, (q, d, p) => { if (q.name && (sea ? d < Math.min(best, 400) : has(pool!, p.x, p.y))) { best = sea ? d : 0; out.water = String(q.name); } });
  }
  if (run?.name) { out.street = run.name; out.area = run.detail; out.park = undefined; }
  return out;
}
