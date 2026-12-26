import { type Answered, fetched, type Wanted } from './pull';
import { plan } from '../machine';
import { PLANET, template } from './sources';

// Only completed answers outlive a city. Missing files are common in the height data.
const kept = new Map<string, { a: Answered; until: number }>();
let bytes = 0;
function forget(key: string) {
  bytes -= kept.get(key)?.a.body?.byteLength ?? 0;
  kept.delete(key);
}
function save(key: string, a: Answered) {
  if (key === PLANET) template(a.body); // a proxy's error page can also be a 200
  const empty = a.status === 404 || a.status === 204;
  if (!empty && !a.body?.byteLength) return;
  forget(key);
  kept.set(key, { a, until: empty ? Date.now() + 30000 : Infinity });
  bytes += a.body?.byteLength ?? 0;
  while (bytes > plan.cache || kept.size > 1024) forget(kept.keys().next().value!);
}

interface Request { w: Wanted; key: string; ok: (a: Answered) => void; no: (e: unknown) => void }
interface Line { active: number; max: number; jobs: Request[] }

/** One queue per crew, shared by all builders. A slow photo server can't occupy the lines for streets. */
export class Net {
  private pending = new Map<string, Promise<Answered>>();
  private hosts = new Map<string, Line>();
  private stop = new AbortController();
  private active = 0;
  /** Addresses whose last answer was damaged. The browser may have kept that one too. */ private spoiled = new Set<string>();
  focus: [number, number] = [0.5, 0.5];

  async get(w: Wanted): Promise<Answered> {
    if (w.url.startsWith('./') || w.url.startsWith('/')) w = { ...w, url: new URL(w.url, location.href).href };
    const key = w.from === undefined ? w.url : `${w.url} ${w.from}+${w.long}`, have = kept.get(key);
    if (have) {
      kept.delete(key); kept.set(key, have);
      if (have.until > Date.now()) return have.a;
      forget(key);
    }
    if (this.stop.signal.aborted) throw this.stop.signal.reason;
    const waiting = this.pending.get(key);
    if (waiting) return waiting;
    const { host, protocol } = new URL(w.url);
    if (protocol !== 'https:' && protocol !== 'http:') throw new Error('Bad map address');
    let line = this.hosts.get(host);
    if (!line) this.hosts.set(host, line = { active: 0, max: host.endsWith('.amazonaws.com') ? 6 : 10, jobs: [] });
    const answer = new Promise<Answered>((ok, no) => line.jobs.push({ w, key, ok, no }));
    this.pending.set(key, answer);
    this.next();
    return answer;
  }

  private next() {
    const [x, y] = this.focus;
    while (this.active < 22) {
      let best = Infinity, take: Line | undefined, at = 0;
      for (const l of this.hosts.values()) if (l.active < l.max) {
        for (let i = 0; i < l.jobs.length; i++) {
          const { at: p, extra } = l.jobs[i].w;
          if (extra && this.active >= 16) continue;
          const dx = p ? Math.abs(p[0] - x) : 0, d = p ? Math.hypot(Math.min(dx, 1 - dx), p[1] - y) : 0;
          if (d < best) { best = d; take = l; at = i; }
        }
      }
      if (!take) break;
      void this.run(take, take.jobs.splice(at, 1)[0]);
    }
  }
  private async run(line: Line, { w, key, ok, no }: Request) {
    this.active++; line.active++;
    try {
      const a = await fetched({ ...w, fresh: this.spoiled.delete(key) }, this.stop.signal);
      save(key, a);
      ok(a);
    } catch (e) { no(e); }
    finally { this.active--; line.active--; this.pending.delete(key); this.next(); }
  }
  connect(port: MessagePort) {
    port.onmessage = ({ data: w }: MessageEvent<Wanted & { id: number; forget?: string }>) => {
      if (w.forget) { const key = new URL(w.forget, location.href).href; forget(key); this.spoiled.add(key); return; }
      this.get(w).then((a) => port.postMessage({ id: w.id, ...a }), (e) => port.postMessage({ id: w.id, error: String(e) }));
    };
  }
  close() {
    this.stop.abort();
    for (const l of this.hosts.values()) for (const j of l.jobs.splice(0)) j.no(this.stop.signal.reason);
    this.pending.clear();
  }
}
