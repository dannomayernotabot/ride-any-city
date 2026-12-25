import { expect, it } from 'vitest';
import later from '../cities/steamboat-springs/later';

// The streets are laid before these models are there. They have to leave room for what comes.
it('knows of every late model in Steamboat what the model says of itself', async () => {
  const near = (a: number[][] | undefined, b: number[][] | undefined) => (a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((p, i) => p.length === b![i].length && p.every((v, k) => Math.abs(v - b![i][k]) < 0.12));
  // Discs that lie on each other count once.
  const once = (l?: number[][]) => l && [...new Map(l.map((p) => [p.map((v) => v.toFixed(1)).join(), p])).values()];
  for (const ahead of later) {
    const model = await ahead.late!.load(), facts = (m: typeof model) => [m.name, m.lat, m.lon, m.look, m.clear];
    expect(facts(ahead)).toEqual(facts(model));
    const same = near(once(ahead.spots), once(model.spots)) && near(ahead.stadium?.outline, model.stadium?.outline) && near([ahead.stadium?.floor ?? []], [model.stadium?.floor ?? []]) &&
      (ahead.body?.length ?? 0) === (model.body?.length ?? 0) && (ahead.body ?? []).every((ring, i) => near(ring, model.body![i]));
    expect(same, `later.ts and the model of ${model.name} differ in spots, stadium or body`).toBe(true);
  }
});
