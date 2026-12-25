import * as THREE from 'three';
import { sheet, small, unpack, type Piece } from '../../scene/pack';
import { hash } from '../../shared/geo';
import { bend } from './crowd-bend';
import { banners, bodies, BLOCK, cards, type Look, RED } from './crowd-shade';
import { DECKS, red, seats } from './seats';
import { COLOURS, type Make, weak } from './types';

// The people in the stands: about 66,000. Where they sit and who they are is worked out once and then lies on the graphics card.
// In each frame the main thread only says which blocks of seats are in view, who sits near enough to be a shape instead of a
// card, and how the stadium feels: how many stand, how many cheer, and where the wave is.

interface Head { people: { hat: boolean; count: number }[]; poses: number; views: number; points: number; bones: number; per: number; size: [number, number]; skin: [number, number, number]; shapes: { n: number; at: Piece }[]; P: Piece; M: Piece; J: Piece; K: Piece; bend: Piece; box: Piece }
const FILES = import.meta.glob<string>('../../assets/crowd/*.{bin,webp}', { eager: true, query: '?url', import: 'default' }), file = (name: string) => FILES[`../../assets/crowd/${name}`];
const half = weak() ? 1 : 0, sized = (k: number): [number, number] | undefined => (half ? [head.size[0] / k, head.size[1] / k] : undefined);
let head: Head, view: Awaited<ReturnType<typeof unpack>>['view'], CARDS: Awaited<ReturnType<typeof sheet>>, MORE: typeof CARDS;
/** The crowd, once its people are there. index.ts asks when the rider comes near. An await outside of all functions would make the bundler cut the start of the game into twenty files. */
export async function people(): Promise<Make> {
  if (!MORE) { ({ head, view } = await unpack<Head>(file('crowd.bin'))); [CARDS, MORE] = await Promise.all([sheet(file('cards.webp'), sized(2)), sheet(file('cards2.webp'), sized(4))]); }
  return crowd;
}

/** How far each of the two shapes reaches, in metres, and how many of them there can be. Beyond that they are cards. */
const REACH = half ? [3, 7] : [5.5, 14], MOST = half ? [10, 50] : [60, 340];

const { navy, green, grey, white } = COLOURS, wine = COLOURS.away.trim, /** Bright green as cloth. */ lime = 0x58a322;
/** Shirts, how many wear each (in hundredths), and what is printed on it. The last four are those of the visitors. */
const SHIRTS: [colour: number, share: number, trim: number][] = [
  [0x0b1c33, 27, lime], [0x0b1c33, 18, 0x8f979b], [0x0e2440, 20, white], [0x4f8f20, 10, navy], [0x7e868a, 5, navy], [0xc9cbc8, 5, navy], [0x14171c, 7, lime], [0x24384f, 6, 0x0b1c33], [0x4a535b, 3, lime], [0x2f5a1c, 3, white], [0x2f2823, 1, white], [0x4a382c, 1, white],
  [white, 34, wine], [wine, 44, white], [0x4b0d15, 14, white], [0x5a5d60, 8, wine]];
/** Eight colours of hair and then eight of hats, the last of them for the visitors, who also take a few of the others. */
const HAIR = [0x17120e, 0x2a1c12, 0x3a2618, 0x5a3d22, 0x8a6a3f, 0x101012, 0x77706a, 0x4a2a18], HATS = [0x0b1c33, 0x122a48, 0x0b1c33, 0x6d767b, 0x14171c, 0x0e2440, lime, wine], THEIRS = [13, 15, 11, 15];
const SKIN = [0xc0957a, 0xb07d5e, 0xc6a083, 0xa06b4c, 0x7a4c30, 0x5e3824, 0x42261a, 0xb98c6b], LEGS = [0x1f2c44, 0x2b3a55, 0x3c5272, 0x15171b, 0x26282c, 0x574f42, 0x2a3140, 0x1a2334];
const colour = new THREE.Color(), dye = (list: number[]) => ({ value: list.map((h) => { const { r, g, b } = colour.setHex(h); return new THREE.Vector3(r, g, b); }) });

/** Numbers for the card, four at a time. */
const table = (a: Uint16Array | Int16Array | Uint8Array, wide: number, format: 'RGBA16UI' | 'RGBA16I' | 'RGBA8UI') => {
  const tall = Math.ceil(a.length / 4 / wide), all = new (a.constructor as Uint16ArrayConstructor)(wide * tall * 4); all.set(a);
  const t = new THREE.DataTexture(all, wide, tall, THREE.RGBAIntegerFormat, format === 'RGBA16UI' ? THREE.UnsignedShortType : format === 'RGBA16I' ? THREE.ShortType : THREE.UnsignedByteType); t.internalFormat = format; t.needsUpdate = true; return t;
};
/** What is on the flags: the number of those who are the twelfth on the field, and wings. Below that the digits for the shirts, red, with a green rim. */
function cloths() {
  const canvas = document.createElement('canvas'), css = (h: number) => `#${h.toString(16).padStart(6, '0')}`; canvas.width = canvas.height = 512; const g = canvas.getContext('2d')!;
  [[navy, white, green], [white, navy, green], [green, navy, white], [navy, green, grey]].forEach(([ground, ink, trim], i) => {
    g.save(); g.translate((i % 2) * 256, (i >> 1) * 160); g.beginPath(); g.rect(0, 0, 256, 160); g.clip(); g.fillStyle = css(ground); g.fillRect(0, 0, 256, 160); g.fillStyle = css(trim);
    if (i < 3) { g.fillRect(0, 0, 256, 14); g.fillRect(0, 146, 256, 14); g.fillStyle = css(ink); g.font = '900 128px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('12', 128, 86); }
    else for (let k = 0; k < 6; k++) { g.fillStyle = css(k % 2 ? trim : ink); g.beginPath(); g.moveTo(20, 24 + k * 20); g.quadraticCurveTo(130, 6 + k * 24, 240 - k * 26, 20 + k * 22); g.quadraticCurveTo(130, 26 + k * 24, 20, 37 + k * 20); g.fill(); }
    g.restore();
  });
  g.fillStyle = '#000'; g.fillRect(0, 320, 512, 192); g.font = '900 100px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.lineWidth = 11;
  for (let k = 0; k < 10; k++) { g.save(); g.translate((k % 5) * 102.4 + 51.2, 404 + 96 * Math.floor(k / 5)); g.scale(1.45, 1.05); g.strokeStyle = '#0f0'; g.strokeText(String(k), 0, 0); g.fillStyle = '#f00'; g.fillText(String(k), 0, 0); g.restore(); }
  const t = new THREE.CanvasTexture(canvas); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const crowd: Make = function* (site) {
  const { game } = site, s = yield* seats(); yield;
  // Seats that lie together go into one block: four rows deep and about sixteen seats wide.
  const order: number[] = [];
  for (let d = 0; d < s.from.length; d++) {
    const last = s.from[d + 1] ?? s.count, part: [number, number][] = [];
    // On a phone every other seat is free.
    for (let i = s.from[d]; i < last; i++) if (!small() || hash(i, 3) > 0.45) part.push([i, Math.floor(s.row[i] / 4) * 10 + (d < DECKS.length ? Math.atan2(s.at[i * 4 + 2], s.at[i * 4]) : s.at[i * 4] * 0.05)]);
    part.sort((a, b) => a[1] - b[1]); for (const p of part) order.push(p[0]); while (order.length % BLOCK) order.push(-1);
    yield;
  }
  const blocks = order.length / BLOCK, tall = Math.ceil(order.length / 512), at = new Float32Array(512 * tall * 4), who = new Uint8Array(1024 * tall * 4).fill(255), ball = new Float32Array(blocks * 4), flags: number[] = [];
  const shirt = (h: number, away: boolean) => { let i = away ? RED : 0, k = h * 100; while (k > SHIRTS[i][1] && i < (away ? SHIRTS.length : RED) - 1) k -= SHIRTS[i++][1]; return i; };
  for (let b = 0; b < blocks; b++) {
    const last: number[] = [], taken = new Set<number>(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let j = 0; j < BLOCK; j++) {
      const id = b * BLOCK + j, i = order[id]; if (i < 0) continue;
      const h = (k: number) => hash(i, k), [x, y, z, yaw] = s.at.subarray(i * 4, i * 4 + 4), away = red(s.bay[i], s.level[i]) ? h(1) < 0.93 : h(1) > 0.997;
      [x, y, z].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
      // A few seats are free, most of them high up.
      if (h(2) < 0.018 + 0.03 * (s.level[i] === 2 ? s.row[i] / 31 : 0)) continue;
      at.set([x + (h(4) - 0.5) * 0.09, y, z + (h(5) - 0.5) * 0.09, yaw + (h(6) - 0.5) * 0.3], id * 4);
      let p = Math.floor(h(7) * head.people.length); for (let k = 0; k < 8; k++) if (taken.has(p)) p = (p + 5) % head.people.length;
      // Those before in the list sit next to this one or in the rows around. Nobody meets a twin.
      taken.add(p); last.push(p); if (last.length > 7) taken.delete(last.shift()!);
      const hair = !head.people[p].hat ? Math.floor(h(9) * 8) : away ? THEIRS[Math.floor(h(9) * 4)] : 8 + Math.floor(h(9) * 7);
      who.set([p, shirt(h(8), away), hair, Math.floor(h(10) ** 1.35 * 8) + 8 * Math.floor(h(11) * 8), ...[12, 13, 14, 15].map((k) => Math.floor(h(k) * 256))], id * 8);
      if (!away && s.row[i] > 1 && h(16) < (s.level[i] === 3 ? 0.012 : 0.0011)) flags.push(id);
    }
    const [x, y, z] = lo.map((v, k) => (v + hi[k]) / 2); ball.set([x, y + 0.9, z, Math.hypot(hi[0] - lo[0], hi[1] - lo[1] + 2.4, hi[2] - lo[2]) / 2 + 0.4], b * 4);
    if (b % 16 === 15) yield;
  }
  yield;

  // Every point of the shapes in every pose: the place in sixteen bits for each direction, and which way it faces in two bytes.
  const FROM = [-1.4, -0.1, -1.4], SPAN = 2.8, move = new Uint16Array(1024 * Math.ceil((head.poses * head.points) / 1024) * 4), P = Float32Array.from(view(Int16Array, head.P), (v) => v / 8192), M = view(Int8Array, head.M), J = view(Uint8Array, head.J), K = view(Uint8Array, head.K), B = view(Int16Array, head.bend), one = head.bones * 12 + 7, bones = new Float32Array(one);
  yield;
  for (let p = 0, v = 0, first = 0; p < head.people.length; p++) {
    const n = head.people[p].count, rest = { P: P.subarray(v * 3, (v + n) * 3), M: M.subarray(v * 3, (v + n) * 3), J: J.subarray(v * 4, (v + n) * 4), K: K.subarray(v * 4, (v + n) * 4) }; let all = 0;
    for (let f = 0; f < head.poses; f++) {
      const from = (p * head.poses + f) * one; for (let i = 0; i < one; i++) bones[i] = (B[from + i] * head.per) / 32767;
      const now = bend(rest, bones, head.bones); all = now.P.length / 3;
      for (let i = 0, o = (f * head.points + first) * 4; i < all; i++, o += 4) {
        for (let e = 0; e < 3; e++) move[o + e] = ((now.P[i * 3 + e] - FROM[e]) / SPAN) * 65535;
        let a = now.M[i * 3], b = now.M[i * 3 + 1]; const c = now.M[i * 3 + 2], l = Math.abs(a) + Math.abs(b) + Math.abs(c) || 1; a /= l; b /= l;
        if (c < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
        move[o + 3] = Math.round((a * 0.5 + 0.5) * 255) + 256 * Math.round((b * 0.5 + 0.5) * 255);
      }
      yield;
    }
    v += n; first += all;
  }
  const lists = head.shapes.map((l) => view(Uint16Array, l.at)), begins = lists.map((_, i) => lists.slice(0, i).reduce((a, l) => a + l.length / 4, 0)), corners = new Uint16Array(lists.reduce((a, l) => a + l.length, 0)); lists.forEach((l, i) => corners.set(l, begins[i] * 4));
  for (const t of [CARDS, MORE]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 1; t.needsUpdate = true; }
  yield;
  const seat = new THREE.DataTexture(at, 512, tall, THREE.RGBAFormat, THREE.FloatType); seat.needsUpdate = true;
  const own = [seat, table(who, 1024, 'RGBA8UI'), table(move, 1024, 'RGBA16UI'), table(corners, 1024, 'RGBA16UI'), table(view(Int16Array, head.box), 1024, 'RGBA16I'), cloths()];
  const mood = new THREE.Vector4(0.1, 0, 0.1, 0), was = mood.clone(), wave = new THREE.Vector4(), calm = new THREE.Vector4(0.12, 0, 0, 0), clock = new THREE.Vector2(), eye = new THREE.Vector3(), edge = new THREE.Vector2(0, 540), ballAt = new THREE.Vector2(), dark = { value: 0 };
  yield;
  const look: Look = { ...head, half, from: FROM, span: SPAN, uniforms: {
    uSeat: { value: own[0] }, uWho: { value: own[1] }, uMove: { value: own[2] }, uCorner: { value: own[3] }, uBox: { value: own[4] }, uCloths: { value: own[5] }, uCards: { value: CARDS }, uMore: { value: MORE },
    uMood: { value: mood }, uMoodWas: { value: was }, uWave: { value: wave }, uCalm: { value: calm }, uClock: { value: clock }, uBall: { value: ballAt }, uEye: { value: eye }, uEdge: { value: edge }, uNight: dark,
    uShirts: dye(SHIRTS.map((q) => q[0])), uTrims: dye(SHIRTS.map((q) => q[2])), uHairs: dye([...HAIR, ...HATS]), uSkins: dye(SKIN), uLegs: dye(LEGS) } };

  const object = new THREE.Group(); object.name = 'crowd';
  /** Something that is drawn once for each number in a list. */
  const several = (g: THREE.InstancedBufferGeometry, m: THREE.Material, most: number) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(most), 1); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('whom', a); g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 25, 0), 150); g.boundingBox = new THREE.Box3(new THREE.Vector3(-106, 0, -120), new THREE.Vector3(106, 50, 120));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; object.add(mesh);
    return { mesh, ids: a.array as Float32Array, done(n: number) { g.instanceCount = n; mesh.visible = n > 0; if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } } };
  };
  const plain = (points: number[][], index?: number[]) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.flat()), 3)); if (index) g.setIndex(index); return g; };
  const quads = Array.from({ length: BLOCK }, (_, i) => [0, 2, 1, 1, 2, 3].map((k) => i * 4 + k)).flat(), far = several(plain(Array.from({ length: BLOCK * 4 }, () => [0, 0, 0]), quads), cards(look), blocks);
  const skin = bodies(look), near = head.shapes.map(({ n }, i) => several(plain(Array.from({ length: n }, (_, k) => [k, begins[i], n])), skin, MOST[i]));
  // A flag: a cloth of nine by four points, and a pole.
  const cloth = Array.from({ length: 36 }, (_, i) => [(i % 9) / 8, Math.floor(i / 9) / 3, 0]), net = Array.from({ length: 24 }, (_, i) => { const a = i + Math.floor(i / 8); return [a, a + 1, a + 9, a + 9, a + 1, a + 10]; }).flat(), waved = several(plain([...cloth, [-1, 0, 1], [1, 0, 1], [-1, 1, 1], [1, 1, 1]], [...net, 36, 37, 38, 38, 37, 39]), banners(look), flags.length + 1);
  waved.ids.set(flags); waved.done(flags.length);

  // What the camera saw last. It says who is in view. The flags are always drawn, so they can ask.
  const planes = new THREE.Frustum(), m4 = new THREE.Matrix4(), to = new THREE.Vector3(), me = new THREE.Vector4(1e9), size = new THREE.Vector2(), ahead = new THREE.Vector3(), before = new THREE.Vector3(); let stale = true, /** How far the view turned from one picture to the next. */ turn = 0;
  waved.mesh.onBeforeRender = (r, _s, camera) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    planes.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(far.mesh.matrixWorld)); to.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(m4.copy(far.mesh.matrixWorld).invert());
    stale = false; before.copy(ahead); camera.getWorldDirection(ahead); turn = Math.min(1, before.distanceTo(ahead)); edge.y = (r.getRenderTarget()?.height ?? r.getDrawingBufferSize(size).y) / 2;
  };
  /** Lists whom to draw. False if so many sit close by that the shapes have to begin closer. */
  const reach = [...REACH], many = [0, 0]; let seen = 0;
  /** Whether a ball is out of the picture. The camera may have turned a little since, and about as much as the time before. */
  const gone = (x: number, y: number, z: number, r: number) => { for (let k = 0; k < 4; k++) { const { normal: q, constant } = planes.planes[k]; if (q.x * x + q.y * y + q.z * z + constant < -r) return true; } return false; };
  const list = (known: boolean): boolean => {
    // From far away one only sees them from over the roofs, or through the open north end.
    if (Math.hypot(eye.x, eye.z) > 400 && eye.y < 48 && !(eye.z < 0 && Math.abs(eye.x) < -eye.z * 0.6)) { seen = many[0] = many[1] = 0; return true; }
    const r0 = reach[0] ** 2, r1 = reach[1] ** 2; seen = many[0] = many[1] = 0;
    for (let i = 0; i < blocks; i++) {
      const o = i * 4, x = ball[o], y = ball[o + 1], z = ball[o + 2], r = ball[o + 3], d = Math.sqrt((x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2);
      if (known && gone(x, y, z, r + 1 + (0.12 + turn * 1.3) * d)) continue;
      far.ids[seen++] = i; if (d - r > reach[1]) continue;
      for (let j = i * BLOCK; j < (i + 1) * BLOCK; j++) {
        if (who[j * 8] === 255) continue;
        const dx = at[j * 4] - eye.x, dy = at[j * 4 + 1] + 1 - eye.y, dz = at[j * 4 + 2] - eye.z, q = dx * dx + dy * dy + dz * dz, k = q < r0 ? 0 : 1; if (q >= r1) continue;
        // Nobody is where the camera is.
        if (dx * dx + dz * dz < 0.5 && dy < 1.2 && dy > -1.1) continue;
        if (known && gone(at[j * 4], at[j * 4 + 1] + 1, at[j * 4 + 2], 3 + turn * 14)) continue;
        if (many[k] >= MOST[k]) { reach[k] *= 0.88; return false; }
        near[k].ids[many[k]++] = j;
      }
    }
    return true;
  };

  let joy = 0, sorrow = 0, spin = -1, laps = 0;
  const towards = (now: number, goal: number, dt: number, up: number, down: number) => now + (goal - now) * Math.min(1, dt * (goal > now ? up : down));
  const BIG: Partial<Record<string, number>> = { touchdown: 1, steal: 0.95, fieldgoal: 0.7, sack: 0.7, first: 0.34, miss: 0.5, catch: 0.3, drop: 0.12, hit: 0.1, safety: 0.9, final: 1 };
  return { object,
    update(dt, night) {
      // How the stadium feels. Both sides see the same play, but each with its own eyes.
      const { thrill, phase, has, down } = game, plays = phase === 'set' || phase === 'play', loud = has === 'away' && down >= 3 && plays ? 1 : 0, kick = (game.kind === 'kickoff' && plays) || game.raise > 0 ? 0.9 : 0, after = phase === 'party' || phase === 'final';
      for (const e of game.events) { const v = (e.good === 'home' ? 1 : -1) * (BIG[e.what] ?? 0); joy = Math.max(joy, v); sorrow = Math.max(sorrow, -v); }
      joy = Math.max(0, joy - dt * (joy > 0.6 ? 0.07 : 0.16)); sorrow = Math.max(0, sorrow - dt * (sorrow > 0.6 ? 0.07 : 0.16));
      const happy = Math.max(joy, after ? game.mood : 0), sad = Math.max(sorrow, after ? -game.mood : 0), tense = phase === 'play' ? 0.25 + 0.6 * thrill : phase === 'set' ? 0.2 : 0, calls = phase === 'play' ? thrill * 0.5 : 0;
      was.copy(mood); wave.z = wave.x; wave.w = wave.y; clock.y = clock.x;
      const stand = (glad: number, noise: number) => Math.min(1, Math.max(game.quarter === 4 ? 0.17 : 0.09, tense + noise * 0.75, kick, glad * 1.35));
      mood.set(towards(mood.x, stand(happy, loud), dt, 2.2, 0.28), towards(mood.y, Math.min(1, Math.max(happy * 1.05, loud * 0.62, kick * 0.4, calls * (game.mood > -0.2 ? 1 : 0.4))), dt, 4, 0.6), towards(mood.z, stand(sad, 0), dt, 2.2, 0.28), towards(mood.w, Math.min(1, Math.max(sad * 1.05, calls)), dt, 4, 0.6));
      calm.set(towards(calm.x, loud ? 0.4 : happy > 0.6 ? 0.24 : 0.1, dt, 0.6, 0.3), towards(calm.y, sad * 0.5, dt, 1, 0.3), towards(calm.z, happy * 0.7, dt, 1, 0.3), night > 0.4 ? 0.0002 + 0.0018 * Math.max(happy, kick) + 0.0005 * thrill : 0);
      // A wave goes round in a break: 17 seconds for once around, and it ends when they play again.
      if (spin < 0 && phase === 'break' && game.raise < 0 && game.since > 1.5 && happy < 0.8) { spin = hash(Math.floor(game.t), 3); laps = 0; }
      if (spin >= 0) { spin = (spin + dt / 17) % 1; laps += dt / 17; wave.x = spin; wave.y = towards(wave.y, laps < 2 && (phase === 'break' || phase === 'huddle' || laps < 0.6) ? 1 : 0, dt, 1.2, 1.4); if (wave.y < 0.02 && laps > 0.3) { spin = -1; wave.y = 0; } }
      if (wave.y === 0) wave.w = 0;
      game.wave = spin; clock.x = game.t; dark.value = night; ballAt.set(game.ball.x, game.ball.z);

      // After a jump the camera is not where it was in the last picture. Then all blocks are drawn once.
      const { x, y, z, yaw } = site.me; if (Math.hypot(me.x - x, me.y - y, me.z - z) > 15 || Math.cos(me.w - yaw) < 0.9) stale = true; me.set(x, y, z, yaw); if (stale) eye.set(x, y, z); else eye.copy(to);
      for (let k = 0; k < 2; k++) if (many[k] < MOST[k] * 0.8) reach[k] = Math.min(REACH[k], reach[k] * 1.02);
      while (!list(!stale)) reach[1] = Math.max(reach[1], reach[0]);
      edge.x = reach[1]; far.done(seen); near.forEach((m, k) => m.done(many[k]));
    },
    close() { for (const t of own) t.dispose(); CARDS.dispose(); MORE.dispose(); } };
};
