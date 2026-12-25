// Turns people from the Microsoft Rocketbox library into what the game loads: src/assets/folk/people.bin and one picture for each person.
// Get the files listed in WHO (model, body, head and opacity colours) and the two walks from https://github.com/microsoft/Microsoft-Rocketbox
// into one folder, then: node tools/people.mjs <folder>. Needs ffmpeg and cwebp.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dyed, garments, hidden } from './garments.mjs';
import { covered, packer, picture, save, spread } from './pack.mjs';
const el = () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {}, style: {} });
globalThis.document ??= { createElementNS: el, createElement: el }; globalThis.window ??= globalThis;
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), { MeshoptSimplifier } = await import('three/examples/jsm/libs/meshopt_simplifier.module.js');
await MeshoptSimplifier.ready;

const WHO = ['Female_Adult_04', 'Female_Adult_07', 'Female_Adult_09', 'Female_Adult_11', 'Female_Adult_14', 'Female_Adult_15', 'Business_Female_02', 'Male_Adult_03', 'Male_Adult_04', 'Male_Adult_05', 'Male_Adult_07', 'Male_Adult_12', 'Male_Adult_18', 'Business_Male_04'];
const from = process.argv[2], to = 'src/assets/folk', FRAMES = 24, W = 1536, H = 1024;
/** Where the three pictures of a person go in the one: left, top, size. */
const AT = { body: [0, 0, 1024], head: [1024, 0, 512], opacity: [1024, 512, 512] };
mkdirSync(to, { recursive: true });
const read = (f) => { const b = readFileSync(`${from}/${f}`); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const plain = (n) => n.replace(/^.*?Bip01/, 'Bip01');
const walks = { f: read('f_walk_neutral.max.fbx'), m: read('m_walk_neutral.max.fbx') };
const { put, write } = packer();
const people = [];
/** All people have the same bones, in this order. src/scene/poses.ts knows it too. */
const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', ...[0, 1, 2, 3, 4].flatMap((f) => [`Finger${f}`, `Finger${f}1`, `Finger${f}2`]), 'Thigh', 'Calf', 'Foot', 'Toe0'].map((b) => `${s}_${b}`))];

for (const name of WHO) {
  const o = read(`${name}.fbx`), sex = name.includes('Female') ? 'f' : 'm';
  let mesh; o.traverse((m) => { if (m.isSkinnedMesh) mesh = m; });
  o.updateMatrixWorld(true);
  const g = mesh.geometry, mats = [mesh.material].flat().map((m) => m.name), id = mats[0].split('_')[0], bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses, n = g.attributes.position.count;
  const isFace = (b) => { for (let p = b.parent; p; p = p.parent) if (/Head$/.test(p.name)) return true; return false; }, head = bones.findIndex((b) => /Head$/.test(b.name));

  // Metres, looking to -z.
  const foot = bones.find((b) => /L_Foot$/.test(b.name)).getWorldPosition(new THREE.Vector3()), toe = bones.find((b) => /L_Toe0$/.test(b.name)).getWorldPosition(new THREE.Vector3());
  const turn = new THREE.Matrix4().makeRotationY(toe.z > foot.z ? Math.PI : 0).multiply(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01));

  // How the bones stand: at rest, then through the walk.
  const poses = [], rest = bones.map((b) => b.quaternion.clone()), stay = bones.map((b) => b.position.clone());
  const walk = walks[sex], clip = walk.animations[0], tracks = new Map(clip.tracks.map((t) => [plain(t.name), t]));
  walk.updateMatrixWorld(true);
  const pelvis = (r) => { let y = 0; r.traverse((b) => { if (b.isBone && /L_Thigh$/.test(b.name)) y = b.getWorldPosition(new THREE.Vector3()).y; }); return y; };
  const tall = pelvis(o) / pelvis(walk), rootTrack = tracks.get('Bip01.position'), rootFirst = new THREE.Vector3().fromArray(rootTrack.values), drift = new THREE.Vector3().fromArray(rootTrack.values, rootTrack.values.length - 3).sub(rootFirst), interp = new Map();
  const value = (k, t, size) => { const tr = tracks.get(k); if (!tr) return null; if (!interp.has(k)) interp.set(k, tr.createInterpolant()); return interp.get(k).evaluate(t).slice(0, size); };
  const matrices = () => { o.updateMatrixWorld(true); return bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(turn, b.matrixWorld).multiply(inv[i]).multiply(turn.clone().invert())); };
  const bindOf = matrices();
  const mean = bones.map(() => new THREE.Vector4());
  for (let f = 0; f < FRAMES; f++) {
    const t = (f / FRAMES) * clip.duration;
    bones.forEach((b, i) => {
      const q = value(`${plain(b.name)}.quaternion`, t, 4); if (q) { b.quaternion.fromArray(q); const s = mean[i].dot(new THREE.Vector4(...q)) < 0 ? -1 : 1; mean[i].addScaledVector(new THREE.Vector4(...q), s); }
      if (plain(b.name) === 'Bip01') { const p = value('Bip01.position', t, 3); if (p) b.position.fromArray(p).addScaledVector(drift, -t / clip.duration).multiplyScalar(tall); } // on the spot: the game moves people along
    });
    poses.push(matrices());
  }
  // Standing: straight legs as at rest, the rest of the body as it is on average while walking.
  bones.forEach((b, i) => { if (/Thigh|Calf|Foot|Toe/.test(b.name) || mean[i].length() < 1) b.quaternion.copy(rest[i]); else b.quaternion.fromArray(mean[i].normalize().toArray()); b.position.copy(stay[i]); });
  poses.push(matrices());

  // Points: once each, with the bones of the face made one with the head.
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), bindN = new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().multiplyMatrices(turn, mesh.bindMatrix)), toBind = new THREE.Matrix4().multiplyMatrices(turn, mesh.bindMatrix);
  const keep = BONES.map((k) => bones.findIndex((b) => plain(b.name) === `Bip01_${k}`)), slot = (b) => { if (isFace(bones[b])) b = head; for (let o = bones[b]; o; o = o.parent) { const i = keep.indexOf(bones.indexOf(o)); if (i >= 0) return i; } return 0; };
  if (keep.includes(-1)) throw new Error(`${name} has no ${BONES[keep.indexOf(-1)]}`);
  const mat = new Uint8Array(n); for (const q of g.groups) for (let i = q.start; i < q.start + q.count; i++) mat[i] = q.materialIndex;
  const seen = new Map(), P = [], N = [], T = [], J = [], K = [], M = [], index = [];
  let out = 0;
  for (let i = 0; i < n; i++) {
    const part = mats[mat[i]].endsWith('head') ? 'head' : mats[mat[i]].endsWith('opacity') ? 'opacity' : 'body', [ax, ay, as] = AT[part];
    let u = g.attributes.uv.getX(i), w = 1 - g.attributes.uv.getY(i);
    if (u < -0.001 || u > 1.001 || w < -0.001 || w > 1.001) out++;
    u = u - Math.floor(u - 1e-6 * Math.sign(u - 0.5)); w = w - Math.floor(w - 1e-6 * Math.sign(w - 0.5));
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(toBind); nn.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(bindN).normalize();
    const by = new Map(); for (let k = 0; k < 4; k++) { const x = g.attributes.skinWeight.getComponent(i, k); if (x > 0) { const s = slot(g.attributes.skinIndex.getComponent(i, k)); by.set(s, (by.get(s) ?? 0) + x); } }
    const l = [...by].sort((a, b) => b[1] - a[1]), sum = l.reduce((a, x) => a + x[1], 0) || 1, j = [0, 0, 0, 0], k = [0, 0, 0, 0];
    l.forEach(([s, x], q) => { j[q] = s; k[q] = Math.round((x / sum) * 255); }); k[0] += 255 - k[0] - k[1] - k[2] - k[3];
    const tu = (ax + u * as) / W, tv = (ay + w * as) / H, key = [v.x, v.y, v.z].map((a) => Math.round(a * 5000)).join() + '|' + [nn.x, nn.y, nn.z].map((a) => Math.round(a * 24)).join() + '|' + Math.round(tu * 6000) + ',' + Math.round(tv * 6000);
    let at = seen.get(key);
    if (at === undefined) { at = P.length / 3; seen.set(key, at); P.push(v.x, v.y, v.z); N.push(nn.x, nn.y, nn.z); T.push(tu, tv); J.push(...j); K.push(...k); M.push(part === 'body' ? 0 : part === 'head' ? 1 : 2); }
    index.push(at);
  }
  const names = BONES, wear = garments(index, P, J.filter((_, i) => i % 4 === 0).map((j) => names[j]), M.map((m) => !m));
  // Bare skin that a jacket (1) or trousers (2) would cover: in autumn they do.
  const bare = M.map((m, i) => (m || wear[i] ? 0 : /Hand|Finger|Foot|Toe|Head/.test(names[J[i * 4]]) ? 0 : /Thigh|Calf|Pelvis/.test(names[J[i * 4]]) ? 2 : 1));

  // Fewer triangles for those who are farther off.
  const pos = new Float32Array(P), extra = new Float32Array(M.length * 5); for (let i = 0; i < M.length; i++) extra.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], T[i * 2], T[i * 2 + 1]], i * 5);
  const full = new Uint32Array(index), lods = [full];
  for (const [tris, err] of [[2600, 0.02], [700, 0.08]]) lods.push(MeshoptSimplifier.simplifyWithAttributes(full, pos, 3, extra, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, tris * 3, err, ['Permissive'].filter(() => false))[0]);
  // Trousers under a jacket.
  const deep = hidden(full, pos, N, wear, bare); lods.forEach((l, k) => { lods[k] = l.filter((_, i) => { const t = i - (i % 3); return !(deep[l[t]] && deep[l[t + 1]] && deep[l[t + 2]]); }); });
  // From far away only the outline counts.
  lods.push(MeshoptSimplifier.simplifySloppy(full, pos, 3, null, 260 * 3, 0.2)[0]);

  // The picture: three in one. Whatever lies between the pieces takes on the colour next to it, so that no dark seams show from afar.
  const all = new Uint8Array(W * H * 4), cover = new Uint8Array(W * H), garment = new Uint8Array(W * H);
  for (const [part, [ax, ay, as]] of Object.entries(AT)) {
    const f = `${from}/${id}_${part}_color.tga`; if (!existsSync(f)) continue;
    const p = picture(f, as); for (let y = 0; y < as; y++) all.set(p.subarray(y * as * 4, (y + 1) * as * 4), ((ay + y) * W + ax) * 4);
  }
  covered(index, T, W, H, (k, i) => { cover[k] = 1; if (wear[index[i]]) garment[k] = wear[index[i]]; });
  const dye = dyed(all, garment, W, H, 1024);
  for (let y = 0; y < 512; y++) for (let x = 1024; x < W; x++) all[(y * W + x) * 4 + 3] = 255;
  spread(all, cover, W, H, 24, (k, e) => (k % W < 1024) === (e % W < 1024), (e) => e % W < 1024);
  save(all, W, H, `${to}/${id}`);

  const stride = drift.length() * tall * 0.01;

  // Every bone in every pose: how it turns (4) and where it goes (3).
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), move = new Int16Array(poses.length * keep.length * 7);
  let worst = 0;
  poses.forEach((pose, f) => keep.forEach((b, i) => { pose[b].decompose(p, q, s); worst = Math.max(worst, Math.abs(s.x - 1), Math.abs(s.y - 1)); move.set([q.x, q.y, q.z, q.w].map((x) => Math.round(x * 32767)).concat([p.x, p.y, p.z].map((x) => Math.round(x * 8192))), (f * keep.length + i) * 7); }));
  const count = M.length;
  people.push({
    id, sex, count, bones: keep.length, stride: +stride.toFixed(3), light: dye.light, dye: dye.dye,
    pos: put(new Int16Array(P.map((x) => Math.round(x * 8192)))), nor: put(new Int8Array(N.map((x) => Math.round(x * 127)))), uv: put(new Uint16Array(T.map((x) => Math.round(x * 65535)))), joint: put(new Uint8Array(J)), weight: put(new Uint8Array(K)), wear: put(new Uint8Array(wear.map((w, i) => w + M[i] * 4 + bare[i] * 16))),
    lods: lods.map((l) => put(new Uint16Array(l))), move: put(move),
    joints: put(new Int16Array(keep.flatMap((b) => { const e = new THREE.Matrix4().multiplyMatrices(turn, inv[b].clone().invert()).elements; return [e[12], e[13], e[14]].map((x) => Math.round(x * 8192)); }))),
  });
  console.log(name, id, 'points', count, 'triangles', lods.map((l) => l.length / 3).join('/'), 'bones', keep.length, 'stride', stride.toFixed(2), 'bind error', Math.max(...bindOf.map((m) => Math.max(...m.elements.map((x, i) => Math.abs(x - (i % 5 ? 0 : 1)))))).toFixed(4), 'scale error', worst.toFixed(4), 'uv out', out, 'dye', people.at(-1).dye.join('/'), 'share', dye.share.join('/'));
}
write(`${to}/people.bin`, { frames: FRAMES, people });
