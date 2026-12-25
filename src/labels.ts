import * as THREE from 'three';
import type { Kind } from './guide';
import { phone } from './machine';
import type { World } from './world';

// Small name tags over the places around the rider: the park, the theater, the café on the corner. They are part of the page, not of the picture, so they stay sharp.

interface Tag { id: string; name: string; kind: Kind | ''; x: number; y: number; z: number; d: number; far: boolean }
interface Shown extends Tag { e: HTMLElement; wide: number; on: boolean }
export interface Pin { name: string; kind: Kind; x: number; z: number }

const MOST = 11;
export class Labels {
  private shown = new Map<string, Shown>(); private wait = 0; private p = new THREE.Vector3();
  on = true; private high = false; private words: [number, number, number, number][] = [];
  constructor(private box: HTMLElement, private icon: (kind: Kind | '') => SVGElement | null, private how: (m: number) => string) {}

  clear() { for (const s of this.shown.values()) s.e.remove(); this.shown.clear(); this.wait = 0; }
  update(dt: number, world: World, camera: THREE.PerspectiveCamera, at: { x: number; y: number; z: number; lift?: number }, pins: Pin[], show: boolean, /** Keeps this much in the middle free: the rider, as x and y from the left and the top, from 0 to 1. */ hide?: [number, number, number, number]) {
    show &&= this.on;
    this.box.hidden = !show;
    if (!show) return;
    if ((this.wait -= dt) < 0) {
      this.wait = 0.4; this.pick(world, camera, at, pins);
      // On a phone the street, the speed and the hints stand where the tags are.
      if (phone) this.words = ['map', 'street', 'detail', 'pace', 'tip', 'note', 'fly'].flatMap((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r?.width ? [[r.left - 4, r.top - 4, r.right + 4, r.bottom + 4] as [number, number, number, number]] : []; });
    }
    // Near ones first: a tag that would cover another one goes away.
    const w = innerWidth, h = innerHeight, taken: [number, number, number, number][] = [...this.words, ...(hide ? [[hide[0] * w, hide[1] * h, hide[2] * w, hide[3] * h] as [number, number, number, number]] : [])];
    for (const s of [...this.shown.values()].sort((a, b) => a.d - b.d)) {
      const v = this.p.set(s.x, s.y, s.z).project(camera), px = ((v.x + 1) / 2) * w, py = Math.max(74, ((1 - v.y) / 2 - (s.far ? (at.lift ?? 0) * 0.06 : 0)) * h), half = s.wide / 2 + 5;
      const free = v.z < 1 && px > half && px < w - half && py < h * (this.high ? 0.8 : 0.62) && !taken.some(([a, b, c, d]) => px - half < c && px + half > a && py - 32 < d && py + 4 > b);
      if (free) { taken.push([px - half, py - 32, px + half, py + 4]); s.e.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -100%)`; }
      if (free !== s.on) { s.on = free; s.e.classList.toggle('on', free); }
    }
  }
  private pick(world: World, camera: THREE.PerspectiveCamera, at: { x: number; y: number; z: number }, pins: Pin[]) {
    const ahead = camera.getWorldDirection(new THREE.Vector3()), all: Tag[] = [], names = new Set<string>();
    // From above one sees over the roofs, but shop signs are too small.
    const over = Math.max(0, at.y - world.land(at.x, at.z)), high = over > 25, far = high ? Math.min(1100, 330 + over * 3) : 330;
    this.high = high;
    const front = (x: number, z: number) => (x - at.x) * ahead.x + (z - at.z) * ahead.z > -4;
    for (const t of world.around(at.x, at.z, far)) {
      for (const l of t.data.locals) {
        const d = Math.hypot(l.x - at.x, l.z - at.z);
        if (l.shop || (high && !l.kind) || d > (l.kind ? far : 170) || d < 9 || !front(l.x, l.z)) continue;
        // Only what can be seen, apart from the walls of the place itself.
        if (d > 30 && !high && world.between(at.x, at.z, l.x, l.z, Math.min(55, d * 0.55)) > 0) continue;
        all.push({ id: `${l.name}${l.x.toFixed(0)}`, name: l.name, kind: l.kind, x: l.x, z: l.z, y: world.land(l.x, l.z) + (l.up ?? 6) + d * 0.035, d: d * (l.kind ? 0.5 : 1), far: false });
      }
      // Shops have their names where the sign hangs.
      for (const s of t.data.shops) {
        const d = Math.hypot(s.x - at.x, s.z - at.z);
        if (high || d > 62 || d < 5 || !front(s.x, s.z) || (at.x - s.x) * s.nx + (at.z - s.z) * s.nz < 1) continue;
        all.push({ id: `${s.name}${s.x.toFixed(0)}`, name: s.name, kind: '', x: s.x, z: s.z, y: s.y + 0.9, d: d + 20, far: false });
      }
    }
    for (const p of pins) {
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d < far || d > (high ? 7000 : 2600) || !front(p.x, p.z)) continue;
      all.push({ id: `far ${p.name}`, name: p.name, kind: p.kind, x: p.x, z: p.z, y: high ? world.top(p.x, p.z) + 25 : at.y + 9 + d * 0.05, d: 400 + d, far: true });
    }
    all.sort((a, b) => a.d - b.d);
    const want: Tag[] = []; let away = 0, shops = 0;
    for (const t of all) {
      if (names.has(t.name) || want.length >= MOST || (t.far && ++away > (high ? 6 : 3)) || (!t.far && !t.kind && ++shops > 6)) continue;
      names.add(t.name); want.push(t);
    }
    const keep = new Set(want.map((t) => t.id));
    for (const [id, s] of this.shown) if (!keep.has(id)) { s.e.remove(); this.shown.delete(id); }
    for (const t of want) {
      const s = this.shown.get(t.id), away = Math.hypot(t.x - at.x, t.z - at.z);
      if (s) { Object.assign(s, t); if (t.far) s.e.lastElementChild!.textContent = this.how(away); continue; }
      const e = document.createElement('div'), pic = this.icon(t.kind), text = document.createElement('b');
      text.textContent = t.name.length > 34 ? `${t.name.slice(0, 32)}…` : t.name;
      if (pic) e.append(pic);
      e.append(text);
      if (t.far) { const i = document.createElement('i'); i.textContent = this.how(away); e.append(i); e.className = 'far'; }
      this.box.append(e);
      this.shown.set(t.id, { ...t, e, wide: e.offsetWidth, on: false });
    }
  }
}
