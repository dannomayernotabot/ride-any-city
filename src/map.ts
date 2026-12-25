import './map.css';
import type { Stop } from './places';
import { tileSize, toLocal } from './shared/geo';
import type { MapAsk, MapName } from './shared/types';
import type { World } from './world';

export interface MapRide { world: World; x: number; z: number; yaw: number; find(name: string): { x: number; z: number } | undefined }
interface Frame { width: number; height: number; w: number; h: number; dpr: number; k: number; /** What lies on the map: the rider, the N, the button. From the rider in metres, and a radius in pixels. */ free: MapAsk['free'] }
interface Sheet { canvas: HTMLCanvasElement; x: number; z: number; k: number; names: MapName[]; left?: number; top?: number }
/** Where the open map lies on the page, for the name tags in the city, which must not peep out from below it. */
export const covered: { at: [number, number, number, number] | null } = { at: null };
const $ = (id: string) => document.getElementById(id)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '') => { const e = document.createElement(tag); e.className = cls; return e; };
const svg = <K extends keyof SVGElementTagNameMap>(tag: K) => document.createElementNS('http://www.w3.org/2000/svg', tag);
const set = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
const stay = (e: MouseEvent) => e.preventDefault();
const discard = (s: Sheet) => { s.canvas.remove(); s.canvas.width = s.canvas.height = 0; };

function cardForRide() {
  const box = el('section'), lift = el('div', 'lift'), card = el('div', 'card'), land = el('div', 'land'), drift = el('div', 'drift');
  box.id = 'bigmap'; box.setAttribute('aria-label', 'Map around you');
  const arrow = svg('svg'), point = svg('polygon'), north = el('span', 'north');
  arrow.setAttribute('viewBox', '-22 -22 44 44'); arrow.setAttribute('aria-hidden', 'true');
  point.setAttribute('points', '0,-11.25 7.65,9 0,4.5 -7.65,9');
  arrow.append(point); drift.append(arrow); land.append(drift); north.textContent = 'N'; north.setAttribute('role', 'img'); north.setAttribute('aria-label', 'North is up');
  const close = el('button', 'quiet'), icon = svg('svg'), use = svg('use');
  close.type = 'button'; close.setAttribute('aria-label', 'Close the map');
  use.setAttribute('href', '#i-close'); icon.append(use); close.append(icon);
  const footer = el('footer'), copy = el('div'), street = el('p'), detail = el('p'), scale = el('span', 'scale');
  copy.append(street, detail); footer.append(copy, scale);
  card.append(land, north, close, footer); box.append(lift, card); $('hud').append(box);
  return { box, lift, card, land, drift, arrow, point, north, close, footer, street, detail, scale };
}

function scaleBar(bar: HTMLElement, px: number, miles: boolean) {
  const unit = miles ? .3048 : 1;
  const lengths = miles ? [500, 1056, 1000, 1584, 2640, 5280, 750, 2000] : [200, 500, 1000, 300, 400, 250, 150, 750];
  const n = lengths.find(v => v * unit * px >= 48 && v * unit * px <= 96) ?? Math.ceil(48 / (unit * px * 100)) * 100;
  bar.style.width = `${n * unit * px}px`;
  set(bar, miles ? (n >= 1056 ? `${+(n / 5280).toFixed(2)} mi` : `${n.toLocaleString('en-US')} ft`) : n >= 1000 ? `${n / 1000} km` : `${n} m`);
}

function dots(ride: MapRide, list: Stop[] | null): MapAsk['sights'] {
  const out: MapAsk['sights'] = [];
  for (const s of list ?? []) if (s.name && s.kind !== 'Street' && s.kind !== 'Neighborhood') {
    const mark = ride.find(s.name), [x, z] = mark ? [mark.x, mark.z] : toLocal(ride.world.origin, s.lat, s.lon);
    out.push({ name: s.name, x, z, small: !!s.everyday });
  }
  return out;
}

export class BigMap {
  open = false;
  private button = $('mapopen');
  private ui?: ReturnType<typeof cardForRide>;
  private world: World | null = null;
  private street = ''; private detail = '';
  private frame!: Frame; private tick = 0; private still = false;
  private last?: { x: number; z: number; yaw: number; time: number };
  private sheets: Sheet[] = []; private fade?: Animation;
  private motion: Animation[] = [];
  private pending = false; private retry = 0; private refresh = Infinity;
  private shown?: Stop[] | null;

  constructor(private at: () => MapRide | null, private sights: () => Stop[] | null, private before: () => void) {
    this.button.onmousedown = stay;
    this.button.onclick = e => { this.toggle(); if (!e.detail && this.open) this.ui!.close.focus(); };
  }
  where(street: string, detail: string) {
    this.street = street; this.detail = detail;
    if (this.open) { set(this.ui!.street, street); set(this.ui!.detail, detail); }
  }
  toggle() { if (this.open) this.close(); else this.show(); }
  show() {
    if (this.open || !document.body.classList.contains('riding')) return;
    this.before();
    const r = this.at();
    if (!r) return;
    const ui = this.ui ??= cardForRide();
    this.open = true; this.world = r.world;
    this.button.setAttribute('aria-expanded', 'true');
    document.body.classList.add('mapped'); ui.box.hidden = false;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    ui.card.onmousedown = stay; ui.land.onclick = ui.close.onclick = () => this.toggle();
    addEventListener('keydown', this.key); addEventListener('resize', this.resize);
    this.where(this.street, this.detail);
    if (!this.motion.length) this.measure(r);
    this.follow(performance.now());
    this.animate(r.yaw);
  }
  private key = (e: KeyboardEvent) => { if (e.key === 'Escape') this.close(); };
  close(now = false) {
    if (!this.open) { if (now && this.motion.length) this.finish(); return; }
    this.open = false;
    // The round map comes back below the card, so that it is there when the card has shrunk to it.
    document.body.classList.remove('mapped');
    this.button.setAttribute('aria-expanded', 'false');
    if (this.ui!.box.contains(document.activeElement) || document.activeElement === this.button) $('view').focus();
    cancelAnimationFrame(this.tick); this.last = undefined;
    removeEventListener('keydown', this.key); removeEventListener('resize', this.resize);
    const r = !now && this.at();
    if (r && r.world === this.world) this.animate(r.yaw); else this.finish();
  }
  private finish() {
    for (const a of this.motion) { a.onfinish = null; a.cancel(); }
    this.motion = [];
    if (this.open) return;
    const ui = this.ui!;
    ui.box.hidden = true; ui.land.onclick = ui.close.onclick = ui.card.onmousedown = null;
    this.clear(); this.world = null; covered.at = null;
  }
  private animate(yaw: number) {
    if (this.still) return this.finish();
    if (this.motion.length) { for (const a of this.motion) a.reverse(); return; }
    const { box, card, lift, drift, point, north, close, footer } = this.ui!, { width, height, k, dpr } = this.frame;
    const rect = box.getBoundingClientRect(), rim = $('map').getBoundingClientRect(), diameter = rim.width * .75;
    const x = rim.left - rect.left + rim.width / 2, y = rim.top - rect.top + rim.height / 2, r = diameter / 2;
    const clip = `inset(${y-r}px ${width-x-r}px ${rect.height-y-r}px ${x-r}px round ${r}px)`;
    const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const zoom = diameter*dpr/(460*k);
    const from = `translate(${x-width/2}px, ${y+diameter*.1-height/2}px) rotate(${-angle}rad) scale(${zoom})`;
    const move = (e: Element, frames: Keyframe[], easing = 'cubic-bezier(.2,.8,.2,1)') => {
      const a = e.animate(frames, { duration: 380, easing, fill: 'both' });
      if (!this.open) { a.currentTime = 380; a.playbackRate = -380 / 240; }
      this.motion.push(a);
    };
    move(card, [{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 16px)' }]);
    move(drift, [{ transform: from }, { transform: 'translate(0px, 0px) rotate(0rad) scale(1)' }]);
    move(point, [{ transform: `scale(${diameter*.062/(9*zoom)})` }, { transform: 'scale(1)' }]);
    move(lift, [{ opacity: 0 }, { opacity: 0, offset: .25 }, { opacity: 1 }], 'linear');
    for (const e of [north, close, footer]) move(e, [{ opacity: 0 }, { opacity: 0, offset: .62 }, { opacity: 1 }], 'linear');
    this.motion[0].onfinish = () => this.finish();
  }
  private clear() {
    this.fade?.cancel(); this.fade = undefined;
    for (const s of this.sheets) discard(s);
    this.sheets = []; this.shown = undefined; this.retry = 0; this.refresh = Infinity;
  }
  private resize = () => {
    const r = this.at();
    if (!r || r.world !== this.world) return this.close(true);
    this.finish(); this.clear(); this.measure(r);
  };
  private measure(r: MapRide) {
    const { width, height: full, left, top, right, bottom } = this.ui!.box.getBoundingClientRect(), height = full - this.ui!.footer.getBoundingClientRect().height;
    const phone = matchMedia('(pointer: coarse) and (max-width: 720px), (pointer: coarse) and (max-height: 480px)').matches;
    const px = phone ? 366 / 1100 : width / 1600;
    const dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(2400000 / ((width + 280) * (full + 280))));
    const w = Math.floor((width + 280) * dpr), h = Math.floor((full + 280) * dpr), k = dpr * px;
    const { offsetLeft, offsetWidth } = this.ui!.north, side = offsetLeft + offsetWidth / 2, dx = (width / 2 - side) / px, dz = (side - height / 2) / px;
    this.frame = { width, height, w, h, k, dpr, free: [[0, 0, 12], [-dx, dz, offsetWidth * .65], [dx, dz, offsetWidth * .65]] };
    covered.at = [left, top, right, bottom];
    scaleBar(this.ui!.scale, px, r.world.region.mph);
    // Start with the streets the ride already has, at their native resolution.
    const res = Math.min(k, 768 / tileSize(r.world.origin)), canvas = el('canvas');
    canvas.width = Math.ceil(w * res / k); canvas.height = Math.ceil(h * res / k);
    const x = r.x - canvas.width / (2 * res), z = r.z - canvas.height / (2 * res), g = canvas.getContext('2d')!;
    g.fillStyle = '#ece8df'; g.fillRect(0, 0, canvas.width, canvas.height);
    for (const { data: t } of r.world.tiles.values()) if (t.map) {
      const a = Math.round((t.x - x) * res), b = Math.round((t.z - z) * res);
      g.drawImage(t.map, a, b, Math.round((t.x + t.size - x) * res) - a, Math.round((t.z + t.size - z) * res) - b);
    }
    const css = res * dpr / k;
    g.fillStyle = '#e0562f'; g.strokeStyle = '#fff'; g.lineWidth = 3 * css;
    for (const p of dots(r, this.sights())) { g.beginPath(); g.arc((p.x - x) * res, (p.z - z) * res, 3.6 * css, 0, 7); g.stroke(); g.fill(); }
    this.add({ canvas, x, z, k: res, names: [] }, r);
  }
  private add(s: Sheet, r: MapRide) {
    const { dpr, k } = this.frame, c = s.canvas;
    c.style.width = `${c.width * k / (s.k * dpr)}px`; c.style.height = `${c.height * k / (s.k * dpr)}px`;
    this.sheets.push(s); this.move(s, r); this.ui!.drift.append(c);
    if (this.sheets.length === 1) return;
    // Nobody sees the change while the card grows, and a fade on top of the turning holds up the graphics card.
    if (this.still || this.motion.length) discard(this.sheets.shift()!);
    else {
      const fade = this.fade = c.animate([{ opacity: 0 }, { opacity: 1 }], 200);
      fade.onfinish = () => { if (this.fade === fade) { discard(this.sheets.shift()!); this.fade = undefined; } };
    }
  }
  private move(s: Sheet, r: MapRide) {
    const { width, height, dpr, k } = this.frame;
    const x = Math.round(width * dpr / 2 + (s.x - r.x) * k), y = Math.round(height * dpr / 2 + (s.z - r.z) * k);
    if (s.left === x && s.top === y) return;
    s.left = x; s.top = y;
    s.canvas.style.transform = `translate3d(${x/dpr}px, ${y/dpr}px, 0px)`;
  }
  private follow = (time: number) => {
    const r = this.at();
    if (!r || r.world !== this.world) return this.close(true);
    this.tick = requestAnimationFrame(this.follow);
    for (const s of this.sheets) this.move(s, r);
    const last = this.last;
    if (last?.yaw !== r.yaw) this.ui!.arrow.style.transform = `rotate(${r.yaw}rad)`;
    this.last = { x: r.x, z: r.z, yaw: r.yaw, time };
    if (this.pending || this.fade || time < this.retry) return;
    const s = this.sheets.at(-1)!, { k, dpr, w, h } = this.frame, list = this.sights();
    const dx = (r.x - s.x) * k - w / 2, dz = (r.z - s.z) * k - h / 2;
    if (!this.retry && time < this.refresh && list === this.shown && dx * dx + dz * dz <= (60 * dpr) ** 2) return;
    const vx = last ? r.x - last.x : 0, vz = last ? r.z - last.z : 0;
    const lead = last ? Math.min(2000 / Math.max(1, time - last.time), 70 * dpr / (k * Math.hypot(vx, vz) || 1)) : 0;
    const x = Math.round((r.x + lead * vx) * k - w / 2) / k, z = Math.round((r.z + lead * vz) * k - h / 2) / k;
    const keep = list === this.shown ? s.names : s.names.filter(n => n.kind !== 'sight' && n.kind !== 'stop');
    const free = this.frame.free.map(([a, b, c]): [number, number, number] => [r.x + a, r.z + b, c]);
    void this.request(r.world, this.frame, list, { free, x, z, w, h, k, dpr, sights: dots(r, list), keep });
  };
  private async request(world: World, frame: Frame, list: Stop[] | null, ask: MapAsk) {
    this.pending = true;
    try {
      const { picture, names, whole } = await world.mapSheet(ask);
      const r = this.at(), { k, dpr, width, height, w, h } = frame;
      if (!this.open || frame !== this.frame || r?.world !== world || list !== this.sights() ||
          Math.abs((r.x - ask.x) * k - w / 2) > (w - width * dpr) / 2 || Math.abs((r.z - ask.z) * k - h / 2) > (h - height * dpr) / 2) {
        picture.close(); return;
      }
      const canvas = el('canvas'); canvas.width = w; canvas.height = h;
      const g = canvas.getContext('bitmaprenderer');
      if (g) g.transferFromImageBitmap(picture);
      else { canvas.getContext('2d')!.drawImage(picture, 0, 0); picture.close(); }
      this.add({ canvas, x: ask.x, z: ask.z, k, names }, r);
      this.shown = list; this.retry = 0; this.refresh = whole ? Infinity : performance.now() + 4000;
    } catch {
      if (this.open && frame === this.frame) this.retry = performance.now() + 2000;
    } finally { this.pending = false; }
  }
}
