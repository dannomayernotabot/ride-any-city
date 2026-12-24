/** One index per material, in small squares. A triangle can cross several squares (a roof can span a
 * whole block), so keep the actual bounds of each run. The last two numbers are start and length. */
export const RUN = 8;
export function blocks(pos: Float32Array, idx: Uint16Array | Uint32Array, size: number, across: number) {
  const n = across * across, step = across / size, bounds = new Float32Array(n * RUN), slots = new Uint16Array(idx.length / 3);
  for (let b = 0; b < bounds.length; b += RUN) {
    bounds[b] = bounds[b + 1] = bounds[b + 2] = Infinity;
    bounds[b + 3] = bounds[b + 4] = bounds[b + 5] = -Infinity;
  }
  for (let i = 0, k = 0; i < idx.length; i += 3, k++) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const x = Math.max(0, Math.min(across - 1, Math.floor(pos[a] * step))), z = Math.max(0, Math.min(across - 1, Math.floor(pos[a + 2] * step)));
    const o = (x + z * across) * RUN;
    slots[k] = o;
    for (let j = 0; j < 3; j++) {
      const p = pos[a + j], q = pos[b + j], r = pos[c + j];
      bounds[o + j] = Math.min(bounds[o + j], p, q, r);
      bounds[o + j + 3] = Math.max(bounds[o + j + 3], p, q, r);
    }
    bounds[o + 7] += 3;
  }
  const next = new Uint32Array(bounds.length);
  let end = 0, used = 0;
  for (let b = 0; b < bounds.length; b += RUN) if (bounds[b + 7]) {
    bounds[b + 6] = next[b] = end; end += bounds[b + 7];
    if (used !== b) bounds.copyWithin(used, b, b + RUN);
    used += RUN;
  }
  const sorted = idx instanceof Uint16Array ? new Uint16Array(end) : new Uint32Array(end);
  for (let i = 0, k = 0; i < idx.length; i += 3, k++) {
    const o = slots[k], j = next[o]; next[o] += 3;
    sorted[j] = idx[i]; sorted[j + 1] = idx[i + 1]; sorted[j + 2] = idx[i + 2];
  }
  return { idx: sorted, runs: bounds.slice(0, used) };
}
