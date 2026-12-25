import { expect, it } from 'vitest';
import { after } from '../src/machine';

it('starts lighter after a death, and only then, and gets more after a good ride', () => {
  expect(after(null, false).step).toBe(1);
  expect(after({ step: 1, stage: 'riding', at: 90, away: true, well: true }, false).step).toBe(0);
  expect(after({ step: 1, stage: 'riding', at: 90, away: true, well: true, died: { stage: 'riding', at: 30, step: 0 } }, false).step).toBe(1);
  expect(after({ step: 0, stage: 'the hills', at: 9 }, false)).toEqual({ step: 1, stage: '', at: 0, died: { stage: 'the hills', at: 9, step: 0 } });
  expect(after({ step: 3, stage: 'riding', at: 60 }, false).step).toBe(3); // there is nothing lighter
  expect(after({ step: 1, stage: '', at: 4 }, false).step).toBe(1); // it said that it could not go on
  expect(after({ step: 1, stage: 'riding', at: 60, away: true }, false).step).toBe(1);
  expect(after({ step: 0, stage: 'the hills', at: 6, away: true }, true).step).toBe(0);
  expect(after({ step: 0, stage: 'the hills', at: 50, away: true }, true).step).toBe(1); // had enough of waiting
});
