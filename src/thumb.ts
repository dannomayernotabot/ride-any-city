// Riding with one thumb. Hold anywhere on the picture to pedal, slide to the sides to steer and down to brake; let go to roll. A second finger looks around.
// Two short taps close together change between bicycle and jetpack. All of it is measured from where the thumb came down, so it does not matter which hand it is.

/** Seconds. A touch shorter than this is a tap, and does nothing to the bicycle. */ const TAP = 0.22;
/** Seconds between two taps that belong together, and how many points they may lie apart. */ const TWICE = 0.32, CLOSE = 48;
/** A finger that has moved so many points does not tap any more. */ const SLIP = 14;
/** So many points to the side nothing happens yet, and so many down. */ const DEAD = 9, DOWN = 42;

export interface Grip { go: number; brake: number; turn: number }
interface Finger { id: number; x0: number; y0: number; x: number; y: number; since: number; moved: boolean }
interface Told { /** Two taps. */ twice(): void; look(dx: number, dy: number): void; /** The thumb rests on the picture: on the left half? Holding and steering? */ rests(left: boolean, steering: boolean): void }
const NONE: Grip = { go: 0, brake: 0, turn: 0 };

export class Thumb {
  private first: Finger | null = null; private second: Finger | null = null;
  private tapped: { at: number; x: number; y: number } | null = null;
  constructor(private told: Told) {}

  /** Seconds, as in all of these. */
  down(id: number, x: number, y: number, now: number) {
    const f = { id, x0: x, y0: y, x, y, since: now, moved: false };
    if (!this.first) this.first = f;
    else if (!this.second) { this.second = f; this.first.moved = true; }
  }
  move(id: number, x: number, y: number) {
    const { first: f, second: s } = this;
    if (s?.id === id) { this.told.look(x - s.x, y - s.y); s.x = x; s.y = y; }
    else if (f?.id === id) { f.x = x; f.y = y; if (Math.hypot(x - f.x0, y - f.y0) > SLIP) f.moved = true; }
  }
  /** lost: the browser has taken the finger away. */
  up(id: number, now: number, lost = false) {
    if (this.second?.id === id) { this.second = null; return; }
    const f = this.first, before = this.tapped;
    if (f?.id !== id) return;
    this.first = this.tapped = null;
    if (lost || this.holds(f, now)) return;
    if (before && f.since - before.at < TWICE && Math.hypot(f.x0 - before.x, f.y0 - before.y) < CLOSE) { this.told.twice(); return; }
    this.tapped = { at: now, x: f.x0, y: f.y0 };
  }
  clear() { this.first = this.second = this.tapped = null; }
  get tuck() { return !!this.first && this.first.y0 - this.first.y > 45; }
  get looking() { return !!this.second; }
  private holds(f: Finger, now: number) { return f.moved || now - f.since >= TAP; }

  /** What the thumb wants now. v: metres a second. The faster, the farther one has to slide. */
  read(now: number, v: number, wide = innerWidth): Grip {
    const f = this.first;
    if (!f || !this.holds(f, now)) return NONE;
    const full = 62 + 3.2 * Math.min(15, Math.abs(v)), dx = f.x - f.x0, far = Math.abs(dx), dy = f.y - f.y0;
    const turn = Math.sign(dx) * Math.min(1, Math.max(0, (far - DEAD) / (full - DEAD))) ** 1.3;
    // A thumb that has gone too far takes the middle along, so that the way back begins at once.
    if (far > full + 14) f.x0 = f.x - Math.sign(dx) * (full + 14);
    if (dy < -60) f.y0 = f.y + 60;
    // A thumb goes to the side in a bow. That is not meant as a brake.
    const brake = dy > DOWN && dy > far * 0.8 ? Math.min(1, 0.25 + (dy - DOWN) / 55) : 0;
    if (now - f.since > 0.6) this.told.rests(f.x0 < wide / 2, !brake && far > SLIP);
    return { go: brake ? 0 : 1, brake, turn };
  }

  /** Listens to the fingers on the picture, and keeps the browser from scrolling, zooming or going back a page. */
  listen(on: HTMLElement) {
    const s = (e: Event) => e.timeStamp / 1000, finger = (e: PointerEvent) => e.pointerType !== 'mouse';
    on.addEventListener('pointerdown', (e) => { if (finger(e)) { try { on.setPointerCapture(e.pointerId); } catch { /* gone already */ } this.down(e.pointerId, e.clientX, e.clientY, s(e)); } });
    on.addEventListener('pointermove', (e) => { if (finger(e)) this.move(e.pointerId, e.clientX, e.clientY); });
    on.addEventListener('pointerup', (e) => { if (finger(e)) this.up(e.pointerId, s(e)); });
    on.addEventListener('pointercancel', (e) => { if (finger(e)) this.up(e.pointerId, s(e), true); });
    for (const n of ['touchstart', 'touchmove', 'touchend', 'contextmenu', 'dblclick']) on.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    // Safari has a gesture of its own for two fingers.
    for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false } as AddEventListenerOptions);
  }
}
