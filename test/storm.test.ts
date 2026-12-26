import { describe, expect, it } from 'vitest';
import { lightFor, rains, skiesOf } from '../src/scene/sky';
import { Storm } from '../src/scene/storm';

const run = (s: Storm, seconds: number, base: number) => { let wet = 0; for (let t = 0; t < seconds; t += 0.05) wet = s.update(0.05, base); return wet; };
const town = (snow: number) => ({ hasWinter: !!snow, region: { snow } });

describe('a storm', () => {
  it('fills the streets slowly and lets them dry more slowly still', () => {
    const s = new Storm();
    expect(run(s, 5, 0.35)).toBe(0.35);
    s.on = true;
    const early = run(s, 6, 0.35); expect(s.rain).toBe(1); expect(early).toBeGreaterThan(0.35); expect(early).toBeLessThan(0.6);
    expect(run(s, 40, 0.35)).toBe(1);
    s.on = false;
    expect(run(s, 5, 0.35)).toBeGreaterThan(0.9); expect(s.rain).toBe(0);
    expect(run(s, 60, 0.35)).toBe(0.35);
  });
  it('is over in the next town if the sky there is clear', () => {
    const s = new Storm(); s.on = true; run(s, 60, 0.35); s.on = false; s.settle();
    expect(s.update(0.05, 0.35)).toBe(0.35); expect(s.rain).toBe(0); expect(s.flow).toBe(0);
  });
  it('reaches the gutter after the first drops, then drains before the street dries', () => {
    const s = new Storm(); s.on = true;
    run(s, 2, 0.35); expect(s.rain).toBeGreaterThan(0); expect(s.flow).toBe(0);
    run(s, 5, 0.35); expect(s.flow).toBeGreaterThan(0); expect(s.flow).toBeLessThan(0.5);
    run(s, 30, 0.35); expect(s.flow).toBe(1);
    s.on = false;
    run(s, 12, 0.35); expect(s.rain).toBe(0); expect(s.flow).toBeGreaterThan(0); expect(s.flow).toBeLessThan(1);
    expect(run(s, 18, 0.35)).toBeGreaterThan(0.35); expect(s.flow).toBe(0);
  });
  it('does not mistake a wet night for runoff', () => {
    const s = new Storm();
    expect(run(s, 30, 1)).toBe(1); expect(s.flow).toBe(0);
    s.on = true; s.settle(); expect(s.flow).toBe(1);
  });
  it('has its place among the skies, but not where snow lies', () => {
    expect(skiesOf(town(0)).map((n) => lightFor(n, town(0)).name)).toEqual(['October afternoon', 'Rainy afternoon', 'Wet night', 'Rainy night']);
    expect(skiesOf(town(1)).some(rains)).toBe(false);
    for (let n = 0; n < 4; n++) expect(lightFor(n, town(1)).name).toMatch(/Winter|Snowy/);
  });
});
