/** Takes out all trees of a square but those in keep, together with the trunks one would run into. */
export function fell(t: { trees: Float32Array; forms?: Float32Array; groves?: Float32Array; posts: Float32Array | number[] }, keep: number[]) {
  const { trees, posts } = t, stay = new Set(keep), only = (a: Float32Array, n: number) => { const b = new Float32Array(keep.length * n); keep.forEach((k, i) => b.set(a.subarray(k * n, k * n + n), i * n)); return b; };
  for (let i = 0; i < trees.length / 6; i++) if (!stay.has(i)) for (let p = 0; p < posts.length; p += 4) if (Math.hypot(posts[p] - trees[i * 6], posts[p + 1] - trees[i * 6 + 2]) < 0.1) posts[p] = 1e9;
  if (t.forms) t.forms = only(t.forms, 4);
  if (t.groves) t.groves = only(t.groves, 2);
  t.trees = only(trees, 6);
}
