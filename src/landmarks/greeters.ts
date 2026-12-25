import * as THREE from 'three';
import { clamp, smooth } from '../shared/geo';
import { Act, type Crowd, type Dress, material, type Person, shade } from '../scene/people';
import { BONES, CLIPS, column, COLUMNS, ROWS } from '../scene/poses';
import { LIFT, SWING, type Wave, WAVES, wavePoses } from '../scene/waves';
import { turnTo, yawTo } from '../scene/streets';
import { bit, KIT, Sewing } from '../scene/wear';
import type { World } from '../world';

export interface Figure {
  body: 'woman' | 'man'; height: number;
  hair: 'short' | 'chin' | 'long'; hairColour: number;
  jacket: ['down' | 'shell' | 'fleece', number]; trousers: number;
  hat: ['beanie' | 'cap' | 'none', number]; scarf?: number; pack?: boolean; gloves?: number;
  wave: 'arm' | 'hand'; at: [x: number, z: number]; look: number; // degrees from +z towards +x
  scan?: string;
}

// Lowest loose strand relative to the chin. The last three have no separate hair, and m004's strands are omitted.
const HAIR = {
  woman: { short: ['f011'], chin: ['f017', 'f004', 'f007', 'f009', 'f015'], long: ['f018'] },
  man: { short: ['m009', 'm013', 'm004', 'm007', 'm023', 'm015'], chin: ['m006'], long: [] },
};
// Measurements in the unposed scan, in mm. Mouth is the crease on the profile between nose and chin.
// Front cuts off the back of the head. Corner is the distance from the middle of the lips.
const SMILE: Record<string, { mouth: number; corner: number; front: number; lid: number; lift: number }> = {
  f004: { mouth: 1551, corner: 22, front: -26, lid: 1607, lift: 5 },
  f007: { mouth: 1549, corner: 22, front: -24, lid: 1605, lift: 5 },
  f009: { mouth: 1544, corner: 23, front: -26, lid: 1604, lift: 5 },
  f011: { mouth: 1552, corner: 21, front: -20, lid: 1609, lift: 5 },
  f015: { mouth: 1546, corner: 23, front: -28, lid: 1609, lift: 5 },
  f017: { mouth: 1550, corner: 22, front: -26, lid: 1608, lift: 6.4 },
  f018: { mouth: 1548, corner: 22, front: -26, lid: 1606, lift: 5 },
  m004: { mouth: 1613, corner: 25, front: -93, lid: 1676, lift: 5 },
  m006: { mouth: 1616, corner: 25, front: -95, lid: 1676, lift: 5 },
  m007: { mouth: 1618, corner: 24, front: -91, lid: 1680, lift: 5 },
  m009: { mouth: 1617, corner: 25, front: -91, lid: 1674, lift: 5.2 },
  m013: { mouth: 1615, corner: 24, front: -92, lid: 1679, lift: 6.6 },
  m015: { mouth: 1614, corner: 24, front: -90, lid: 1673, lift: 5 },
  m023: { mouth: 1616, corner: 25, front: -95, lid: 1680, lift: 5 },
};

/** The scans have teeth and a mouth behind the lips. So a smile lifts the corners, cheeks and lids, and also parts the lips. */
function smile(p: Person, pos: THREE.BufferAttribute, nor: THREE.BufferAttribute) {
  const { mouth, corner, front, lid, lift } = SMILE[p.id], { g, ends } = p.shapes[0], { position, normal, wear } = g.attributes, index = g.index!;
  // Skin, teeth and tongue are pieces of their own. The skin has the most points.
  const to = Array.from({ length: wear.count }, (_, i) => i), top = (i: number) => { while (to[i] !== i) i = to[i] = to[to[i]]; return i; };
  for (let i = 0; i < ends[0]; i += 3) { const a = top(index.getX(i)); to[top(index.getX(i + 1))] = a; to[top(index.getX(i + 2))] = a; }
  const many = new Map<number, number>();
  for (let i = 0; i < wear.count; i++) if (wear.getX(i) === 4) many.set(top(i), (many.get(top(i)) ?? 0) + 1);
  const [skin] = [...many].reduce((a, b) => (b[1] > a[1] ? b : a));
  const key = (i: number) => `${position.getX(i)}/${position.getY(i)}/${position.getZ(i)}`, seams = new Map<string, number[]>(), rest: number[] = [];
  const delta: number[] = []; pos.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < wear.count; i++) {
    const face = wear.getX(i) === 4;
    if (!face && wear.getX(i) !== 8) continue;
    const x = position.getX(i) * 1000, y = position.getY(i) * 1000, z = position.getZ(i) * 1000;
    if (z >= front || Math.abs(x) > 81 || y < mouth - 45 || y > lid + 15) continue;
    if (face && top(i) !== skin) { rest.push(i); continue; }
    const soft = (u: number, v: number, w: number, h: number) => Math.exp(-(((Math.abs(x) - u) / w) ** 2 + ((y - v) / h) ** 2));
    const lip = soft(corner, mouth, 13, 15), cheek = soft(39, mouth + 29, 19, 20), eye = soft(31, lid, 13, 5);
    // The edges of the closed lips touch. Which way they look tells one from the other.
    const up = Math.abs(y - mouth) < 2.5 ? normal.getY(i) < 0 : y > mouth, open = face ? Math.max(0, 1 - (x / (corner + 1)) ** 2) * (up ? 3.1 * Math.exp(-(((y - mouth) / 8) ** 2)) : -5 * Math.exp(-(((y - mouth) / 16) ** 2))) : 0;
    const near = smooth(front, front - 15, z) * 0.001, k = near * lift;
    // The edge of the upper lip looks straight down. Open, the whole lip would be black.
    if (open > 0 && y < mouth + 8) { const u = normal.getX(i), v = Math.max(-0.3, normal.getY(i)), w = -Math.sqrt(Math.max(0.05, 1 - u * u - v * v)), l = Math.hypot(u, v, w); nor.setXYZ(i, u / l, v / l, w / l); }
    if (k * (lip + cheek + eye) + near * Math.abs(open) < 0.00004) continue;
    const move = [Math.sign(x) * k * (0.6 * lip + 0.14 * cheek), k * (lip + 0.5 * cheek + 0.22 * eye) + near * open, k * (0.34 * lip - 0.4 * cheek)];
    delta.push(i * 3, ...move); if (face) seams.set(key(i), move);
  }
  // The inside of the mouth is sewn to the lips and goes with them. The teeth only follow the curve of the smile, or the gums would show at its ends.
  for (const i of rest) {
    const move = seams.get(key(i)), x = Math.abs(position.getX(i) * 1000), z = position.getZ(i) * 1000;
    if (move) delta.push(i * 3, ...move);
    else if (x < 34 && Math.abs(position.getY(i) * 1000 - mouth) < 20) delta.push(i * 3, 0, smooth(front, front - 15, z) * 0.001 * (0.8 + lift * Math.exp(-(((x - corner) / 13) ** 2))), 0);
  }
  // All distances share the same points. Only upload the face while the expression changes.
  let last = 0, first = Infinity, last3 = 0;
  for (let j = 0; j < delta.length; j += 4) { first = Math.min(first, delta[j]); last3 = Math.max(last3, delta[j] + 3); }
  return (amount: number) => {
    if (last === amount) return;
    last = amount;
    for (let j = 0; j < delta.length; j += 4) for (let k = 0; k < 3; k++) {
      const i = delta[j] + k; pos.array[i] = position.array[i] + amount * delta[j + k + 1];
    }
    pos.clearUpdateRanges(); pos.addUpdateRange(first, last3 - first); pos.needsUpdate = true;
  };
}

// Lashes share the hair sheet. Keep their UV rectangles (in the full 512 square) out of the dye.
const LASHES: Record<string, number[][]> = {
  f004: [[124, 448, 261, 512]], f007: [[388, 346, 512, 411]], f009: [[416, 308, 512, 492]],
  f011: [[205, 298, 302, 479]], f015: [[434, 148, 465, 272], [242, 480, 366, 511]],
  f017: [[38, 376, 130, 511]], f018: [[473, 61, 512, 321]],
};
// tools/people.mjs packs the head in the top right square and the strands in the one below. Only pass these two through canvas:
// the rest includes colours under zero alpha (the dye mask), which a canvas would erase. All scans have their heads laid out alike.
function hair(look: THREE.MeshStandardMaterial, id: string, colour: number) {
  const map = look.map!, image = map.image as ImageBitmap, n = image.height / 2, x = image.width - n;
  const draw = (from: CanvasImageSource, left: number, w: number, to: number) => {
    const canvas = document.createElement('canvas'); canvas.width = to; canvas.height = 2 * to;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high'; g.drawImage(from, left, 0, w, 2 * w, 0, 0, to, 2 * to);
    return { canvas, data: () => g.getImageData(0, 0, to, 2 * to).data };
  };
  const sharp = draw(image, x, n, n), data = sharp.data(), blur = draw(draw(sharp.canvas, 0, n, n / 8).canvas, 0, n / 8, n).data();
  const rgb = [colour >> 16, (colour >> 8) & 255, colour & 255], dye = data.slice(), much = new Float32Array(2 * n * n);
  const light = (i: number) => 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2], head = [0, 0], strands = [0, 0];
  for (let k = 0; k < much.length; k++) {
    // Hair painted on the skin is dark and lies around the face. The strands hang over it and must match.
    const X = ((k % n) * 512) / n, Y = (Math.floor(k / n) * 512) / n, low = Y >= 512;
    much[k] = low ? data[k * 4 + 3] / 255 : Y > 245 || ((X - 255) / 95) ** 2 + ((Y - 165) / 110) ** 2 < 1 ? 0 : smooth(150, 105, blur[k * 4]) * smooth(245, 225, Y);
    if (low || light(k * 4) > 8) { const sum = low ? strands : head; sum[0] += light(k * 4) * much[k]; sum[1] += much[k]; }
  }
  if (!strands[1]) return;
  const mean = [head, strands].map(([sum, weight]) => Math.max(8, sum / Math.max(1, weight)));
  for (let k = 0; k < much.length; k++) {
    const i = k * 4, l = 1 + 0.8 * (light(i) / mean[k < n * n ? 0 : 1] - 1);
    for (let j = 0; j < 3; j++) dye[i + j] = data[i + j] + much[k] * (Math.min(255, l * rgb[j]) - data[i + j]);
  }
  // The teeth are painted dark, as behind closed lips. In a smile they catch the light. The gums stay red.
  for (let y = Math.round(0.72 * n); y < 0.9 * n; y++) for (let k = 0; k < 0.145 * n; k++) {
    const i = (y * n + k) * 4, tooth = smooth(48, 24, data[i] - data[i + 1]) * smooth(60, 105, data[i + 1]);
    for (let j = 0; j < 3; j++) dye[i + j] += tooth * 0.75 * ([232, 227, 214][j] * (0.72 + 0.28 * Math.min(1, light(i) / 210)) - dye[i + j]);
  }
  for (const box of LASHES[id] ?? []) {
    const [l, top, r, bottom] = box.map(v => Math.round(v * n / 512));
    for (let y = n + top; y < n + bottom; y++) {
      const at = (y * n + l) * 4;
      dye.set(data.subarray(at, (y * n + r) * 4), at);
    }
  }
  const patch = new THREE.DataTexture(new Uint8Array(dye.buffer), n, 2 * n);
  look.onBeforeRender = (renderer) => {
    renderer.copyTextureToTexture(patch, map, null, new THREE.Vector2(x, 0));
    look.onBeforeRender = THREE.Material.prototype.onBeforeRender;
  };
}

// Copy just the standing clips, after the new columns. The original pose sheets stay untouched.
const COUNT = LIFT + SWING + 1, START = column('standL', 0) - 0.5, OFFSET = START - COUNT;
const WIDTH = column('talk', 0) + CLIPS.talk.n + 0.5 - OFFSET;
function moves(p: Person, what: Wave) {
  const old: Uint16Array = p.uniforms.uMove.value.image.data, data = new Uint16Array(ROWS * WIDTH * 4);
  for (let i = 0; i < ROWS; i++) {
    const start = (i * COLUMNS + START) * 4;
    data.set(old.subarray(start, start + (WIDTH - COUNT) * 4), (i * WIDTH + COUNT) * 4);
  }
  wavePoses(p.joints, p.walk.subarray(p.frames * BONES.length * 7), what, WIDTH, (i, v) => { data[i] = THREE.DataUtils.toHalfFloat(v); });
  const bones = new THREE.DataTexture(data, WIDTH, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
  bones.magFilter = bones.minFilter = THREE.LinearFilter; bones.needsUpdate = true;
  return bones;
}

// What only these figures wear takes the place of the apron, the last of the things: its number in the zones of a body, and its bit.
const OWN = (KIT.length + 2) * 16, LAST = KIT.length - 1, DARK = 3 / 16;
/** Gloves, and for a down jacket a collar that stands up and a hem. Returns the triangles that come on top. */
function tailor(g: THREE.BufferGeometry, p: Person, f: Figure): number[] {
  const { position: P, normal: N, uv, joint, weight, wear } = g.attributes, n = wear.count, down = f.jacket[0] === 'down' && f.scarf === undefined;
  const move = (i: number, by: number) => P.setXYZ(i, P.getX(i) + N.getX(i) * by, P.getY(i) + N.getY(i) * by, P.getZ(i) + N.getZ(i) * by);
  // Gloves take the colour that the hat or the scarf leaves free.
  const ink = f.hat[0] === 'none' ? 0 : f.scarf === undefined && !f.pack ? 1 / 16 : DARK, hand = BONES.map((b) => /Hand|Finger/.test(b));
  const hem: number[] = []; let plain = -1, low = Infinity;
  for (let i = 0; i < n; i++) {
    const cloth = wear.getX(i), bone = joint.getX(i);
    if (!cloth && hand[bone] && f.gloves !== undefined) { move(i, 0.006); wear.setX(i, OWN); uv.setXY(i, ink, 0.5); }
    else if (cloth === 1 && down) {
      if (BONES[bone] === 'Spine2' && (plain < 0 || P.getZ(i) > P.getZ(plain))) plain = i;
      if (/Pelvis|Spine$|Thigh/.test(BONES[bone])) { hem.push(P.getX(i), P.getY(i), P.getZ(i)); low = Math.min(low, P.getY(i)); }
    }
  }
  if (!down) return [];
  // The scan shows a thin jacket with lapels. Thick cloth hides them: it takes its shade from one place on the back.
  const [u, v] = [uv.getX(plain), uv.getY(plain)];
  for (let i = 0; i < n; i++) if (wear.getX(i) === 1) { move(i, 0.008); uv.setXY(i, u, v); }
  const w = new Sewing(), at = BONES.indexOf('Neck') * 3, [x, y, z] = [p.joints[at], p.joints[at + 1], p.joints[at + 2] - 0.014]; w.zone = OWN / 16;
  w.joint = BONES.indexOf('Spine2');
  const round = (a: number, r: number, h: number): [number, number, number] => [x + Math.sin(a) * r, y + h - 0.02 * Math.cos(a), z - Math.cos(a) * r];
  for (const [h, r] of [[-0.012, 0.096], [0.026, 0.089], [0.062, 0.088]]) w.tube(Array.from({ length: 17 }, (_, i) => round(0.09 + (i / 16) * (Math.PI * 2 - 0.18), r, h)), 0.016, 2, 7, 1.45);
  w.tube([-0.05, -0.012, 0.03, 0.075].map((h) => round(0, 0.103 - 0.1 * Math.max(0, h), h)), 0.009, 3, 6);
  // The hem goes round the lowest edge, as wide as the jacket is there.
  w.joint = BONES.indexOf('Pelvis');
  const A = 24, reach = new Array<number>(A).fill(0), band = hem.filter((_, i) => hem[i - (i % 3) + 1] < low + 0.07), mid = [Math.min(...band.filter((_, i) => i % 3 === 2)), Math.max(...band.filter((_, i) => i % 3 === 2))].reduce((a, b) => a + b / 2, 0);
  for (let i = 0; i < band.length; i += 3) { const k = Math.round((Math.atan2(band[i], mid - band[i + 2]) / (Math.PI * 2) + 1) * A), d = Math.hypot(band[i], band[i + 2] - mid); for (const j of [k - 1, k, k + 1]) reach[j % A] = Math.max(reach[j % A], d); }
  const ring = (h: number, off: number) => reach.map((r, k): [number, number, number] => { const a = (k / A) * Math.PI * 2, d = (reach[(k + A - 1) % A] + 2 * r + reach[(k + 1) % A]) / 4 + off; return [Math.sin(a) * d, low + h, mid - Math.cos(a) * d]; });
  w.net([ring(-0.004, 0), ring(-0.01, 0.024), ring(0.008, 0.036), ring(0.034, 0.036), ring(0.05, 0.026), ring(0.054, 0.01)], 2, 0.8, true, true);
  const e = w.out, m = e.zone.length, grow = (a: THREE.BufferAttribute, size: number, put: (list: { [i: number]: number }) => void) => { const list = new (a.array.constructor as Float32ArrayConstructor)((n + m) * size); list.set(a.array as Float32Array); put(list); return new THREE.BufferAttribute(list, size, a.normalized); };
  const all: Record<string, THREE.BufferAttribute> = {
    position: grow(P as THREE.BufferAttribute, 3, (l) => e.pos.forEach((q, i) => (l[n * 3 + i] = q))), normal: grow(N as THREE.BufferAttribute, 3, (l) => e.nor.forEach((q, i) => (l[n * 3 + i] = q))),
    uv: grow(uv as THREE.BufferAttribute, 2, (l) => e.ink.forEach((q, i) => (l[n * 2 + i] = (i % 2 ? q / 2 : q / 16) * 65535))), joint: grow(joint as THREE.BufferAttribute, 4, (l) => e.joint.forEach((q, i) => (l[(n + i) * 4] = q))),
    weight: grow(weight as THREE.BufferAttribute, 4, (l) => e.joint.forEach((_, i) => (l[(n + i) * 4] = 255))), wear: grow(wear as THREE.BufferAttribute, 1, (l) => e.zone.forEach((q, i) => (l[n + i] = q * 16))),
  };
  for (const k in all) g.setAttribute(k, all[k]);
  return e.index.map((i) => i + n);
}

function figure(crowd: Crowd, f: Figure, what: Wave) {
  const list = HAIR[f.body], id = f.scan ?? list[f.hair][0] ?? list.chin[0], p = crowd.cast.find(q => q.id === id)!;
  const g = p.shapes[0].g.clone(), { position, uv, wear } = g.attributes;
  let height = 0, bare = true;
  for (let i = 0; i < wear.count; i++) if (wear.getX(i) === 2 && position.getY(i) < 0.4) bare = false;
  for (let i = 0; i < wear.count; i++) {
    // Who was scanned in shorts gets long trousers over the socks as well, down to the shoes.
    if (bare && !wear.getX(i) && position.getY(i) > 0.068 && position.getY(i) < 0.2) wear.setX(i, 32);
    if (wear.getX(i) < 48) height = Math.max(height, position.getY(i));
    // Scarves normally use the hat colour. Give this one the second dye slot.
    else if (f.scarf !== undefined && KIT[(wear.getX(i) >> 4) - 3] === 'scarf') uv.setX(i, 1 / 16);
  }
  const more = tailor(g, p, f);
  const shapes = p.shapes.map(({ g: old, ends }, i) => {
    const lod = i ? new THREE.BufferGeometry() : g, start = ends[LAST];
    if (i) lod.attributes = g.attributes;
    const index = new Uint16Array(start + more.length); index.set((old.index!.array as Uint16Array).subarray(0, start)); index.set(more, start);
    lod.setIndex(new THREE.BufferAttribute(index, 1));
    return { g: lod, ends: [...ends.slice(0, LAST + 1), index.length] };
  });
  const bones = moves(p, what), uniforms = { ...p.uniforms, uMove: { value: bones }, uSize: { value: new THREE.Vector2(WIDTH, ROWS) }, uFolk: { value: null } };
  const original = (p.look as THREE.MeshStandardMaterial).map!, map = new THREE.Texture(original.image);
  map.flipY = false; map.colorSpace = original.colorSpace; map.anisotropy = original.anisotropy; map.needsUpdate = true;
  const look = material(map, uniforms), shadow = shade(uniforms);
  hair(look, id, f.hairColour);
  const ink = new Float32Array(10), [hat, colour] = f.hat;
  new THREE.Color(f.jacket[1]).toArray(ink); ink[3] = 2 * ({ down: 1, shell: 2, fleece: 3 }[f.jacket[0]]) + 1;
  new THREE.Color(f.trousers).toArray(ink, 4); ink[7] = 3; ink[8] = hat === 'none' ? f.gloves ?? colour : colour; ink[9] = f.scarf ?? f.gloves ?? 0x302a26;
  // A scarf or a collar that stands up leaves no room for a hood on the back.
  const kit = bit('apron') | (hat === 'none' ? 0 : bit(hat)) | (f.pack ? bit('pack') : 0) | (f.scarf !== undefined ? bit('scarf') : more.length ? 0 : bit('collar'));
  const dress: Dress = { who: -1, kit, ink, size: f.height / height };
  const remove = join(crowd, { ...p, shapes, look, shade: shadow, uniforms }, dress);
  return { dress, smile: smile(p, g.attributes.position as THREE.BufferAttribute, g.attributes.normal as THREE.BufferAttribute),
    close() { remove(); map.dispose(); bones.dispose(); look.dispose(); shadow.dispose(); } };
}

/** Adds a figure without changing the pool that walkers pick from. Gives back what takes it away. */
function join(crowd: Crowd, p: Person, extra: Dress) {
  const { sets } = crowd, set = { p, extra, lods: p.shapes.map(s => crowd.batch(p, s, 1, false)), dark: p.shapes.slice(2).map(s => crowd.batch(p, s, 1, true)) };
  extra.who = sets.push(set) - 1;
  return () => {
    const i = extra.who; if (sets[i] !== set) return;
    const last = sets.pop()!;
    if (last !== set) { sets[i] = last; last.extra!.who = i; }
    for (const { mesh } of [...set.lods, ...set.dark]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
  };
}

const RAD = Math.PI / 180, NOTICE = 0.4, RAISE = 0.48, LOWER = 0.56;
// A look comes first. While the head turns there is time to finish a gesture or take a hand out of a pocket.
export class Greeter extends Act {
  phase: 'chat' | 'notice' | 'wave' = 'chat';
  turn = 0; look = 0; smile = 0;
  private start = -Infinity; private end = -Infinity; private near = 0; private left = true; private pose = -1;
  constructor(readonly what: Wave, private index: number) {
    super(); this.doing = 'standR';
  }
  update(dt: number, time: number, front: boolean, rider: number, mate: number, speaking: boolean) {
    const { hz, rounds } = WAVES[this.what], delay = this.index ? 0.7 : 0.2;
    if (!front) { this.near = 0; this.left = true; }
    else if ((this.near += dt) >= delay && time >= this.end + (this.left ? 8 : 12)) {
      this.left = false; this.start = time; this.end = time + NOTICE + RAISE + rounds / hz + LOWER;
    }
    const elapsed = time - this.start, remaining = this.end - time, lifting = elapsed - NOTICE;
    this.phase = remaining <= 0 ? 'chat' : lifting < 0 ? 'notice' : 'wave';
    const idle = this.phase === 'chat', rhythm = time + this.index * 2.7;
    if (idle) {
      const rest = Math.floor(rhythm / 7) % 3;
      this.to(speaking ? 'talk' : rest === 0 ? 'pockets' : rest === 1 ? 'standL' : 'standR', (rhythm / 5) % 1);
    } else this.to('standR', 0);
    this.step(dt, 0); if (!idle) this.t = 0;
    if (this.phase !== 'wave') this.pose = -1;
    else if (lifting < RAISE) this.pose = LIFT * smooth(0, RAISE, lifting);
    else if (remaining < LOWER) this.pose = LIFT * smooth(0, LOWER, remaining);
    else {
      // Ease into the first swing and out of the last. The middle ones come a little faster.
      const t = (lifting - RAISE) * hz / rounds, beat = t - 0.16 * Math.sin(t * Math.PI * 2) / (Math.PI * 2);
      this.pose = LIFT + SWING * ((rounds * beat) % 1);
    }

    const glance = idle && front && !this.left && time - this.end > 2 && rhythm % 5.7 < 1.15;
    const attend = idle ? glance : front || Math.abs(rider) < 1.8;
    const aim = attend ? rider : mate * (rhythm % 8.4 < 1.3 ? 0.32 : 1) + 0.07 * Math.sin(rhythm * 1.7);
    this.turn += (clamp(aim * (idle ? 0.09 : 0.72), -0.55, 0.55) - this.turn) * Math.min(1, dt * 4);
    const head = clamp(aim - this.turn, -70 * RAD, 70 * RAD);
    this.look += clamp((head - this.look) * 8, -3.5, 3.5) * Math.min(dt, 0.1);
    this.smile += clamp((attend ? 1 : 0) - this.smile, -dt * 1.6, dt * 2.6);
  }
  set(a: Float32Array, at: number) {
    if (this.pose < 0) { super.set(a, at); a[at] -= OFFSET; a[at + 1] = a[at + 2] ? a[at + 1] - OFFSET : a[at]; }
    else { a[at] = a[at + 1] = 0.5 + this.pose; a[at + 2] = 0; }
  }
}

export type Place = Pick<World, 'bystanders' | 'version'>;
export function greeters(list: Figure[], o: THREE.Object3D, world: Place, ground: (x: number, z: number) => number) {
  if (!list.length) return;
  const parent = o.parent!, a = -o.rotation.y, c = Math.cos(a), s = Math.sin(a);
  const all = list.map((f, i) => {
    const [u, v] = f.at, x = o.position.x + c * u - s * v, z = o.position.z + s * u + c * v;
    const yaw = a + Math.PI - f.look * RAD, [mx, mz] = list[(i + 1) % list.length].at;
    const mate = list.length > 1 ? turnTo(yawTo(mx - u, mz - v) + a, yaw) : 0;
    const act = new Greeter(f.wave === 'arm' ? 'hail' : 'greet', i);
    return { f, act, x, z, u, v, yaw, mate, y: 0, dx: 0, dz: 0, slope: [0, 0] as [number, number] };
  });
  const made: ReturnType<typeof figure>[] = [];
  let time = 0, version = -1, pending = false, closed = false;
  // Prepare one scan at a time between frames, once the regular cast has arrived.
  function prepare(crowd: Crowd) {
    if (closed) return;
    const { f, act } = all[made.length];
    made.push(figure(crowd, f, act.what)); pending = false;
    if (made.length === all.length) for (const g of all) group.bodies.push(g.x, g.z, 0.28);
  }
  const group: Place['bystanders'][number] = { x: all[0].x, z: all[0].z, bodies: [],
    show(dt, { crowd }, me) {
      if (made.length < all.length) {
        if (pending || !crowd.cast.length) return;
        pending = true;
        if (typeof requestIdleCallback === 'function') requestIdleCallback(() => prepare(crowd), { timeout: 250 });
        else setTimeout(() => prepare(crowd), 0);
        return;
      }
      time += dt;
      const speaker = Math.floor(time / 4.6) % all.length;
      for (let i = 0; i < all.length; i++) {
        const g = all[i], { x, z, yaw, act, u, v } = g, { dress, smile } = made[i];
        const dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz);
        act.update(dt, time, d <= 25 && dz * c > dx * s, turnTo(yawTo(dx, dz), yaw), g.mate, speaker === i);
        if (version !== world.version) {
          g.y = ground(u, v); g.dx = (ground(u + 0.3, v) - g.y) / 0.3; g.dz = (ground(u, v + 0.3) - g.y) / 0.3;
        }
        if (d > 90) continue;
        const face = yaw - act.turn, h = Math.sin(face - a), k = Math.cos(face - a);
        g.slope[0] = h * g.dx - k * g.dz; g.slope[1] = k * g.dx + h * g.dz;
        smile(act.smile);
        crowd.put(dress, act, x, o.position.y + g.y, z, face, d, act.look, 0, 0, 0, g.slope);
      }
      version = world.version;
    } };
  world.bystanders.push(group);
  const close = () => {
    closed = true;
    parent.removeEventListener('removed', close); o.removeEventListener('removed', close);
    const i = world.bystanders.indexOf(group); if (i >= 0) world.bystanders.splice(i, 1);
    for (const f of made) f.close();
  };
  parent.addEventListener('removed', close); o.addEventListener('removed', close);
}
