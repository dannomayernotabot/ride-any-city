// How the workers get map data: through the one worker that fetches for all of them (net.ts), or by themselves where there is none, as in the tests.

export interface Wanted { url: string; /** A piece of a file: its first byte and its length. */ from?: number; long?: number; /** How many milliseconds to wait. */ ms: number; /** Which place it belongs to, in Mercator units (0..1). What lies close to the rider is fetched first. */ at?: [number, number] }
/** The middle of a square of the map. */
export const middle = (z: number, x: number, y: number): [number, number] => [(x + 0.5) / 2 ** z, (y + 0.5) / 2 ** z];
export interface Answered { status: number; body: ArrayBuffer | null }
export type Pull = (w: Wanted) => Promise<Answered>;

export async function fetched({ url, from, long, ms }: Wanted): Promise<Answered> {
  const piece = from !== undefined && long !== undefined, r = await fetch(url, { signal: AbortSignal.timeout(ms), ...(piece ? { headers: { range: `bytes=${from}-${from + long - 1}` } } : {}) });
  // To a piece the answer is 206. 200 would be the whole file, and some of them have 180 gigabytes.
  if (!r.ok || (piece && r.status !== 206)) { await r.body?.cancel(); return { status: r.ok ? 416 : r.status, body: null }; }
  return { status: r.status, body: await r.arrayBuffer() };
}

let port: MessagePort | null = null, count = 0;
const waiting = new Map<number, { ok: (a: Answered) => void; no: (e: Error) => void }>();

/** From now on everything comes through this door. */
export function through(p: MessagePort) {
  port = p;
  p.onmessage = ({ data }: MessageEvent<Answered & { id: number; error?: string }>) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) w?.no(new Error(data.error)); else w?.ok({ status: data.status, body: data.body });
  };
}

export const pull: Pull = (w) => {
  if (!port) return fetched(w);
  const id = ++count, p = port;
  return new Promise<Answered>((ok, no) => {
    // Should the other worker have died, then this one goes by itself.
    const late = setTimeout(() => { if (waiting.delete(id)) { port = null; fetched(w).then(ok, no); } }, w.ms + 30000);
    waiting.set(id, { ok: (a) => { clearTimeout(late); ok(a); }, no: (e) => { clearTimeout(late); no(e); } });
    p.postMessage({ ...w, id });
  });
};

/** What comes too late counts as not there: the city must not wait for something it can do without. */
export function within<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<null>((ok) => { t = setTimeout(() => ok(null), ms); })]).finally(() => clearTimeout(t));
}
