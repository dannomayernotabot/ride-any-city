import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Crew } from '../src/crew';
import type { Answer, Ask, Setup } from '../src/shared/types';

class Hand {
  sent: Ask[] = [];
  dead = false;
  constructor() { hands.push(this); }
  postMessage(m: Ask) { this.sent.push(m); }
  terminate() { this.dead = true; }
  onerror!: () => void;
  onmessageerror!: () => void;
  onmessage!: (m: { data: Answer }) => void;
  answer(i: number, ok: unknown = true) {
    const m = this.sent[i];
    this.onmessage({ data: { id: 'id' in m ? m.id : 0, ok } });
  }
}

const hands: Hand[] = [], setup: Setup = { lat: 1, lon: 2, cc: '', clear: [], known: [] };
let crew: Crew;
const tile = (tx: number) => crew.do({ do: 'tile', tx, ty: 0, lod: 0 }, () => tx);
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('Worker', Hand); });
afterEach(() => { crew.stop(); hands.length = 0; vi.useRealTimers(); vi.unstubAllGlobals(); });

it('sends the last setup and even a floor of zero before giving a replacement the lost square', async () => {
  crew = new Crew(1);
  const [a] = hands, last = { ...setup, snow: 1 };
  crew.setup(setup);
  a.answer(1);
  const warm = crew.warm(0, 0, false);
  a.answer(2, 0);
  await warm;
  crew.setup(last);
  const square = tile(7);
  a.onmessageerror();
  expect(crew.alive).toBe(true);
  vi.advanceTimersByTime(0);
  const b = hands[1];
  expect(b.sent).toMatchObject([{ do: 'net' }, { do: 'setup', setup: last }, { do: 'floor', floor: 0 }, { do: 'tile', tx: 7 }]);
  a.answer(5, 'old'); a.onerror();
  b.answer(1); b.answer(3, 'new');
  expect(await square).toBe('new');
  expect(vi.getTimerCount()).toBe(0);
});

it('gives the other square its full time, then gives up on a silent square after three tries', async () => {
  crew = new Crew(1);
  const bad = tile(1), good = tile(2);
  vi.advanceTimersByTime(29000);
  hands[0].answer(2, 'built');
  expect(await good).toBe('built');
  for (const ms of [30000, 60000, 90000]) {
    const w = hands.at(-1)!;
    expect(w.sent[1]).toMatchObject({ do: 'tile', tx: 1 });
    vi.advanceTimersByTime(ms - 1);
    expect(w.dead).toBe(false);
    vi.advanceTimersByTime(1);
    expect(w.dead).toBe(true);
    vi.advanceTimersToNextTimer();
  }
  await expect(bad).rejects.toThrow('Worker timed out.');
  const next = tile(3);
  expect(hands[3].sent).toMatchObject([{ do: 'net' }, { do: 'tile', tx: 3 }]);
  hands[3].answer(1, 'built');
  expect(await next).toBe('built');
});

it('does not let a square that hangs live on the answers of the others', () => {
  crew = new Crew(1);
  const [a] = hands;
  void tile(1).catch(() => {});
  for (let i = 0; i < 20 && !a.dead; i++) { void tile(2).catch(() => {}); vi.advanceTimersByTime(20000); if (!a.dead) a.answer(a.sent.length - 1); }
  expect(a.dead).toBe(true);
});

it('backs off and fails the queue if the worker file never loads', async () => {
  crew = new Crew(1);
  crew.setup(setup);
  const jobs = Promise.allSettled([1, 2, 3, 4].map(tile));
  for (let i = 0; i < 12 && crew.alive; i++) {
    hands[i].onerror();
    if (!crew.alive) break;
    if (i) { vi.advanceTimersByTime(1); expect(hands).toHaveLength(i + 1); }
    vi.advanceTimersToNextTimer();
  }
  expect(hands.length).toBeGreaterThan(1);
  expect(crew.alive).toBe(false);
  expect((await jobs).at(-1)).toMatchObject({ status: 'rejected', reason: { message: 'No workers left.' } });
  expect(vi.getTimerCount()).toBe(0);
});

it('closes the city during a pause and ignores a second error and a late answer', async () => {
  crew = new Crew(2);
  hands[0].onerror();
  vi.advanceTimersByTime(0);
  const w = hands[1], jobs = Promise.allSettled([1, 2, 3].map(tile));
  hands[2].onerror();
  expect(crew.alive).toBe(true);
  crew.stop();
  w.onerror(); w.answer(1);
  vi.runAllTimers();
  expect(crew.alive).toBe(false);
  expect(hands).toHaveLength(3);
  expect(w.dead).toBe(true);
  expect(w.sent).toHaveLength(3);
  for (const r of await jobs) expect(r).toMatchObject({ status: 'rejected', reason: { name: 'AbortError', message: 'City closed' } });
  await expect(tile(4)).rejects.toMatchObject({ name: 'AbortError' });
});

it('on a phone sends a builder home after a full square, and the next one knows the city', async () => {
  crew = new Crew(1, 1, 2, 500);
  crew.setup(setup);
  const [a] = hands, one = tile(1);
  a.answer(1);
  a.onmessage({ data: { id: 2, ok: 'one', owes: true } });
  expect(await one).toBe('one');
  // Its trees are still to come.
  expect(a.dead).toBe(false);
  a.onmessage({ data: { late: { key: '' } } as Answer });
  expect(a.dead).toBe(true);
  expect(crew.alive).toBe(true);
  expect(hands).toHaveLength(1);
  const far = crew.do({ do: 'tile', tx: 2, ty: 0, lod: 1 }, () => 2), b = hands[1];
  b.answer(1);
  expect(b.sent.slice(1)).toMatchObject([{ do: 'setup', setup }, { do: 'tile', tx: 2 }]);
  b.answer(2, 'far');
  expect(await far).toBe('far');
  expect(b.dead).toBe(false);
  vi.advanceTimersByTime(500);
  expect(b.dead).toBe(true);
  expect(crew.alive).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
