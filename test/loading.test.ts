import { afterEach, expect, it, vi } from 'vitest';
import { Crew } from '../src/crew';
import { Net } from '../src/worker/net';
import { PLANET, template } from '../src/worker/sources';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

class Hand {
  sent: number[] = [];
  postMessage(m: { id: number }) { if (m.id) this.sent.push(m.id); }
  terminate() {}
  onerror!: () => void;
  onmessage!: (m: { data: { id: number; ok: number } }) => void;
  answer(id: number) { this.onmessage({ data: { id, ok: id } }); }
}

it('retires a broken worker and ignores foreign and duplicate replies without losing queue order', async () => {
  const hands: Hand[] = [];
  vi.stubGlobal('Worker', class extends Hand { constructor() { super(); hands.push(this); } });
  const crew = new Crew(2), [a, b] = hands, job = (rank = 0) => crew.do({ do: 'locals' }, () => rank);
  a.onerror();
  const first = job(), second = job(), last = job(2), near = job(1), tie = job(1);
  a.answer(1); b.answer(99);
  expect(b.sent).toEqual([1, 2]);
  b.answer(1); b.answer(1); b.answer(2); b.answer(3); b.answer(4); b.answer(5);
  expect(await Promise.all([first, second, last, near, tie])).toEqual([1, 2, 5, 3, 4]);
  crew.stop();
});

it('bounds a silent builder and cancels active and queued jobs on a switch', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', Hand);
  for (const stop of [true, false]) {
    const crew = new Crew(1), jobs = Promise.allSettled([1, 2, 3].map(() => crew.do({ do: 'locals' }, () => 1)));
    if (stop) crew.stop(); else vi.advanceTimersByTime(30000);
    for (const r of await jobs) expect(r).toMatchObject({ status: 'rejected', reason: { name: stop ? 'AbortError' : 'Error' } });
    expect(vi.getTimerCount()).toBe(0);
    crew.stop();
  }
});

it('discards bad catalogs and isolates malformed URLs from subsequent map requests', async () => {
  const net = new Net(), catalog = () => net.get({ url: PLANET, ms: 3000 });
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 })).mockResolvedValueOnce(new Response('<html>')).mockResolvedValueOnce(Response.json({ tiles: ['/v/{z}/{x}/{y}'] }));
  vi.stubGlobal('fetch', fetch);
  await expect(catalog()).rejects.toThrow();
  await expect(catalog()).rejects.toThrow();
  await expect(net.get({ url: 'bad', ms: 10 })).rejects.toThrow();
  expect(template((await catalog()).body)).toBe('https://tiles.openfreemap.org/v/{z}/{x}/{y}');
  await catalog();
  expect(fetch).toHaveBeenCalledTimes(3);
  net.close();
});

it('bounds slow photos, shares a request and aborts the old city without blocking streets', async () => {
  const net = new Net(), fetch = vi.fn((url: string, { signal }: RequestInit) => url.includes('street') ? Promise.resolve(new Response('map')) : new Promise((_, no) => signal!.onabort = () => no(signal!.reason)));
  vi.stubGlobal('fetch', fetch);
  const photos = Promise.allSettled(Array.from({ length: 50 }, (_, i) => net.get({ url: 'https://photos.test/' + i % 25, ms: 8000, extra: true })));
  expect(fetch.mock.calls.length).toBeLessThan(25);
  expect((await net.get({ url: 'https://street.test/', ms: 1000 })).status).toBe(200);
  net.close();
  expect((await photos).every((r) => r.status === 'rejected')).toBe(true);
});
