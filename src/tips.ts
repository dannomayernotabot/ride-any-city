// What one can do here, told one thing at a time while riding. The jetpack comes first and loudest.

/** button: what does it in the bar, null for a hint that only tells something. at: seconds of riding before it comes. */
interface Tip { id: string; button: string | null; key: string; before: string; after: string; touch: string; at: number; stay: number; loud?: boolean }

const TIPS: Tip[] = [
  { id: 'pack', button: 'pack', key: 'J', before: 'Press', after: 'for jetpack mode', touch: 'Tap here for jetpack mode', at: 10, stay: 12, loud: true },
  { id: 'see', button: 'see', key: 'L', before: 'Press', after: 'to jump to a landmark', touch: 'Tap here to jump to a landmark', at: 45, stay: 7 },
  { id: 'light', button: 'light', key: 'T', before: 'Press', after: 'to change the time of day', touch: 'Tap here to change the time of day', at: 75, stay: 7 },
  { id: 'wave', button: null, key: '', before: 'Wave your mouse to see all the controls', after: '', touch: '', at: 105, stay: 7 },
  // Whoever has missed it gets a second chance.
  { id: 'pack', button: 'pack', key: 'J', before: 'You can fly! Press', after: 'for jetpack mode', touch: 'You can fly! Tap here for jetpack mode', at: 150, stay: 12, loud: true },
];
const KEYS: Record<string, string> = { KeyJ: 'pack', KeyL: 'see', KeyP: 'see', KeyT: 'light' };

export class Tips {
  private time = 0; private next = 0; private now: Tip | null = null; private left = 0;
  /** What this person knows already, also from earlier visits. */ private known = new Set<string>();
  private touch = matchMedia('(pointer: coarse)').matches;

  constructor(private box: HTMLElement) {
    try { for (const id of JSON.parse(localStorage.getItem('known') ?? '[]') as string[]) this.known.add(id); } catch { /* nothing kept, or not allowed here */ }
    for (const id of new Set(Object.values(KEYS))) document.getElementById(id)?.addEventListener('click', () => this.learn(id));
    addEventListener('keydown', (e) => { if (KEYS[e.code] && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLInputElement)) this.learn(KEYS[e.code]); });
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.onclick = () => { const b = this.now?.button; this.hide(); if (b) document.getElementById(b)?.click(); };
  }

  /** free: riding along, with nothing open and no jetpack on. */
  update(dt: number, free: boolean) {
    if (!free) { if (this.now) this.hide(); return; }
    this.time += dt;
    if (this.now) { if ((this.left -= dt) < 0) this.hide(); return; }
    const t = TIPS[this.next];
    if (!t || this.time < t.at) return;
    this.next++;
    if (!this.known.has(t.id) && (t.touch || !this.touch)) this.show(t);
  }

  private show(t: Tip) {
    this.now = t; this.left = t.stay;
    const part = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    this.box.replaceChildren(...(this.touch ? [part('span', t.touch)] : [part('span', t.before), ...(t.key ? [part('kbd', t.key), part('span', t.after)] : [])]));
    this.box.classList.toggle('loud', !!t.loud);
    this.box.hidden = false; document.body.classList.add('tipped');
    // The quiet ones are said once. The jetpack is offered on every visit until somebody has flown.
    if (!t.loud) this.keep(t.id);
  }
  private hide() { this.now = null; this.box.hidden = true; document.body.classList.remove('tipped'); }
  private learn(id: string) { this.keep(id); if (this.now?.id === id) this.hide(); }
  private keep(id: string) {
    if (this.known.has(id)) return;
    this.known.add(id);
    try { localStorage.setItem('known', JSON.stringify([...this.known])); } catch { /* not allowed here */ }
  }
}
