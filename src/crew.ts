import type { Place } from './places';
import { mercX, mercY, originAt, tileAt } from './shared/geo';
import { regionFor } from './shared/region';
import type { Answer, Ask, Setup } from './shared/types';

/** Fetches for all the others, from the moment the page is there. */
const net = new Worker(new URL('./worker/net.ts', import.meta.url), { type: 'module' });
net.onerror = (e) => console.warn('Every worker fetches for itself now.', e.message);

interface Job { by?: Worker; ask: Record<string, unknown>; far: () => number; ok: (v: unknown) => void; no: (e: Error) => void }

/** A few workers that build the city. The nearest tile always goes first. */
export class Crew {
  private workers: { w: Worker; busy: number }[] = [];
  private queue: Job[] = [];
  private waiting = new Map<number, Job>();
  private id = 0;
  constructor(n: number) {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker/index.ts', import.meta.url), { type: 'module' }), me = { w, busy: 0 };
      w.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (!data.id) return; // nobody asked for that
        me.busy--;
        const j = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.error) j?.no(new Error(data.error)); else j?.ok(data.ok);
        this.next();
      };
      // The worker itself could not be loaded or has died: whoever waits for it must hear about that.
      w.onerror = (e) => { me.busy = 0; for (const [id, j] of this.waiting) if (j.by === w) { this.waiting.delete(id); j.no(new Error(e.message || 'A worker stopped.')); } };
      this.workers.push(me);
    }
  }
  /** The first message to every worker. Whatever is asked after it waits behind it. */
  setup(setup: Setup) {
    for (const m of this.workers) {
      const door = new MessageChannel();
      net.postMessage({ port: door.port1 }, [door.port1]);
      this.send(m, { ask: { do: 'setup', setup: { ...setup, net: door.port2 } }, far: () => 0, ok: () => undefined, no: (e) => console.error('worker', e) }, [door.port2]);
    }
  }
  /** Nobody waits for this one, it only makes the next ones quicker. */
  warm(tx: number, ty: number, wide: boolean) { this.workers[0].w.postMessage({ id: 0, do: 'warm', tx, ty, wide } as Ask); }
  do<T>(ask: Record<string, unknown>, far: () => number): Promise<T> {
    return new Promise<T>((ok, no) => { this.queue.push({ ask, far, ok: ok as (v: unknown) => void, no }); this.next(); });
  }
  private send(m: { w: Worker; busy: number }, j: Job, move: Transferable[] = []) {
    const id = ++this.id;
    j.by = m.w;
    this.waiting.set(id, j);
    m.busy++;
    m.w.postMessage({ ...j.ask, id } as Ask, move);
  }
  private next() {
    while (this.queue.length) {
      const m = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a));
      if (m.busy >= 2) return;
      this.queue.sort((a, b) => b.far() - a.far());
      this.send(m, this.queue.pop()!);
    }
  }
  stop() { for (const m of this.workers) m.w.terminate(); this.queue = []; this.waiting.clear(); }
}
const hands = () => { const n = navigator.hardwareConcurrency || 4, little = matchMedia('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 8; return Math.max(2, Math.min(little ? 3 : 6, n - 2)); };
let ready: Crew | null = null;
/** The workers for a city. Those that were set to work before the page was ready come first. */
export function takeCrew(): Crew { const c = ready ?? new Crew(hands()); ready = null; return c; }
/** What lies closest to this place is fetched first. */
export function focusOn(lat: number, lon: number) { net.postMessage({ focus: [mercX(lon), mercY(lat)] }); }
/** Sets the workers to work for a place, long before there is anything to draw it with: they find and fetch what the first streets are made from. */
export function begin(p: Place) {
  const cc = regionFor(p.lat, p.lon, p.cc).cc, [tx, ty] = tileAt(originAt(p.lat, p.lon), 0, 0);
  focusOn(p.lat, p.lon);
  ready = new Crew(hands());
  ready.setup({ lat: p.lat, lon: p.lon, cc, clear: [], known: [] });
  ready.warm(tx, ty, !!p.town && p.look === undefined);
}
