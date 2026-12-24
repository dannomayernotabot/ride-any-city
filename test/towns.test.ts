import { describe, expect, it } from 'vitest';
import { blend, type Sight } from '../src/guide';
import { readHash, stopsOf, writeHash } from '../src/places';
import { bestLocals, heartOf, livelier, type Local, localOf } from '../src/shared/locals';
import { Photo } from '../src/worker/aerial';

const shop = (x: number, z: number): Local => ({ name: `Shop ${x} ${z}`, x, z, kind: '', shop: true });
const place = (name: string, kind: Local['kind'], x: number, z: number): Local => ({ name, x, z, kind, shop: false });

describe('the heart of a town', () => {
  const main = Array.from({ length: 14 }, (_, i) => shop(-300 + i * 22, 20 + (i % 2) * 18)), park = place('Kellogg Park', 'Park', -180, 90);
  it('lies where the shops are, not where the name stands on the map', () => {
    const h = heartOf([...main, park, shop(700, -600), shop(100, 500)], 0, 0)!;
    expect(h.x).toBeGreaterThan(-260); expect(h.x).toBeLessThan(-60);
    expect(Math.abs(h.z - 28)).toBeLessThan(25);
  });
  it('prefers the old main street with its park to a mall farther out', () => {
    const mall = Array.from({ length: 60 }, (_, i) => shop(950 + (i % 10) * 12, 500 + Math.floor(i / 10) * 12));
    expect(heartOf([...main, park, place('Penn Theatre', 'Stage', -120, 40), ...mall], 0, 0)!.x).toBeLessThan(0);
  });
  it('looks farther out when the shops are at one end, and finds none in the woods', () => {
    expect(heartOf(main.map((s) => ({ ...s, z: s.z - 1900 })), 0, 0)!.z).toBeLessThan(-1800);
    expect(heartOf([shop(10, 10), shop(900, 0)], 0, 0)).toBeNull();
  });
  it('faces the way where more is going on', () => {
    const east = Math.PI / 2, yaw = livelier([shop(40, 0), shop(80, 3), shop(120, 0), shop(-60, 0)], 0, 0, -east);
    expect(Math.sin(yaw)).toBeCloseTo(1);
  });
});

describe('places of a small town', () => {
  it('knows what is worth a line, and that a bookshop is no library', () => {
    expect(localOf('library', 'books')).toEqual({ kind: '', shop: true });
    expect(localOf('library', 'library')).toEqual({ kind: 'Library', shop: false });
    expect(localOf('cinema', 'cinema')?.kind).toBe('Stage');
    expect(localOf('grocery', 'marketplace')?.kind).toBe('Market');
    expect(localOf('place_of_worship', 'christian')?.kind).toBe('Church');
    expect(localOf('parking', 'parking')).toBeNull();
    expect(localOf('office', 'lawyer')).toBeNull();
  });
  it('lists no more than two of a kind, the near ones first', () => {
    const list = bestLocals([place('Far Park', 'Park', 900, 0), place('A', 'Park', 50, 0), place('B', 'Park', 200, 0), place('Penn Theatre', 'Stage', 80, 0), shop(1, 1), place('First', 'Church', 60, 0), place('Second', 'Church', 70, 0)], 0, 0);
    expect(list.map((l) => l.name)).toEqual(['A', 'Penn Theatre', 'B', 'First']);
  });
  const at = { lat: 42.371, lon: -83.468 }, sight = (name: string, km: number, kind: Sight['kind'] = 'Landmark'): Sight => ({ name, kind, lat: at.lat + km / 111.2, lon: at.lon });
  it('comes before what Wikipedia knows miles away, but not before a big city with many sights', () => {
    const own = [sight('Main Street', 0.1, 'Street'), sight('Kellogg Park', 0.2, 'Park')], arena = sight('USA Hockey Arena', 3.9, 'Stadium');
    expect(blend([arena], own, at).map((s) => s.name)).toEqual(['Main Street', 'Kellogg Park', 'USA Hockey Arena']);
    const many = Array.from({ length: 9 }, (_, i) => sight(`Sight ${i}`, 0.2 * i));
    expect(blend(many, own, at)).toEqual(many);
    expect(blend([sight('The Kellogg Park', 0.2, 'Park')], own, at)).toHaveLength(2);
  });
  it('keeps the list of Seattle for Seattle', () => {
    expect(stopsOf({ name: 'Mercer Island', lat: 47.5707, lon: -122.2221, cc: 'us', town: true })).toEqual([]);
    expect(stopsOf({ name: 'Seattle', lat: 47.6, lon: -122.33, cc: 'us', town: true }).length).toBeGreaterThan(5);
    expect(stopsOf({ name: 'Somewhere', lat: 47.62, lon: -122.35, cc: 'us', look: 10 }).length).toBeGreaterThan(5);
  });
  it('writes a town into the address and reads it again', () => {
    const p = { name: 'Plymouth', lat: 42.3712, lon: -83.4675, cc: 'us', town: true };
    expect(writeHash(p)).toBe('#42.37120,-83.46750,town,us,Plymouth');
    expect(readHash(writeHash(p))).toEqual({ ...p, look: undefined });
  });
});

describe('the photo from above', () => {
  const n = 96, a = new Uint8ClampedArray(n * n * 4);
  // Left: a wood, dark and rough. Middle: a lawn, bright and even. Right: a grey roof.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, v = ((x * 7 + y * 13) % 5) * 9, c = x < 32 ? [38 + v, 62 + v, 36 + v] : x < 64 ? [118, 146, 92] : [140, 138, 136]; a.set([...c, 255], o); }
  const p = new Photo(a, n, 96);
  it('tells a wood from a lawn and from a roof', () => {
    expect(p.wooded(15, 48, 5)).toBeGreaterThan(0.9);
    expect(p.wooded(48, 48, 5)).toBeLessThan(0.05);
    expect(p.wooded(80, 48, 5)).toBe(0);
    expect(p.shade(15, 48)).toBeLessThan(p.shade(48, 48));
  });
  it('sees the colour of a roof, but not through trees', () => {
    expect(p.colour([70, 20, 90, 20, 90, 60, 70, 60], () => true)).toBe(0x8c8a88);
    expect(p.colour([5, 20, 25, 20, 25, 60, 5, 60], () => true)).toBeNull();
  });
});
