// Closed lines on the ground: x, z, x, z and so on, without repeating the first point.

export function areaOf(r: number[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
}
export function inRing(r: number[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
  return hit;
}
export function inPolygon(rings: number[][], x: number, z: number): boolean {
  return inRing(rings[0], x, z) && !rings.some((r, i) => i && inRing(r, x, z));
}

/** Outer rings with their holes, in metres from the corner of the tile. */
export function polygons(geo: { x: number; y: number }[][], k: number): number[][][] {
  const out: number[][][] = [];
  let sign = 0;
  for (const g of geo) {
    const r: number[] = [];
    for (const p of g) if (!r.length || r[r.length - 2] !== p.x * k || r[r.length - 1] !== p.y * k) r.push(p.x * k, p.y * k);
    if (r.length > 4 && r[0] === r[r.length - 2] && r[1] === r[r.length - 1]) r.length -= 2;
    const a = areaOf(r);
    if (r.length < 6 || Math.abs(a) < 0.5) continue;
    sign ||= Math.sign(a);
    if (Math.sign(a) === sign || !out.length) out.push([r]); else out[out.length - 1].push(r);
  }
  return out;
}
