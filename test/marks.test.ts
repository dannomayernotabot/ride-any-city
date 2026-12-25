import { describe, expect, it } from 'vitest';
import { bodiesOf, type Landmark, landmarksNear } from '../src/landmarks';

const mark = (more: Partial<Landmark>): Landmark => ({ name: 'x', lat: 0, lon: 0, build: () => { throw new Error('not here'); }, ...more });

describe('landmarks', () => {
  it('are solid where the model stands, turned the way it is', () => {
    // The front (towards -z) of something that looks east lies in the east.
    const s = bodiesOf([{ mark: mark({ look: 90, body: [[[-2, -10], [2, -10], [2, 0], [-2, 0]]] }), x: 100, z: 50 }]);
    expect(s).toHaveLength(16);
    expect(s.slice(0, 4).map((v) => +v.toFixed(6))).toEqual([110, 48, 110, 52]);
  });
  it('are only those of the city one rides in', async () => {
    const names = async (lat: number, lon: number) => (await landmarksNear(lat, lon, 20000)).map((m) => m.mark.name);
    expect(await names(47.6093, -122.3394)).toContain('Space Needle');
    const paris = await names(48.8567, 2.3508);
    expect(paris).toContain('Eiffel Tower');
    expect(paris).not.toContain('Big Ben');
    expect(await names(45, -40)).toEqual([]); // Open Atlantic. No city can ever stand here.
  });
});
