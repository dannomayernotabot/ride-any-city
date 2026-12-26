import { expect, it } from 'vitest';
import landmarks from '../cities/detroit/landmarks';
import { type Landmark, planOf } from '../src/landmarks';

it('reserves the right space once for each Detroit place before its model arrives', async () => {
  const list: Landmark[] = landmarks;
  const models = await Promise.all(list.map((m) => m.late ? m.late.load() : m));
  expect(new Set(list.map((m) => m.name)).size).toBe(list.length);
  expect(list.map(planOf)).toEqual(models.map(planOf));

  // A replacement must also have a row, whether it comes at the start or on approach.
  const files = import.meta.glob<{ default: Landmark[] }>('../cities/detroit/places/*.ts');
  for (const load of Object.values(files)) for (const model of (await load()).default) expect(models).toContain(model);
});
