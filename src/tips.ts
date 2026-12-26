import { phone } from './machine';

// What one can do here, told one thing at a time while riding.

/** button: what does it in the bar, null for a hint that only tells something. at: seconds of riding before it comes. */
interface Tip { id: string; button: string | null; key: string; before: string; after: string; touch: string; at: number; stay: number; loud?: boolean }

const BIKE: Tip = { id: 'steer', button: null, key: '', before: '', after: '', touch: 'Hold to pedal, slide to steer', at: 0.6, stay: 20, loud: true };
const CARVE = "You're on skis. Lean left and right to carve.";
const SKI: Tip = { ...BIKE, id: 'ski', before: CARVE, touch: CARVE, stay: 4, loud: false };
const FLY: Tip = { ...BIKE, id: 'flyforward', touch: 'Hold to fly forward, slide to steer', at: 1.5 };
const LAND: Tip = { ...BIKE, id: 'land', touch: 'Double-tap to land', at: 0, stay: 5 };
/** On the first flight ever, once one hangs in the air. What stands in brackets is a key. */
const AIR: Tip = { id: 'air', button: null, key: '', before: 'Hold the [space bar] to climb higher and hold [Shift] to move faster', after: '', touch: 'Hold Up to climb higher', at: 5, stay: 9, loud: true };
/** Also in the air, on every visit until the large map was opened once. */
const MAP: Tip = { id: 'mapopen', button: 'mapopen', key: '', before: 'Click the map to visit your favorite place', after: '', touch: 'Tap the map to visit your favorite place', at: 10, stay: 12, loud: true };

const TIPS: Tip[] = [
  { id: 'pack', button: 'pack', key: 'J', before: 'Press', after: 'for jetpack mode', touch: 'Double-tap to fly', at: 27, stay: 12, loud: true },
  { id: 'see', button: 'see', key: 'L', before: 'Press', after: 'to jump to a landmark', touch: 'Tap here to jump to a landmark', at: 60, stay: 7 },
  { id: 'light', button: 'light', key: 'T', before: 'Press', after: 'to change the time of day', touch: 'Tap here to change the time of day', at: 90, stay: 7 },
  { id: 'wave', button: null, key: '', before: 'Wave your mouse to see all the controls', after: '', touch: '', at: 120, stay: 7 },
  // Whoever has missed it gets a second chance.
  { id: 'pack', button: 'pack', key: 'J', before: 'You can fly! Press', after: 'for jetpack mode', touch: 'You can fly! Just double-tap', at: 165, stay: 12, loud: true },
];
/** Seconds between hints, and enough time to see the finger slide both ways. */
const PAUSE = 2, SWEEP = 4;

export class Tips {
  private time = 0; private next = 0; private aloft = 0; private flying = false; private now: Tip | null = null; private left = 0; private quiet = PAUSE;
  private pedaling = BIKE.stay; private told = false; private landing = false;
  /** What this person knows already, also from earlier visits. */
  private known = new Set<string>();

  constructor(private box: HTMLElement) {
    try { for (const id of JSON.parse(localStorage.getItem('known') ?? '[]') as string[]) this.known.add(id); } catch { /* nothing kept, or not allowed here */ }
    for (const id of ['see', 'light']) document.getElementById(id)?.addEventListener('click', () => this.learn(id));
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.onclick = () => { const b = this.now?.button; if (this.now !== BIKE && this.now !== FLY) this.hide(); if (b) document.getElementById(b)?.click(); };
  }

  /** Only an open map counts. The first opening gets a longer welcome. */
  firstMap() { const first = !this.known.has(MAP.id); this.learn(MAP.id); return first; }
  steered(flying: boolean) {
    const id = flying ? FLY.id : BIKE.id;
    if (this.known.has(id)) return;
    this.keep(id);
    if (this.now?.id === id) this.left = Math.min(this.left, 0.8);
  }

  /** free: on the way, with nothing open. flying: with the jetpack on. */
  update(dt: number, free: boolean, flying: boolean, skiing = false) {
    if (flying !== this.flying) {
      this.flying = flying; this.aloft = 0; if (this.now) this.hide();
      if (flying) { this.keep('pack'); this.landing = phone && this.known.has(FLY.id); }
    }
    if (!free) { if (this.now) this.hide(); this.quiet = this.time ? 0 : PAUSE; return; }
    if (skiing) {
      if (this.now && this.now !== SKI) this.hide();
      if (!this.known.has(SKI.id)) this.show(SKI);
      else if (this.now && (this.left -= dt) <= 0) this.hide();
      return;
    }
    if (this.now === SKI) this.hide();
    this.time += dt;
    if (flying) this.aloft += dt;
    if (this.now) { if (this.now === BIKE) this.pedaling -= dt; if ((this.left -= dt) <= 0) this.hide(); return; }
    this.quiet += dt;
    const map = !this.told && !this.known.has(MAP.id);
    const room = map ? Math.max(SWEEP, MAP.at - this.time - PAUSE) : Infinity;
    const left = FLY.at + FLY.stay - this.aloft;
    const steer = flying && phone && !this.known.has(FLY.id) && left > 0;
    // Give a new flyer at least one full sweep of the finger, then let the map in.
    if (steer && this.aloft < FLY.at + SWEEP) {
      if (this.aloft >= FLY.at) this.show(FLY, Math.min(left, room));
      return;
    }
    if (this.quiet < PAUSE) return;
    if (map && this.time >= MAP.at) { this.show(MAP); return; }
    if (flying) {
      if (steer) { if (!map && left >= SWEEP) this.show(FLY, left); }
      else if (!this.known.has(AIR.id) && this.aloft >= AIR.at) this.show(AIR, Math.min(AIR.stay, room));
      else if (this.landing && room >= LAND.stay) { this.landing = false; this.show(LAND); }
      return;
    }
    const t = TIPS[this.next];
    if (t && this.time >= t.at) {
      this.next++;
      if (!this.known.has(t.id) && (phone ? t.touch : t.before)) this.show(t);
      return;
    }
    // Even someone who has not moved yet should find the map. Resume the drawing when there is room.
    if (phone && this.time >= BIKE.at && this.pedaling > 0 && !this.known.has(BIKE.id)) {
      const gap = (map ? MAP.at : t?.at ?? Infinity) - this.time - PAUSE;
      if (gap > 3) this.show(BIKE, Math.min(this.pedaling, gap));
    }
  }

  private show(t: Tip, stay = t.stay) {
    this.now = t; this.left = stay;
    const part = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    this.box.firstElementChild!.replaceChildren(...(phone ? [part('span', t.touch)] : [...t.before.split(/\[(.+?)\]/).map((s, i) => part(i % 2 ? 'kbd' : 'span', s)), ...(t.key ? [part('kbd', t.key), part('span', t.after)] : [])]));
    this.box.classList.toggle('loud', !!t.loud);
    this.box.classList.toggle('gesture', t === BIKE || t === FLY);
    this.box.tabIndex = t.button ? 0 : -1;
    this.box.hidden = false; document.body.classList.add('tipped'); document.body.classList.toggle('maptip', t === MAP);
    if (!t.loud || t === AIR) this.keep(t.id);
  }
  private hide() {
    // Whoever had no time to read it gets it once more.
    if (this.now === MAP && this.left < MAP.stay - PAUSE) this.told = true;
    this.now = null; this.quiet = 0; this.box.hidden = true; document.body.classList.remove('tipped', 'maptip');
  }
  private learn(id: string) { this.keep(id); if (this.now?.id === id) this.hide(); }
  private keep(id: string) {
    if (this.known.has(id)) return;
    this.known.add(id);
    try { localStorage.setItem('known', JSON.stringify([...this.known])); } catch { /* not allowed here */ }
  }
}
