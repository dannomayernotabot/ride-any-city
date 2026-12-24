import { expect, it } from 'vitest';
import { readCities } from '../src/city';
import { landmarksNear } from '../src/landmarks';
import { CITIES, FOLDERS, HOME, READY, SOON, stopsOf } from '../src/places';

it('keeps the menu and the sights together when a city moves to a folder', () => {
  const detroit = FOLDERS.get('detroit')!;
  expect(READY[0]).toBe(HOME);
  expect(detroit.state === 'soon' ? SOON : READY).toContain(detroit.start);
  expect(CITIES.filter((c) => c.name === 'Detroit')).toEqual([detroit.start]);
  expect(stopsOf(detroit.start)).toBe(detroit.stops);
});

it('offers Steamboat after Seattle and keeps addresses after its landmarks', () => {
  const city = FOLDERS.get('steamboat-springs')!;
  expect(READY[1]).toBe(city.start);
  const stops = stopsOf(city.start);
  expect(stops.findIndex((s) => s.everyday)).toBe(12);
  expect(stops.slice(12)).toHaveLength(15);
  expect(stops.slice(12).every((s) => s.everyday)).toBe(true);
});

it('catches a slug already on the menu and a misplaced sight before showing a ride', () => {
  const city = FOLDERS.get('detroit')!;
  expect(() => readCities([HOME], { 'seattle/city.ts': { default: city } })).toThrow(/already in use/);
  const stops = [{ ...city.stops[0], lat: city.start.lat + 2 }];
  expect(() => readCities([], { 'detroit/city.ts': { default: { ...city, stops } } })).toThrow(/Campus Martius.*km away/);
});

it('loads the Detroit models only on a nearby ride', async () => {
  const { lat, lon } = FOLDERS.get('detroit')!.start;
  const names = async (a: number, b: number) => (await landmarksNear(a, b, 10000)).map(({ mark }) => mark.name);
  expect(await names(lat, lon)).toContain('Fox Theatre');
  expect(await names(HOME.lat, HOME.lon)).not.toContain('Fox Theatre');
}, 20000);
