import { afterEach, expect, it, vi } from 'vitest';
import { Crew } from '../src/crew';
import { ask } from '../src/shared/ask';
import { Net } from '../src/worker/net';
import * as png from '../src/worker/png';
import { Elevation, mapTags, PLANET, template } from '../src/worker/sources';
import { askEarly, coverage, Survey } from '../src/worker/survey';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('retries a picture cut short after the headers but leaves a missing file alone', async () => {
  vi.useFakeTimers();
  const cut = new ReadableStream({ start(c) { c.error(new TypeError('connection lost')); } });
  const fetch = vi.fn().mockResolvedValueOnce(new Response(cut)).mockResolvedValueOnce(new Response('whole')).mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  const picture = ask('picture', (r) => r.text());
  await vi.advanceTimersByTimeAsync(300);
  expect(await picture).toBe('whole');
  await expect(ask('missing', (r) => r.blob())).rejects.toThrow('404');
  expect(fetch).toHaveBeenCalledTimes(3);
});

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
    if (stop) crew.stop(); else vi.advanceTimersByTime(600000); // three tries for each of them
    for (const r of await jobs) expect(r).toMatchObject({ status: 'rejected', reason: { name: stop ? 'AbortError' : 'Error' } });
    expect(vi.getTimerCount()).toBe(0);
    crew.stop();
  }
});

it('keeps map features but leaves ownership and access notes unlabelled', () => {
  for (const name of [' Owned by a club', 'PROPERTY OF the city', 'Private', 'Private beach', 'Private property – keep out', 'Do not enter']) {
    expect(mapTags({ name, class: 'park' })).toEqual({ name: '', class: 'park' });
  }
  for (const name of ['Private Eye', 'Private Road Brewing', 'The Private School', 'Do Nothing Lane', 'Crowned By Design']) {
    expect(mapTags({ name }).name).toBe(name);
  }
  expect(mapTags({ name: 'Owned by a club', class: 'shop' }).name).toBe('');
  for (const shop of [{ name: 'Do Not Feed Alligators', class: 'cafe', subclass: 'cafe' }, { name: 'Property Of...', class: 'shop', subclass: 'bag' }]) {
    expect(mapTags(shop)).toBe(shop);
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

it('shares the Seattle survey under the page folder between the page and its workers', async () => {
  const net = new Net(), fetch = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubEnv('BASE_URL', './');
  vi.stubGlobal('location', new URL('https://example.org/ride/#Seattle'));
  vi.stubGlobal('fetch', fetch);
  const url = 'https://example.org/ride/seattle/s-index.json';
  await Promise.all([askEarly(net, 2624, 5721), net.get({ url, ms: 1000 })]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe(url);
  net.close();
});

vi.mock('../cities/detroit/book.json', () => ({ default: [{ at: [42.33044, -83.04596], wall: 'stone', source: 'test', sure: 1 }] }));

it('loads installed squares when the same ride enters a survey from the west', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(['book-4412-6061'])).mockResolvedValueOnce(Response.json([{ wall: 'brick' }]));
  vi.stubEnv('BASE_URL', '/ride/');
  vi.stubGlobal('fetch', fetch);
  const here = new Survey();
  expect(coverage(4407, 6060, 'lanes')).toBeUndefined();
  expect(coverage(4412, 6060, 'lanes')?.slug).toBe('detroit');
  expect(await here.get('book', 4407, 6060)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(await here.get('trees', 4412, 6061)).toBeNull();
  expect(await here.get('book', 4412, 6061)).toEqual([{ wall: 'brick' }, { at: [42.33044, -83.04596], wall: 'stone' }]);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/ride/detroit/s-index.json', '/ride/detroit/s-book-4412-6061.json']);
});

it('keeps local fronts while waiting for a packed square, then uses both in order', async () => {
  let send!: (r: Response) => void;
  const packed = new Promise<Response>((ok) => { send = ok; });
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(['book-4412-6061'])).mockReturnValueOnce(packed);
  vi.stubGlobal('fetch', fetch);
  const here = new Survey(), all = here.get('book', 4412, 6061), local = { at: [42.33044, -83.04596], wall: 'stone' };
  await vi.waitFor(async () => expect(await here.local(4412, 6061)).toEqual([local]));
  send(Response.json([{ wall: 'brick' }]));
  expect(await all).toEqual([{ wall: 'brick' }, local]);
  expect(here.get('book', 4412, 6061)).toBe(all);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('does not keep an unavailable survey or a failed book page as an empty one', async () => {
  vi.useFakeTimers();
  const bad = () => new Response(null, { status: 503 });
  const fetch = vi.fn().mockResolvedValueOnce(bad()).mockResolvedValueOnce(Response.json(['book-4412-6061']))
    .mockResolvedValueOnce(bad()).mockResolvedValueOnce(Response.json([{ wall: 'brick' }]));
  vi.stubGlobal('fetch', fetch);
  const page = new Survey().get('book', 4412, 6061);
  await vi.advanceTimersByTimeAsync(1500);
  expect(await page).toEqual([{ wall: 'brick' }, { at: [42.33044, -83.04596], wall: 'stone' }]);
  expect(fetch).toHaveBeenCalledTimes(4);
});

it('borrows heights across a missing edge until a retry supplies the real readings', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response('left')).mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(new Response('right'));
  vi.stubGlobal('fetch', fetch);
  const decode = vi.spyOn(png, 'decodePng').mockImplementation(async () => ({ w: 256, h: 256, ch: 3, px: new Uint8Array(256 * 256 * 3).fill(129) }));
  const e = new Elevation(1, 0), need = () => e.need(0.49, 0.25, 0.51, 0.25);
  try {
    expect(await need()).toBe(false);
    expect(e.px(256, 128)).toBe(e.px(255, 128));
    expect(e.px(256, 128)).toBeGreaterThan(0);
    decode.mockResolvedValue({ w: 256, h: 256, ch: 3, px: new Uint8Array(256 * 256 * 3).fill(130) });
    expect(await need()).toBe(true);
    expect(e.px(256, 128)).toBeGreaterThan(e.px(255, 128));
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally { decode.mockRestore(); }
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

it('keeps the timeout and city switch working without AbortSignal.any', async () => {
  const net = new Net(), timeout = new AbortController();
  vi.stubGlobal('AbortSignal', { timeout: () => timeout.signal });
  const fetch = vi.fn((_url: string, { signal }: RequestInit) => new Promise((_, no) => signal!.onabort = () => no(signal!.reason)));
  vi.stubGlobal('fetch', fetch);
  const get = () => net.get({ url: 'https://street.test/slow', ms: 1000 });
  const first = get();
  timeout.abort('late');
  await expect(first).rejects.toBe('late');
  vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal });
  const second = get();
  net.close();
  await expect(second).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetch).toHaveBeenCalledTimes(2);
});
