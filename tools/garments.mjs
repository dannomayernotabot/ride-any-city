// What tools/people.mjs knows about clothes: which garment each point of a person belongs to, and which of its cloth may be dyed.

/** 1 top, 2 legs, 0 skin, shoes and anything else. Pieces of the picture that hang together are one. bone: the name of the bone that moves each point most. body: false for the face and loose hair. */
export function garments(index, pos, bone, body) {
  const n = bone.length, boss = Array.from({ length: n }, (_, i) => i), root = (i) => { while (boss[i] !== i) i = boss[i] = boss[boss[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) { boss[root(index[i])] = root(index[i + 1]); boss[root(index[i + 1])] = root(index[i + 2]); }
  const pieces = new Map(), places = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 5000)).join();
  for (let i = 0; i < n; i++) if (body[i]) {
    const r = root(i), p = pieces.get(r) ?? pieces.set(r, { points: [], skin: 0, top: 0, legs: 0, hip: 0, head: 0, is: 0 }).get(r), b = bone[i], k = key(i);
    p.points.push(i); p[/Thigh|Calf/.test(b) ? 'legs' : /Spine|Clavicle|UpperArm|Forearm|Neck/.test(b) ? 'top' : /Pelvis/.test(b) ? 'hip' : /Head/.test(b) ? 'head' : 'skin']++;
    if (!places.has(k)) places.set(k, new Set()); places.get(k).add(p);
  }
  // The hip and the head do not tell: a jacket, a belt and trousers hang on the one, a hood and earrings on the other. There it counts to what a piece is sewn.
  const open = new Set(), seams = new Map();
  for (const p of pieces.values()) { const known = p.top + p.legs; if (p.skin > known + p.hip + p.head) continue; if (p.hip + p.head > known) { open.add(p); seams.set(p, [0, 0, 0]); } else p.is = p.legs > p.top ? 2 : 1; }
  const sew = (p) => { for (const i of p.points) for (const o of places.get(key(i))) if (open.has(o)) seams.get(o)[p.is]++; };
  for (const p of pieces.values()) if (p.is) sew(p);
  while (open.size) {
    let best = null, most = 0; for (const p of open) { const m = Math.max(...seams.get(p)); if (m > most) { most = m; best = p; } }
    if (!best) break;
    open.delete(best); best.is = seams.get(best)[2] > seams.get(best)[1] ? 2 : 1; sew(best);
  }
  const wear = new Uint8Array(n); for (const p of pieces.values()) for (const i of p.points) wear[i] = p.is;
  return wear;
}

/** Which points of the legs lie so deep under a top that nobody can look in. Triangles between them can be left out: with few triangles they are so flat that they would stick out through a jacket on a bent hip. bare: 2 where trousers would cover skin. */
export function hidden(index, pos, nor, wear, bare) {
  const n = wear.length, tops = [], legs = [], at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < index.length; i += 3) if (wear[index[i]] === 1) { const p = at(index[i]), a = sub(at(index[i + 1]), p), b = sub(at(index[i + 2]), p); tops.push([p, a, b, Math.min(p[1], p[1] + a[1], p[1] + b[1]), Math.max(p[1], p[1] + a[1], p[1] + b[1])]); }
  for (let i = 0; i < n; i++) if (wear[i] === 2 || bare[i] === 2) legs.push(i);
  // Straight out of the cloth: is there a top within a hand's breadth?
  const covered = new Uint8Array(n), deep = new Uint8Array(n);
  for (const i of legs) {
    const o = at(i), d = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], end = o[1] + d[1] * 0.12, lo = Math.min(o[1], end), hi = Math.max(o[1], end);
    covered[i] = +tops.some(([p, a, b, y0, y1]) => { if (y1 < lo || y0 > hi) return false; const h = cross(d, b), det = dot(a, h); if (Math.abs(det) < 1e-12) return false; const s = sub(o, p), u = dot(s, h) / det, q = cross(s, a), v = dot(d, q) / det, t = dot(b, q) / det; return u >= 0 && v >= 0 && u + v <= 1 && t > -0.004 && t < 0.12; });
  }
  const seen = legs.filter((i) => !covered[i]);
  for (const i of legs) deep[i] = +(covered[i] && !seen.some((k) => Math.hypot(pos[i * 3] - pos[k * 3], pos[i * 3 + 1] - pos[k * 3 + 1], pos[i * 3 + 2] - pos[k * 3 + 2]) < 0.03));
  return deep;
}

/** What colour is each garment for the most part? Only that cloth may be dyed, not the skin, the shirt under it or the buttons: how much of it goes into alpha. garment: 1 top, 2 legs, for every point of the picture, whose left part w wide holds the body. */
export function dyed(all, garment, W, H, w) {
  const main = [1, 2].map((g) => {
    const bins = new Map(); let count = 0;
    for (let k = 0; k < W * H; k++) if (garment[k] === g) { count++; const [r, gr, b] = all.subarray(k * 4, k * 4 + 3), s = r + gr + b + 12, key = Math.round((r / s) * 16) * 100 + Math.round((b / s) * 16), q = bins.get(key) ?? [0, 0, 0, 0]; q[0]++; q[1] += r; q[2] += gr; q[3] += b; bins.set(key, q); }
    const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0]; return top ? { c: top.slice(1).map((x) => x / top[0]), share: top[0] / count } : null;
  });
  const alpha = new Uint8Array(W * H), lum = (r, q, b) => 0.3 * r + 0.59 * q + 0.11 * b, light = [0, 0], many = [0, 0], size = [0, 0];
  for (const x of garment) if (x) size[x - 1]++;
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const k = y * W + x, g = garment[k], m = g && main[g - 1]; if (!m) continue;
    const [r, q, b] = all.subarray(k * 4, k * 4 + 3), s = r + q + b + 12, t = m.c[0] + m.c[1] + m.c[2] + 12, d = Math.hypot(r / s - m.c[0] / t, q / s - m.c[1] / t, b / s - m.c[2] / t), L = lum(r, q, b) / (lum(...m.c) + 4), close = Math.max(0, Math.min(1, 1.6 - d / (0.055 + 3.5 / s))) * Math.max(0, Math.min(1, (3.4 - L) / 0.8));
    alpha[k] = Math.round(close * 255); if (close > 0.5) { light[g - 1] += lum(...[r, q, b].map((x) => (x / 255) ** 2.2)); many[g - 1]++; }
  }
  // Without single dots: each point as most of those around it.
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const k = y * W + x; let sum = 0, c = 0; if (garment[k]) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const e = k + j * W + i; if (x + i >= 0 && x + i < w && garment[e] === garment[k]) { sum += alpha[e]; c++; } } all[k * 4 + 3] = c ? Math.max(0, Math.min(255, (sum / c - 70) * 1.9)) : 0; }
  return { light: light.map((l, i) => +(l / Math.max(1, many[i])).toFixed(4)), dye: many.map((m, i) => +(m / Math.max(1, size[i])).toFixed(2)), share: main.map((m) => m?.share.toFixed(2)) };
}
