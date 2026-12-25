import type { VectorTile, VectorTileFeature } from '@mapbox/vector-tile';
import { clamp, tileAt, tileCorner, tileSize } from '../shared/geo';
import type { MapAsk, MapName, MapSheet } from '../shared/types';
import type { Site } from './build';
import { within } from './pull';
import { isWater } from './terrain';

type Tags = VectorTileFeature['properties'];
type Point = { x: number; y: number };
type Pin = Point & { text: string };
type Pen = OffscreenCanvasRenderingContext2D;
interface Square extends Point { tile: VectorTile; paint: boolean }
interface Road { rank: number; width: number; path: Path2D; kind: string }
const RIVER = 9;
interface Street { text: string; rank: number; ref: boolean; line: Point[]; length: number; along: number[] }
const LAND = '#ece8df', GRASS = '#cbd9b1', WOOD = '#b3c797', WATER = '#9ac0ce', PAVED = '#f4f1ea';
const cover = new Map(Object.entries({ grass: GRASS, wood: WOOD, sand: '#eadfba', rock: '#dbd7cd', wetland: '#b9ceba', ice: '#f2f6f7', farmland: '#dfdfbc' }));
const green = new Set(['pitch', 'playground', 'cemetery', 'stadium', 'track', 'zoo', 'park', 'garden', 'recreation_ground', 'golf_course']);
const towns = new Set(['suburb', 'quarter', 'neighbourhood', 'town', 'village', 'hamlet']);
// Rank, half widths in metres (two-way and one-way), minimum width on paper.
const ways = new Map<string, number[]>(Object.entries({
  motorway: [7, 11, 6.6, 4.6], trunk: [6, 9, 6.4, 4.6], primary: [5, 7, 5.6, 4.4], secondary: [4, 6.3, 5.2, 3.8],
  tertiary: [3, 5.2, 4.4, 3.2], minor: [2, 4.1, 3.5, 2.4], busway: [2, 3.6, 2.6, 2.4], service: [1, 2.3, 2.1, 1.2],
  track: [1, 1.6, 1.6, 1.2], path: [0, 1.2, 1.2, .8], pier: [0, 2, 2, 2], rail: [-1, 0, 0, .9], transit: [-1, 0, 0, .9], ferry: [-2, 0, 0, 1],
}));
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

async function squares(site: Site, a: MapAsk) {
  const k = a.k / a.dpr, size = tileSize(site.origin), pad = 60 / k;
  const [l, t] = tileAt(site.origin, a.x - pad, a.z - pad), [r, b] = tileAt(site.origin, a.x + a.w / a.k + pad, a.z + a.h / a.k + pad);
  const jobs: Promise<Square | null>[] = [];
  for (let j = t; j <= b; j++) for (let i = l; i <= r; i++) {
    const [x, z] = tileCorner(site.origin, i, j);
    const paint = x + size > a.x && z + size > a.z && x < a.x + a.w / a.k && z < a.z + a.h / a.k;
    jobs.push(within(site.tiles.get(14, i, j).catch(() => null), 8000).then(tile => tile && { tile, paint, x: (x - a.x) * k, y: (z - a.z) * k }));
  }
  const all = (await Promise.all(jobs)).filter((s): s is Square => !!s);
  if (!all.some(s => s.paint)) throw new Error('No map tiles arrived.');
  return { all, whole: all.length === jobs.length, size: size * k };
}

/** What the coarse grid knows about a cell. Water gets a number above one as soon as it is asked for. */
const SEA = 1, LAKE = -2, LAWN = -1;
// A four-pixel grid keeps shore tests off the canvas. Join water across tile boundaries.
class Mask {
  private stride: number; private cells: Int32Array; private left: number; private top: number;
  constructor(tiles: Square[], size: number) {
    // Keep the rest of each lake too. Its name point can be far off the sheet.
    const xs = tiles.map(t => t.x), ys = tiles.map(t => t.y);
    this.left = Math.floor(Math.min(...xs)/4) - 1; this.top = Math.floor(Math.min(...ys)/4) - 1;
    this.stride = Math.ceil((Math.max(...xs)+size)/4) - this.left + 1;
    this.cells = new Int32Array(this.stride * (Math.ceil((Math.max(...ys)+size)/4) - this.top + 1));
  }
  private index(x: number, y: number) {
    const i = Math.floor(x / 4) - this.left;
    return i < 0 || i >= this.stride ? -1 : (Math.floor(y / 4) - this.top) * this.stride + i;
  }
  at(x: number, y: number) { return this.cells[this.index(x, y)] ?? 0; }
  fill(rings: Point[][], value: number) {
    const cuts = new Map<number, number[]>(), n = this.stride;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      const start = Math.max(this.top+1, Math.ceil((Math.min(a.y, b.y) - 2) / 4)), end = Math.min(this.top+this.cells.length/n-1, Math.ceil((Math.max(a.y, b.y) - 2) / 4));
      for (let row = start; row < end; row++) {
        const x = a.x + (row * 4 + 2 - a.y) * (b.x - a.x) / (b.y - a.y);
        const xs = cuts.get(row);
        if (xs) xs.push(x); else cuts.set(row, [x]);
      }
    }
    for (const [row, xs] of cuts) {
      xs.sort((a, b) => a - b);
      const base = (row - this.top) * n - this.left;
      for (let i = 1; i < xs.length; i += 2) {
        const left = Math.max(this.left+1, Math.round(xs[i-1] / 4)), right = Math.min(this.left+n-1, Math.round(xs[i] / 4));
        if (left < right) this.cells.fill(value, base + left, base + right);
      }
    }
  }
  water(x: number, y: number) {
    const i = this.index(x, y), cells = this.cells, n = this.stride;
    if (cells[i] === SEA || cells[i] === LAKE) {
      const kind = cells[i], id = i + 2, stack = [i], steps = [-1, 1, -n, n];
      cells[i] = id;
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
    const left = Math.floor((x-width/2-7)/4), top = Math.floor((y-height/2-7)/4);
    for (let j = top; j <= (y+height/2+7)/4; j++) for (let i = left; i <= (x+width/2+7)/4; i++) if (this.at(i*4, j*4) !== id) return false;
    return true;
  }
}

function roadFor(levels: Map<number, Map<string, Road>>, q: Tags, k: number) {
  const kind = String(q.class), way = ways.get(kind);
  if (!way || q.subclass === 'corridor' || (q.subclass === 'subway' && q.brunnel !== 'bridge')) return;
  const [rank, two, one, min] = way, layer = Math.max(Number(q.layer) || 0, +(q.brunnel === 'bridge'));
  const half = +q.ramp === 1 ? 3 : q.subclass === 'pedestrian' ? 2.8 : q.subclass === 'steps' ? 1.4 : +q.oneway ? one : two;
  const width = Math.max(min, 2 * half * k), key = kind + width;
  let group = levels.get(layer);
  if (!group) levels.set(layer, group = new Map());
  let road = group.get(key);
  if (!road) group.set(key, road = { rank, width, kind, path: new Path2D() });
  return road.path;
}
function roads(g: Pen, levels: Map<number, Map<string, Road>>) {
  for (const level of [...levels.keys()].sort((a, b) => a-b)) {
    const lines = [...levels.get(level)!.values()].sort((a, b) => a.rank-b.rank);
    for (const casing of [true, false]) for (const { path, width, rank, kind } of lines) {
      if (casing && rank <= 0) continue;
      g.lineWidth = width + (casing ? 1.1 : 0);
      g.strokeStyle = casing ? (rank > 5 ? '#dcb680' : '#d2ccbf') : rank > 5 ? '#f7d193' : rank > 0 ? '#fff' :
        kind === 'pier' ? PAVED : rank === 0 ? '#f8f5ef' : rank === -1 ? '#c9c2b4' : '#6b97aa';
      if (kind === 'ferry') g.setLineDash([4, 4]);
      g.stroke(path);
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
interface Label { text: string; kind: Kind; rank?: number; lines: string[]; widths: number[]; width: number; height: number; font: string }
interface Circle extends Point { r: number; gap: number }

class Names {
  readonly placed: MapName[] = [];
  private measured = new Map<string, Label>();
  private cells = new Map<number, Circle[]>();
  private seen = new Map<string, Point[]>();
  private k: number;
  constructor(private g: Pen, private a: MapAsk) {
    this.k = a.k / a.dpr;
    g.textAlign = 'center'; g.textBaseline = 'middle';
  }
  private font(kind: Kind, font: string) {
    this.g.font = font;
    if ('letterSpacing' in this.g) this.g.letterSpacing = kind === 'area' ? '0.08em' : '0px';
  }
  label(kind: Kind, text: string, rank?: number) {
    const key = kind + rank + ':' + text, known = this.measured.get(key);
    if (known) return known;
    const face = kind === 'street' && (rank === 4 || rank === 5) ? '550 11px' : fonts[kind][0];
    const font = face + ' system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    this.font(kind, font);
    const size = (t: string) => this.g.measureText(t).width;
    let lines = [text], width = size(text);
    if (width > (kind === 'water' ? 130 : 100) && kind !== 'street' && kind !== 'ref') {
      let best = Infinity;
      for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
        const left = text.slice(0, i), right = text.slice(i + 1), w = Math.max(size(left), size(right));
        if (w < best) { best = width = w; lines = [left, right.replace(/^[·|/–-] /, '')]; }
      }
    }
    const pad = kind === 'ref' ? 10 : 0;
    const label = { text, kind, rank, font, lines, widths: lines.map(t => size(t) + pad), width: width + pad, height: pad ? 16 : lines.length * 13 };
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
    for (const n of this.a.keep) this.put(this.label(n.kind, n.text, n.rank), (n.x-this.a.x)*this.k, (n.z-this.a.z)*this.k, n.turn, n.side, n);
  }
  /** side: 1 for a name to the right of its dot, whose lines begin below each other, -1 for one to the left. */
  put(label: Label, x: number, y: number, turn = 0, side = 0, kept?: MapName) {
    const { a, g } = this, { text, kind, width, height, rank, lines, widths } = label, cos = Math.cos(turn), sin = Math.sin(turn);
    const dx = (width*Math.abs(cos) + height*Math.abs(sin))/2 + 2, dy = (width*Math.abs(sin) + height*Math.abs(cos))/2 + 2;
    if (x < -dx || x > a.w/a.dpr+dx || y < -dy || y > a.h/a.dpr+dy) return false;
    // Quarters keep their distance from each other, whatever they are called. Tokyo has one for every block.
    const key = kind === 'area' ? '#' : fold(text), seen = this.seen.get(key), repeat = kind === 'area' ? 120 : kind === 'water' ? 340 : 250;
    if (!kept && seen?.some(p => (x-p.x)**2 + (y-p.y)**2 < repeat*repeat)) return false;
    const gap = kind === 'street' && (rank ?? 0) <= 2 ? 14 : 9, r = height/lines.length/2, circles: Circle[] = [];
    for (let j = 0; j < lines.length; j++) {
      const span = Math.max(0, widths[j] - 2*r + 2), count = Math.max(1, Math.ceil(span / 7)), down = (j - (lines.length-1)/2)*13, off = side*(widths[j]-width)/2;
      for (let i = 0; i <= count; i++) {
        const along = off + span * (i/count - .5), u = x + cos*along - sin*down, v = y + sin*along + cos*down;
        if (this.taken(u, v, r, gap)) return false;
        circles.push({ x: u, y: v, r, gap });
      }
    }
    for (const c of circles) this.reserve(c);
    if (seen) seen.push({ x, y }); else this.seen.set(key, [{ x, y }]);
    this.placed.push(kept ?? { text, kind, x: a.x + x/this.k, z: a.z + y/this.k, turn, rank, side });
    const snap = (v: number) => Math.round(v * a.dpr) / a.dpr;
    g.save(); this.font(kind, label.font);
    if (turn) { g.translate(x, y); g.rotate(turn); x = y = 0; }
    else x = snap(x - side*width/2);
    g.textAlign = side ? side > 0 ? 'left' : 'right' : 'center';
    if (kind === 'ref') {
      g.beginPath(); g.roundRect(snap(x-width/2), snap(y-height/2), width, height, 3);
      g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#c9c2b4'; g.stroke();
    }
    g.fillStyle = fonts[kind][1]; g.strokeStyle = fonts[kind][2]; g.lineWidth = 3;
    for (let i = 0; i < lines.length; i++) {
      const v = snap(y + (i - (lines.length-1)/2)*13);
      if (kind !== 'ref') g.strokeText(lines[i], x, v);
      g.fillText(lines[i], x, v);
    }
    g.restore();
    return true;
  }
  sight({ text, x, y }: Pin, small: boolean) {
    const l = this.label(small ? 'stop' : 'sight', text), dx = l.width/2 + (small ? 8 : 9), dy = l.height/2 + (small ? 9 : 10);
    for (const up of [0, -l.height*.7, l.height*.7]) for (const side of [1, -1]) if (this.put(l, x + side*dx, y + up, 0, side)) return;
    this.put(l, x, y-dy) || this.put(l, x, y+dy);
  }
  near(kind: 'area' | 'park', { text, x, y }: Pin) {
    const l = this.label(kind, text);
    if (this.put(l, x, y)) return;
    for (let r = 12; r <= (kind === 'area' ? 40 : 24); r += 12) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (this.put(l, x + r*Math.sin(a), y - r*Math.cos(a))) return;
    }
  }
}

// Work out both ends of each possible inscription, including bends between them.
function nameStreet(names: Names, s: Street, mask: Mask) {
  const { line, length, rank, ref, along } = s, label = names.label(ref ? 'ref' : rank === RIVER ? 'water' : 'street', s.text, rank);
  const half = label.width/2 + 2;
  if (length < 2*half) return;
  function at(d: number) {
    let lo = 0, hi = line.length-1;
    while (hi > lo+1) { const mid = (lo+hi) >> 1; if (along[mid] < d) lo = mid; else hi = mid; }
    const a = line[lo], b = line[hi], t = (d-along[lo]) / (along[hi]-along[lo] || 1);
    return { x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t, hi };
  }
  const middle = length/2;
  for (let i = 0; i <= 2*Math.floor((middle-half)/30); i++) {
    const d = middle + (i % 2 ? -1 : 1)*Math.ceil(i/2)*30;
    const a = at(d-half), b = at(d+half), dx = b.x-a.x, dy = b.y-a.y, span = Math.hypot(dx, dy);
    if (span < label.width) continue;
    let straight = true;
    for (let i = a.hi; i < b.hi; i++) if (Math.abs((line[i].x-a.x)*dy - (line[i].y-a.y)*dx) > 2.5*span) { straight = false; break; }
    // Many a river of the map runs under the streets.
    if (!straight || (rank === RIVER && !(mask.water(a.x, a.y) && mask.water((a.x+b.x)/2, (a.y+b.y)/2) && mask.water(b.x, b.y)))) continue;
    const angle = dx < 0 || (!dx && dy > 0) ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
    names.put(label, (a.x+b.x)/2, (a.y+b.y)/2, ref ? 0 : angle);
  }
}

interface WaterName { text: string; line: Point[]; id: number }
function nameWater(names: Names, mask: Mask, waters: WaterName[], a: MapAsk) {
  if (!waters.length) return;
  const k = a.k / a.dpr, spots: (Pin & { score: number })[] = [];
  const start = (v: number) => Math.ceil(v*k/60)*60 - v*k;
  for (let y = start(a.z); y < a.h/a.dpr; y += 60) for (let x = start(a.x); x < a.w/a.dpr; x += 60) {
    const id = mask.water(x, y);
    if (!id) continue;
    let best = Infinity, text = '';
    for (const w of waters) {
      if (w.id && w.id !== id) continue;
      let p = w.line[0];
      for (const q of w.line) {
        const dx = q.x-p.x, dy = q.y-p.y, t = clamp(((x-p.x)*dx + (y-p.y)*dy)/(dx*dx+dy*dy || 1), 0, 1);
        const d = (x-p.x-t*dx)**2 + (y-p.y-t*dy)**2;
        if (d < best) { best = d; text = w.text; }
        p = q;
      }
    }
    if (!text) continue;
    const l = names.label('water', text);
    if (mask.fits(x, y, l.width, l.height, id)) spots.push({ x, y, text, score: mask.around(x, y, id) });
  }
  spots.sort((a, b) => b.score - a.score);
  for (const p of spots) names.put(names.label('water', p.text), p.x, p.y);
}

export async function drawMapSheet(site: Site, ask: MapAsk): Promise<MapSheet> {
  const { all, whole, size } = await squares(site, ask);
  const { w, h, dpr } = ask, width = w/dpr, height = h/dpr, k = ask.k/dpr;
  // Without the graphics card, which needs half a second for the first thousand houses. The ride would stand still for so long.
  const canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = LAND; g.fillRect(0, 0, w, h);
  g.scale(dpr, dpr); g.lineCap = g.lineJoin = 'round';
  const mask = new Mask(all, size), lakes: Point[][][] = [], levels = new Map<number, Map<string, Road>>();
  const areas: (Pin & { rank: number })[] = [], parks: (Pin & { score: number })[] = [], waters: WaterName[] = [], streets: Street[] = [];
  const dots = ask.sights.map(s => ({ text: s.name, x: (s.x-ask.x)*k, y: (s.z-ask.z)*k, small: !!s.small }));
  const wanted = new Map(dots.map(p => [fold(p.text), { p, x: p.x, y: p.y, best: (400*k)**2 }]));

  function each(layer: string, labels: boolean, use: (q: Tags, type: number, read: () => Point[][], paint: boolean) => void) {
    for (const { tile, x, y, paint } of all) {
      const l = tile.layers[layer];
      if (!l || (!paint && !labels)) continue;
      const scale = size / l.extent, pad = labels ? 60 : 0;
      const partial = x < -pad || y < -pad || x+size > width+pad || y+size > height+pad;
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i);
        use(f.properties, f.type, () => {
          if (partial && f.type !== 1 && layer !== 'water_name' && layer !== 'water') {
            const [left, top, right, bottom] = f.bbox();
            if (x+right*scale < -pad || y+bottom*scale < -pad || x+left*scale > width+pad || y+top*scale > height+pad) return [];
          }
          const lines = f.loadGeometry();
          for (const r of lines) for (const p of r) { p.x = x + p.x*scale; p.y = y + p.y*scale; }
          return lines;
        }, paint);
      }
    }
  }

  // Vector tile holes run the opposite way to their outlines. Nonzero fill also keeps overlapping buffers solid.
  function paint(layer: string, colour: (q: Tags) => string | undefined) {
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
  }
  paint('park', () => GRASS);
  paint('landcover', q => cover.get(String(q.class)));
  paint('landuse', q => green.has(String(q.class)) ? GRASS : undefined);
  paint('water', q => isWater(q) ? WATER : undefined);
  for (const rings of lakes) mask.fill(rings, LAKE);
  paint('building', q => below(q) ? undefined : '#e3ded3');
  const squaresAndPiers = new Path2D();
  each('transportation', false, (q, type, read) => {
    if (below(q)) return;
    if (type === 3) trace(squaresAndPiers, read());
    if (type !== 2) return;
    const path = roadFor(levels, q, k);
    if (!path) return;
    // Pavements and crossings would double every street in town. In a park the paths are the streets.
    const onFoot = q.class === 'path' && (q.subclass === 'footway' || q.subclass === 'steps');
    trace(path, onFoot ? read().filter(r => { const p = r[r.length >> 1]; return mask.at(p.x, p.y) === LAWN; }) : read());
  });
  g.fillStyle = PAVED; g.fill(squaresAndPiers); roads(g, levels);

  each('poi', true, (q, type, read) => {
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
  each('place', true, (q, type, read) => {
    if (type === 1 && q.name && towns.has(String(q.class))) for (const r of read()) for (const p of r) areas.push({ text: String(q.name).toUpperCase(), x: p.x, y: p.y, rank: (q.class === 'neighbourhood' ? 200 : q.class === 'quarter' ? 100 : 0) + Number(q.rank ?? 99) });
  });
  each('water_name', true, (q, type, read) => {
    if (!q.name || (type !== 1 && type !== 2)) return;
    const text = String(q.name);
    for (const line of read()) {
      if (type === 2) waters.push({ text, line, id: 0 });
      else for (const p of line) {
        const id = mask.water(p.x, p.y);
        if (id) waters.push({ text, line: [p], id });
      }
    }
  });
  function add(text: string, rank: number, ref: boolean, line: Point[]) {
    const along = [0];
    for (let j = 1; j < line.length; j++) along.push(along[j-1] + Math.sqrt(distance2(line[j-1], line[j])));
    const length = along[along.length-1];
    if (length > 12) streets.push({ text, rank, ref, line, length, along });
  }
  const abbreviate = english.has(site.region.cc);
  each('transportation_name', true, (q, type, read) => {
    if (type !== 2 || below(q)) return;
    const kind = String(q.class), rank = ways.get(kind)?.[0];
    if (rank === undefined || rank < 0 || kind === 'track' || kind === 'busway' || (!rank && (kind !== 'path' || q.subclass !== 'pedestrian'))) return;
    if (q.subclass === 'steps' || q.subclass === 'corridor' || q.subclass === 'cycleway' || q.subclass === 'platform') return;
    const ref = !q.name && rank >= 6 && !!q.ref;
    if (!q.name && !ref) return;
    let text = String(q.name || q.ref).split(';')[0].trim();
    if (!text || (kind === 'path' && String(q.name).includes(';'))) return;
    // The street on top of a tunnel is not the tunnel.
    if (rank > 5 && /\btunnel$/i.test(text)) return;
    if (ref && (/^us-/.test(String(q.network)) || /^I \d/.test(text))) {
      const no = /\d+/.exec(text)?.[0];
      if (no) text = (q.network === 'us-interstate' || text[0] === 'I' ? 'I-' : q.network === 'us-highway' ? 'US ' : 'SR ') + no;
    } else if (!ref && abbreviate) text = shorten(text);
    for (const line of read()) add(text, rank, ref, line);
  });

  each('waterway', true, (q, type, read) => {
    if (type !== 2 || !q.name || below(q) || (q.class !== 'river' && q.class !== 'canal')) return;
    for (const line of read()) add(String(q.name), RIVER, false, line);
  });

  const names = new Names(g, ask);
  for (const { x, y, small } of dots) {
    const r = small ? 2.8 : 3.6;
    names.reserve({ x, y, r: r + 1.5, gap: 0 });
    g.beginPath(); g.arc(x, y, r + .75, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#e0562f'; g.fill();
  }
  names.keep();
  // What is written now shall not lie below the rider or the buttons.
  for (const [x, z, r] of ask.free) names.reserve({ x: (x-ask.x)*k, y: (z-ask.z)*k, r, gap: 0 });
  for (const p of dots) if (!p.small) names.sight(p, false);
  for (const p of areas.sort((a, b) => a.rank-b.rank)) names.near('area', p);
  nameWater(names, mask, waters, ask);
  streets.sort((a, b) => b.rank - a.rank || b.length - a.length);
  for (const s of streets) if (!s.ref && s.rank >= 4) nameStreet(names, s, mask);
  for (const p of dots) if (p.small) names.sight(p, true);
  for (const p of parks.sort((a, b) => b.score-a.score)) if (p.score > 1) names.near('park', p);
  for (const s of streets) if (!s.ref && s.rank < 4) nameStreet(names, s, mask);
  for (const s of streets) if (s.ref) nameStreet(names, s, mask);
  return { picture: canvas.transferToImageBitmap(), names: names.placed, whole };
}
