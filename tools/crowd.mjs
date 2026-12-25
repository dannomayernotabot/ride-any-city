// Turns the people of src/assets/folk into the crowd in the stands of the stadium: src/assets/crowd/. Nothing is fetched for it.
// Each of them gets something from the fan shop and is bent into all the poses of a game. From close by one sees a small shape of
// a few hundred triangles, from farther off a picture of the same shape, taken here from all sides. No colours are kept, only
// what a point is made of: so much shirt, skin, hair, trousers and trimming. The colours come from
// src/landmarks/gameday/crowd.ts, so that a few people make a whole stadium.
// node tools/crowd.mjs [--sheet <file.png>]. Needs dwebp, cwebp and ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { rolldown } from 'rolldown';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { packer } from './pack.mjs';

const root = new URL('../', import.meta.url).pathname, folk = `${root}src/assets/folk/`, to = `${root}src/assets/crowd/`;
await MeshoptSimplifier.ready;
const bundle = await (await rolldown({ input: 'all', plugins: [{ name: 'all', resolveId: (id) => (id === 'all' ? id : null), load: (id) => (id === 'all' ? `export * from '${root}src/scene/poses.ts'; export { kit, KIT, skullOf } from '${root}src/scene/wear.ts'; export * from '${root}src/landmarks/gameday/crowd-bend.ts';` : null) }] })).generate({ format: 'esm' });
const { bend, Body, BONES, CLIPS, FOLDS, kit, KIT, skullOf } = await import(`data:text/javascript;base64,${Buffer.from(bundle.output[0].code).toString('base64')}`);

/** Who sits there, what they have on, and whether a number is printed on it. curls: thick hair that shines and is no skin. */
const WHO = [
  { id: 'm007', has: [], print: true, curls: true }, { id: 'f017', has: [], print: true }, { id: 'm013', has: ['beanie'] }, { id: 'f004', has: ['scarf'] },
  { id: 'm009', has: ['cap'], print: true }, { id: 'f018', has: [] }, { id: 'm023', has: [] }, { id: 'f007', has: ['beanie', 'scarf'] },
  { id: 'm006', has: [], print: true }, { id: 'f009', has: ['scarf'] }, { id: 'm004', has: ['cap', 'scarf'] }, { id: 'm015', has: ['beanie'], print: true },
];
const N = BONES.length, bone = (b) => BONES.indexOf(b), [SPINE, CHEST, NECK, HEAD] = ['Spine', 'Spine2', 'Neck', 'Head'].map(bone), LIMB = ['L', 'R'].map((s) => ({ arm: bone(`${s}_UpperArm`), thigh: bone(`${s}_Thigh`) }));
const out = (s) => (s ? 1 : -1);
/** A hand at a point seen from its shoulder: to the outside, up and to the back. */
const hand = (b, s, k, x, y, z, elbow, fingers, palm, close) => { const p = b.at(LIMB[s].arm); b.arm(s, [p[0] + out(s) * x * k, p[1] + y * k, p[2] + z * k], [out(s) * elbow[0], elbow[1], elbow[2]], [-out(s) * fingers[0], fingers[1], fingers[2]], [-out(s) * palm[0], palm[1], palm[2]], close); };
const both = (b, k, ...how) => { for (const s of [0, 1]) hand(b, s, k, ...how); };
const clip = (what, t, z, more = () => {}) => (b, m) => { CLIPS[what].make(b, t, m); more(b, m.k); b.shift(0, 0, z); };
/** Whoever sits has the hips on the seat and the feet in front of it, and gets up over the feet. */
const SIT = 0.12, STAND = -0.18;
const cross = (b, k, y) => { const c = b.at(CHEST), h = b.at(LIMB[0].arm)[1] - y * k, z = c[2] - 0.2 * k; b.arm(0, [0.07 * k, h + 0.02 * k, z - 0.035], [-0.8, -1, 0.05], [0.96, 0.1, 0.22], [0, -0.1, 1], 0.12); b.arm(1, [-0.07 * k, h - 0.02 * k, z - 0.075], [0.8, -1, 0.05], [-0.9, 0.3, 0.3], [0, -0.1, 1], 0.12); };
const clapping = (b, k, w) => both(b, k, -0.17 + 0.15 * w, -0.13 + 0.03 * w, -0.33, [0.9, -1, 0.3], [0.15, 0.75, -0.65], [1, 0, -0.1], 0.1);
const towel = (a) => clip('standL', 0, STAND, (b, k) => { b.bow(HEAD, -10); b.tip(CHEST, 4); hand(b, 1, k, 0.06 + 0.1 * Math.cos(a), 0.53, 0.1 * Math.sin(a) - 0.06, [1, -0.1, 0.2], [0.1, 1, 0], [0, 0, -1], 0.9); hand(b, 0, k, 0.02, -0.22, -0.26, [1, -1, 0.2], [0.3, 0.7, -0.6], [0.6, 0, -0.6], 0.8); });
/** Every pose, in the order that crowd.ts knows. cloth: which way a towel flies, in turns around the hand. */
const POSES = [
  /* 0 */ { make: clip('sit', 0, SIT) },
  /* 1 elbows on the knees */ { make: clip('sit', 0.3, SIT, (b, k) => { b.bow(SPINE, 17); b.bow(CHEST, 11); b.bow(NECK, -9); b.bow(HEAD, -14); for (const s of [0, 1]) b.arm(s, [out(s) * 0.03 * k, 0.66, -0.46 * k], [out(s), -0.6, 0.2], [-out(s) * 0.7, -0.3, -0.7], [0, 0.4, 0.9], 0.4); }) },
  /* 2 */ { make: clip('sitTalk', 0.3, SIT, (b) => { b.look(CHEST, 12); b.look(NECK, 22); }) },
  /* 3 */ { make: clip('sit', 0.6, SIT, (b, k) => cross(b, k, 0.255)) },
  /* 4, 5 clap */ { make: clip('sit', 0, SIT, (b, k) => { b.bow(SPINE, 5); clapping(b, k, 1); }) }, { make: clip('sit', 0, SIT, (b, k) => { b.bow(SPINE, 5); clapping(b, k, 0); }) },
  /* 6 halfway up */ { make: (b, m) => { CLIPS.standL.make(b, 0, m); const { k } = m; b.shift(0, -0.25 * k, 0.06); b.bow(bone('Pelvis'), 26); b.bow(SPINE, 8); b.bow(HEAD, -22); for (const s of [0, 1]) b.leg(s, [out(s) * 0.12 * k, m.ankle, -0.2 * k], 8); both(b, k, 0.03, -0.32, -0.3, [0.8, -1, 0.5], [0.2, -0.1, -1], [0, -1, 0], 0.2); b.shift(0, 0, 0.02); } },
  /* 7, 8 stand */ { make: clip('folded', 0, STAND) }, { make: clip('pockets', 0, STAND) },
  /* 9 shouts through the hands */ { make: clip('standR', 0, STAND, (b, k) => { b.bow(SPINE, 6); b.bow(HEAD, -8); const h = b.at(HEAD); for (const s of [0, 1]) b.arm(s, [h[0] + out(s) * 0.095 * k, h[1] - 0.015 * k, h[2] - 0.13 * k], [out(s), -0.6, 0.1], [-out(s) * 0.15, 0.7, -0.6], [-out(s), 0, 0.3], 0.2); }) },
  /* 10, 11 clap */ { make: clip('standR', 0, STAND, (b, k) => clapping(b, k, 1)) }, { make: clip('standR', 0, STAND, (b, k) => clapping(b, k, 0)) },
  /* 12, 13 both arms up */ { make: clip('standL', 0, STAND, (b, k) => { b.bow(HEAD, -9); both(b, k, 0.24, 0.5, -0.04, [1, -0.2, 0.3], [-0.35, 1, -0.1], [0, 0, -1], 0.15); }) }, { make: clip('standL', 0, STAND, (b, k) => { b.bow(HEAD, -9); both(b, k, 0.04, 0.45, -0.16, [1, -0.2, -0.2], [0.1, 1, -0.15], [0.6, 0, -0.8], 0.75); }) },
  /* 14, 15 a fist */ { make: clip('standR', 0, STAND, (b, k) => { b.bow(HEAD, -8); b.tip(CHEST, -4); hand(b, 1, k, 0.06, 0.52, -0.1, [1, -0.1, 0.1], [0, 1, 0], [0.4, 0, -0.9], 1); hand(b, 0, k, 0.05, -0.26, -0.24, [1, -1, 0.4], [0.2, 0.8, -0.6], [0.9, 0, 0], 1); }) }, { make: clip('standR', 0, STAND, (b, k) => { b.bow(HEAD, -4); b.bow(SPINE, 4); hand(b, 1, k, 0.1, 0.04, -0.24, [1, -0.6, 0.2], [0, 1, 0], [0.4, 0, -0.9], 1); hand(b, 0, k, 0.05, -0.2, -0.27, [1, -1, 0.4], [0.2, 0.8, -0.6], [0.9, 0, 0], 1); }) },
  /* 16, 17, 18 a towel goes round */ ...[0, 1, 2].map((i) => ({ make: towel((i / 3) * Math.PI * 2), cloth: i / 3 })),
  /* 19 films it */ { make: clip('snap', 0, STAND) },
  /* 20 can't believe it */ { make: clip('standL', 0, STAND, (b, k) => { const h = b.at(HEAD); for (const s of [0, 1]) b.arm(s, [h[0] + out(s) * 0.1 * k, h[1] + 0.135 * k, h[2] - 0.02 * k], [out(s), 0.1, -0.1], [-out(s) * 0.8, 0.5, 0.3], [-out(s) * 0.4, -0.9, 0], 0.15); b.bow(HEAD, 6); }) },
];

// ---- The scans -------------------------------------------------------------------------------------------------------------
const file = gunzipSync(readFileSync(`${folk}people.bin`)), all = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), first = new DataView(all).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, first)));
const view = (Kind, [at, length]) => new Kind(all, 4 + first + at, length), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), linear = (v) => (v / 255) ** 2.2, lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
/** The large picture of what each point is made of: that of the scan, and below it patches for things: hat, hood, dark, towel, scarf. */
const W = 1536, H = 1024, MORE = 64, PATCH = 256, WEIGHTS = 5, [SHIRT, SKIN, HAIR, LEGS, TRIM] = [0, 1, 2, 3, 4];
// Large block digits, five by seven.
const DIGITS = { 1: ['..#..', '.##..', '###..', '.##..', '.##..', '.##..', '#####'], 2: ['####.', '##.##', '...##', '..##.', '.##..', '##...', '#####'] };
const twelve = (x, y) => { const c = x < 0 ? '1' : '2', u = Math.floor(((x < 0 ? x + 1.06 : x - 0.06)) * 5), v = Math.floor(y * 7); return u >= 0 && u < 5 && v >= 0 && v < 7 && DIGITS[c][v][u] === '#'; };

function person({ id, has, print, curls }) {
  const p = head.people.find((q) => q.id === id), pam = execFileSync('dwebp', ['-quiet', '-pam', `${folk}${id}.webp`, '-o', '-'], { maxBuffer: 1 << 28 }), pic = pam.subarray(pam.indexOf('ENDHDR\n') + 7);
  const joints = Float32Array.from(view(Int16Array, p.joints), (x) => x / 8192), pos = Float32Array.from(view(Int16Array, p.pos), (x) => x / 8192), nor = Float32Array.from(view(Int8Array, p.nor), (x) => x / 127), wear = view(Uint8Array, p.wear), joint = view(Uint8Array, p.joint), weight = view(Uint8Array, p.weight), uv = Float32Array.from(view(Uint16Array, p.uv), (x) => x / 65535);
  // Some of the long hair belongs to the head: pieces that hang together, but not with the face, and that are no eyes.
  const full = view(Uint16Array, p.lods[0]), next = Uint16Array.from({ length: p.count }, (_, i) => i), root_ = (i) => { while (next[i] !== i) i = next[i] = next[next[i]]; return i; }, headed = (i) => ((wear[i] >> 2) & 3) === 1;
  for (let i = 0; i < full.length; i += 3) for (const e of [1, 2]) next[root_(full[i + e])] = root_(full[i]);
  let face = 0, near_ = 9; for (let i = 0; i < p.count; i++) if (headed(i)) { const d = Math.hypot(uv[i * 2] - 0.8327, uv[i * 2 + 1] - 0.151); if (d < near_) { near_ = d; face = root_(i); } }
  const loose = (i) => ((wear[i] >> 2) & 3) === 2 || (headed(i) && root_(i) !== face && (uv[i * 2] > 0.8 || uv[i * 2 + 1] < 0.28));
  // Loose hair is lit like one thing, not like single locks. And trousers stay below the shirt.
  { const c = joints.slice(HEAD * 3, HEAD * 3 + 3), waist = joints[LIMB[0].thigh * 3 + 1] - 0.1; for (let i = 0; i < p.count; i++) { const at = pos.subarray(i * 3, i * 3 + 3), n = nor.subarray(i * 3, i * 3 + 3); if (loose(i)) { const v = [at[0] - c[0], at[1] - c[1] - 0.07, at[2] - c[2]], l = Math.hypot(...v) || 1; n.set(v.map((e) => e / l)); } else if ((wear[i] & 3) === 2 && at[1] > waist) for (let e = 0; e < 3; e += 2) at[e] -= n[e] * 0.015; } }
  const shape = { pos, nor, joint, weight, wear, index: [] }, neck = joints.slice(NECK * 3, NECK * 3 + 3), hatted = has.includes('cap') || has.includes('beanie');
  const at = (u, v) => { const o = (Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W))) * 4; return [linear(pic[o]), linear(pic[o + 1]), linear(pic[o + 2]), pic[o + 3]]; };
  const mean = (u, v, r) => { let s = 0, n = 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { s += lum(...at(clamp(u + x / W, 0, 1), clamp(v + y / H, 0, 1))); n++; } return s / n; }, cheek = mean(0.804, 0.172, 8), locks = Math.max(0.004, mean(0.748, 0.073, 12));
  // Skin of the hands is as light as they are on average.
  let palm = 0, palms = 0; for (let i = 0; i < p.count; i++) if (!(wear[i] & 15) && /Hand|Finger/.test(BONES[joint[i * 4]])) { palm += lum(...at(uv[i * 2], uv[i * 2 + 1])); palms++; } palm = Math.max(palm / palms, 0.01);

  // What is each point made of? Half of what fits into a number is as bright as the garment is on average.
  const made = new Uint8Array(W * (H + MORE) * WEIGHTS), cover = new Uint8Array(W * (H + MORE)), hole = new Uint8Array(W * H), number = new Uint8Array(W * (H + MORE));
  const low_ = []; for (let i = 0; i < p.count; i++) if ((wear[i] & 3) === 1 && !/Arm|Forearm|Hand|Finger/.test(BONES[joint[i * 4]])) low_.push(pos[i * 3 + 1]); /** Where the shirt ends. */ const hem = low_.sort((a, b) => a - b)[Math.floor(low_.length * 0.04)] + 0.03;
  for (let i = 0; i < full.length; i += 3) {
    const v = [full[i], full[i + 1], full[i + 2]], X = v.map((q) => uv[q * 2] * W), Y = v.map((q) => uv[q * 2 + 1] * H), d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(d) < 1e-6 || Math.max(...X) - Math.min(...X) > W * 0.45) continue;
    const part = loose(v[0]) ? 2 : (wear[v[0]] >> 2) & 3, zone = wear[v[0]] >> 4, on = BONES[joint[v[0] * 4]], bare = /Hand|Finger|Arm|Forearm/.test(on), high = Math.min(...v.map((q) => pos[q * 3 + 1]));
    // What the scan does not know is part of what lies around it.
    const cloth = wear[v[0]] & 3 || (part || bare ? 0 : high > hem - 0.03 ? 1 : high > 0.2 ? 2 : 0);
    for (let y = Math.max(0, Math.floor(Math.min(...Y) - 0.5)); y <= Math.min(H - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - 0.5)); x <= Math.min(W - 1, Math.max(...X)); x++) {
      const s = ((x + 0.5 - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y + 0.5 - Y[0])) / d, t = ((X[1] - X[0]) * (y + 0.5 - Y[0]) - (x + 0.5 - X[0]) * (Y[1] - Y[0])) / d; if (s < -0.02 || t < -0.02 || s + t > 1.02) continue;
      const k = y * W + x, o = k * 4, c = [linear(pic[o]), linear(pic[o + 1]), linear(pic[o + 2])], l = lum(...c), q = (e) => pos[v[0] * 3 + e] * (1 - s - t) + pos[v[1] * 3 + e] * s + pos[v[2] * 3 + e] * t, w = [0, 0, 0, 0, 0]; cover[k] = 1;
      // Whoever has a hat on has the colour of the hat instead of one for the hair. So that of the skin, very dark, has to do.
      const hair = (much) => { w[hatted ? SKIN : HAIR] = much * (hatted ? 0.2 : 1); };
      if (part === 2) { if (pic[o + 3] < 90) hole[k] = 1; hair(clamp((l / locks) ** 0.35 * 0.45, 0.34, 0.65)); }
      else if (part === 1) {
        const U = (x + 0.5) / W, V = (y + 0.5) / H, away = Math.hypot((U - 0.8327) / 0.065, (V - 0.151) / 0.112), line = clamp((away - 0.85) / 0.25) * (1 - clamp((V - 0.195) / 0.03)) * (curls ? 1 : 1 - clamp((l / cheek - 0.32) / 0.3));
        // Over the forehead and behind the ears there is hair in any case, also where the scan is thin or shines.
        const behind = Math.max(clamp((away - 1.0) / 0.1) * clamp((0.14 - V) / 0.012), clamp((0.05 - V) / 0.014), clamp((Math.abs(U - 0.8327) - 0.093) / 0.006)) * (1 - clamp((V - 0.2) / 0.02)), dark = Math.max(line, behind);
        hair(dark * (curls ? clamp(0.25 + l / cheek * 0.6, 0, 0.8) : clamp((l / locks) ** 0.3 * 0.42, 0.34, 0.55))); w[SKIN] += clamp((l / cheek) * 0.5, 0.03, 0.8) * (1 - dark);
      } else if (cloth === 1 || (zone === 1 && !bare)) {
        // Tweed and stripes make way for the plain cloth of a shirt; folds stay.
        w[SHIRT] = clamp(0.5 * clamp(l / Math.max(p.light[0], 0.004), 0.3, 1.7) ** 0.55, 0, 0.95);
        const X_ = q(0), Y_ = q(1) - neck[1], front = nor[v[0] * 3 + 2] < 0, size = front ? 0.115 : 0.15, body = !/Arm|Forearm/.test(on), arm = Math.abs(X_);
        if (print && !body && Math.abs(arm - 0.35) < 0.026) { w[TRIM] = Math.min(0.95, w[SHIRT] * 1.1); w[SHIRT] = 0; }
        if (print && body && Math.abs(X_) < size * 1.06 && twelve((front ? -1 : 1) * X_ / size, (-(front ? 0.13 : 0.1) - Y_) / (size * 1.75))) number[k] = 1;
      } else if (cloth === 2) w[LEGS] = clamp(0.5 * clamp(l / Math.max(p.light[1], 0.004), 0.3, 1.8) ** 0.7, 0, 0.95);
      else if (bare) w[SKIN] = clamp((l / palm) * 0.45, 0.1, 0.8); else if (zone === 2) w[LEGS] = 0.42; else w[LEGS] = 0.25;
      for (let e = 0; e < WEIGHTS; e++) made[k * WEIGHTS + e] = Math.round(w[e] * 255);
    }
  }
  // Between the locks nobody looks through to the neck. Only the tips stay: whatever is farther than a finger from hair is a hole.
  { const spread = (from, r) => { for (const step of [1, W]) { const now = from.slice(); for (let k = r * step; k < from.length - r * step; k++) { let v = 0; for (let e = -r; e <= r && !v; e++) v = now[k + e * step]; from[k] = v; } } return from; }, full_ = spread(cover.slice(0, W * H).map((c, k) => (c && !hole[k] ? 1 : 0)), 9), away = spread(full_.map((v, k) => (cover[k] && !v ? 1 : 0)), 9); for (let k = 0; k < W * H; k++) if (hole[k] && away[k]) cover[k] = 3; }
  // Between the pieces the picture goes on, so that nothing dark shows from afar.
  { let edge = []; for (let k = 0; k < W * H; k++) if (cover[k] === 1) edge.push(k);
    const done = Uint8Array.from(cover); for (let ring = 0; ring < 20; ring++) { const next = []; for (const k of edge) { const x = k % W; for (const e of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (e >= 0 && e < W * H && !done[e] && (k % W < 1024) === (e % W < 1024) && !(e % W >= 1024 && e >= W * 512)) { done[e] = 1; made.copyWithin(e * WEIGHTS, k * WEIGHTS, (k + 1) * WEIGHTS); cover[e] = 2; next.push(e); } } edge = next; } }
  for (let y = H; y < H + MORE; y++) for (let x = 0; x < W; x++) { const n = Math.floor(x / PATCH), f = (x % PATCH) / PATCH, k = y * W + x; cover[k] = 1; made[k * WEIGHTS + [HAIR, SHIRT, LEGS, TRIM, f * 9 % 2 < 1 ? TRIM : SHIRT, SKIN][n]] = Math.round((n === 4 ? 0.5 : (0.1 + 0.8 * f) * (n === 2 ? 0.4 : 1) * 0.55) * 255); }

  // Nothing sticks out through a hat, and no trousers through a shirt.
  const { brim } = skullOf(shape, joints), under = (list) => { const out = []; for (let i = 0; i < list.length; i += 3) { const v = [list[i], list[i + 1], list[i + 2]]; if ((wear[v[0]] & 3) === 2 && v.every((q) => pos[q * 3 + 1] > hem)) continue; if (!hatted) { out.push(...v); continue; } const part = (wear[v[0]] >> 2) & 3, low = Math.min(...v.map((q) => pos[q * 3 + 1])); if (part === 2 ? low < brim - 0.01 : !part || low < brim + 0.03) out.push(...v); } return out; };
  /** Takes the things that this one has, as seen from across the street (fine: from close by). */
  const things = (fine) => {
    const e = kit(shape, joints, fine), zones = has.map((h) => KIT.indexOf(h) + 3), index = [], P = [...pos], M = [...nor], J = [...joint], K = [...weight], T = [...uv], map = new Map(); let ring = 0;
    for (let i = 0; i < e.joint.length; i++) if (zones.includes(e.zone[i])) {
      const scarf = KIT[e.zone[i] - 3] === 'scarf', ink = e.ink[i * 2], n = scarf ? 4 : ink === 0 ? 0 : ink === 2 ? 1 : 2, f = scarf ? Math.floor(ring++ / (fine ? 7 : 4)) % 9 / 9 + 0.03 : clamp((e.ink[i * 2 + 1] - 0.1) / 0.9, 0.02, 0.97);
      map.set(i, P.length / 3); P.push(...e.pos.slice(i * 3, i * 3 + 3)); M.push(...e.nor.slice(i * 3, i * 3 + 3)); J.push(e.joint[i], 0, 0, 0); K.push(255, 0, 0, 0); T.push((n * PATCH + 3 + f * (PATCH - 6)) / W, (H + MORE / 2) / H);
    }
    for (let i = 0; i < e.index.length; i += 3) if (map.has(e.index[i])) index.push(map.get(e.index[i]), map.get(e.index[i + 1]), map.get(e.index[i + 2]));
    return { P, M, J, K, T, index };
  };
  const body = new Body(joints), k = joints[LIMB[0].thigh * 3 + 1] / 0.93, move = view(Int16Array, p.move), frames = head.frames;
  const m = { k, ankle: joints[bone('L_Foot') * 3 + 1], foot: [body.at(bone('L_Foot')), body.at(bone('R_Foot'))], walk: (t) => { const f = (t % 1) * frames, i = Math.floor(f); return body.load(move, i, (i + 1) % frames, f - i); }, stand: () => body.load(move, frames) };
  /** All bones in every pose, three rows of four numbers each, and where the right hand is. */
  const bones = POSES.map((pose) => {
    pose.make(body, m); const { q, p: P } = body, r = new Float32Array(N * 12 + 7);
    for (let b = 0; b < N; b++) { const o = b * 4, x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], M = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; for (let i = 0; i < 3; i++) { r.set(M.slice(i * 3, i * 3 + 3), (b * 3 + i) * 4); r[(b * 3 + i) * 4 + 3] = P[b * 3 + i] - M[i * 3] * joints[b * 3] - M[i * 3 + 1] * joints[b * 3 + 1] - M[i * 3 + 2] * joints[b * 3 + 2]; } }
    const { at: a, fingers } = body.hand(1); r.set([...a, ...fingers, pose.cloth ?? -1], N * 12); return r;
  });
  /** Where on the print the corners of a triangle are: across and down in 64ths. 1 if there is none. */
  const printed = (v) => {
    if (!print || v.some((q) => q >= p.count || (wear[q] & 3) !== 1 || /Arm|Forearm|Hand|Finger/.test(BONES[joint[q * 4]]))) return v.map(() => 1);
    const front = v.reduce((a, q) => a + nor[q * 3 + 2], 0) < 0, size = front ? 0.115 : 0.15, at = v.map((q) => [((front ? -1 : 1) * pos[q * 3]) / size / 2.12 + 0.5, (-(front ? 0.13 : 0.1) - pos[q * 3 + 1] + neck[1]) / (size * 1.75)].map((c) => Math.round((c + 1) * 64)));
    return at.some((c) => c.some((e) => e < -40 || e > 330)) ? v.map(() => 1) : at.map(([a, b]) => clamp(a, 1, 255) * 256 + clamp(b, 1, 255));
  };
  return { made, number, cover, things, bones, printed, full: under(full), less: under(view(Uint16Array, p.lods[1])), body: (v) => !((wear[v] >> 2) & 3), hand: (v) => /Hand|Finger/.test(BONES[joint[v * 4]]), count: p.count };
}
const folds = (n) => Array.from({ length: FOLDS - 1 }, (_, f) => { const a = n + f * 2; return [a, a + 2, a + 1, a + 1, a + 2, a + 3]; }).flat();
const foldsAt = Array.from({ length: FOLDS * 2 }, () => [(3 * PATCH + PATCH * 0.95) / W, (H + MORE / 2) / H]).flat();

// ---- The pictures ----------------------------------------------------------------------------------------------------------
/** From where they are taken: around the person from the front to the back over its right hand, how high, and how many points for a metre. */
const VIEWS = [[0, 0, 37], [45, 0, 37], [90, 0, 28], [135, 0, 32], [180, 0, 32], [0, 50, 25], [45, 50, 25], [90, 50, 25], [135, 50, 30], [180, 50, 30]], FINE = 4, RIM = 3;
/** From the front everybody is taken in every pose. From elsewhere a look-alike will do, and a pose that is much the same. */
const FRONT = 2, LIKE = [0, 1, 2, 3, 4, 5, 3, 2, 0, 1, 4, 2], SAME = [0, 0, 2, 0, 4, 4, 6, 8, 8, 10, 10, 10, 12, 13, 14, 10, 16, 17, 18, 10, 13];
/** One picture: what each point is made of, how much of it is covered and which way it faces. Only the part with somebody in it. */
function shoot(s, index, { P, M }, { made, cover, number }, [side, up, dense]) {
  const a = (side * Math.PI) / 180, e = (up * Math.PI) / 180, to = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)], right = [-Math.cos(a), 0, -Math.sin(a)], above = [-Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)], dot = (v, i) => v[0] * P[i * 3] + v[1] * P[i * 3 + 1] + v[2] * P[i * 3 + 2], S = dense * FINE, n = P.length / 3;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n); for (let i = 0; i < n; i++) { X[i] = dot(right, i) * S; Y[i] = -dot(above, i) * S; Z[i] = dot(to, i); }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const i of index) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
  x0 = Math.floor(x0 / FINE) - RIM; y0 = Math.floor(y0 / FINE) - RIM; const w = Math.ceil(x1 / FINE) + RIM - x0, h = Math.ceil(y1 / FINE) + RIM - y0, big = w * FINE, deep = new Float32Array(big * h * FINE).fill(-1e9), sum = new Float32Array(w * h * 8), hit = new Uint8Array(big * h * FINE * WEIGHTS), way = new Float32Array(big * h * FINE * 2);
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [index[i], index[i + 1], index[i + 2]], px = X[p] - x0 * FINE, py = Y[p] - y0 * FINE, qx = X[q] - x0 * FINE, qy = Y[q] - y0 * FINE, rx = X[r] - x0 * FINE, ry = Y[r] - y0 * FINE, d = (qx - px) * (ry - py) - (rx - px) * (qy - py); if (Math.abs(d) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(py, qy, ry))); y <= Math.min(h * FINE - 1, Math.max(py, qy, ry)); y++) for (let x = Math.max(0, Math.floor(Math.min(px, qx, rx))); x <= Math.min(big - 1, Math.max(px, qx, rx)); x++) {
      const u = ((x + 0.5 - px) * (ry - py) - (rx - px) * (y + 0.5 - py)) / d, v = ((qx - px) * (y + 0.5 - py) - (x + 0.5 - px) * (qy - py)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
      const k = y * big + x, z = Z[p] * (1 - u - v) + Z[q] * u + Z[r] * v; if (z <= deep[k]) continue;
      const U = s.T[p * 2] * (1 - u - v) + s.T[q * 2] * u + s.T[r * 2] * v, V = s.T[p * 2 + 1] * (1 - u - v) + s.T[q * 2 + 1] * u + s.T[r * 2 + 1] * v, o = Math.min(H + MORE - 1, Math.floor(V * H)) * W + Math.min(W - 1, Math.floor(U * W)); if (!cover[o] || cover[o] === 3) continue;
      const N3 = [0, 1, 2].map((c) => M[p * 3 + c] * (1 - u - v) + M[q * 3 + c] * u + M[r * 3 + c] * v); let nx = N3[0] * right[0] + N3[2] * right[2], ny = N3[0] * above[0] + N3[1] * above[1] + N3[2] * above[2], nz = N3[0] * to[0] + N3[1] * to[1] + N3[2] * to[2]; const l = Math.hypot(nx, ny, nz) || 1; if (nz < 0) { nx = -nx; ny = -ny; }
      deep[k] = z; for (let c = 0; c < WEIGHTS; c++) hit[k * WEIGHTS + c] = made[o * WEIGHTS + c]; if (number[o]) { hit[k * WEIGHTS + TRIM] = hit[k * WEIGHTS + SHIRT]; hit[k * WEIGHTS + SHIRT] = 0; } way[k * 2] = nx / l; way[k * 2 + 1] = ny / l;
    }
  }
  for (let y = 0; y < h * FINE; y++) for (let x = 0; x < big; x++) { const k = y * big + x; if (deep[k] < -1e8) continue; const o = (Math.floor(y / FINE) * w + Math.floor(x / FINE)) * 8; for (let c = 0; c < WEIGHTS; c++) sum[o + c] += hit[k * WEIGHTS + c] / 255; sum[o + 5] += way[k * 2]; sum[o + 6] += way[k * 2 + 1]; sum[o + 7]++; }
  for (let i = 0; i < sum.length; i++) sum[i] /= FINE * FINE;
  return { w, h, x: x0, y: y0, sum };
}

// ---- All together ----------------------------------------------------------------------------------------------------------
/** The picture that everything goes into. The upper part holds the skins of the shapes, below it stand the people. */
const WIDE = 2048, SKIN_W = 288, SKIN_H = 192, SKIN_MORE = 12, sheetArg = process.argv.indexOf('--sheet');
const people = WHO.map(person), { put, write } = packer(), cells = [], skins = [], lists = [[], []], counts = [];
const rest = { P: [], M: [], J: [], K: [] }; let base = 0;
for (const [i, p] of people.entries()) {
  const near = p.things(true), far = p.things(false), full = [...p.full, ...near.index, ...folds(near.P.length / 3)], all_ = near.P.length / 3 - p.count, s = Object.fromEntries(['P', 'M', 'J', 'K', 'T'].map((k) => [k, [...near[k], ...far[k].slice((far[k].length / (far.P.length / 3)) * p.count)]])), plain = far.index.map((v) => v + all_);
  // Two shapes: for those next to you and for the rows around you. What somebody has on stays whole.
  const n = s.P.length / 3, pos = new Float32Array(s.P), extra = new Float32Array(n * 5); for (let v = 0; v < n; v++) extra.set([s.M[v * 3], s.M[v * 3 + 1], s.M[v * 3 + 2], s.T[v * 2], s.T[v * 2 + 1]], v * 5);
  const less = (list, tris, errs, flags, a = 0.25) => { let l = new Uint32Array(list); for (const err of errs) { if (l.length <= tris * 3) break; l = MeshoptSimplifier.simplifyWithAttributes(l, pos, 3, extra, 5, [a, a, a, a, a], null, tris * 3, err, flags)[0]; if (l.length <= tris * 3.3) break; } return [...l]; };
  // The head and the hands are what one looks at. So they are not thinned out together with the rest.
  const only = (test) => { const out = []; for (let v = 0; v < p.less.length; v += 3) if (test(p.less[v])) out.push(p.less[v], p.less[v + 1], p.less[v + 2]); return out; }, trunk = only((v) => p.body(v) && !p.hand(v)), hands = only((v) => p.body(v) && p.hand(v)), head_ = only((v) => !p.body(v));
  const shapes = [[...less(trunk, 640, [0.01, 0.03], []), ...less(hands, 220, [0.02], []), ...less(head_, 620, [0.006, 0.015, 0.03], []), ...near.index], [...less(trunk, 250, [0.03, 0.06, 0.12], ['Permissive']), ...less(hands, 70, [0.1, 0.2], ['Permissive']), ...less(head_, 200, [0.03, 0.06, 0.12, 0.25], ['Permissive']), ...plain]], used = new Map();
  for (const l of shapes) for (const v of l) if (!used.has(v)) { used.set(v, used.size); rest.P.push(...s.P.slice(v * 3, v * 3 + 3)); rest.M.push(...s.M.slice(v * 3, v * 3 + 3)); rest.J.push(...s.J.slice(v * 4, v * 4 + 4)); rest.K.push(...s.K.slice(v * 4, v * 4 + 4)); }
  const uv = [...used.keys()].flatMap((v) => s.T.slice(v * 2, v * 2 + 2)); uv.push(...foldsAt); near.T.push(...foldsAt); counts.push(used.size);
  shapes.forEach((l, k) => { const print = []; for (let v = 0; v < l.length; v += 3) print.push(...p.printed(l.slice(v, v + 3))); lists[k].push([...l.map((v) => used.get(v)), ...folds(used.size)].flatMap((v, i) => [base + v, Math.round(clamp(uv[v * 2]) * 65535), Math.round((uv[v * 2 + 1] * H) / (H + MORE) * 65535), print[i] ?? 1])); }); base += used.size + FOLDS * 2;
  console.log(WHO[i].id, 'triangles', shapes.map((l) => l.length / 3).join(' / '), 'points', used.size, 'of the scan', [trunk, hands, head_, near.index, plain].map((l) => l.length / 3).join(' '));
  for (const [f, bone] of p.bones.entries()) { const shape = bend(near, bone, N); VIEWS.forEach((v, k) => { if (k < FRONT || (LIKE[i] === i && SAME[f] === f)) cells.push({ person: i, pose: f, view: k, ...shoot(near, full, shape, p, v) }); }); }
  const step = [W / SKIN_W, H / SKIN_H], skin = new Float32Array(SKIN_W * (SKIN_H + SKIN_MORE) * 7);
  // Loose hair ends in tips. Everything else is solid.
  for (let y = 0; y < SKIN_H + SKIN_MORE; y++) for (let x = 0; x < SKIN_W; x++) { const o = (y * SKIN_W + x) * 7; let n = 0, real = 0; for (let v = Math.floor(y * step[1]); v < Math.floor((y + 1) * step[1]); v++) for (let u = Math.floor(x * step[0]); u < Math.floor((x + 1) * step[0]); u++) { const k = v * W + u; if (p.cover[k] === 3) n++; if (!p.cover[k]) continue; for (let c = 0; c < WEIGHTS; c++) skin[o + c] += p.made[k * WEIGHTS + c] / 255; skin[o + 5]++; if (p.cover[k] === 1) real++; } const solid = n ? Math.min(1, (real / (real + n)) * 1.6) : 1; skin[o + 6] = solid; if (skin[o + 5]) for (let c = 0; c < WEIGHTS; c++) skin[o + c] *= solid / skin[o + 5]; }
  skins.push(skin);
}
// Shelves: the tallest first.
const across = Math.floor(WIDE / SKIN_W), top = Math.ceil(people.length / across) * (SKIN_H + SKIN_MORE); let x = 0, y = top, row = 0;
for (const c of [...cells].sort((a, b) => b.h - a.h || b.w - a.w)) { if (x + c.w > WIDE) { x = 0; y += row; row = 0; } c.u = x; c.v = y; x += c.w; row = Math.max(row, c.h); }
const TALL = Math.ceil((y + row) / 4) * 4, one = new Uint8Array(WIDE * TALL * 4), two = new Float32Array(WIDE * TALL * 4), level = (v) => clamp(Math.round(v * 255), 0, 255);
const set = (k, s, o, way, cover) => { one[k * 4] = level(s[o + SHIRT]); one[k * 4 + 1] = level(s[o + SKIN]); one[k * 4 + 2] = level(s[o + HAIR]); one[k * 4 + 3] = level(cover); two[k * 4] = s[o + LEGS]; two[k * 4 + 1] = s[o + TRIM]; two[k * 4 + 2] = 0.5 * cover + 0.5 * way[0]; two[k * 4 + 3] = 0.5 * cover + 0.5 * way[1]; };
for (const c of cells) for (let v = 0; v < c.h; v++) for (let u = 0; u < c.w; u++) { const o = (v * c.w + u) * 8; set((c.v + v) * WIDE + c.u + u, c.sum, o, [c.sum[o + 5], c.sum[o + 6]], c.sum[o + 7]); }
skins.forEach((s, i) => { for (let v = 0; v < SKIN_H + SKIN_MORE; v++) for (let u = 0; u < SKIN_W; u++) set((Math.floor(i / across) * (SKIN_H + SKIN_MORE) + v) * WIDE + (i % across) * SKIN_W + u, s, (v * SKIN_W + u) * 7, [0, 0], s[(v * SKIN_W + u) * 7 + 6]); });
const half = new Uint8Array((WIDE * TALL)); for (let v = 0; v < TALL / 2; v++) for (let u = 0; u < WIDE / 2; u++) for (let c = 0; c < 4; c++) { const k = (v * 2 * WIDE + u * 2) * 4 + c; half[(v * (WIDE / 2) + u) * 4 + c] = level((two[k] + two[k + 4] + two[k + WIDE * 4] + two[k + WIDE * 4 + 4]) / 4); }
mkdirSync(to, { recursive: true });
const save = (data, w, h, name) => { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', `${to}${name}.png`], { input: data, stdio: ['pipe', 'ignore', 'ignore'] }); execFileSync('cwebp', ['-quiet', '-near_lossless', '40', '-exact', '-m', '6', `${to}${name}.png`, '-o', `${to}${name}.webp`]); if (sheetArg < 0) rmSync(`${to}${name}.png`); console.log(name, w, 'x', h, (statSync(`${to}${name}.webp`).size / 1e3).toFixed(0), 'KB'); };
save(one, WIDE, TALL, 'cards'); save(half, WIDE / 2, TALL / 2, 'cards2');

// All shapes get as many corners as the largest: the rest is empty.
const PER = 4, even = (list) => { const n = Math.max(...list.map((l) => l.length)); return { n: n / 4, data: new Uint16Array(list.flatMap((l) => [...l, ...Array(n - l.length).fill(0)])) }; }, corners = lists.map(even), small = (a, by, Kind) => put(new Kind(a.map((v) => Math.round(v * by))));
const box = new Int16Array(people.length * POSES.length * VIEWS.length * 8), where = new Map(cells.map((c) => [`${c.person} ${c.pose} ${c.view}`, c]));
for (let i = 0; i < people.length; i++) for (let f = 0; f < POSES.length; f++) for (let k = 0; k < VIEWS.length; k++) { const c = where.get(k < FRONT ? `${i} ${f} ${k}` : `${LIKE[i]} ${SAME[f]} ${k}`); box.set([c.u, c.v, c.w, c.h, c.x, c.y, VIEWS[k][2], 0], ((i * POSES.length + f) * VIEWS.length + k) * 8); }
write(`${to}crowd.bin`, { people: WHO.map((w, i) => ({ hat: w.has.includes('cap') || w.has.includes('beanie'), count: counts[i] })), poses: POSES.length, views: VIEWS.length, points: base, bones: N, per: PER, size: [WIDE, TALL], skin: [SKIN_W, SKIN_H + SKIN_MORE, across], shapes: corners.map(({ n, data }) => ({ n, at: put(data) })),
  P: small(rest.P, 8192, Int16Array), M: small(rest.M, 127, Int8Array), J: small(rest.J, 1, Uint8Array), K: small(rest.K, 1, Uint8Array), bend: small(people.flatMap((p) => p.bones.flatMap((b) => [...b])), 32767 / PER, Int16Array), box: put(box) });

if (sheetArg > 0) {
  // For looking at: everybody in every pose, in the colours of the home team.
  const file = process.argv[sheetArg + 1], shirts = [[0.004, 0.017, 0.055], [0.14, 0.5, 0.02], [0.75, 0.76, 0.74], [0.35, 0.38, 0.4]], trims = [[0.14, 0.5, 0.02], [0.004, 0.017, 0.055], [0.004, 0.017, 0.055], [0.14, 0.5, 0.02]], skinsOf = [[0.5, 0.3, 0.2], [0.35, 0.19, 0.11], [0.12, 0.06, 0.035]], hairs = [[0.03, 0.02, 0.012], [0.12, 0.06, 0.025], [0.35, 0.22, 0.1]], legs = [0.03, 0.045, 0.09];
  for (const [n, list] of [[0, [0, 1, 2]], [1, [3, 4, 5, 6, 7, 8, 9]]]) {
    const show = cells.filter((c) => (n ? c.person < 6 && c.pose % 4 === 0 : c.view < 2) && list.includes(c.view)), CW = n ? 46 : 60, CH = n ? 66 : 108, cols = n ? 42 : POSES.length * 2, rows = Math.ceil(show.length / cols), img = new Uint8Array(cols * CW * rows * CH * 3).fill(110);
    show.forEach((c, i) => { const X = (i % cols) * CW, Y = Math.floor(i / cols) * CH, a = shirts[c.person % 4], t = trims[c.person % 4], s = skinsOf[c.person % 3], g = hairs[(c.person * 7) % 3]; if (n === 0) { const col = c.pose * 2 + c.view; i = c.person * cols + col; }
      const XX = n ? X : (c.pose * 2 + c.view) * CW, YY = n ? Y : c.person * CH;
      for (let v = 0; v < c.h; v++) for (let u = 0; u < c.w; u++) { const o = (v * c.w + u) * 8, k = c.sum[o + 7], px = XX + (CW >> 1) + c.x + u, py = YY + CH - 6 + c.y + v; if (!k || px < XX || px >= XX + CW || py < YY || py >= YY + CH) continue; const nx = c.sum[o + 5] / k, ny = c.sum[o + 6] / k, l = 0.55 + 0.55 * Math.max(0, 0.4 * nx + 0.6 * ny + 0.68 * Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))); for (let e = 0; e < 3; e++) { const q = 2 * l * (c.sum[o] * a[e] + c.sum[o + 1] * s[e] + c.sum[o + 2] * g[e] + c.sum[o + 3] * legs[e] + c.sum[o + 4] * t[e]), z = (py * cols * CW + px) * 3 + e; img[z] = level((((img[z] / 255) ** 2.2) * (1 - k) + q) ** (1 / 2.2)); } } });
    writeFileSync('/tmp/crowd-sheet.ppm', Buffer.concat([Buffer.from(`P6 ${cols * CW} ${rows * CH} 255\n`), img])); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', '/tmp/crowd-sheet.ppm', file.replace('.png', `-${n}.png`)]); rmSync('/tmp/crowd-sheet.ppm');
  }
}
