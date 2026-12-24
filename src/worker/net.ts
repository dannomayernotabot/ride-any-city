import { type Answered, fetched, type Wanted } from './pull';
import { Overture } from './overture';
import { PLANET } from './sources';

// All map data comes through this one worker. The others build neighbouring squares and need much of the same, so everything is fetched once
// and handed out as often as it is asked for. It lives as long as the page, so the next city finds the big files already open.

/** So many bytes are kept for whoever asks later. */
const ROOM = 48e6;
const kept = new Map<string, { answer: Promise<Answered>; size: number }>();
let full = 0;

/** Where the rider is or will be, in Mercator units. */
let focus: [number, number] = [0.5, 0.5];
/** How far off a thing is needed, in squares of the map at zoom 14. What belongs to no place in particular opens the way for the rest. */
const rank = (w: Wanted) => (w.at ? Math.hypot(Math.min(Math.abs(w.at[0] - focus[0]), 1 - Math.abs(w.at[0] - focus[0])), w.at[1] - focus[1]) * 16384 : 0);
/** So many at once. More would only take the line away from each other, and what the rider stands on would come last. */
const LINES = 14;
/** Amazon's servers take only six requests at a time from one browser, whatever they are for. So the line there must be in the right order before it forms. */
const SIX = 'amazonaws.com';
const queue: { w: Wanted; ok: (a: Promise<Answered>) => void }[] = [];
const running = new Set<{ host: string; rank: number }>();
function may(host: string, r: number): boolean {
  if (!host.endsWith(SIX)) return running.size < LINES || r < 2.3;
  let there = 0, first = false;
  for (const o of running) if (o.host === host) { there++; first ||= o.rank < 0.8; }
  // While the square with the rider in it is still coming, the others leave it most of the line.
  return there < (first && r > 0.8 ? 4 : 6);
}
function next() {
  queue.sort((a, b) => rank(a.w) - rank(b.w));
  for (let i = 0; i < queue.length; i++) {
    const { w, ok } = queue[i], me = { host: new URL(w.url).host, rank: rank(w) };
    if (!may(me.host, me.rank)) continue;
    queue.splice(i--, 1);
    running.add(me);
    const a = fetched(w);
    a.catch(() => undefined).finally(() => { running.delete(me); next(); });
    ok(a);
  }
}
const inTurn = (w: Wanted) => new Promise<Answered>((ok) => { queue.push({ w, ok }); next(); });

function get(w: Wanted): Promise<Answered> {
  const key = w.from === undefined ? w.url : `${w.url} ${w.from}+${w.long}`, have = kept.get(key);
  if (have) { kept.delete(key); kept.set(key, have); return have.answer; } // now the last one to go
  const me = { answer: inTurn(w), size: 0 };
  kept.set(key, me);
  me.answer.then((a) => {
    // Something else than an answer may be gone the next time.
    if (a.status >= 500 || a.status === 429) { if (kept.get(key) === me) kept.delete(key); return; }
    if (kept.get(key) !== me) return;
    full += me.size = a.body?.byteLength ?? 0;
    for (const [k, o] of kept) { if (full <= ROOM) break; if (o !== me && o.size) { full -= o.size; kept.delete(k); } }
  }, () => { if (kept.get(key) === me) kept.delete(key); });
  return me.answer;
}

self.onmessage = ({ data }: MessageEvent<{ port?: MessagePort; focus?: [number, number] }>) => {
  if (data.focus) focus = data.focus;
  const { port } = data;
  if (!port) return;
  port.onmessage = ({ data: w }: MessageEvent<Wanted & { id: number }>) => {
    get(w).then((a) => {
      const body = a.body?.slice(0) ?? null;
      port.postMessage({ id: w.id, status: a.status, body }, body ? [body] : []);
    }, (e) => port.postMessage({ id: w.id, status: 0, body: null, error: e instanceof Error ? e.message : String(e) }));
  };
};

// Where the big files begin is the same for every place, so that is looked up before anybody has chosen one.
for (const theme of ['buildings', 'base']) void new Overture(theme, 9000, get).warm();
void get({ url: PLANET, ms: 12000 }).catch(() => undefined);
