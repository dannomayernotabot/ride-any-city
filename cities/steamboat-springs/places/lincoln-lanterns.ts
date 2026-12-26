import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import type { World } from '../../../src/world';
import { bar, dye, group, join, type P2, type P3, type Parts } from '../../../src/landmarks/kit';
import { LANTERN } from '../lincoln';

// The street lanterns of Lincoln Avenue: black fluted posts with a pale acorn, and at the corners taller ones whose lantern hangs from a short arm over the road.
// After free pictures of the street (Jeffrey Beall: Lyon Drug, the bank at Eighth, First National Bank, Wikimedia Commons). Sizes are estimates from doors and people in them.
// The worker that lays the street decides where they stand, throws their light on the ground and keeps cyclists out of them. Here they are only drawn.

const IRON = 0x17191b, SNOW = 0xf2f6fb, { low, tall, arm } = LANTERN, HANG = tall - 0.35;
/** Closer than this (metres) one sees the grooves and rings. */
const CLOSE = 45, MOST = 200;

/** At a pointed end one of each pair of triangles has two corners on the axis. */
function lathe(line: P2[], colour: number, n: number) {
  const g = new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const strip = (line.length - 1) * 6, start = line[0][0] ? 0 : 3, end = line.at(-1)![0] ? strip : strip - 3;
  if (start || end < strip) {
    const faces = g.index!.array.filter((_, i) => i % strip >= start && i % strip < end);
    g.setIndex(new THREE.BufferAttribute(faces, 1));
  }
  return dye(g, colour);
}

/** A post with its foot, radius by height. */
function post(high: number, foot: P2[], r0: number, r1: number): Parts {
  const from = foot[foot.length - 1][1], shaft = new THREE.CylinderGeometry(r1, r0, high - from, 24, 1, true);
  // Twelve grooves.
  const p = shaft.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * 12) % 2 ? 0.84 : 1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  shaft.translate(0, (high + from) / 2, 0); shaft.computeVertexNormals();
  return [lathe(foot, IRON, 16), dye(shaft, IRON)];
}
/** From the widest part of the glass up to the tip, and what holds it below. y: where the glass begins. */
const HAT: P2[] = [[0.205, 0.44], [0.2, 0.475], [0.15, 0.53], [0.075, 0.6], [0.035, 0.63], [0.045, 0.665], [0.02, 0.7], [0, 0.76]], CUP: P2[] = [[0.07, -0.2], [0.095, -0.16], [0.07, -0.12], [0.075, -0.06], [0.135, -0.02], [0.14, 0.02], [0.12, 0.03]];
const GLASS: P2[] = [[0.11, 0], [0.165, 0.1], [0.195, 0.22], [0.2, 0.34], [0.2, 0.45]];
const up = (line: P2[], y: number): P2[] => line.map(([r, h]) => [r, y + h]);
/** From far away a post is one line around five sides. */
const plain = (high: number, wide: number): P2[] => [[wide, 0], [wide * 0.8, 0.14], [wide * 0.62, 0.5], [0.07, 0.56], [0.055, high]];

/** A thin bar with three sides and no ends. */
function stick(a: P3, b: P3, r: number) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p);
  return new THREE.CylinderGeometry(r, r, d.length(), 3, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2);
}
function lowIron(fine: boolean) {
  const y = low - 0.76;
  if (!fine) return join([lathe([...plain(y - 0.15, 0.2), [0.135, y]], IRON, 5), lathe(up([[0.205, 0.44], [0.15, 0.53], [0.035, 0.63], [0, 0.76]], y), IRON, 5)]);
  const foot: P2[] = [[0.2, 0], [0.2, 0.1], [0.16, 0.14], [0.155, 0.4], [0.125, 0.47], [0.13, 0.52], [0.09, 0.56]];
  return join([...post(y - 0.18, foot, 0.066, 0.05), lathe(up(CUP, y), IRON, 16), lathe(up(HAT, y), IRON, 16)]);
}
/** The arm reaches to -z, over the road. */
function tallIron(fine: boolean) {
  const foot: P2[] = [[0.25, 0], [0.25, 0.09], [0.2, 0.14], [0.17, 0.36], [0.12, 0.62], [0.13, 0.68], [0.09, 0.74]], n = fine ? 16 : 5, parts = fine ? post(tall, foot, 0.085, 0.055) : [lathe(plain(tall, 0.25), IRON, 5)];
  const steps = fine ? 6 : 2, bend = Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * Math.PI; return [0, tall - 0.12 + Math.sin(a) * 0.34, -0.02 - (1 - Math.cos(a)) * 0.5 * (arm - 0.02)] as P3; });
  for (let i = 1; i < bend.length; i++) parts.push(dye(fine ? bar(bend[i - 1], bend[i], 0.028, 0.028, 7) : stick(bend[i - 1], bend[i], 0.03), IRON));
  parts.push(dye(stick([0, tall - 0.62, 0], [0, tall + 0.12, -arm * 0.42], 0.02), IRON)); if (fine) parts.push(lathe([[0.06, tall - 0.02], [0.075, tall + 0.03], [0.03, tall + 0.09], [0.04, tall + 0.13], [0, tall + 0.2]], IRON, n));
  // What holds the snowflake.
  for (const d of [-1.55, -2.25]) parts.push(dye(stick([0, tall + d, -0.04], [0, tall + d, -0.44], 0.012), IRON));
  // The hat of the hanging lantern.
  parts.push(lathe(fine ? [[0.21, HANG - 0.02], [0.2, HANG + 0.03], [0.14, HANG + 0.08], [0.07, HANG + 0.13], [0.055, HANG + 0.24], [0, HANG + 0.26]] : [[0.21, HANG - 0.02], [0.07, HANG + 0.13], [0, HANG + 0.26]], IRON, n).translate(0, 0, -arm));
  return join(parts);
}
const glass = (fine: boolean) => join([lathe(up(fine ? GLASS : [[0.11, 0], [0.195, 0.22], [0.2, 0.45]], low - 0.76), 0xffffff, fine ? 14 : 5)]);
/** A drop. */
const drop = (fine: boolean) => join([lathe(fine ? [[0, HANG - 0.42], [0.05, HANG - 0.41], [0.12, HANG - 0.33], [0.18, HANG - 0.2], [0.2, HANG - 0.08], [0.195, HANG - 0.01]] : [[0, HANG - 0.42], [0.18, HANG - 0.2], [0.195, HANG - 0.01]], 0xffffff, fine ? 14 : 5).translate(0, 0, -arm)]);
/** What lies on the hats after a night of snow. */
const lowSnow = () => join([lathe(up([[0.222, 0.455], [0.215, 0.52], [0.12, 0.62], [0.05, 0.655]], low - 0.76), SNOW, 10), lathe([[0.056, low - 0.085], [0, low - 0.01]], SNOW, 5)]);
const tallSnow = () => join([lathe([[0.226, HANG], [0.218, HANG + 0.07], [0.08, HANG + 0.175]], SNOW, 10).translate(0, 0, -arm), lathe([[0.088, tall + 0.04], [0.06, tall + 0.12], [0, tall + 0.215]], SNOW, 6)]);
/** The flake of white bulbs that the town hangs on the tall posts for the winter, on the side to the road. */
function flake() {
  const parts: Parts = [], R = 0.5, T = 0.02, y = tall - 1.9, z = -0.72;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, at = (r: number, b = 0): P3 => [0, y + Math.cos(a + b) * r * 1.1, z + Math.sin(a + b) * r];
    parts.push(stick(at(0.06), at(R), T));
    for (const [r, long] of [[0.24, 0.15], [0.36, 0.13]]) for (const s of [-1, 1]) { const p = at(r), q = a + s * 0.95; parts.push(stick(p, [0, p[1] + Math.cos(q) * long * 1.1, p[2] + Math.sin(q) * long], T * 0.8)); }
  }
  return join(parts.map((p) => dye(p, 0xffffff)));
}
interface Lamp { x: number; z: number; y: number; turn: number; tall: boolean }
interface Row { all: Lamp[]; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; snow: THREE.InstancedMesh[]; glow: THREE.MeshStandardMaterial; bulbs: THREE.MeshStandardMaterial; seen: number; world: World | null; at: [number, number] }

function row(): THREE.Object3D {
  const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, envMapIntensity: 0.7 }), white = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.35, emissive: 0xffc988, emissiveIntensity: 0, side: THREE.DoubleSide }), bulbs = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.5, emissive: 0xe6f0ff, emissiveIntensity: 0 });
  // The snow on them is modelled. The coat that everything else gets would cover the hats twice.
  iron.userData.frosted = white.userData.frosted = true;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => {
    const o = new THREE.InstancedMesh(g, m, MOST); o.count = 0; o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; return o;
  };
  // Low ones, then tall ones.
  const near = [mesh(lowIron(true), iron), mesh(glass(true), glow, false), mesh(tallIron(true), iron), mesh(drop(true), glow, false)], far = [mesh(lowIron(false), iron), mesh(glass(false), glow, false), mesh(tallIron(false), iron), mesh(drop(false), glow, false)];
  const snow = [mesh(lowSnow(), white, false), mesh(tallSnow(), white, false), mesh(flake(), bulbs, false)], o = group(...near, ...far, ...snow);
  o.userData.row = { all: [], near, far, snow, glow, bulbs, seen: -1, world: null, at: [1e9, 1e9] } satisfies Row;
  return o;
}

/** Looks through the posts of the street. */
function find(o: THREE.Object3D, s: Row, world: World) {
  s.all = [];
  for (const { data: { posts } } of world.tiles.values()) for (let i = 0; i < posts.length; i += 4) {
    const high = posts[i + 3]; if (high !== low && high !== tall) continue;
    const x = posts[i] - o.position.x, z = posts[i + 1] - o.position.z, side = Math.sign(0.788 * z - 0.616 * x);
    // Two squares can know the same one.
    if (s.all.some((l) => Math.hypot(l.x - x, l.z - z) < 1)) continue;
    s.all.push({ x, z, y: world.bed(posts[i], posts[i + 1]) + world.rise(posts[i], posts[i + 1]) - o.position.y - 0.02, turn: Math.atan2(-0.616 * side, 0.788 * side), tall: high === tall });
  }
}
const M = new THREE.Matrix4();
/** Those close to the rider in full, the others plain. */
function deal(s: Row, x: number, z: number) {
  const put = (o: THREE.InstancedMesh, l: Lamp) => { if (o.count < MOST) o.setMatrixAt(o.count++, M.makeRotationY(l.turn).setPosition(l.x, l.y, l.z)); }, all = [...s.near, ...s.far, ...s.snow];
  for (const o of all) o.count = 0;
  const winter = !!s.world?.region.snow;
  for (const l of s.all) {
    const list = Math.hypot(l.x - x, l.z - z) < CLOSE ? s.near : s.far, k = l.tall ? 2 : 0;
    put(list[k], l); put(list[k + 1], l);
    if (winter) { put(s.snow[l.tall ? 1 : 0], l); if (l.tall) put(s.snow[2], l); }
  }
  for (const o of all) o.instanceMatrix.needsUpdate = true;
  s.at = [x, z];
}

export default [
  {
    name: 'Lincoln Avenue lanterns', lat: 40.486779, lon: -106.835722, look: 0, build: row,
    visit(o, _time, _night, x, z, world) {
      const s = o.userData.row as Row, fresh = s.seen !== world.version || s.world !== world;
      if (fresh) { s.seen = world.version; s.world = world; find(o, s, world); }
      if (fresh || Math.hypot(x - s.at[0], z - s.at[1]) > 6) deal(s, x, z);
      return false;
    },
    move(o, _time, night) {
      const s = o.userData.row as Row;
      s.glow.emissiveIntensity = night * 3.2; s.bulbs.emissiveIntensity = 0.05 + night * 2.4;
    },
  },
] satisfies Landmark[];
