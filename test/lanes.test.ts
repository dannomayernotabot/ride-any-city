// @ts-expect-error the project does not carry the types of node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { type Highway, lanesAt, nearSquare, readRoads, type Stretch } from '../src/worker/lanes';
import { coverage, unpack } from '../src/worker/survey';
import { sections } from '../src/worker/sections';
import { approachFill, lineOf, roadbed, settle } from '../src/worker/streets';
import { regionFor } from '../src/shared/region';
import { RAIL } from '../src/worker/ways';
// @ts-expect-error a tool without types
import { streets } from '../tools/streets.mjs';

it('keeps cars off tram tracks without cutting away their approach to a bridge', () => {
  const tram = lineOf({ p: [0, 20, 100, 20], rank: RAIL, half: 1.5, oneway: 0, bridge: false, dirt: false, tram: true, steps: false }, 1);
  const lines = [tram, { ...tram, p: [60, 0, 60, 100], rank: 7, half: 7, tram: false }];
  const road = roadbed(lines, 100), { fill } = approachFill(lines, 100, road);
  expect(road(20, 20)).toBe(true);
  expect(fill(20, 20, 2)).toBe(1);
  expect(fill(60, 20, 2)).toBe(0);
});

it('supports an unsurveyed sidewalk while grading cells but keeps the landing at the kerb', () => {
  const street = lineOf({ p: [0, 20, 100, 20], rank: 3, half: 4.4, oneway: 0, bridge: false, dirt: false, tram: false, steps: false }, 1);
  const { road } = approachFill([street], 100, roadbed([street], 100));
  expect(road(40, 32, 4.7, 2)).toBe(true);
  expect(road(40, 27, 0, 2)).toBe(false);
});

it('keeps a protected lane on its own side when the tile reverses and joins two streets', async () => {
  const files = new Map(), tags = { highway: 'tertiary', 'cycleway:both': 'lane', 'cycleway:right:buffer': '0.9', 'cycleway:right:separation': 'bollard', 'cycleway:left': 'no' };
  streets([{ tags, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: .001 }] }], 2000, files);
  const sheet = await unpack(new Uint8Array(files.get('s-streets-8192-8192.bin')).buffer);
  const road = lineOf({ p: [150, 0, 10, 0], rank: 3, half: 5.2, oneway: 0, bridge: false, dirt: false, tram: false, steps: false }, 1);
  const [plain, bike] = sections([road], sheet, 2000, false);
  expect(plain.section).toBeUndefined();
  expect(bike.section).toMatchObject({ left: 26, right: 0 });
  expect(plain.len + bike.len).toBeCloseTo(road.len);
});

it('reverses a left-turn bay but keeps both directions out of the shared lane beside it', async () => {
  const files = new Map(), tags = { highway: 'primary', lanes: '5', 'lanes:backward': '2' };
  streets([
    { tags: { ...tags, 'lanes:forward': '2', 'lanes:both_ways': '1' }, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: .001 }] },
    { tags: { highway: 'primary', lanes: '4' }, geometry: [{ lat: 0, lon: .001 }, { lat: 0, lon: .00113 }] },
    { tags: { ...tags, 'lanes:forward': '3', 'turn:lanes:forward': 'left||' }, geometry: [{ lat: 0, lon: .00113 }, { lat: 0, lon: .002 }] },
  ], 2000, files);
  const sheet = await unpack(new Uint8Array(files.get('s-streets-8192-8192.bin')).buffer);
  const street = lineOf({ p: [170, 0, 10, 0], rank: 5, half: 7, oneway: 0, bridge: false, dirt: false, tram: false, steps: false }, 1);
  const parts = sections([street], sheet, 2000, false);
  settle(parts, regionFor(40, -106, 'us'), 0, () => false);
  expect(parts).toHaveLength(1);
  const turns = parts[0].section!.turns!;
  expect(turns.map(t => t.dir)).toEqual([-1, 0]);
  expect(turns[1].from - turns[0].till).toBeCloseTo(12, 0);
  expect(parts[0].pass).toEqual([-3.3, 3.3]);
});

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
  const { slug, box } = coverage(2624, 5719, 'lanes')!;
  const roads = nearSquare(readRoads(await unpack(new Uint8Array(readFileSync(`public/${slug}/lanes.bin`)).buffer)), 2624, 5719, 1649, box[4], box[5]), decks = roads.filter((r) => r.bridge && !r.ramp && r.facts.n === 4 && r.facts.mph === 60);
  expect(decks.map((r) => `${r.layer} ${r.facts.flips}`)).toEqual(expect.arrayContaining(['2 true', '3 false']));
});
