import type { Place } from './places';
import { mercX, mercY, originAt, tileAt } from './shared/geo';
import { regionFor } from './shared/region';
import type { Answer, Ask, Late, Setup } from './shared/types';
import { Net } from './worker/net';
import { within } from './worker/pull';
import { PLANET } from './worker/sources';
import { askEarly } from './worker/survey';

interface Job { ask: Record<string, unknown>; far: () => number; ok: (v: unknown) => void; no: (e: Error) => void }
interface Hand { ready: boolean; w: Worker; port: MessagePort; jobs: Map<number, { job: Job; timer: ReturnType<typeof setTimeout> }> }

/** A worker can be fetching one square while it builds another. Only its own answers free its places. */
export class Crew {
  readonly net = new Net();
  /** What to do with trees that come later than their square. */
  late: (l: Late) => void = () => {};
  private workers = new Set<Hand>();
  private queue: Job[] = [];
  private id = 0;
  constructor(n: number) {
    for (let i = 0; i < n; i++) {
      try {
        const w = new Worker(new URL('./worker/index.ts', import.meta.url), { type: 'module' });
        const door = new MessageChannel(), me: Hand = { ready: false, w, port: door.port1, jobs: new Map() };
        this.net.connect(me.port);
        w.postMessage({ do: 'net', port: door.port2 }, [door.port2]);
        w.onmessage = ({ data }: MessageEvent<Answer>) => {
          if (data?.late) return this.late(data.late);
          if (data.id === 0) {
            me.ready = true;
            for (const t of me.jobs.values()) if (t.job.ask.do === 'setup') { clearTimeout(t.timer); t.timer = this.watch(me, 5000); }
            return;
          }
          const task = me.jobs.get(data?.id);
          if (!task) return;
          const { job, timer } = task;
          clearTimeout(timer);
          me.jobs.delete(data.id);
          if (data.error) job.no(new Error(data.error)); else job.ok(data.ok);
          this.next();
        };
        w.onerror = w.onmessageerror = () => this.remove(me, new Error('A worker stopped.'));
        this.workers.add(me);
      } catch (e) { console.warn('worker', e); }
    }
  }
  get alive() { return this.workers.size > 0; }
  private remove(m: Hand, e: Error) {
    if (!this.workers.delete(m)) return;
    m.w.terminate(); m.port.close();
    for (const { job, timer } of m.jobs.values()) { clearTimeout(timer); job.no(e); }
    m.jobs.clear();
    this.next();
  }
  setup(setup: Setup) {
    for (const m of this.workers) this.send(m, { ask: { do: 'setup', setup }, far: () => 0, ok: () => {}, no: (e) => this.remove(m, e) });
  }
  /** One reading for the whole city, even when the probe is slow or the worker dies. */
  async warm(tx: number, ty: number, wide: boolean) {
    const floor = await within(this.do<number>({ do: 'warm', tx, ty, wide }, () => -1), 950).catch(() => null);
    for (const { w } of this.workers) w.postMessage({ do: 'floor', floor: floor ?? 0 });
  }
  do<T>(ask: Record<string, unknown>, far: () => number): Promise<T> {
    return new Promise<T>((ok, no) => { this.queue.push({ ask, far, ok: ok as (v: unknown) => void, no }); this.next(); });
  }
  private watch(m: Hand, ms: number) { return setTimeout(() => this.remove(m, new Error('Worker timed out.')), ms); }
  private send(m: Hand, job: Job) {
    const id = ++this.id, timer = this.watch(m, job.ask.do === 'setup' ? (m.ready ? 5000 : 25000) : 30000);
    m.jobs.set(id, { job, timer });
    try { m.w.postMessage({ ...job.ask, id } as Ask); } catch (e) { this.remove(m, e as Error); }
  }
  private next() {
    if (!this.alive) for (const j of this.queue.splice(0)) j.no(new Error('No workers left.'));
    while (this.queue.length) {
      let next: Hand | undefined;
      for (const m of this.workers) if (m.jobs.size < (next?.jobs.size ?? 2)) next = m;
      if (!next) return;
      this.queue.sort((a, b) => a.far() - b.far());
      this.send(next, this.queue.shift()!);
    }
  }
  stop() {
    const e = new DOMException('City closed', 'AbortError');
    for (const j of this.queue.splice(0)) j.no(e);
    for (const m of this.workers) this.remove(m, e);
    this.net.close();
  }
}

const hands = () => { const n = navigator.hardwareConcurrency || 4, little = matchMedia('(pointer: coarse)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 8; return Math.max(2, Math.min(little ? 3 : 6, n - 2)); };
let ready: { key: string; crew: Crew } | null = null;
export function takeCrew(): Crew { const c = ready!.crew; ready = null; return c; }

/** Start the map before the page builds its bicycle or waits for landmark files. */
export function begin(p: Place) {
  const { lat, lon } = p, cc = regionFor(lat, lon, p.cc).cc, key = `${lat}/${lon}/${cc}`;
  if (ready?.key === key && ready.crew.alive) return;
  ready?.crew.stop();
  const crew = new Crew(hands()), [tx, ty] = tileAt(originAt(lat, lon), 0, 0);
  ready = { key, crew };
  crew.net.focus = [mercX(lon), mercY(lat)];
  void crew.net.get({ url: PLANET, ms: 3000 }).catch(() => {});
  void askEarly(crew.net, lat, lon, tx, ty).catch(() => {});
  crew.setup({ lat, lon, cc, clear: [], known: [] });
  void crew.warm(tx, ty, !!p.town && p.look === undefined);
}
