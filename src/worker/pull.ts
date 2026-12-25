// How the workers get map data: through their crew (net.ts), or by themselves where there is none, as in the tests.

export interface Wanted { url: string; extra?: boolean; /** A piece of a file: its first byte and its length. */ from?: number; long?: number; /** How many milliseconds to wait. */ ms: number; /** Past the browser's own store. */ fresh?: boolean; /** Which place it belongs to, in Mercator units (0..1). What lies close to the rider is fetched first. */ at?: [number, number] }
/** The middle of a square of the map. */
export const middle = (z: number, x: number, y: number): [number, number] => [(x + 0.5) / 2 ** z, (y + 0.5) / 2 ** z];
export interface Answered { status: number; body: ArrayBuffer | null }
export type Pull = (w: Wanted) => Promise<Answered>;

export async function fetched(w: Wanted, stop?: AbortSignal): Promise<Answered> {
  const timeout = AbortSignal.timeout(w.ms);
  if (!stop) return read(w, timeout);
  if (AbortSignal.any) return read(w, AbortSignal.any([stop, timeout]));
  // Before Safari 17.4, join the two signals ourselves until the last byte arrives.
  stop.throwIfAborted();
  const both = new AbortController(), cancel = () => both.abort(stop.reason), late = () => both.abort(timeout.reason);
  stop.addEventListener('abort', cancel);
  timeout.addEventListener('abort', late);
  try { return await read(w, both.signal); }
  finally { stop.removeEventListener('abort', cancel); timeout.removeEventListener('abort', late); }
}

async function read({ url, from, long, extra, fresh }: Wanted, signal: AbortSignal): Promise<Answered> {
  const piece = from !== undefined && long !== undefined, r = await fetch(url, { signal, priority: extra ? 'low' : 'high', ...(fresh ? { cache: 'reload' as const } : {}), ...(piece ? { headers: { range: `bytes=${from}-${from + long - 1}` } } : {}) });
  // To a piece the answer is 206. 200 would be the whole file, and some of them have 180 gigabytes.
  if (r.status === 204 || !r.ok || (piece && r.status !== 206)) { await r.body?.cancel(); return { status: piece && r.ok ? 416 : r.status, body: null }; }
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

/** A response that arrived intact enough to cache but could not be read. */
export function unreadable(url: string) { port?.postMessage({ forget: url }); }

export const pull: Pull = (w) => {
  if (!port) return fetched(w);
  const id = ++count, p = port;
  return new Promise<Answered>((ok, no) => {
    waiting.set(id, { ok, no });
    p.postMessage({ ...w, id });
  });
};

/** Asks again if it fails, each time after a longer pause. */
export async function again<T>(ask: () => Promise<T>, tries: number): Promise<T> {
  for (let wait = 700; ; wait *= 2) try { return await ask(); } catch (e) { if (--tries < 1) throw e; await new Promise((ok) => setTimeout(ok, Math.min(20000, wait))); }
}

/** What comes too late counts as not there: the city must not wait for something it can do without. */
export function within<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<null>((ok) => { t = setTimeout(() => ok(null), ms); })]).finally(() => clearTimeout(t));
}
