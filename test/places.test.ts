import { describe, expect, it } from 'vitest';
import { choose, kindOf } from '../src/guide';
import { CITIES, readHash, sift, STOPS, stopsNear, writeHash } from '../src/places';
import { distance } from '../src/shared/geo';
import { regionFor } from '../src/shared/region';
import { BIT, BITS_ACROSS } from '../src/shared/types';
import { settle } from '../src/worker/buildings';
import { grandOf } from '../src/worker/grand';
import { area2, belongs, inside, planStreets, without } from '../src/worker/kerbs';
import { sortBits } from '../src/worker/trim';
import { Ground, Mask, Surf } from '../src/worker/geom';
import { plough } from '../src/worker/snowbanks';
import { findCrossings, lineOf, paveStreets } from '../src/worker/streets';
import type { Way } from '../src/worker/ways';

const page = (title: string, index: number, description: string, lat: number, lon: number) => ({ title, index, description, coordinates: [{ lat, lon }] });

describe('places to see', () => {
  it('knows what a place is from its description', () => {
    expect(kindOf('Observation tower in Seattle, Washington')).toBe('Tower');
    expect(kindOf('Park in Seattle, Washington, U.S.')).toBe('Park');
    expect(kindOf('Former prison, now a museum')).toBe('Museum');
    expect(kindOf('Mosque and former church in Istanbul, Turkey')).toBe('Mosque');
    expect(kindOf('Neighborhood of Paris')).toBe('Neighborhood');
    expect(kindOf('Ancient Roman amphitheater in Rome')).toBe('Landmark');
    expect(kindOf('Roman temple, later church, in Rome')).toBe('Temple');
  });
  it('leaves out what is nothing to ride to', () => {
    for (const dull of ['University in Boston', 'Railway station in London', '1945 battle in the city', 'Proposed tower in Dubai', 'American company', 'Male religious order of the Catholic Church', 'Male religious congregation of the Catholic Church', 'Lower house of the Italian Parliament', '']) expect(kindOf(dull)).toBeNull();
  });
  it('takes the best known first, none twice and not all of one kind', () => {
    const list = choose([
      page('Second Tower', 2, 'Tower in X', 10, 10.01), page('First Tower (X)', 1, 'Tower in X', 10, 10), page('Too close', 3, 'Museum in X', 10, 10.0005),
      page('X', 0, 'Castle in X', 10.1, 10), page('Third Tower', 4, 'Tower in X', 10, 10.02), page('Fourth Tower', 5, 'Tower in X', 10, 10.03), page('Old Park, X', 6, 'Park in X', 10, 10.04),
    ], 'X');
    expect(list.map((s) => s.name)).toEqual(['First Tower', 'Second Tower', 'Third Tower', 'Old Park']);
  });
  it('stops when there are enough', () => {
    const many = Array.from({ length: 40 }, (_, i) => page(`P${i}`, i, ['Tower in X', 'Park in X', 'Museum in X', 'Church in X', 'Bridge in X', 'Castle in X'][i % 6], 10, 10 + i * 0.01));
    expect(choose(many, 'X')).toHaveLength(12);
  });
  it('has a list for every city on the front page, all of it nearby', () => {
    for (const c of CITIES) {
      const list = stopsNear(c.lat, c.lon);
      expect(list.length, c.name).toBeGreaterThanOrEqual(8);
      for (const s of list) expect(distance(c, s), s.name).toBeLessThan(30000);
      expect(new Set(list.map((s) => s.name)).size).toBe(list.length);
    }
    expect(STOPS).toHaveLength(CITIES.length);
  });
  it('keeps in a link that a place is to be looked at', () => {
    const p = { name: 'Eiffel Tower', lat: 48.85822, lon: 2.2945, cc: 'fr', look: undefined, see: true };
    expect(readHash(writeHash(p))).toEqual(p);
  });
});

describe('the search on the map', () => {
  it('knows how to get to what it finds, and lists nothing twice', () => {
    const found = (properties: Record<string, string>, lat = 47.6, lon = -122.3) => ({ properties, geometry: { coordinates: [lon, lat] as [number, number] } });
    const list = sift([
      found({ name: 'Molly', osm_key: 'amenity', osm_value: 'ice_cream', housenumber: '917', street: 'East Pine Street', district: 'First Hill', city: 'Seattle' }),
      found({ name: 'Long Avenue', osm_key: 'highway', osm_value: 'tertiary', district: 'Ballard', city: 'Seattle' }), found({ name: 'Long Avenue', osm_key: 'highway', osm_value: 'tertiary', district: 'Ballard', city: 'Seattle' }, 47.63),
      found({ osm_key: 'building', osm_value: 'yes', housenumber: '12', street: 'Oak Street', city: 'Seattle' }), found({ name: 'Green Lake', osm_key: 'water', osm_value: 'lake', city: 'Seattle' }),
      found({ name: 'Green Lake', osm_key: 'place', osm_value: 'suburb', city: 'Seattle' }, 47.6001), found({ name: 'Kerry Park', osm_key: 'leisure', osm_value: 'park', city: 'Seattle' }),
    ]);
    expect(list.map((p) => [p.name, p.kind, p.detail])).toEqual([
      ['Molly', 'Address', '917 East Pine Street, First Hill, Seattle'], ['Long Avenue', 'Street', 'Ballard, Seattle'], ['12 Oak Street', 'Address', 'Seattle'], ['Green Lake', 'Water', 'Seattle'], ['Kerry Park', 'Park', 'Seattle'],
    ]);
  });
});

describe('viewpoints', () => {
  it('keeps in a link that you stand right there, street or not', () => {
    const p = { name: 'Sacré-Cœur', lat: 48.8853, lon: 2.34305, cc: 'fr', look: 1, exact: true };
    expect(writeHash(p)).toContain(',1!,');
    expect(readHash(writeHash(p))).toEqual(p);
  });
  it('keeps in a link that you are up on a bridge, or that nobody knows yet where you will look', () => {
    const p = { name: 'Seattle', lat: 47.647553, lon: -122.349721, cc: 'us', exact: true };
    for (const q of [{ ...p, look: 180, top: true }, { ...p, look: undefined }]) expect(readHash(writeHash(q))).toEqual(q);
  });
  it('looks somewhere whenever the spot was picked by hand', () => {
    for (const s of STOPS.flatMap((c) => c.list)) if (s.exact) expect(s.look, s.name).toBeTypeOf('number');
  });
});

describe('houses that stand out', () => {
  const square = (x: number, z: number, r: number) => [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r];
  const part = (x: number, z: number, r: number, lo: number, hi: number, hidden = false) => ({ rings: [square(x, z, r)], x0: x - r, x1: x + r, z0: z - r, z1: z + r, lo, hi, given: '', hidden, floors: 0, use: '' as const, mat: '', shape: '', tile: '', faith: '' });
  it('lets nothing hang in the air', () => {
    const lone = part(0, 0, 10, 40, 90, true), tower = part(0, 0, 9, 40, 90), top = part(100, 0, 5, 20, 40), foot = part(100, 0, 8, 0, 20), skyway = part(200, 0, 4, 10, 14);
    lone.lo = 0;
    settle([lone, tower, top, foot, skyway]);
    expect([tower.lo, top.lo, skyway.lo]).toEqual([0, 20, 10]);
  });
  it('gives each faith and country its own buildings', () => {
    const jp = regionFor(35.7, 139.7, 'jp'), us = regionFor(47.6, -122.3, 'us'), fr = regionFor(48.9, 2.3, 'fr');
    expect(grandOf('place_of_worship', 'christian', us)?.kind).toBe('church');
    expect(grandOf('place_of_worship', 'muslim', fr)?.kind).toBe('mosque');
    expect(grandOf('place_of_worship', 'buddhist', jp)?.kind).toBe('temple');
    expect(grandOf('castle', 'castle', jp)?.kind).toBe('temple');
    expect(grandOf('museum', 'museum', fr)?.kind).toBe('civic');
    expect(grandOf('museum', 'museum', us)).toBeNull();
    expect(grandOf('shop', 'shoes', fr)).toBeNull();
  });
});

describe('kerbs', () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10], sum = (l: number[][]) => l.reduce((a, p) => a + Math.abs(area2(p)) / 2, 0);
  it('cuts one shape out of another without losing any of it', () => {
    expect(sum(without(square, [5, -1, 15, -1, 15, 11, 5, 11]))).toBeCloseTo(50, 5);
    expect(sum(without(square, [3, 3, 7, 3, 7, 7, 3, 7]))).toBeCloseTo(84, 5);
    expect(sum(without(square, [20, 0, 30, 0, 30, 10, 20, 10]))).toBeCloseTo(100, 5);
  });
  it('finds the part of an edge that lies in a shape', () => {
    const e = { ax: -10, az: 5, bx: 30, bz: 5, nx: 0, nz: 1 }, planes = [1, 0, 0, -1, 0, 10, 0, 1, 0, 0, -1, 10];
    expect(inside(e, planes, 0)).toEqual([0.25, 0.5]);
    expect(inside({ ...e, az: 11, bz: 11 }, planes, 0)).toBeNull();
  });
  it('leaves the middle of a crossing free of kerbs', () => {
    const way = (p: number[]): Way => ({ p, rank: 3, half: 4, oneway: 0, bridge: false, dirt: false, tram: false, steps: false });
    const lines = [lineOf(way([0, 50, 50, 50, 100, 50]), 1), lineOf(way([50, 0, 50, 50, 50, 100]), 1)];
    findCrossings(lines);
    for (const l of lines) l.walk = 3;
    const plan = planStreets(lines);
    expect(plan.kerbs.length).toBeGreaterThan(3);
    for (const k of plan.kerbs) { expect(Math.hypot((k.ax + k.bx) / 2 - 50, (k.az + k.bz) / 2 - 50)).toBeGreaterThan(3.5); }
  });
  it('opens the snowbank even where only its far edge meets a path', () => {
    const way = (p: number[], rank: number, half: number) => lineOf({ p, rank, half, oneway: 0, bridge: false, dirt: false, tram: false, steps: false }, 1);
    const road = way([5, 50, 95, 50], 3, 4), lines = [road, way([30, 50, 30, 70], 1, 2), way([65, 56.2, 65, 80], 0, 1.2)];
    road.walk = 3;
    const g = new Ground(1, 100, new Float32Array(4)), curb = new Surf(), region = regionFor(40.48, -106.83, 'us');
    const { plan, cleared } = paveStreets(lines, g, { curb, walk: new Surf(), road: new Surf(), mark: new Surf(), lawn: 0 }, region, true);
    const { pos, idx } = plough(plan!, cleared!.areas, g, new Mask(100, 100), curb, region.snow, () => false)!;
    const blocked = (x: number) => idx.some((a, i) => {
      if (i % 3 || pos[a * 3 + 2] <= 50) return false;
      const xs = [pos[a * 3], pos[idx[i + 1] * 3], pos[idx[i + 2] * 3]];
      return Math.min(...xs) <= x && x <= Math.max(...xs);
    });
    expect([30, 50, 65].map(blocked)).toEqual([false, true, false]);
  });
  it('leaves no scraps of pavement between two roadways', () => {
    const way = (p: number[]): Way => ({ p, rank: 3, half: 4, oneway: 0, bridge: false, dirt: false, tram: false, steps: false });
    const lines = [lineOf(way([0, 50, 100, 50]), 1), lineOf(way([0, 58.3, 100, 58.3]), 1)];
    for (const l of lines) l.walk = 3;
    const plan = planStreets(lines);
    expect(belongs(plan, 50, 54.15)).toBe(false);
    expect(belongs(plan, 50, 50)).toBe(false);
    expect(belongs(plan, 50, 44.5)).toBe(true);
  });
});

describe('boxes on the houses', () => {
  it('sorts them into blocks and keeps every one', () => {
    const bits: number[] = [];
    for (let i = 0; i < 500; i++) { const x = (i * 37) % 1000, z = (i * 91) % 1000; bits.push(x, 1, z, x + 1, 1, z, i % 3 ? 0.2 : 0.01, 0.02, i); }
    const { bits: out, bitStarts } = sortBits(bits, 1000), n = BITS_ACROSS ** 2;
    expect(out).toHaveLength(bits.length);
    expect(bitStarts[n * 2]).toBe(500);
    expect(new Set(Array.from({ length: 500 }, (_, i) => out[i * BIT + 8])).size).toBe(500);
    for (let s = 0; s < n * 2; s++) for (let i = bitStarts[s]; i < bitStarts[s + 1]; i++) {
      expect(Math.floor(((out[i * BIT] + out[i * BIT + 3]) / 2 / 1000) * BITS_ACROSS)).toBe(Math.floor((s % n) / BITS_ACROSS));
      expect(out[i * BIT + 6] < 0.035).toBe(s >= n);
    }
  });
});
