import * as THREE from 'three';
import type { Kind } from './guide';
import type { Landmarks } from './landmarks';
import { phone } from './machine';
import type { Signs } from './scene/signs';
import { destination, food, TITLE, worship } from './shared/locals';
import type { World } from './world';

// Small name tags over the places around the rider: the park, the theater, the café on the corner. They are part of the page, not of the picture, so they stay sharp.

interface Tag { id: string; name: string; kind: Kind | ''; group: string; x: number; y: number; z: number; d: number; far: boolean; guide?: number; shop?: boolean }
interface Shown extends Tag { e?: HTMLElement; wide: number; on: boolean }
export interface Pin { name: string; kind: Kind; x: number; z: number; small?: boolean }

// Keep a title at the end of a long name, within the same space.
function caption(name: string) {
  if (name.length <= 34) return name;
  const end = name.slice(name.lastIndexOf(' ') + 1);
  if (TITLE.test(end)) {
    const cut = name.lastIndexOf(' ', 30 - end.length);
    if (cut > 0) return `${name.slice(0, cut)} … ${end}`;
  }
  return `${name.slice(0, 32)}…`;
}

const MOST = 11;
// Nearby sights get first choice in guide order. Farther out, distance matters more.
const priority = (a: Tag, b: Tag) => (a.guide ?? Number.MAX_VALUE) - (b.guide ?? Number.MAX_VALUE) || +(a.group === 'food') - +(b.group === 'food') || a.d - b.d;
export class Labels {
  private shown = new Map<string, Shown>(); private wait = 0; private p = new THREE.Vector3();
  on = true; private high = false; private words: [number, number, number, number][] = [];
  constructor(private box: HTMLElement, private icon: (kind: Kind | '') => SVGElement | null, private how: (m: number) => string) {}

  clear() { for (const s of this.shown.values()) s.e?.remove(); this.shown.clear(); this.wait = 0; }
  update(dt: number, city: { world: World; marks: Landmarks; signs: Signs } | null, camera: THREE.PerspectiveCamera, at: { x: number; y: number; z: number; lift?: number }, pins: Pin[], show: boolean, /** Keeps this much in the middle free: the rider, as x and y from the left and the top, from 0 to 1. */ hide?: [number, number, number, number]) {
    show &&= this.on;
    this.box.hidden = !show;
    if (!show || !city) return;
    const fresh = (this.wait -= dt) < 0;
    if (fresh) {
      this.wait = 0.4;
      // Leave the controls and arrival text clear until they fade away.
      const words = phone ? ['#arrive.on', '#map', '#street', '#detail', '#pace', '#tip', '#note', '#fly'] : ['#keys:not(.gone)', '#arrive.on', '#tip'];
      this.words = words.flatMap((selector) => {
        const r = document.querySelector(selector)?.getBoundingClientRect();
        return r?.width ? [[r.left - 4, r.top - 4, r.right + 4, r.bottom + 4] as [number, number, number, number]] : [];
      });
    }
    // Only count a name towards the mix once it actually fits on screen.
    const count = new Map<string, number>();
    const w = innerWidth, h = innerHeight, taken: [number, number, number, number][] = [...this.words, ...(hide ? [[hide[0] * w, hide[1] * h, hide[2] * w, hide[3] * h] as [number, number, number, number]] : [])];
    const keep = fresh ? new Map<string, Shown>() : this.shown;
    // Distant directions can sit below the keys. Nearby names stay on their buildings.
    const top = phone ? 74 : this.words.reduce((y, r) => Math.max(y, r[3] + 32), 74);
    let visible = 0, signs: typeof this.words | undefined;
    for (const s of fresh ? this.pick(city.world, city.marks, camera, at, pins) : this.shown.values()) {
      // Keep the usual shortlist for turns. Refill gaps in a sparse view without crowding a busy one.
      const spare = fresh && keep.size >= MOST;
      if (spare && visible >= (this.high ? 4 : 2)) break;
      const v = this.p.set(s.x, s.y, s.z).project(camera), px = ((v.x + 1) / 2) * w;
      const py = Math.max(s.far ? top : 74, ((1 - v.y) / 2 - (s.far ? (at.lift ?? 0) * 0.06 : 0)) * h);
      const group = s.kind || s.group, n = count.get(group) ?? 0;
      const limit = s.group === 'worship' || s.group === 'food' ? 1 : 2;
      const fits = n < limit && v.z < 1 && px > 0 && px < w && py < h * (this.high ? 0.8 : 0.62);
      // Measuring the text forces a layout. Wait until the anchor is in view.
      if (fits && !s.e) this.make(s, at);
      const half = s.wide / 2 + 5;
      const free = fits && px > half && px < w - half && !taken.some(([a, b, c, d]) => px - half < c && px + half > a && py - 32 < d && py + 4 > b)
        // Only the tag itself can cover lettering. Leave the extra space between tags out of this test.
        && (!s.shop || !(signs ??= city.signs.emblems.letters(camera, w, h)).some(([a, b, c, d]) =>
          px - s.wide / 2 < c && px + s.wide / 2 > a && Math.round(py) - 24 < Math.round(d) && py > b));
      if (spare) {
        if (!free) { s.e?.remove(); continue; }
        const hidden = [...keep.values()].findLast(q => !q.on)!;
        keep.delete(hidden.id); hidden.e?.remove();
      }
      if (fresh) keep.set(s.id, s);
      if (free) { visible++; count.set(group, n + 1); taken.push([px - half, py - 32, px + half, py + 4]); s.e!.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -100%)`; }
      if (free !== s.on) { s.on = free; s.e!.classList.toggle('on', free); }
    }
    if (fresh) {
      for (const [id, s] of this.shown) if (!keep.has(id)) s.e?.remove();
      this.shown = keep;
    }
  }
  private *pick(world: World, marks: Landmarks, camera: THREE.PerspectiveCamera, at: { x: number; y: number; z: number }, pins: Pin[]): Generator<Shown> {
    const eye = camera.getWorldPosition(new THREE.Vector3()), ahead = camera.getWorldDirection(new THREE.Vector3()), all: Tag[] = [], names = new Set<string>(), blocked = new Set<Pin>();
    // From above one sees over the roofs.
    const over = Math.max(0, at.y - world.land(at.x, at.z)), high = over > 25, far = high ? Math.min(1100, 330 + over * 3) : 330;
    this.high = high;
    const chosen = document.querySelector('#arrive.on strong')?.textContent;
    const front = (x: number, z: number) => (x - at.x) * ahead.x + (z - at.z) * ahead.z > -4;
    for (const t of world.around(at.x, at.z, far)) {
      for (const local of t.data.locals) {
        if (local.shop) continue;
        const d = Math.hypot(local.x - at.x, local.z - at.z);
        if (d > far || d < 9 || !front(local.x, local.z)) continue;
        const name = marks.spelling(local), l = name === local.name ? local : { ...local, name };
        // A guide can have a different name for the same building.
        const guide = pins.findIndex(p => !p.small && (p.name === l.name || p.kind === l.kind) && Math.hypot(p.x - l.x, p.z - l.z) < (p.name === l.name ? 400 : 40));
        const sight = guide >= 0 || destination(l), group = !sight && worship(l.kind) ? 'worship' : l.group || l.kind;
        if (!sight && (d > 170 || (high && !l.kind))) continue;
        // Only what can be seen, apart from the walls of the place itself.
        if (d > 30 && !high && l.name !== chosen && world.between(at.x, at.z, l.x, l.z, Math.min(55, d * 0.55)) > 0) {
          // A large building's own walls can hide its centre. Keep the guide's distance marker.
          if (guide >= 0 && d > 170 && destination(l)) blocked.add(pins[guide]);
          continue;
        }
        const y = world.land(l.x, l.z) + (l.up ?? 6) + d * 0.035;
        // When looking down, the closest buildings can already be below the frame.
        const v = high && this.p.set(l.x, y, l.z).project(camera);
        const edge = v && (Math.abs(v.x) > 1.1 || v.y < -0.7);
        all.push({ id: `${l.name}${l.x.toFixed(0)}`, name: l.name, kind: l.kind, group, x: l.x, z: l.z, y, guide: guide >= 0 ? guide : undefined, d: d * (sight ? 0.5 : 1) * (edge ? 1.25 : 1), far: false });
      }
      // Shops have their names where the sign hangs. From above, a place to eat can fill a gap.
      for (const s of t.data.shops) {
        if (high && !food(s.kind)) continue;
        const d = Math.hypot(s.x - at.x, s.z - at.z);
        if (d > (high ? far : 62) || d < 5 || !front(s.x, s.z)) continue;
        const id = `${s.name}${s.x.toFixed(0)}`;
        if (high) {
          const v = this.p.set(s.x, s.y, s.z).project(camera);
          // Start well ahead so we don't cycle through every café as it passes under us.
          if (!this.shown.get(id)?.on && (Math.abs(v.x) > 0.85 || v.y < 0)) continue;
        } else if ((at.x - s.x) * s.nx + (at.z - s.z) * s.nz < 1) continue;
        all.push({ id, name: s.name, kind: '', shop: true, group: high ? 'food' : s.kind, x: s.x, z: s.z, y: s.y + 0.9, d: d + (food(s.kind) ? 8 : 20), far: false });
      }
    }
    for (const [i, p] of pins.entries()) {
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if ((d < far && !blocked.has(p)) || d > (high ? 7000 : 2600) || !front(p.x, p.z)) continue;
      if (p.small && (worship(p.kind) || p.kind === 'Address')) continue;
      all.push({ id: `far ${p.name}`, name: p.name, kind: p.kind, group: p.kind, guide: !p.small && !high && d < far * 2 ? i : undefined, x: p.x, z: p.z, y: high ? world.top(p.x, p.z) + 25 : at.y + 9 + d * 0.05, d: 400 + d * (p.small ? 2 : 1), far: true });
    }
    // Keep a name already in view until another is decisively closer.
    for (const t of all) {
      if (this.shown.get(t.id)?.on) t.d *= 0.9;
      if (!t.far && t.name === chosen) t.guide = -1;
    }
    let away = 0, shops = 0;
    for (const t of all.sort(priority)) {
      if (names.has(t.name) || (!high && t.name !== chosen && marks.hides(eye, t))) continue;
      if ((t.far && ++away > (high ? 6 : 3)) || (!t.kind && (!high || t.group === 'food') && ++shops > 6)) continue;
      names.add(t.name);
      const s = this.shown.get(t.id);
      if (s?.e && t.far) {
        const text = this.how(Math.hypot(t.x - at.x, t.z - at.z)), label = s.e.lastElementChild!;
        if (label.textContent !== text) { label.textContent = text; s.wide = s.e.offsetWidth; }
      }
      yield s ? Object.assign(s, t) : { ...t, wide: 0, on: false };
    }
  }
  private make(t: Shown, at: { x: number; z: number }) {
    const e = document.createElement('div'), pic = this.icon(t.kind), text = document.createElement('b');
    text.textContent = caption(t.name);
    if (pic) e.append(pic);
    e.append(text);
    if (t.far) { const i = document.createElement('i'); i.textContent = this.how(Math.hypot(t.x - at.x, t.z - at.z)); e.append(i); e.className = 'far'; }
    this.box.append(e);
    t.e = e; t.wide = e.offsetWidth;
  }
}
