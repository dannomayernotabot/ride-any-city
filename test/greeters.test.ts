import { expect, it } from 'vitest';
import file from '../src/assets/folk/people.bin?url&inline';
import { Greeter } from '../src/landmarks/greeters';
import { type Piece, unpack } from '../src/scene/pack';
import { Body, BONES } from '../src/scene/poses';
import { LIFT, SWING, wave, WAVES } from '../src/scene/waves';

it('keeps both arm lengths even between the steps of the lift, wave and return', async () => {
  const { head, view } = await unpack<{ frames: number; people: { joints: Piece; move: Piece }[] }>(file);
  let worst = 0;
  for (const p of head.people) for (const what of ['hail', 'greet'] as const) {
    const b = new Body(Float32Array.from(view(Int16Array, p.joints), v => v / 8192));
    const stand = view(Int16Array, p.move).subarray(head.frames * BONES.length * 7);
    const { side } = WAVES[what], arm = BONES.indexOf(side ? 'R_UpperArm' : 'L_UpperArm');
    const limb = (i: number) => b.at(i + 1).map((v, j) => v - b.at(i)[j]);
    const length = [arm, arm + 1].map(i => Math.hypot(...limb(i)));
    let prev: number[][] = [];
    for (let i = 0; i <= LIFT * 2 + SWING; i++) {
      wave(b, stand, what, i <= LIFT + SWING ? i : LIFT * 2 + SWING - i);
      const now = [limb(arm), limb(arm + 1)];
      // Linear texture filtering shortens the limb most at the midpoint.
      now.forEach((v, k) => {
        const mid = v.map((x, j) => (x + (prev[k]?.[j] ?? x)) / 2);
        for (const d of [v, mid]) worst = Math.max(worst, Math.abs(Math.hypot(...d) / length[k] - 1));
      });
      prev = now;
      if (i < LIFT || i > LIFT + SWING) continue;
      const { at: [x, y], palm } = b.hand(side);
      expect(palm[2]).toBeLessThan(-0.75);
      if (what === 'hail') { expect(y).toBeGreaterThan(b.at(arm)[1]); expect(x).toBeGreaterThan(b.at(arm)[0]); }
      else { expect(y).toBeGreaterThan(b.at(arm + 1)[1]); expect(y).toBeLessThan(b.at(5)[1]); }
    }
  }
  expect(worst).toBeLessThan(0.02);
});

it('notices in turn and lets the conversation resume before another wave', () => {
  const pair = [new Greeter('hail', 0), new Greeter('greet', 1)];
  const events: string[][] = [[], []], times: number[][] = [[], []];
  for (let i = -100; i <= 2000; i++) pair.forEach((g, j) => {
    const t = i / 100, before = g.phase;
    g.update(0.01, t, t >= 0, 0, 1, j === 0);
    if (i === -100 || before !== g.phase) { events[j].push(g.phase); times[j].push(t); }
    if (t === 0.1) expect(g.smile).toBe(0);
  });
  for (const [i, phases] of events.entries()) {
    expect(phases.slice(0, 6)).toEqual(['chat', 'notice', 'wave', 'chat', 'notice', 'wave']);
    const [, notice, wave, chat, again] = times[i];
    expect(notice).toBeCloseTo(i ? 0.7 : 0.2, 1);
    expect(chat - wave).toBeGreaterThan(2.5);
    expect(again - chat).toBeGreaterThanOrEqual(12);
  }
  expect(times[1][2] - times[0][2]).toBeCloseTo(0.5, 1);
});
