import type { Place } from './places';
import { mercX, mercY, originAt, tileAt } from './shared/geo';
import { regionFor } from './shared/region';
import type { Answer, Ask, Late, Setup } from './shared/types';
import { Net } from './worker/net';
import { within } from './worker/pull';
import { PLANET } from './worker/sources';
import { askEarly } from './worker/survey';

interface Job { ask: Record<string, unknown>; tries: number; far: () => number; ok: (v: unknown) => void; no: (e: Error) => void }
type Timer = ReturnType<typeof setTimeout>;
interface Hand { ready: boolean; w: Worker; port: MessagePort; jobs: Map<number, { job?: Job; since: number; timer: Timer }> }

/** A worker can be fetching one square while it builds another. Only its own answers free its places. */
export class Crew {
  readonly net = new Net();
  /** What to do with trees that come later than their square. */
  late: (l: Late) => void = () => {};
  private workers = new Set<Hand>();
  private queue: Job[] = [];
  private id = 0;
  private last?: Setup;
  private floor?: number;
  private failures = 0;
  private waiting = new Set<Timer>();
  private closed?: DOMException;
  constructor(n: number) {
    for (let i = 0; i < n; i++) this.add();
  }
  private add() {
    let w: Worker | undefined, door: MessageChannel | undefined;
    try {
      w = new Worker(new URL('./worker/index.ts', import.meta.url), { type: 'module' });
      door = new MessageChannel();
      this.net.connect(door.port1);
      w.postMessage({ do: 'net', port: door.port2 }, [door.port2]);
    } catch (e) {
      w?.terminate(); door?.port1.close(); door?.port2.close();
      console.warn('worker', e);
      this.replace();
      return;
    }
    const m: Hand = { ready: false, w, port: door.port1, jobs: new Map() };
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (!this.workers.has(m)) return;
      if (data?.late) this.late(data.late);
      else if (data?.id === 0) m.ready = true;
      else {
        const task = m.jobs.get(data?.id);
        if (!task) return;
        const { job, timer } = task;
        clearTimeout(timer);
        m.jobs.delete(data.id);
        if (data.error) {
          const e = new Error(data.error);
          if (!job) return this.remove(m, e);
          job.no(e);
        } else if (job) {
          if (job.ask.do === 'tile') this.failures = 0;
          job.ok(data.ok);
        }
      }
      // Building one square can keep the other waiting for its turn. But one that hangs must not live on the answers of the others.
      for (const t of m.jobs.values()) if (Date.now() - t.since < 90000) { clearTimeout(t.timer); t.timer = this.watch(m, t.job); }
      if (data.id) this.next();
    };
    w.onerror = w.onmessageerror = () => this.remove(m, new Error('A worker stopped.'));
    this.workers.add(m);
    if (this.last) this.send(m, { do: 'setup', setup: this.last });
    if (this.floor !== undefined && this.workers.has(m)) this.post(m, { do: 'floor', floor: this.floor });
  }
  get alive() { return this.workers.size > 0 || this.waiting.size > 0; }
  private replace() {
    if (this.closed || this.failures >= 6) return;
    // Even the worker file itself may be missing.
    const n = this.failures++, timer = setTimeout(() => {
      if (!this.waiting.delete(timer)) return;
      this.add();
      this.next();
    }, n ? 250 * 2 ** (n - 1) : 0);
    this.waiting.add(timer);
  }
  private remove(m: Hand, e: Error) {
    if (!this.workers.delete(m)) return;
    m.w.terminate(); m.port.close();
    for (const { job, timer } of m.jobs.values()) {
      clearTimeout(timer);
      if (!job) continue; // A setup belongs to this worker alone.
      if (this.closed || job.tries >= 3) job.no(e);
      else this.queue.push(job);
    }
    m.jobs.clear();
    this.replace();
    this.next();
  }
  setup(setup: Setup) {
    this.last = setup;
    for (const m of this.workers) this.send(m, { do: 'setup', setup });
  }
  /** One reading for the whole city, even when the probe is slow or the worker dies. */
  async warm(tx: number, ty: number, wide: boolean) {
    const floor = await within(this.do<number>({ do: 'warm', tx, ty, wide }, () => -1), 950).catch(() => null);
    this.floor = floor ?? 0;
    for (const m of this.workers) this.post(m, { do: 'floor', floor: this.floor });
  }
  do<T>(ask: Record<string, unknown>, far: () => number): Promise<T> {
    if (this.closed) return Promise.reject(this.closed);
    return new Promise<T>((ok, no) => { this.queue.push({ ask, tries: 0, far, ok: ok as (v: unknown) => void, no }); this.next(); });
  }
  private watch(m: Hand, job?: Job) {
    const ms = job ? 30000 * job.tries : m.ready ? 5000 : 25000;
    return setTimeout(() => this.remove(m, new Error('Worker timed out.')), ms);
  }
  private post(m: Hand, ask: Ask) {
    try { m.w.postMessage(ask); } catch (e) { this.remove(m, e as Error); }
  }
  private send(m: Hand, ask: Record<string, unknown>, job?: Job) {
    const id = ++this.id;
    if (job) job.tries++;
    m.jobs.set(id, { job, since: Date.now(), timer: this.watch(m, job) });
    this.post(m, { ...ask, id } as Ask);
  }
  private next() {
    if (!this.alive) for (const j of this.queue.splice(0)) j.no(new Error('No workers left.'));
    while (this.queue.length) {
      let next: Hand | undefined;
      for (const m of this.workers) if (m.jobs.size < (next?.jobs.size ?? 2)) next = m;
      if (!next) return;
      this.queue.sort((a, b) => a.far() - b.far());
      const job = this.queue.shift()!;
      this.send(next, job.ask, job);
    }
  }
  stop() {
    const e = this.closed = new DOMException('City closed', 'AbortError');
    for (const timer of this.waiting) clearTimeout(timer);
    this.waiting.clear();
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
