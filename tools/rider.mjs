// Gets one scanned person ready to ride a bicycle: src/assets/folk/rider.bin. The picture is the one that tools/people.mjs has made of the same person.
// Needs the model from https://github.com/microsoft/Microsoft-Rocketbox (MIT) in one folder: node tools/rider.mjs <folder>.
// Unlike the people in the street this one has no recorded walk but a skeleton that src/scene/cyclist.ts bends itself. The helmet, the pack
// and its straps are made here, and move with the same bones.
import { readFileSync } from 'node:fs';
import { covered, packer, picture } from './pack.mjs';
const el = () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {}, style: {} });
globalThis.document ??= { createElementNS: el, createElement: el }; globalThis.window ??= globalThis;
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
const V = (x, y, z) => new THREE.Vector3(x, y, z), step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

const from = process.argv[2], NAME = 'Male_Adult_04', W = 1536, H = 1024, AT = { body: [0, 0, 1024], head: [1024, 0, 512], opacity: [1024, 512, 512] };
/** What a point is made of. The same numbers are in src/scene/cyclist.ts. */
const PART = { other: 0, jacket: 1, legs: 2, skin: 3, hair: 4, glove: 5, shell: 6, dark: 7, pack: 8, web: 9, plastic: 10, reflex: 11, lamp: 12, fleece: 13 };

const b = readFileSync(`${from}/${NAME}.fbx`), scan = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
let mesh; scan.traverse((m) => { if (m.isSkinnedMesh) mesh = m; });
scan.updateMatrixWorld(true);
const plain = (n) => n.replace(/^.*?Bip01_?/, ''), bones = mesh.skeleton.bones, where = new Map(bones.map((q) => [plain(q.name), q]));
/** Metres, looking to -z, with the right hand at +x. */
const turn = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01));
const at = (n) => where.get(n).getWorldPosition(V()).applyMatrix4(turn);

// The skeleton, parents first. Between two bones that bend a lot sits one that turns half as far: without it knees and elbows cave in.
const SKEL = [], add = (name, parent, p) => SKEL.push({ name, parent: parent ? SKEL.findIndex((q) => q.name === parent) : -1, p: p.toArray().map((v) => +v.toFixed(5)) });
for (const [n, p] of [['Pelvis', ''], ['Spine', 'Pelvis'], ['Spine1', 'Spine'], ['Spine2', 'Spine1'], ['Neck', 'Spine2'], ['Head', 'Neck']]) add(n, p, at(n));
for (const s of ['R', 'L']) {
  const S = (n) => `${s}_${n}`;
  add(S('Clavicle'), 'Spine2', at(S('Clavicle'))); add(S('Shoulder'), S('Clavicle'), at(S('UpperArm'))); add(S('UpperArm'), S('Clavicle'), at(S('UpperArm'))); add(S('Elbow'), S('UpperArm'), at(S('Forearm')));
  add(S('Forearm'), S('UpperArm'), at(S('Forearm'))); add(S('Twist'), S('Forearm'), at(S('Forearm'))); add(S('Hand'), S('Forearm'), at(S('Hand')));
  for (let f = 0; f < 5; f++) for (const k of ['', '1', '2']) add(S(`Finger${f}${k}`), k === '' ? S('Hand') : S(`Finger${f}${k === '1' ? '' : '1'}`), at(S(`Finger${f}${k}`)));
  add(S('Hip'), 'Pelvis', at(S('Thigh'))); add(S('Thigh'), 'Pelvis', at(S('Thigh'))); add(S('Knee'), S('Thigh'), at(S('Calf'))); add(S('Calf'), S('Thigh'), at(S('Calf'))); add(S('Foot'), S('Calf'), at(S('Foot'))); add(S('Toe0'), S('Foot'), at(S('Toe0')));
}
const ID = new Map(SKEL.map((q, i) => [q.name, i])), joint = (n) => V(...SKEL[ID.get(n)].p);
const boneOf = (q) => { for (let p = q; p; p = p.parent) if (/Head$/.test(p.name)) return 'Head'; return plain(q.name); };

/** Shares the weight of a parent and its child out so that whatever lies in between follows the half-way bone. */
function halve(w, parents, child, half) {
  const a = parents.reduce((s, p) => s + (w.get(p) ?? 0), 0), c = w.get(child) ?? 0, all = a + c;
  if (a < 0.004 || c < 0.004) return;
  const t = c / all, keep = t < 0.5 ? 1 - 2 * t : 0;
  for (const p of parents) if (w.has(p)) w.set(p, (w.get(p) / a) * all * keep);
  w.set(half, all * (t < 0.5 ? 2 * t : 2 - 2 * t)); w.set(child, all * (t < 0.5 ? 0 : 2 * t - 1));
}
const four = (w) => { const l = [...w].filter(([, x]) => x > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = l.reduce((a, x) => a + x[1], 0), j = [0, 0, 0, 0], k = [0, 0, 0, 0]; l.forEach(([n, x], i) => { j[i] = ID.get(n); k[i] = Math.round((x / sum) * 255); }); k[0] += 255 - k[0] - k[1] - k[2] - k[3]; return [j, k]; };

/** Everything that will be in the file. */
const P = [], N = [], T = [], J = [], K = [], M = [], L = [], index = [];

// ---- the scan
{
  const g = mesh.geometry, mats = [mesh.material].flat().map((m) => m.name), n = g.attributes.position.count, mat = new Uint8Array(n), toBind = new THREE.Matrix4().multiplyMatrices(turn, mesh.bindMatrix), bindN = new THREE.Matrix3().getNormalMatrix(toBind);
  for (const q of g.groups) for (let i = q.start; i < q.start + q.count; i++) mat[i] = q.materialIndex;
  const seen = new Map(), W4 = [], v = V(), nn = V();
  for (let i = 0; i < n; i++) {
    const part = mats[mat[i]].endsWith('head') ? 'head' : mats[mat[i]].endsWith('opacity') ? 'opacity' : 'body', [ax, ay, as] = AT[part];
    let u = g.attributes.uv.getX(i), w = 1 - g.attributes.uv.getY(i);
    u = u - Math.floor(u - 1e-6 * Math.sign(u - 0.5)); w = w - Math.floor(w - 1e-6 * Math.sign(w - 0.5));
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(toBind); nn.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(bindN).normalize();
    const by = new Map(); for (let k = 0; k < 4; k++) { const x = g.attributes.skinWeight.getComponent(i, k); if (x > 0) { const s = boneOf(bones[g.attributes.skinIndex.getComponent(i, k)]); by.set(s, (by.get(s) ?? 0) + x); } }
    const tu = (ax + u * as) / W, tv = (ay + w * as) / H, key = [v.x, v.y, v.z].map((a) => Math.round(a * 5000)).join() + '|' + [nn.x, nn.y, nn.z].map((a) => Math.round(a * 24)).join() + '|' + Math.round(tu * 6000) + ',' + Math.round(tv * 6000);
    let q = seen.get(key);
    if (q === undefined) { q = P.length / 3; seen.set(key, q); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); T.push(tu, tv); W4.push(by); M.push(part); L.push(0); }
    index.push(q);
  }
  // Which garment is it? Pieces of the picture that hang together are one.
  const count = M.length, boss = M.map((_, i) => i), root = (i) => { while (boss[i] !== i) i = boss[i] = boss[boss[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) { boss[root(index[i])] = root(index[i + 1]); boss[root(index[i + 1])] = root(index[i + 2]); }
  const votes = new Map(); M.forEach((_, i) => { const o = votes.get(root(i)) ?? votes.set(root(i), [0, 0, 0]).get(root(i)); let top = '', most = 0; for (const [k, x] of W4[i]) if (x > most) { most = x; top = k; } o[/Thigh|Calf/.test(top) ? 2 : /Spine|Clavicle|UpperArm|Forearm|Neck/.test(top) ? 1 : 0]++; });
  // The picture says which cloth is the jacket: dark and grey. The shirt is blue, the lining of the hood pale.
  const pic = picture(`${from}/m006_body_color.tga`, 1024), colour = (i) => { const x = Math.min(1023, Math.floor(T[i * 2] * W)), y = Math.min(1023, Math.floor(T[i * 2 + 1] * H)); return [...pic.subarray((y * 1024 + x) * 4, (y * 1024 + x) * 4 + 3)]; };
  for (let i = 0; i < count; i++) {
    const w = W4[i], part = M[i], hand = [...w].reduce((a, [k, x]) => a + (/Hand|Finger/.test(k) ? x : 0), 0), [none, top, legs] = votes.get(root(i));
    if (part === 'head') M[i] = PART.skin; else if (part === 'opacity') M[i] = PART.hair;
    else if (none > top + legs && hand > 0.3) M[i] = PART.glove;
    else if (legs >= top && legs > none) M[i] = PART.legs;
    else if (none > top + legs) M[i] = PART.other;
    else { const [r, q, b] = colour(i); M[i] = b > r + 40 ? PART.other : r > 95 && q > 95 ? PART.fleece : PART.jacket; }
    for (const s of ['R_', 'L_']) {
      // The hand turns against the elbow, and the sleeve has to follow bit by bit.
      const a = joint(s + 'Forearm'), d = joint(s + 'Hand').sub(a), t = (V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(a).dot(d)) / d.lengthSq(), f = w.get(s + 'Forearm') ?? 0;
      halve(w, [s + 'UpperArm'], s + 'Forearm', s + 'Elbow'); halve(w, [s + 'Clavicle', 'Spine2', 'Neck'], s + 'UpperArm', s + 'Shoulder');
      if (f) { const now = w.get(s + 'Forearm') ?? 0, k = step(0.2, 0.9, t); w.set(s + 'Twist', now * k); w.set(s + 'Forearm', now * (1 - k)); }
      halve(w, ['Pelvis', 'Spine'], s + 'Thigh', s + 'Hip'); halve(w, [s + 'Thigh'], s + 'Calf', s + 'Knee');
    }
    if (M[i] === PART.glove) for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * 0.0016; // leather is thicker than skin
    const [j, k] = four(w); J.push(...j); K.push(...k);
  }
}
console.log('scan: points', M.length, 'triangles', index.length / 3, Object.entries(PART).map(([k, v]) => `${k} ${M.filter((m) => m === v).length}`).filter((s) => !s.endsWith(' 0')).join(', '));

/** Puts a shape on the figure. weights: names and shares, or a function of the point. */
function wear(g, part, weights) {
  const base = P.length / 3, o = g.index ? g : mergeVertices(g), pos = o.attributes.position, nor = o.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); N.push(nor.getX(i), nor.getY(i), nor.getZ(i)); T.push(0, 0); L.push(0); M.push(typeof part === 'function' ? part(i, V().fromBufferAttribute(pos, i)) : part);
    const [j, k] = typeof weights === 'function' ? weights(i) : four(new Map(Object.entries(weights))); J.push(...j); K.push(...k);
  }
  for (const i of o.index.array) index.push(base + i);
}
/** A closed net: u goes around, v from one end to the other. */
function net(nu, nv, f, around = true) {
  const p = [], idx = [], w = around ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) p.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b_ = j * w + ((i + 1) % w), c = a + w, d = b_ + w; idx.push(a, b_, c, b_, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const flip = (g) => { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; g.computeVertexNormals(); return g; };
const tube = (pts, r, n = 24, sides = 8, flat_ = 1) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, sides); if (flat_ !== 1) g.scale(1, 1, 1); return g; };
/** A box with round edges, n points along each side. */
function pad(w, h, d, r, n = [12, 12, 6], bend = (p) => p) {
  const g = mergeVertices(new THREE.BoxGeometry(w, h, d, ...n).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, q = V(), c = V();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); c.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, q.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, q.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, q.z))); const o = q.clone().sub(c); if (o.lengthSq() > 1e-12) q.copy(c).addScaledVector(o.normalize(), r); q.copy(bend(q)); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals(); return g;
}

// ---- the helmet: a smooth shell with slots, foam at the rim, a wheel to tighten it at the back, a small red light
const C = V(0, 1.735, -0.026), HEAD = { Head: 1 };
/** How low the rim is, all around: a = 0 in front, half a turn at the nape. */
const rim = (a) => { const c = Math.cos(a), s = Math.abs(Math.sin(a)); return c > 0 ? 0.004 + 0.012 * c - 0.03 * s * (1 - c) : -0.026 - 0.034 * -c + 0.0 * s; };
const shape = (d, grow = 0) => { const q = 2.35, x = Math.abs(d.x) / (0.106 + grow), y = Math.abs(d.y) / ((d.y > 0 ? 0.112 : 0.13) + grow), z = Math.abs(d.z) / ((d.z > 0 ? 0.134 : 0.138) + grow); return 1 / (x ** q + y ** q + z ** q) ** (1 / q); };
{
  // Slots run from front to back, seen from above: x, from z, to z, half width. Here they are only dents; the shader in src/scene/cyclist.ts knows the same numbers and cuts the edges.
  const SLOTS = [[0, -0.1, -0.03, 0.0085], [0, 0.0, 0.095, 0.0085], [0.036, -0.085, -0.012, 0.0085], [0.034, 0.018, 0.1, 0.008], [0.069, -0.062, 0.004, 0.008], [0.064, 0.03, 0.085, 0.0075]];
  const slot = (p) => { let k = 0; for (const [x, a, b_, w] of SLOTS) { const z = p.z - C.z, e = Math.max(a - z, z - b_, 0), d = Math.hypot(Math.abs(p.x) - x * (1 + 0.12 * step(0.03, 0.1, Math.abs(z))), e); k = Math.max(k, 1 - step(w - 0.005, w + 0.005, d)); } return k * step(0.03, 0.05, p.y - C.y); };
  const outer = (a, v, grow = 0) => {
    const low = rim(a), e0 = Math.atan2(low, 0.115), e = mix(e0, Math.PI / 2, v), d = V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), p = d.clone().multiplyScalar(shape(d, grow)).add(C);
    return p;
  };
  const g = net(108, 46, (u, v) => {
    const a = u * Math.PI * 2, t = v ** 0.92;
    let p = outer(a, t); const s = slot(p), ridge = 0.0022 * Math.sin(Math.min(1, Math.abs(p.x) / 0.1) * 9.5 + 1.4) * step(0.02, 0.08, p.y - C.y);
    p = outer(a, t, ridge - s * 0.008 - 0.004 * (1 - step(0, 0.05, v))); return p.toArray();
  });
  wear(flip(g), PART.shell, HEAD);
  // The foam below the shell, and in to the head.
  wear(flip(net(96, 6, (u, v) => { const a = u * Math.PI * 2, p = outer(a, 0, -0.004 - 0.022 * step(0.35, 1, v)); p.y -= 0.013 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5) * (1 - 0.35 * v); return p.toArray(); })).scale(1, 1, 1), PART.dark, HEAD);
  wear(net(40, 12, (u, v) => { const a = u * Math.PI * 2, r = 0.0135 * Math.sin(Math.min(1, v * 2.2) * Math.PI / 2) * (v > 0.75 ? 1 - (v - 0.75) * 1.2 : 1) * (1 + 0.07 * Math.sign(Math.sin(a * 10))); return [Math.cos(a) * r, 1.664 + Math.sin(a) * r, 0.083 + 0.012 * step(0, 0.75, v)]; }), PART.plastic, HEAD);
  for (const s of [-1, 1]) wear(tube([[s * 0.012, 1.664, 0.083], [s * 0.05, 1.672, 0.07], [s * 0.082, 1.7, 0.03]], 0.0045, 14, 6), PART.plastic, HEAD);
  wear(pad(0.034, 0.018, 0.012, 0.0055, [8, 6, 4]).rotateX(-0.42).translate(0, 1.712, 0.1085), PART.lamp, HEAD);
  wear(pad(0.042, 0.026, 0.01, 0.005, [8, 6, 4]).rotateX(-0.42).translate(0, 1.711, 0.1045), PART.plastic, HEAD);
  // Straps that meet under the ear.
  for (const s of [-1, 1]) for (const l of [[[0.088, 1.742, -0.078], [0.09, 1.7, -0.074], [0.081, 1.65, -0.068], [0.074, 1.615, -0.064]], [[0.091, 1.712, 0.03], [0.089, 1.68, 0.0], [0.081, 1.64, -0.045], [0.074, 1.615, -0.064]], [[0.074, 1.618, -0.063], [0.064, 1.588, -0.08], [0.04, 1.563, -0.1], [0, 1.553, -0.108]]]) wear(tube(l.map(([x, y, z]) => [x * s, y, z]), 0.0042, 18, 6), PART.web, HEAD);
}
// The hair makes room for it: what would stick out through the shell lies flat under it.
for (let i = 0; i < M.length; i++) if (M[i] === PART.hair || M[i] === PART.skin) {
  const d = V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(C), r = d.length(), a = Math.atan2(d.x, -d.z), low = rim(a); if (r < 1e-4) continue;
  const most = shape(d.clone().divideScalar(r), -0.021), under = step(low - 0.012, low + 0.006, d.y);
  let k = r > most ? mix(1, most / r, under) : 1;
  // Curls that come out below it stay, but not the whole ball.
  const curl = step(-0.115, -0.06, d.y) * (1 - under), wide = Math.hypot(d.x / 0.097, d.z / (d.z > 0 ? 0.112 : 1)); if (curl > 0 && wide > 1 && d.z > -0.07) { const q = mix(1, 1 / wide, curl); P[i * 3] = C.x + d.x * q; if (d.z > 0) P[i * 3 + 2] = C.z + d.z * q; continue; }
  if (k < 1) { P[i * 3] = C.x + d.x * k; P[i * 3 + 1] = C.y + d.y * k; P[i * 3 + 2] = C.z + d.z * k; }
}

// ---- the pack: waterproof cloth, rolled shut at the top, with a pocket and a stripe that shines in a headlight
const PACK = { Spine2: 0.4, Spine1: 0.6 };
{
  const low = 1.03, high = 1.45, back = 0.152, deep = 0.135, mid = (low + high) / 2, h = high - low;
  const sag = (p) => { const u = p.x / 0.15, v = p.y / (h / 2), out = p.z > 0 ? 1 : 0; const full = (1 - u * u * 0.85) * (1 - Math.abs(v) ** 3 * 0.7); p.z += out * (0.028 * full - 0.012) - (1 - out) * 0.012 * (1 - v * v) + out * 0.004 * Math.sin(p.y * 47 + Math.sin(p.x * 31) * 1.6) * (1 - Math.abs(v) * 0.4); p.x *= 1 + 0.05 * (1 - v * v) - 0.1 * step(0.55, 1, v); p.x += 0.002 * Math.sin(p.y * 61 + p.z * 40); if (v > 0.5) p.z -= out * 0.045 * step(0.5, 1, v); return p; };
  wear(pad(0.3, h, deep, 0.034, [26, 34, 12], sag).translate(0, mid, back + deep / 2), (i, p) => (p.y < low + 0.075 ? PART.web : PART.pack), PACK);
  // The pocket on it.
  const front = (x, y) => back + deep / 2 + sag(V(x, y - mid, deep / 2)).z;
  wear(pad(0.232, 0.2, 0.03, 0.013, [20, 18, 4], (p) => { const z = front(p.x, 1.205 + p.y); p.z += z - 0.004 - 0.006 * ((p.x / 0.116) ** 2) + 0.002 * Math.sin(p.y * 60 + p.x * 21); return p; }).translate(0, 1.205, 0), PART.pack, PACK);
  const strip = (x0, x1, y, wide, lift, part, slope = 0) => wear(flip(net(26, 2, (u, v) => { const x = mix(x0, x1, u), yy = y + (v - 0.5) * wide + slope * x; return [x, yy, front(x, yy) + lift]; }, false)), part, PACK);
  strip(-0.112, 0.112, 1.262, 0.017, 0.0128, PART.reflex); strip(-0.108, 0.108, 1.298, 0.005, 0.0135, PART.dark);
  strip(-0.02, 0.02, 1.36, 0.03, 0.0035, PART.web); strip(-0.017, 0.017, 1.15, 0.022, 0.0135, PART.web);
  // The roll: the top folded over three times, held down by a strap on each side.
  const roll = net(28, 30, (u, v) => { const a = u * Math.PI * 2, x = (v - 0.5) * 0.292, e = 1 - Math.abs(v - 0.5) * 2, r = 0.0265 * (0.72 + 0.28 * Math.min(1, e * 9)) * (1 + 0.1 * Math.cos(a - 1.1) ** 8 + 0.025 * Math.sin(v * 41 + a * 2)); return [x, high + 0.026 + Math.sin(a) * r * 0.92 + 0.008 * Math.cos((v - 0.5) * 5), back + 0.058 - Math.cos(a) * r * 1.32]; });
  wear(roll, PART.pack, PACK);
  for (const s of [-1, 1]) {
    wear(net(18, 1, (u, v) => { const a = u * Math.PI * 2; return [s * (0.147 + 0.0004 * v), high + 0.026 + Math.sin(a) * 0.018 * (1 - v), back + 0.058 - Math.cos(a) * 0.024 * (1 - v)]; }), PART.web, PACK);
    wear(tube([[s * 0.15, high + 0.028, back + 0.06], [s * 0.158, high - 0.01, back + 0.062], [s * 0.161, high - 0.08, back + 0.064], [s * 0.163, high - 0.17, back + 0.062]], 0.0042, 14, 6), PART.web, PACK);
    wear(pad(0.013, 0.036, 0.024, 0.004, [3, 6, 5]).translate(s * 0.163, high - 0.062, back + 0.064), PART.plastic, PACK);
    // A bottle pocket's elastic edge.
    wear(tube([[s * 0.15, 1.17, back + 0.022], [s * 0.166, 1.165, back + 0.064], [s * 0.15, 1.17, back + 0.118]], 0.0036, 12, 6), PART.web, PACK);
  }
  wear(tube([[-0.03, high - 0.012, back - 0.004], [-0.022, high + 0.028, back - 0.012], [0.022, high + 0.028, back - 0.012], [0.03, high - 0.012, back - 0.004]], 0.0055, 16, 7), PART.web, PACK);
  // The small red light that everybody here clips on.
  wear(pad(0.028, 0.04, 0.016, 0.0065, [6, 8, 4]).translate(0, 1.155, front(0, 1.155) + 0.0215), PART.lamp, PACK);
}
// Its straps lie on the jacket, so they move with whatever is under them.
{
  const tris = []; for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (t.every((q) => q < M.length && (M[q] === PART.jacket || M[q] === PART.fleece) && !T.slice(q * 2, q * 2 + 2).every((x) => x === 0))) tris.push(t); }
  const p3 = (q) => V(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]), n3 = (q) => V(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]), T3 = tris.map((t) => { const [a, b_, c] = t.map(p3); return { t, tri: new THREE.Triangle(a, b_, c), mid: a.clone().add(b_).add(c).divideScalar(3) }; });
  const onto = (p, lift) => {
    let best = 1e9, hit = null, q = V(); const c = V();
    for (const o of T3) { if (o.mid.distanceToSquared(p) > 0.02) continue; o.tri.closestPointToPoint(p, c); const d = c.distanceToSquared(p); if (d < best) { best = d; hit = o; q.copy(c); } }
    const w = V(); hit.tri.getBarycoord(q, w); const k = [w.x, w.y, w.z], n = V(), by = new Map(); hit.t.forEach((v, i) => { n.addScaledVector(n3(v), k[i]); for (let e = 0; e < 4; e++) { const name = SKEL[J[v * 4 + e]].name; by.set(name, (by.get(name) ?? 0) + (K[v * 4 + e] / 255) * k[i]); } });
    return { p: q.addScaledVector(n.normalize(), lift), n, w: four(by) };
  };
  for (const s of [-1, 1]) for (const [line, half, thick, part, n] of [
    [[[0.075, 1.47, 0.14], [0.088, 1.52, 0.09], [0.1, 1.52, 0.02], [0.108, 1.47, -0.05], [0.115, 1.4, -0.11], [0.13, 1.31, -0.14], [0.15, 1.23, -0.135]], 0.028, 0.011, PART.pack, 44],
    [[[0.15, 1.24, -0.135], [0.178, 1.185, -0.09], [0.19, 1.14, -0.01], [0.182, 1.105, 0.07], [0.15, 1.08, 0.15], [0.138, 1.07, 0.185]], 0.0125, 0.004, PART.web, 36],
  ]) {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, y, z]) => V(x * s, y, z))), ring = [], ws = [], c = V(), t = V();
    for (let i = 0; i <= n; i++) {
      curve.getPoint(i / n, c); curve.getTangent(i / n, t); const o = onto(c, 0), side = t.clone().cross(o.n).normalize();
      for (const [a, up] of [[-1, 0], [-0.92, 1], [0, 1.12], [0.92, 1], [1, 0]]) { const free = c.clone().addScaledVector(side, a * half), e = onto(free, 0.001 + up * thick), k = part === PART.web ? step(n - 9, n - 3, i) : 0; ring.push(e.p.lerp(free, k)); ws.push(k > 0.5 ? four(new Map(Object.entries(PACK))) : e.w); } // the end is sewn to the pack
    }
    const idx = []; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring.flatMap((p) => p.toArray()), 3)); g.setIndex(idx); g.computeVertexNormals();
    // Both ways look out.
    const nn = V().fromBufferAttribute(g.attributes.normal, 2 * 5 + 2); if (nn.dot(onto(ring[12], 0).n) < 0) flip(g);
    wear(g, part, (i) => ws[i]);
  }
}

// ---- where cloth is loose enough for the wind: down the back and at the hem, on the upper side of the sleeves, at the calves
for (let i = 0; i < M.length; i++) {
  const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2];
  if (M[i] === PART.jacket) {
    const a = joint('R_UpperArm'), h = joint('R_Hand'), p = V(x, y, z), d = h.clone().sub(a), t = p.clone().sub(a).dot(d) / d.lengthSq(), arm = x > 0.23 || (x > 0.19 && y < 1.36 && t > 0.2);
    L[i] = arm ? 0.75 * step(0.05, 0.3, t) * (1 - step(0.72, 0.92, t)) : Math.max(0.95 * (1 - step(0.9, 1.16, y)), 0.4 * (z > 0 ? 1 - step(1.15, 1.45, y) : 0.5));
  } else if (M[i] === PART.legs) L[i] = 0.5 * (1 - step(0.2, 0.5, y)) + 0.1;
  else if (M[i] === PART.hair) L[i] = 0.3 * (1 - step(1.66, 1.72, y));
}

// How light the cloth is in the picture: a dye keeps the folds but not the colour.
const pic = picture(`${from}/m006_body_color.tga`, 1024), light = { 1: [0, 0], 2: [0, 0], 13: [0, 0] };
covered(index.filter((_, i) => { const t = i - (i % 3); return light[M[index[t]]] && T[index[t] * 2] > 0; }), T, W, H, (k, i) => { const x = k % W, y = Math.floor(k / W); if (x < 1024) { const o = light[M[index[i]]]; if (o) { const [r, g, b_] = pic.subarray((y * 1024 + x) * 4, (y * 1024 + x) * 4 + 3); o[0] += 0.3 * (r / 255) ** 2.2 + 0.59 * (g / 255) ** 2.2 + 0.11 * (b_ / 255) ** 2.2; o[1]++; } } });

const { put, write } = packer(), count = M.length;
console.log('all: points', count, 'triangles', index.length / 3, 'light', JSON.stringify(Object.fromEntries(Object.entries(light).map(([k, [a, n]]) => [k, +(a / n).toFixed(4)]))));
write('src/assets/folk/rider.bin', {
  picture: 'm006', count, bones: SKEL,
  pos: put(new Int16Array(P.map((x) => Math.round(x * 8192)))), nor: put(new Int8Array(N.map((x) => Math.round(x * 127)))), uv: put(new Uint16Array(T.map((x) => Math.round(x * 65535)))), joint: put(new Uint8Array(J)), weight: put(new Uint8Array(K)),
  part: put(new Uint8Array(M)), loose: put(new Uint8Array(L.map((x) => Math.round(x * 255)))), index: put(new Uint16Array(index)),
});
