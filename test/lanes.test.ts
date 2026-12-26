// @ts-expect-error the project does not carry the types of node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { type Highway, lanesAt, nearSquare, readRoads, type Stretch } from '../src/worker/lanes';
import { coverage, unpack } from '../src/worker/survey';

const road = (p: number[], n: number, layer = 0, ramp = false): Highway => ({ p, box: [Math.min(p[0], p[p.length - 2]), Math.min(p[1], p[p.length - 1]), Math.max(p[0], p[p.length - 2]), Math.max(p[1], p[p.length - 1])], ramp, bridge: layer > 0, layer, facts: { n, known: true } });
const line = (p: number[], more: Partial<Stretch> = {}): Stretch => ({ p, rank: 7, ramp: false, oneway: 1, bridge: false, ...more });

it('knows the lanes of a freeway beside, below and after another one', () => {
  const off = [1000, 0, 1100, 6, 1300, 60], roads = [road([0, 0, 500, 0], 4), road([500, 0, 1000, 0], 5), road([1000, 0, 1300, 0], 3), road(off, 1, 0, true), road([1300, -14, 0, -14], 2), road([200, 1, 700, 1], 6, 1)];
  const all = line([0, 0, 1000, 0, 1300, 0]), n = (l: Stretch, s: number) => lanesAt(roads, l, s).n;
  expect([100, 499, 501, 990, 1010, 1290].map((s) => n(all, s))).toEqual([4, 4, 5, 5, 3, 3]);
  expect(lanesAt(roads, all, 700)).toMatchObject({ from: 500, till: 1000 });
  // The ramp begins on top of the lanes that go straight on, the way back lies beside them, and a deck above them.
  expect([5, 100, 300].map((s) => n(line(off, { ramp: true }), s))).toEqual([1, 1, 1]);
  expect(n(line([1300, -14, 0, -14]), 650)).toBe(2);
  expect(n(line([200, 1, 700, 1], { bridge: true }), 250)).toBe(6);
  // Two squares cut the same road at x = 510.
  expect([n(line([0, 0, 530, 0]), 510), n(line([490, 0, 1300, 0]), 20)]).toEqual([5, 5]);
  // A street with traffic both ways can be drawn from its other end.
  const street = { ...road([0, 60, 300, 60], 5), facts: { kinds: 'b..c.', n: 5, back: 3, known: true } };
  expect(lanesAt([street], line([300, 60, 0, 60], { oneway: 0, rank: 6 }), 9)).toMatchObject({ kinds: '.c..b', n: 5, back: 1, known: true });
  // Without a list, or away from its roads, the rule holds.
  expect(lanesAt(null, line([0, 0, 90, 0]), 9)).toMatchObject({ n: 3, back: 0, known: false });
  expect(lanesAt(roads, line([0, 400, 90, 400], { ramp: true }), 9)).toMatchObject({ n: 1, known: false });
});

it('reads the list of Seattle', async () => {
  // Both decks of the Ship Canal Bridge have four lanes, and those of the lower one change direction.
  const { slug, box } = coverage(47.65, -122.32, 'lanes')!;
  const roads = nearSquare(readRoads(await unpack(new Uint8Array(readFileSync(`public/${slug}/lanes.bin`)).buffer)), 2624, 5719, 1649, box[4], box[5]), decks = roads.filter((r) => r.bridge && !r.ramp && r.facts.n === 4 && r.facts.mph === 60);
  expect(decks.map((r) => `${r.layer} ${r.facts.flips}`)).toEqual(expect.arrayContaining(['2 true', '3 false']));
});
