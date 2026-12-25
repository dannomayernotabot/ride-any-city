import { phone } from './machine';

// What one can do here, told one thing at a time while riding. The jetpack comes first and loudest.

/** button: what does it in the bar, null for a hint that only tells something. at: seconds of riding before it comes. */
interface Tip { id: string; button: string | null; key: string; before: string; after: string; touch: string; at: number; stay: number; loud?: boolean }

const TIPS: Tip[] = [
  { id: 'steer', button: null, key: '', before: '', after: '', touch: 'Hold to pedal, slide to steer', at: 0.6, stay: 9, loud: true },
  { id: 'pack', button: 'pack', key: 'J', before: 'Press', after: 'for jetpack mode', touch: 'Double-tap to fly', at: 10, stay: 12, loud: true },
  { id: 'see', button: 'see', key: 'L', before: 'Press', after: 'to jump to a landmark', touch: 'Tap here to jump to a landmark', at: 45, stay: 7 },
  { id: 'light', button: 'light', key: 'T', before: 'Press', after: 'to change the time of day', touch: 'Tap here to change the time of day', at: 75, stay: 7 },
  { id: 'wave', button: null, key: '', before: 'Wave your mouse to see all the controls', after: '', touch: '', at: 105, stay: 7 },
  // Whoever has missed it gets a second chance.
  { id: 'pack', button: 'pack', key: 'J', before: 'You can fly! Press', after: 'for jetpack mode', touch: 'You can fly! Just double-tap', at: 150, stay: 12, loud: true },
];
/** The place of the jetpack among them. */
const PACK = TIPS.findIndex((t) => t.id === 'pack');
/** On the first flight ever, once one hangs in the air. What stands in brackets is a key. */
const AIR: Tip = { id: 'air', button: null, key: '', before: 'Hold the [space bar] to climb higher and hold [Shift] to move faster', after: '', touch: 'Hold Up to climb higher', at: 5, stay: 9, loud: true };
/** Comes after the jetpack, also in the air, on every visit until the large map was opened once. */
const MAP: Tip = { id: 'mapopen', button: 'mapopen', key: '', before: 'Click the map to drop in anywhere', after: '', touch: 'Tap the map to drop in anywhere', at: 0, stay: 12, loud: true };
/** Seconds between two hints. One that is held up by another comes later. */
const PAUSE = 4;

export class Tips {
  private time = 0; private next = 0; /** Seconds since take-off. */ private aloft = 0; private flying = false; private now: Tip | null = null; private left = 0; /** Seconds without a hint. */ private quiet = PAUSE; /** The one about the map has been read. */ private told = false;
  /** What this person knows already, also from earlier visits. */ private known = new Set<string>();
  private touch = phone;

  constructor(private box: HTMLElement) {
    try { for (const id of JSON.parse(localStorage.getItem('known') ?? '[]') as string[]) this.known.add(id); } catch { /* nothing kept, or not allowed here */ }
    for (const id of ['pack', 'see', 'light']) document.getElementById(id)?.addEventListener('click', () => this.learn(id));
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.onclick = () => { const b = this.now?.button; this.hide(); if (b) document.getElementById(b)?.click(); };
  }

  private get mapped() { return document.body.classList.contains('mapped'); }
  /** free: on the way, with nothing open. flying: with the jetpack on. */
  update(dt: number, free: boolean, flying: boolean) {
    if (flying !== this.flying) { this.flying = flying; this.aloft = 0; if (this.now) this.hide(); }
    if (this.mapped) this.learn(MAP.id);
    // Not at once after something was open, and not on top of the name of a place.
    if (!free) { if (this.now) this.hide(); this.quiet = 0; return; }
    if (flying) this.aloft += dt; else this.time += dt;
    if (this.now) { if ((this.left -= dt) < 0) this.hide(); return; }
    if ((this.quiet += dt) < PAUSE) return;
    if (flying && !this.known.has(AIR.id)) { if (this.aloft >= AIR.at) this.show(AIR); return; }
    const t = TIPS[this.next], packed = this.next > PACK || (this.known.has('pack') && (flying || this.time >= TIPS[PACK].at));
    if (packed && !this.told && !this.known.has(MAP.id) && (!flying || this.aloft >= PAUSE)) { this.show(MAP); return; }
    if (flying) return;
    if (!t || this.time < t.at) return;
    this.next++;
    if (!this.known.has(t.id) && (this.touch ? t.touch : t.before)) this.show(t);
  }

  private show(t: Tip) {
    this.now = t; this.left = t.stay;
    const part = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    this.box.replaceChildren(...(this.touch ? [part('span', t.touch)] : [...t.before.split(/\[(.+?)\]/).map((s, i) => part(i % 2 ? 'kbd' : 'span', s)), ...(t.key ? [part('kbd', t.key), part('span', t.after)] : [])]));
    this.box.classList.toggle('loud', !!t.loud);
    this.box.hidden = false; document.body.classList.add('tipped'); document.body.classList.toggle('maptip', t === MAP);
    // The quiet ones are said once. The jetpack is offered on every visit until somebody has flown.
    if (!t.loud || t === AIR) this.keep(t.id);
  }
  private hide() {
    // Whoever had no time to read it gets it once more.
    if (this.now === MAP && this.left < MAP.stay - PAUSE) this.told = true;
    this.now = null; this.quiet = 0; this.box.hidden = true; document.body.classList.remove('tipped', 'maptip');
  }
  learn(id: string) { this.keep(id); if (this.now?.id === id) this.hide(); }
  private keep(id: string) {
    if (this.known.has(id)) return;
    this.known.add(id);
    try { localStorage.setItem('known', JSON.stringify([...this.known])); } catch { /* not allowed here */ }
  }
}
