import './map.css';
import { say } from './guide';
import { MapSearch } from './mapsearch';
import type { Stop } from './places';
import { clamp, tileSize, toLocal } from './shared/geo';
import { varied } from './shared/locals';
import type { MapAsk, MapPlace, MapSheet } from './shared/types';
import type { World } from './world';

// The large map: it grows out of the round one, can be moved and zoomed, and a click on it drops the rider in at that point.
// It is made of whole pictures, painted by a worker for one piece of the city at one scale. Until the right one is there, the last ones are stretched.

export interface MapRide { world: World; x: number; z: number; yaw: number; find(name: string): { x: number; z: number } | undefined }
export interface MapActs { at(): MapRide | null; sights(): Stop[] | null; here(): { lat: number; lon: number; miles: boolean } | null; opened(open: boolean): void; firstMap(): boolean; drop(x: number, z: number, result?: Stop): void; jump(s: Stop): void; /** Looks for a text among all the cities. */ world(text: string): void }
/** The middle in metres, and CSS pixels for each metre. */
interface View { x: number; z: number; k: number }
/** far: the whole surroundings, always at the bottom. rough: a quick picture for while the map moves. sharp: what one looks at. */
type Kind = 'far' | 'rough' | 'sharp';
interface Sheet { kind: Kind; canvas: HTMLCanvasElement; x: number; z: number; /** CSS pixels for each metre at its own scale. */ k: number; dpr: number; names: MapSheet['names']; dots: MapSheet['dots']; list: Stop[] | null; /** When to ask again for what did not arrive. */ until: number }

/** Metres across the longer side of the window: closest, farthest. And how far from the rider the map goes. */
const NEAR = 400, FAR = 40000, REACH = 34000;
/** Pixels of a sharp picture. More would need more memory than the city around it. */
const MOST = 5.7e6;
const $ = (id: string) => document.getElementById(id)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, about: Record<string, string>, ...inside: Element[]) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in about) e.setAttribute(k, about[k]); e.append(...inside); return e; };
const set = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
const discard = (s: Sheet) => { s.canvas.remove(); s.canvas.width = s.canvas.height = 0; };
const touch = matchMedia('(pointer: coarse)').matches;

function button(name: string, icon: string, press: () => void) {
  const b = el('button');
  b.type = 'button'; b.setAttribute('aria-label', name); b.append(svg('svg', {}, svg('use', { href: `#i-${icon}` }))); b.onclick = press;
  // A click must not leave the keyboard there, or the space bar would press the button again.
  b.onmousedown = (e) => e.preventDefault();
  return b;
}
function build(map: BigMap, find: HTMLElement) {
  const box = el('section'), dim = el('div', 'dim'), lift = el('div', 'lift'), card = el('div', 'card'), land = el('div', 'land'), drift = el('div', 'drift'), about = el('div', 'about'), pin = el('div', 'pin');
  box.id = 'bigmap'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Map');
  land.tabIndex = -1; land.setAttribute('aria-label', 'Map. The arrow keys move it, plus and minus zoom, Enter drops you in.');
  const point = svg('polygon', { points: '0,-11.25 7.65,9 0,4.5 -7.65,9' }), arrow = svg('svg', { viewBox: '-22 -22 44 44', 'aria-hidden': 'true' }, point);
  drift.append(arrow); land.append(drift);
  const say = el('p', 'say'), close = button('Close the map', 'close', () => map.close()), tools = el('div', 'tools'), zoom = el('div'), foot = el('footer'), scale = el('span', 'scale');
  close.className = 'shut';
  zoom.append(button('Zoom in', 'plus', () => map.zoom(1.7)), button('Zoom out', 'minus', () => map.zoom(1 / 1.7)));
  tools.append(button('Back to me', 'here', () => map.home()), zoom);
  for (const [name, href] of [['© OpenStreetMap', 'https://www.openstreetmap.org/copyright'], ['© OpenMapTiles', 'https://openmaptiles.org']]) { const a = el('a', '', name); a.href = href; a.target = '_blank'; a.rel = 'noopener'; foot.append(a); }
  foot.prepend(scale);
  about.append(el('strong'), el('span')); about.hidden = pin.hidden = true;
  card.append(land, say, find, close, tools, foot, about); box.append(dim, lift, card, pin); document.body.append(box);
  dim.onclick = () => map.close();
  return { box, dim, lift, card, land, drift, arrow, point, about, pin, scale, say, rest: [find, say, close, tools, foot] };
}

function scaleBar(bar: HTMLElement, px: number, miles: boolean) {
  const unit = miles ? .3048 : 1, lengths = miles ? [50, 100, 200, 300, 500, 1000, 1320, 2640, 5280, 10560, 26400, 52800] : [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  const n = lengths.find((v) => v * unit * px >= 52) ?? lengths.at(-1)!;
  bar.style.width = `${n * unit * px}px`;
  set(bar, miles ? (n >= 1320 ? `${n / 5280} mi`.replace('0.25', '¼').replace('0.5', '½') : `${n.toLocaleString('en-US')} ft`) : n >= 1000 ? `${n / 1000} km` : `${n} m`);
}

export class BigMap {
  open = false;
  private search: MapSearch; private ui: ReturnType<typeof build>; private world: World | null = null;
  private view: View = { x: 0, z: 0, k: 1 }; private wide = 1; private high = 1; private left = 0; private top = 0;
  /** Where the rider stood when the map was opened: the middle of all that can be reached. */ private middle = { x: 0, z: 0 };
  private sheets: Sheet[] = []; private motion: Animation[] = [];
  private tick = 0; private time = 0; private moved = 0; private dirty = true;
  /** The scale it is on the way to, and the point of the window that stays where it is. */ private aim: { k: number; x: number; y: number } | null = null;
  /** The way to the rider, or to a place that was looked up. */ private glide: { from: View; to?: View; t: number; /** What comes after it. */ then?: () => void } | null = null;
  /** How fast it rolls on after it was let go, in pixels per second. */ private roll: [number, number] | null = null;
  private fingers = new Map<number, { x: number; y: number }>(); private press: { x: number; y: number; time: number; moved: boolean; /** There was a second finger. */ two: boolean } | null = null; /** Of one finger alone. */ private trail: { x: number; y: number; time: number }[] = [];
  private keys = new Set<string>();
  /** The point that the label speaks of, and whether the keyboard put it there. */ private over: { x: number; y: number; middle?: boolean } | null = null;
  private asking = false; private waiting = 0; /** What is on its way for this opening of the map. */ private pending = new Set<Kind>(); private retry = 0;
  private still = false; /** When the first click counts. */ private ready = 0;
  /** What lies on top of the map: the buttons and the lines of text. */ private covers: { x: number; y: number; w: number; h: number }[] = [];

  constructor(private act: MapActs) {
    this.search = new MapSearch({ ...act, sights: () => [...(act.sights() ?? []), ...(this.world?.pistes?.stops ?? [])], visit: (s) => this.visit(s) }, REACH);
    this.ui = build(this, this.search.box);
    const { land, box, say } = this.ui;
    const read = () => { if (!say.hidden) { say.hidden = true; this.cover(); } };
    box.addEventListener('pointerdown', read);
    box.addEventListener('input', read);
    land.onpointerdown = this.down; land.onpointermove = this.move; land.onpointerup = land.onpointercancel = this.up;
    land.onpointerleave = () => { if (!this.press) this.look(null); };
    land.oncontextmenu = (e) => e.preventDefault();
    land.addEventListener('wheel', (e) => {
      e.preventDefault();
      const way = clamp(e.deltaY * (e.deltaMode ? 24 : 1), -140, 140), at = this.spot(e);
      this.zoom(Math.exp(-way * (e.ctrlKey ? 0.011 : 0.0024)), at.x, at.y);
    }, { passive: false });
    // Safari has its own events for two fingers on a trackpad.
    let last = 1;
    for (const name of ['gesturestart', 'gesturechange']) land.addEventListener(name, (e) => {
      const g = e as Event & { scale: number; clientX: number; clientY: number }, at = this.spot(g);
      e.preventDefault();
      if (name === 'gesturechange' && !this.fingers.size) this.zoom(g.scale / last, at.x, at.y);
      last = g.scale;
    });
  }

  show() {
    const r = this.act.at();
    if (this.open || !r || !document.body.classList.contains('riding')) return;
    this.act.opened(true);
    if (this.motion.length) this.finish();
    this.open = true; this.world = r.world; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ui.box.hidden = false; this.outside(true);
    const { say } = this.ui;
    say.hidden = false;
    if (this.act.firstMap()) {
      const examples = el('span', '', 'for a street, a school or a place you love, ');
      say.replaceChildren('Search ', examples, touch ? 'or tap anywhere to drop in' : 'or click anywhere to drop in');
    } else say.textContent = touch ? 'or tap the map to drop in' : 'or click anywhere to drop in';
    this.search.reset(); this.measure();
    this.middle = { x: r.x, z: r.z }; this.aim = this.glide = this.roll = null; this.retry = 0; this.pending = new Set(); this.ready = performance.now() + 350;
    this.view = { x: r.x, z: r.z, k: this.usual() }; this.moved = 0;
    this.first(r);
    addEventListener('keydown', this.down_); addEventListener('keyup', this.up_); addEventListener('blur', this.release); addEventListener('resize', this.measure);
    this.ui.land.focus();
    this.frame(performance.now());
    this.animate(r);
  }
  /** now: without shrinking first. */
  close(now = false) {
    if (!this.open) return;
    this.leave();
    const r = this.act.at();
    if (!now && r?.world === this.world) this.animate(r); else this.finish();
  }
  private leave() {
    this.open = false; this.outside(false); this.release(); this.look(null); this.search.rest();
    cancelAnimationFrame(this.tick);
    removeEventListener('keydown', this.down_); removeEventListener('keyup', this.up_); removeEventListener('blur', this.release); removeEventListener('resize', this.measure);
    this.act.opened(false);
    $('view').focus();
  }
  /** What lies behind the map can not be reached with the keyboard. */
  private outside(shut: boolean) {
    document.body.classList.toggle('mapped', shut);
    $('mapopen').setAttribute('aria-expanded', String(shut));
    for (const id of ['view', 'hud', 'bar', 'guide', 'tip']) $(id).inert = shut;
  }
  private finish() {
    for (const a of this.motion) { a.onfinish = null; a.cancel(); }
    this.motion = [];
    if (this.open) return;
    this.ui.box.hidden = this.ui.pin.hidden = true;
    for (const s of this.sheets) discard(s);
    this.sheets = []; this.world = null;
  }
  private motions(frames: [Element, Keyframe[], string?][], duration: number) {
    this.motion = frames.map(([e, f, easing = 'cubic-bezier(.2,.8,.2,1)']) => e.animate(f, { duration, easing, fill: 'both' }));
    this.motion[0].onfinish = () => this.finish();
  }
  /** Out of the round map, or back into it. */
  private animate(r: MapRide) {
    if (this.still) return this.finish();
    if (this.motion.length) { for (const a of this.motion) a.reverse(); return; }
    const { dim, lift, card, drift, point, rest } = this.ui, { view: v, wide: w, high: h } = this;
    const rim = $('map').getBoundingClientRect(), d = rim.width * .75, x = rim.left - this.left + rim.width / 2, y = rim.top - this.top + rim.height / 2;
    const zoom = d / (460 * v.k), angle = -Math.atan2(Math.sin(r.yaw), Math.cos(r.yaw)), clip = `inset(${y - d / 2}px ${w - x - d / 2}px ${h - y - d / 2}px ${x - d / 2}px round ${d / 2}px)`;
    // Where the rider is on the large map now, from its middle. It goes to the place that the rider has in the round one.
    const px = (r.x - v.x) * v.k, py = (r.z - v.z) * v.k, near = Math.abs(px) < w && Math.abs(py) < h, c = Math.cos(angle) * zoom, s = Math.sin(angle) * zoom;
    const from = `translate(${x - w / 2 - (c * px - s * py)}px, ${y + d * .1 - h / 2 - (s * px + c * py)}px) rotate(${angle}rad) scale(${zoom})`;
    const late: Keyframe[] = [{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }];
    this.motions([
      [card, [{ clipPath: clip }, { clipPath: `inset(0px 0px 0px 0px round ${getComputedStyle(card).borderRadius})` }]],
      [dim, [{ opacity: 0 }, { opacity: 1 }], 'linear'], [lift, [{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], 'linear'],
      ...(near ? [[drift, [{ transform: from }, { transform: 'none' }]], [point, [{ transform: `scale(${d * .062 / (9 * zoom)})` }, { transform: 'scale(1)' }]]] as [Element, Keyframe[]][] : []),
      ...rest.map((e): [Element, Keyframe[], string] => [e, late, 'linear']),
    ], 420);
    if (!this.open) for (const a of this.motion) { a.currentTime = 420; a.playbackRate = -1.6; }
  }
  /** Down into the point that was clicked, while the arrival begins below. */
  private dive(x: number, y: number) {
    if (this.still) return this.finish();
    for (const a of this.motion) { a.onfinish = null; a.cancel(); }
    const { dim, lift, card, pin } = this.ui, away = [{ transform: 'scale(1)', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: 'scale(.02)', opacity: 0 }];
    card.style.transformOrigin = lift.style.transformOrigin = `${x}px ${y}px`;
    const there = !pin.hidden;
    this.mark(x, y);
    this.motions([
      [card, away, 'cubic-bezier(.5,.05,.3,1)'], [lift, away, 'cubic-bezier(.5,.05,.3,1)'], [dim, [{ opacity: 1 }, { opacity: 0 }], 'ease-out'],
      [pin, [there ? { transform: 'scale(1)', opacity: 1 } : { transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .25 }, { transform: 'scale(1)', opacity: 1, offset: .75 }, { transform: 'scale(1.8)', opacity: 0 }]],
    ], 520);
  }

  private mark(x: number, y: number) { const { pin } = this.ui; pin.hidden = false; pin.style.left = `${this.left + x}px`; pin.style.top = `${this.top + y}px`; }

  private measure = () => {
    const c = this.ui.card, b = this.ui.box.getBoundingClientRect(), across = this.wide / this.view.k;
    this.left = b.left + c.offsetLeft; this.top = b.top + c.offsetTop; this.wide = c.clientWidth; this.high = c.clientHeight;
    this.cover(); this.view.k = this.wide / across; this.limit(); this.moved = performance.now();
  };
  /** About five kilometres across a wide window. On a hill leave room for trail names even on a phone. */
  private usual() {
    const k = this.wide / (1400 + 2.57 * this.wide);
    return k < .27 && this.world?.pistes?.hill(this.middle.x, this.middle.z) ? .27 : k;
  }
  private cover() { this.covers = this.ui.rest.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left - this.left, y: r.top - this.top, w: r.width, h: r.height }; }); }
  private limit() {
    const v = this.view, long = Math.max(this.wide, this.high), fit = (p: number, mid: number, px: number) => clamp(p, mid - REACH + px / 2 / v.k, mid + REACH - px / 2 / v.k);
    v.k = clamp(v.k, long / FAR, long / NEAR);
    v.x = fit(v.x, this.middle.x, this.wide); v.z = fit(v.z, this.middle.z, this.high);
    this.dirty = true;
  }
  /** Where a pointer is on the map, in pixels. */
  private spot(e: { clientX: number; clientY: number }) { return { x: e.clientX - this.left, y: e.clientY - this.top }; }
  private metres(x: number, y: number): [number, number] { return [this.view.x + (x - this.wide / 2) / this.view.k, this.view.z + (y - this.high / 2) / this.view.k]; }
  /** Changes the scale, and leaves the point under the pointer where it is. */
  private scale(k: number, x: number, y: number) {
    const [a, b] = this.metres(x, y), v = this.view, long = Math.max(this.wide, this.high);
    v.k = clamp(k, long / FAR, long / NEAR); v.x = a - (x - this.wide / 2) / v.k; v.z = b - (y - this.high / 2) / v.k;
    this.limit();
  }
  zoom(times: number, x = this.wide / 2, y = this.high / 2) {
    const long = Math.max(this.wide, this.high), k = clamp((this.aim?.k ?? this.view.k) * times, long / FAR, long / NEAR);
    this.glide = this.roll = null;
    if (this.still) { this.scale(k, x, y); this.moved = performance.now(); } else this.aim = { k, x, y };
  }
  home() {
    const r = this.act.at();
    if (!r) return;
    this.aim = this.roll = null;
    const across = Math.hypot(r.x - this.view.x, r.z - this.view.z) * this.view.k;
    if (this.still || across > 3 * this.wide) { this.view = { x: r.x, z: r.z, k: this.usual() }; this.limit(); this.moved = performance.now(); } else this.glide = { from: { ...this.view }, t: 0 };
  }
  /** Over to a place that was looked up, and down into it. */
  private visit(s: Stop) {
    const r = this.act.at();
    if (!this.open || !r) return;
    const mark = r.find(s.name), [x, z] = mark ? [mark.x, mark.z] : toLocal(r.world.origin, s.lat, s.lon), v = this.view, k = Math.max(v.k, this.usual() * 1.6);
    // Keep the original pin for a view into the park or across the water, even after finding the shore.
    const into = /^(Park|Water|Beach)$/.test(s.kind) && !this.act.sights()?.some((q) => q.name === s.name);
    const then = () => this.land((x - this.view.x) * this.view.k + this.wide / 2, (z - this.view.z) * this.view.k + this.high / 2, () => { if (into) this.act.drop(x, z, s); else this.act.jump(s); });
    this.aim = this.roll = null; this.look(null);
    // Far away there is nothing to see on the way there: then only the last bit.
    if (this.still || Math.hypot(x - v.x, z - v.z) * v.k > 3 * this.wide) { this.view = { x, z, k: this.still ? k : k * .55 }; this.limit(); this.moved = performance.now(); }
    this.glide = { from: { ...this.view }, to: { x, z, k }, t: 0, then };
  }

  private down = (e: PointerEvent) => {
    // The second click of a double click comes when the map is on its way already, or still grows and shows nobody what lies there.
    if (e.button || !this.open || this.motion.length || performance.now() < this.ready) return;
    // Whoever taps beside the search only wants to see the map again.
    if (this.search.open) { this.search.rest(); return; }
    const p = this.spot(e);
    this.ui.land.setPointerCapture(e.pointerId);
    this.fingers.set(e.pointerId, p); this.aim = this.glide = this.roll = null; this.trail = [];
    if (this.fingers.size === 1) this.press = { ...p, time: e.timeStamp, moved: false, two: false }; else if (this.press) this.press.moved = this.press.two = true;
  };
  private move = (e: PointerEvent) => {
    const p = this.spot(e), was = this.fingers.get(e.pointerId);
    if (!was || !this.press) { if (e.pointerType === 'mouse' || e.pointerType === 'pen') this.look(p); return; }
    if (!this.press.moved) {
      if (Math.hypot(p.x - this.press.x, p.y - this.press.y) < 5) return;
      this.press.moved = true; this.ui.box.classList.add('dragged'); this.look(null);
    }
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1], v = this.view;
    if (other) {
      this.scale(v.k * Math.hypot(p.x - other.x, p.y - other.y) / Math.max(20, Math.hypot(was.x - other.x, was.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
      v.x -= (p.x - was.x) / 2 / v.k; v.z -= (p.y - was.y) / 2 / v.k;
    } else { v.x -= (p.x - was.x) / v.k; v.z -= (p.y - was.y) / v.k; }
    this.fingers.set(e.pointerId, p); this.moved = performance.now(); this.limit();
    if (!this.press.two) this.trail.push({ ...p, time: e.timeStamp });
    if (this.trail.length > 12) this.trail.shift();
  };
  private up = (e: PointerEvent) => {
    const press = this.press;
    if (!this.fingers.delete(e.pointerId) || !press || this.fingers.size) return;
    this.press = null; this.ui.box.classList.remove('dragged');
    if (e.type === 'pointercancel') return;
    if (press.moved && e.pointerType === 'mouse') this.look(this.spot(e));
    if (!press.moved) { if (e.timeStamp - press.time < 400) this.pick(press.x, press.y); return; }
    const t = this.trail.filter((q) => e.timeStamp - q.time < 90), a = t[0], b = t.at(-1);
    if (this.still || !a || !b || b.time - a.time < 12) return;
    const s = 1000 / (b.time - a.time), roll: [number, number] = [(b.x - a.x) * s, (b.y - a.y) * s];
    if (Math.hypot(...roll) > 120) this.roll = roll;
  };
  private release = () => { this.keys.clear(); this.fingers.clear(); this.press = null; this.ui.box.classList.remove('dragged'); };
  private down_ = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const { over, wide, high } = this, button = (e.target as Element).closest?.('button, a');
    if (e.key === 'Escape') this.close();
    else if (e.key === '/') this.search.focus();
    else if (/^Arrow/.test(e.key)) { this.aim = this.glide = this.roll = null; this.keys.add(e.key); this.look({ x: wide / 2, y: high / 2, middle: true }); }
    else if (e.key === '+' || e.key === '=') this.zoom(1.7, over?.x, over?.y);
    else if (e.key === '-' || e.key === '_') this.zoom(1 / 1.7, over?.x, over?.y);
    else if (e.key === 'Enter' && !button && over && !e.repeat) this.pick(over.x, over.y);
    // The space bar presses only what was reached with the Tab key.
    else if (e.key !== ' ' || (button && button.matches(':focus-visible'))) return;
    e.preventDefault();
  };
  private up_ = (e: KeyboardEvent) => { this.keys.delete(e.key); };

  /** A landmark whose dot or name lies under a point. */
  private sight(x: number, y: number): Stop | undefined {
    const v = this.view, px = (p: { x: number; z: number }) => [(p.x - v.x) * v.k + this.wide / 2 - x, (p.z - v.z) * v.k + this.high / 2 - y];
    let best = touch ? 17 : 10, name = '';
    for (const s of [...this.sheets].reverse()) {
      for (const d of s.dots) { const far = Math.hypot(...px(d)); if (far < best) { best = far; name = d.name; } }
      if (!name) for (const n of s.names) if (n.kind === 'sight' || n.kind === 'stop') {
        const dot = s.dots.find((d) => d.name === n.text), [a, b] = px(n);
        // A name begins right beside its dot. One above or below it is about as wide as its letters.
        const half = n.side && dot ? Math.abs(dot.x - n.x) * v.k - 6 : Math.min(100, n.text.length * 6.4) / 2;
        if (Math.abs(a) < half + 2 && Math.abs(b) < (half < n.text.length * 2.4 ? 15 : 9)) name = n.text;
      }
      if (name) return this.act.sights()?.find((q) => q.name === name);
    }
  }
  private pick(x: number, y: number) {
    const s = this.sight(x, y), [a, b] = this.metres(x, y);
    this.land(x, y, () => { if (s) this.act.jump(s); else this.act.drop(a, b); });
  }
  private land(x: number, y: number, go: () => void) {
    this.leave(); this.dive(x, y);
    // The first picture of the map on its way goes out before the city has work to do.
    requestAnimationFrame(() => setTimeout(go));
  }

  private look(at: typeof this.over) {
    this.over = at;
    this.ui.box.classList.toggle('keyed', !!at?.middle);
    if (!at) { this.ui.about.hidden = true; return; }
    this.put();
    void this.learn();
  }
  /** The label beside the pointer, on whichever side there is room. */
  private put() {
    const { over: o, ui: { about: e } } = this;
    if (!o || e.hidden) return;
    const w = e.offsetWidth, h = e.offsetHeight, x = o.x + 18 + w > this.wide - 8 ? o.x - 16 - w : o.x + 18, y = o.y + 20 + h > this.high - 8 ? o.y - 14 - h : o.y + 20;
    e.style.transform = `translate(${Math.round(Math.max(8, x))}px, ${Math.round(Math.max(8, y))}px)`;
  }
  private tell(name: string, more: string) {
    const e = this.ui.about, [a, b] = e.children as unknown as HTMLElement[];
    set(a, name); set(b, more); a.hidden = !name; e.hidden = false;
    this.put();
  }
  /** Asks what is under the pointer, one question at a time. rest: it has stopped there, so the exact answer may take a moment. */
  private async learn(rest = false) {
    clearTimeout(this.waiting);
    const o = this.over, w = this.world;
    if (!o || !w || (this.asking && !rest)) return;
    const s = this.sight(o.x, o.y);
    this.ui.land.classList.toggle('sight', !!s);
    if (s) return this.tell(s.name, `${s.everyday ?? say(s.kind)} · Click to go there`);
    if (!rest) this.asking = true;
    const at = this.metres(o.x, o.y);
    let p: MapPlace | null = null;
    try { p = await w.mapPlace(...at, this.view.k, rest); } catch { /* the city has just changed */ }
    if (!rest) this.asking = false;
    if (!this.open || !this.over || (rest && (this.over !== o || String(this.metres(o.x, o.y)) !== String(at)))) return;
    if (this.over !== o && this.sight(this.over.x, this.over.y)) return void this.learn();
    const name = (p?.wet ? p.water ?? p.park : p?.park ?? p?.street ?? p?.water) ?? p?.area ?? '', drop = p?.wet ? 'Click to drop in on the shore' : 'Click to drop in';
    this.tell(name, p?.area && !p.wet && p.area !== name ? `${p.area} · ${drop}` : drop);
    if (this.over !== o) void this.learn(); else if (!rest) this.waiting = window.setTimeout(() => void this.learn(true), 200);
  }

  private frame = (now: number) => {
    const r = this.act.at(), dt = clamp((now - this.time) / 1000, 0, .05), v = this.view;
    if (!r || r.world !== this.world) return this.close(true);
    this.tick = requestAnimationFrame(this.frame); this.time = now;
    // Somebody changed their mind on the way to a place.
    if (!this.glide?.then) this.ui.pin.hidden = true;
    if (this.aim) {
      const { k, x, y } = this.aim, left = Math.log(k / v.k), on = Math.abs(left) < .004;
      this.scale(on ? k : v.k * Math.exp(left * (1 - Math.exp(-dt * 13))), x, y);
      if (on) this.aim = null;
      this.moved = now;
    } else if (this.glide) {
      const { from, then } = this.glide, { x, z, k } = this.glide.to ?? { x: r.x, z: r.z, k: this.usual() }, t = this.glide.t += dt / .55, e = 1 - (1 - Math.min(1, t)) ** 4;
      if (t < 1 || !then) this.moved = now;
      this.view = { x: from.x + (x - from.x) * e, z: from.z + (z - from.z) * e, k: from.k * (k / from.k) ** e };
      this.limit();
      // A moment to see where it is, before it goes down.
      if (then && t >= 1 && this.ui.pin.hidden) this.mark((x - this.view.x) * this.view.k + this.wide / 2, (z - this.view.z) * this.view.k + this.high / 2);
      if (t >= (then ? 2 : 1)) { this.glide = null; if (then) { this.draw(r); then(); return; } }
    } else if (this.roll) {
      v.x -= this.roll[0] * dt / v.k; v.z -= this.roll[1] * dt / v.k;
      this.roll = this.roll.map((q) => q * Math.exp(-dt * 4.2)) as [number, number];
      this.limit(); this.moved = now;
      if (Math.hypot(...this.roll) < 14) this.roll = null;
    }
    if (this.keys.size) {
      const way = (a: string, b: string) => +this.keys.has(a) - +this.keys.has(b), step = 620 * dt / v.k;
      v.x += way('ArrowRight', 'ArrowLeft') * step; v.z += way('ArrowDown', 'ArrowUp') * step;
      this.limit(); this.moved = now;
    }
    if (this.dirty) this.draw(r);
    this.wish(r, now);
  };
  private draw(r: MapRide) {
    const { view: v, wide, high } = this, dpr = devicePixelRatio || 1;
    this.dirty = false;
    for (const s of this.sheets) this.lay(s);
    // Whoever is beyond the edge waits at it, or beside what lies on top of the map there.
    const a = (r.x - v.x) * v.k, b = (r.z - v.z) * v.k, off = Math.max(1, Math.abs(a) / (wide / 2 - 30), Math.abs(b) / (high / 2 - 30));
    let x = wide / 2 + a / off, y = high / 2 + b / off, away = off > 1;
    for (const c of this.covers) if (Math.abs(x - c.x - c.w / 2) < c.w / 2 + 26 && Math.abs(y - c.y - c.h / 2) < c.h / 2 + 26) { away = true; if (c.w > c.h) y = y < high / 2 ? c.y + c.h + 26 : c.y - 26; else x = c.x - 26; }
    this.ui.arrow.style.transform = `translate(${Math.round(x * dpr) / dpr}px, ${Math.round(y * dpr) / dpr}px) rotate(${r.yaw}rad)`;
    this.ui.arrow.classList.toggle('away', away);
    scaleBar(this.ui.scale, v.k, r.world.region.mph);
    if (this.over && !this.press) void this.learn();
  }
  private lay(s: Sheet) {
    const { view: v, wide, high } = this, dpr = devicePixelRatio || 1, k = v.k / s.k, x = wide / 2 + (s.x - v.x) * v.k, y = high / 2 + (s.z - v.z) * v.k;
    // At its own scale every point of it falls on one of the screen.
    s.canvas.style.transform = Math.abs(k - 1) < 1e-6 ? `translate(${Math.round(x * dpr) / dpr}px, ${Math.round(y * dpr) / dpr}px)` : `translate(${x}px, ${y}px) scale(${k})`;
  }

  /** The streets that the ride has already, for the first moment. */
  private first(r: MapRide) {
    const v = this.view, k = Math.min(v.k * (devicePixelRatio || 1), 768 / tileSize(r.world.origin)), w = Math.ceil(this.wide * k / v.k), h = Math.ceil(this.high * k / v.k), x = v.x - w / 2 / k, z = v.z - h / 2 / k;
    const canvas = el('canvas'), dots = this.dots(r), dpr = k / v.k; canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ece8df'; g.fillRect(0, 0, w, h);
    for (const { data: t } of r.world.tiles.values()) if (t.map) {
      const a = Math.round((t.x - x) * k), b = Math.round((t.z - z) * k);
      g.drawImage(t.map, a, b, Math.round((t.x + t.size - x) * k) - a, Math.round((t.z + t.size - z) * k) - b);
    }
    g.fillStyle = '#e0562f'; g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr;
    for (const p of dots) { g.beginPath(); g.arc((p.x - x) * k, (p.z - z) * k, 3.6 * dpr, 0, 7); g.stroke(); g.fill(); }
    this.add({ kind: 'rough', canvas, x, z, k: v.k, dpr, names: [], dots, list: null, until: Infinity });
  }
  private dots(r: MapRide, k = this.view.k): MapAsk['sights'] {
    const out: MapAsk['sights'] = [], small = new Map<string, MapAsk['sights']>();
    // Names get the first free space in this order. Search still gets the entire list.
    for (const s of varied(this.act.sights() ?? [], s => s.everyday || s.kind)) if (s.name && s.kind !== 'Street' && s.kind !== 'Neighborhood') {
      const mark = r.find(s.name), [x, z] = mark ? [mark.x, mark.z] : toLocal(r.world.origin, s.lat, s.lon);
      const dot = { name: s.name, x, z, small: !!s.everyday };
      if (s.everyday) {
        // Let a row of hotels spread out as one zooms in. Panning leaves the choice alone.
        const same = small.get(s.everyday) ?? [];
        if (same.filter(p => Math.hypot(p.x - x, p.z - z) * k < 160).length >= 2) continue;
        same.push(dot); small.set(s.everyday, same);
      }
      out.push(dot);
    }
    return out;
  }
  /** Where no name belongs: below the rider, the buttons and the lines of text. */
  private free(r: MapRide, v: View): MapAsk['free'] {
    const out: MapAsk['free'] = [[r.x, r.z, 12]];
    this.cover();
    for (const { x, y, w, h } of this.covers) {
      const s = Math.min(w, h), n = Math.ceil((Math.max(w, h) - s) / s * 2) || 1;
      for (let i = 0; i <= n; i++) out.push([v.x + (x + s / 2 + (w - s) * i / n - this.wide / 2) / v.k, v.z + (y + s / 2 + (h - s) * i / n - this.high / 2) / v.k, s / 2 + 3]);
    }
    return out;
  }
  /** Whether a picture covers the whole window. */
  private fills(s: Sheet, v: View) {
    const a = this.wide / 2 / v.k - 1 / s.k, b = this.high / 2 / v.k - 1 / s.k;
    return s.x <= v.x - a && s.z <= v.z - b && s.x + s.canvas.width / s.dpr / s.k >= v.x + a && s.z + s.canvas.height / s.dpr / s.k >= v.z + b;
  }
  /** Asks for the pictures that are missing. While the map moves, a rough one will do. */
  private wish(r: MapRide, now: number) {
    if (now < this.retry) return;
    const dpr = devicePixelRatio || 1, busy = now - this.moved < 110 && !this.still, v = this.view, list = this.act.sights();
    const goal = !this.aim ? { ...v } : (() => { const { k, x, y } = this.aim, [a, b] = this.metres(x, y); return { k, x: a - (x - this.wide / 2) / k, z: b - (y - this.high / 2) / k }; })();
    const covers = (s: Sheet) => this.fills(s, goal), like = (s: Sheet, by: number) => Math.abs(Math.log(s.k / goal.k)) < by;
    if (!this.pending.has('sharp') && !busy && !this.sheets.some((s) => s.kind === 'sharp' && like(s, 1e-6) && covers(s) && s.list === list && now < s.until)) {
      const pad = 48, fine = Math.min(dpr, Math.sqrt(MOST / ((this.wide + 2 * pad) * (this.high + 2 * pad))));
      void this.request('sharp', r, goal, fine, pad, now);
    }
    if (busy && !this.pending.has('rough') && !this.sheets.some((s) => s.kind !== 'far' && like(s, .75) && covers(s))) {
      const lead = this.roll ?? (() => { const a = this.trail[0], b = this.trail.at(-1); return this.press && a && b && b.time > a.time ? [(b.x - a.x) * 1000 / (b.time - a.time), (b.y - a.y) * 1000 / (b.time - a.time)] : [0, 0]; })();
      // Farther on the way it is moving, by what it moves in a quarter of a second.
      goal.x -= clamp(lead[0] / 4, -200, 200) / goal.k; goal.z -= clamp(lead[1] / 4, -200, 200) / goal.k;
      void this.request('rough', r, goal, 1, 220, now);
    }
    if (!this.pending.has('far') && this.sheets.some((s) => s.kind === 'sharp') && !this.sheets.some((s) => s.kind === 'far')) void this.request('far', r, { ...this.middle, k: 1200 / (2 * REACH) }, 1, 0, now);
  }
  private async request(kind: Kind, r: MapRide, v: View, dpr: number, pad: number, now: number) {
    const far = kind === 'far', list = far ? null : this.act.sights(), world = r.world, pending = this.pending;
    const w = far ? 1200 : Math.round((this.wide + 2 * pad) * dpr), h = far ? 1200 : Math.round((this.high + 2 * pad) * dpr), k = v.k * dpr, x = v.x - w / 2 / k, z = v.z - h / 2 / k;
    // Names stay where they are while the scale is the same.
    const last = far ? undefined : this.sheets.findLast((s) => s.names.length && Math.abs(s.k / v.k - 1) < 1e-6), keep = (last?.names ?? []).filter((n) => last?.list === list || (n.kind !== 'sight' && n.kind !== 'stop'));
    pending.add(kind);
    try {
      const { picture, names, dots, whole } = await world.mapSheet({ x, z, w, h, k, dpr, free: kind === 'sharp' ? this.free(r, v) : [[r.x, r.z, 12]], sights: far ? [] : this.dots(r, v.k), keep, bare: far });
      // Too late: the map was closed, and perhaps opened again somewhere else.
      if (!this.open || pending !== this.pending) { picture.close(); return; }
      const canvas = el('canvas'); canvas.width = w; canvas.height = h;
      const g = canvas.getContext('bitmaprenderer');
      if (g) g.transferFromImageBitmap(picture); else { canvas.getContext('2d')!.drawImage(picture, 0, 0); picture.close(); }
      this.add({ kind, canvas, x, z, k: v.k, dpr, names, dots, list, until: whole ? Infinity : now + 5000 });
    } catch (e) {
      if (this.open && pending === this.pending) { console.warn('map', e); this.retry = performance.now() + 2000; }
    } finally { pending.delete(kind); }
  }
  private add(s: Sheet) {
    const c = s.canvas, { drift, arrow } = this.ui, sharp = this.sheets.find((q) => q.kind === 'sharp');
    c.style.width = `${c.width / s.dpr}px`; c.style.height = `${c.height / s.dpr}px`;
    // Two sharp ones need a lot of memory. Where a rough one lies below, the old one can go before the new one is all there.
    if (s.kind === 'sharp' && sharp && this.sheets.some((q) => q.kind === 'rough' && this.fills(q, this.view))) { this.sheets.splice(this.sheets.indexOf(sharp), 1); discard(sharp); }
    // A rough picture of the same scale goes below the sharp one and shows only around it.
    const above = s.kind === 'far' ? this.sheets[0] : s.kind === 'rough' && sharp && Math.abs(sharp.k / s.k - 1) < 1e-6 ? sharp : undefined, at = above ? this.sheets.indexOf(above) : this.sheets.length;
    this.sheets.splice(at, 0, s); drift.insertBefore(c, above?.canvas ?? arrow); this.lay(s);
    const settle = () => {
      // The one at the very bottom replaces nobody.
      if (s.kind === 'far' || !this.sheets.includes(s)) return;
      // Below a sharp picture only a larger one of the same scale is of any use, and below a rough one only one of about its scale.
      const more = (q: Sheet) => Math.abs(q.k / s.k - 1) < 1e-6 && q.canvas.width / q.dpr > c.width / s.dpr, about = (q: Sheet) => Math.abs(Math.log(q.k / s.k)) < .6;
      const gone = this.sheets.filter((q) => q !== s && q.kind !== 'far' && (q.kind === s.kind || !(s.kind === 'sharp' ? more(q) : about(q))));
      this.sheets = this.sheets.filter((q) => !gone.includes(q)); gone.forEach(discard);
    };
    // Nobody sees the change while the map grows, and a fade on top of the turning holds up the graphics card. A phone gets by with less memory.
    if (this.still || touch || this.motion.length || this.sheets.length === 1 || s.kind === 'far') settle(); else c.animate([{ opacity: 0 }, { opacity: 1 }], 150).onfinish = settle;
    // A new picture can have brought a landmark under the pointer.
    if (this.over && !this.press) void this.learn();
  }
}
