import * as THREE from 'three';
import { patch } from '../scene/materials';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, lights, made, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const pi = Math.PI, dark = 0x292e32, silver = 0xbfc5c4, cream = 0xd6cbb8, bronze = 0xa07f50;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const shape = (p: P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => n === 1 ? 0 : (i / (n - 1) - 0.5) * w);
const nightLights: Landmark['move'] = (o, _, n) => { shine(o, n, 2); flood(o, n, 0xffe4bc, 0.24, 15); };

function lettering(word: string, w: number, h: number, x: number, y: number, z: number, ink = '#fff1cd', vertical = false, serif = false) {
  const paper = document.createElement('canvas'), pen = paper.getContext('2d')!;
  paper.width = vertical ? 128 : 1024; paper.height = vertical ? 1152 : 128;
  pen.fillStyle = ink; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  pen.font = serif ? '102px Georgia' : 'bold 112px Arial';
  if (vertical) [...word].forEach((l, i) => pen.fillText(l, 64, 68 + i * 128));
  else { pen.scale(990 / pen.measureText(word).width, 1); pen.fillText(word, 512 * pen.measureText(word).width / 990, 67); }
  const map = new THREE.CanvasTexture(paper);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  m.addEventListener('dispose', () => map.dispose());
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(pi).translate(x, y, z), m);
}

// Keep the glass behind the transom, kick plates and pairs of pull handles.
function doors(p: Parts, g: Parts, x: number, z: number, pairs: number, c = silver, y = 0) {
  const w = 2.4 * pairs;
  g.push(block(w, 5.45, 0.28, x, y + 0.72, z, 0x3f565b));
  for (let i = -pairs; i <= pairs; i++) {
    const u = x + i * 1.2;
    p.push(block(0.094, 5.54, 0.18, u, y + 0.75, z - 0.16, c));
    if ((i + pairs) % 2) for (const s of [-1, 1]) {
      const a = u + s * 0.14;
      p.push(block(0.04, 1, 0.05, a, y + 1.23, z - 0.39, c));
      for (const v of [0.82, 1.63]) p.push(block(0.04, 0.05, 0.26, a, y + v, z - 0.27, c));
    }
  }
  for (const v of [0.14, 2.52, 3.42]) p.push(block(w + 0.15, v < 1 ? 0.28 : 0.14, 0.22, x, y + v, z - 0.17, c));
}

function canopy(p: Parts, lamps: Parts, x: number, z: number, w: number, d: number, y: number, c: number) {
  p.push(block(w, 0.38, d, x, y, z - d / 2, c), block(w + 0.1, 0.09, d + 0.11, x, y + 0.18, z - d / 2, silver));
  for (const u of row(Math.ceil(w / 2), w - 1)) {
    p.push(block(0.09, 0.14, d, x + u, y - 0.22, z - d / 2, dark));
    lamps.push(block(0.4, 0.04, 0.24, x + u + 0.34, y - 0.2, z - d * 0.73, 0xffebcc));
  }
  for (const u of row(Math.ceil(w / 5) + 1, w - 1)) p.push(dye(bar([x + u, y, z - d + 0.28], [x + u, y + 2.3, z + 0.2], 0.047, 0.047, 5), silver));
}

// Slats stand proud of the dark recess of a roof vent.
function vent(p: Parts, x: number, y: number, z: number, w: number, d: number) {
  p.push(block(w, 1.77, d, x, y + 0.83, z, 0x464b4e), block(w + 0.23, 0.18, d + 0.23, x, y + 1.75, z, 0x989c96));
  for (const v of row(6, 1.26)) p.push(block(w + 0.14, 0.09, d + 0.13, x, y + 0.89 + v, z, 0x848882));
}

// Follow each side, even the oblique shopfronts and the curved bays.
function edges(p: P2[], visit: (length: number, put: (g: THREE.BufferGeometry) => THREE.BufferGeometry, i: number) => void) {
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length], a = Math.atan2(z - v, u - x);
    visit(Math.hypot(u - x, v - z), g => g.rotateY(a).translate((x + u) / 2, 0, (z + v) / 2), i);
  });
}

// Outlines from the map are measured from the downhill side. Present the uphill entrance first.
const uphill = (p: P2[]): P2[] => p.map(([x, z]) => [-x, -z]);
function reverseFront(o: THREE.Group) { return group(o.rotateY(pi)); }

function lobby(walls: Facade, stone: Parts, p: P2[], h: number, c: number, pitch = 6, width = 0.85) {
  walls.ring(p, -3, h - 0.38, { style: 'glass', colour: 0x455964, floor: (h + 2.62) / 3, bay: pitch / 3, above: true });
  stone.push(prism(p, -8.5, -3, 0x605e59), prism(p, h - 0.38, h + 0.08, c));
  edges(p, (l, put) => {
    const n = Math.max(1, Math.round(l / pitch));
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * l;
      stone.push(put(block(width, h + 3, 0.68, x, (h - 3) / 2, 0, c)), put(block(width + 0.18, 8.7, 0.91, x, -3.55, 0, 0x716f69)));
    }
    stone.push(put(block(l + 0.1, 0.26, 0.95, 0, h - 0.44, 0, c)),
      put(block(l + 0.05, 0.19, 0.45, 0, 0.13, 0, 0x797770)));
  });
}

// Each glass hall is a single luminous space at night. Foliage breaks up the
// light of the conservatory, while the library has distinct bands of book stacks.
function atrium(p: Parts, garden = false) {
  const o = made(p, 'glass'), loc = 'varying vec3 vHall;';
  const m = o.material as THREE.MeshStandardMaterial;
  patch(m, 'seattleHall', [loc, 'vHall = position;'], [loc + ' uniform float uGarden;', `
    float sRough = .23, sMetal = 0.;
    vec3 v = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz);
    vec3 n = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz);
    float edge = pow(1. - abs(dot(n, v)), 4.);
    vec3 reflection = mirrored(reflect(-v, n), 3., 1.);
    vec2 at = vec2(vHall.x + .67 * vHall.z, vHall.y);
    float shadow = fbm(at * .19 + 2.);
    float deck = smoothstep(.0, .13, fract((vHall.y - 4.) / 4.35));
    vec3 books = mix(vec3(.12,.095,.05), vec3(.92,.70,.43), .25 + .75 * deck);
    vec3 plants = mix(vec3(.015,.065,.027), vec3(.65,.79,.44), smoothstep(.32,.75,shadow));
    vec3 sGlow = reflection * (.35 + edge) * (vColor.rgb * 1.3 + .41);
    sGlow += mix(books, plants, uGarden) * uNight * (.37 + .45 * shadow) * (1. - edge);
    diffuseColor.rgb = vColor.rgb * (.09 + .16 * shadow);
  `, ''], undefined, { uGarden: { value: garden ? 1 : 0 } });
  return o;
}

// Many narrow strips share one buffer. Their width is measured on the glass.
function surface(points: number[], c: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
  return dye(g, c);
}
type V = THREE.Vector3;
function quad(out: number[], a: V, b: V, c: V, d: V) {
  for (const v of [a, b, c, a, c, d]) out.push(v.x, v.y, v.z);
}
function strip(out: number[], a: V, b: V, n: V, width: number) {
  const v = b.clone().sub(a).cross(n).setLength(width / 2);
  quad(out, a.clone().sub(v), b.clone().sub(v), b.clone().add(v), a.clone().add(v));
}

const foot = rect(53, 56, 0, 8.5);
function library() {
  const steel: Parts = [], glass: Parts = [], lamps: Parts = [], net: number[] = [], ribs: number[] = [];
  // The reading room, meeting rooms and Books Spiral slide in different directions.
  const levels = [[4, -26.5, 26.5, -19.5, 36.5], [17, -36, 20, -33.6, 36.5], [21, -36, 20, -33.6, 36.5],
    [29, -26.5, 36, -37, 22], [42, -26.5, 36, -37, 22], [54, -19, 36, -17, 22], [59, -19, 36, -17, 22]];
  glass.push(prism(foot, -5, 4, 0x476466));
  for (let i = 1; i < levels.length; i++) {
    const [y, l, r, f, b] = levels[i], [lo, a, u, v, t] = levels[i - 1];
    const start: P2[] = [[a, v], [u, v], [u, t], [a, t]], end: P2[] = [[l, f], [r, f], [r, b], [l, b]];
    glass.push(prism(start, lo, y, [0, 0x759c9c, 0x385a61, 0xa1babb, 0x467081, 0x9fbfc0, 0x416571][i], end));
    // Cut two families of parallel steel strips against each trapezoid.
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4, point = ([x, z]: P2, h: number) => new THREE.Vector3(x, h, z);
      const A = point(start[j], lo), B = point(start[k], lo), C = point(end[k], y), D = point(end[j], y);
      const X = B.clone().sub(A).normalize(), N = D.clone().sub(A).cross(X).normalize(), Y = X.clone().cross(N);
      const corners = [A, B, C, D];
      for (const sign of [-1, 1]) {
        const uv = corners.map(p => p.dot(X) + sign * p.dot(Y) * 0.86);
        for (let m = Math.ceil(Math.min(...uv) / 1.64) * 1.64; m < Math.max(...uv); m += 1.64) {
          const hits: V[] = [];
          uv.forEach((p, h) => {
            const next = (h + 1) % 4, q = uv[next];
            if ((p < m) !== (q < m)) hits.push(corners[h].clone().lerp(corners[next], (m - p) / (q - p)).addScaledVector(N, 0.065));
          });
          if (hits.length === 2) {
            const [a, b] = hits;
            strip(ribs, a, b, N, 0.17);
            strip(net, a.addScaledVector(N, 0.03), b.addScaledVector(N, 0.03), N, 0.092);
          }
        }
      }
      steel.push(dye(bar(A.toArray(), D.toArray(), 0.21, 0.21, 5), silver), dye(bar(C.toArray(), D.toArray(), 0.18, 0.18, 5), silver));
    }
  }
  steel.push(surface(net, 0xd7dede), surface(ribs, 0x303b42), prism(rect(55.2, 39.2, 8.5, 2.5), 58.9, 59.3, 0x858d8b));
  for (const x of [18, 26]) vent(steel, x, 59.29, 12, 6.4, 7);
  for (const x of row(17, 52)) for (const z of [-19.5, 36.5]) steel.push(block(0.16, 8, 0.29, x, 0, z, silver));
  for (const z of row(17, 55)) for (const x of [-26.5, 26.5]) steel.push(block(0.23, 8, 0.12, x, 0, z + 8.5, silver));
  for (const y of [0.28, 3.47]) for (const z of [-19.5, 36.5]) steel.push(block(53.25, 0.22, 0.34, 0, y, z, 0x677375));
  for (const s of [-1, 1]) for (const x of [-17, 15]) steel.push(dye(bar([x, -3, -23], [Math.min(19, x + 7 * s), 16.9, -33.1], 0.39, 0.39, 8), 0x828c8b));
  for (const x of row(8, 12)) steel.push(block(0.18, 7.5, 0.29, x, 0.25, -19.91, dark));
  steel.push(block(15.4, 0.64, 0.42, 0, 3.72, -23.25, dark));
  for (const x of [-11.6, 11.6]) {
    steel.push(block(1.52, 5, 0.49, x, -1.22, -19.85, 0x343b40));
    for (let i = 0; i < 7; i++) steel.push(block(1.23, 0.09, 0.19, x, -0.45 + i * 0.17, -20.14, silver));
    lamps.push(block(1.18, 0.22, 0.06, x, 1, -20.13, 0xffe7ba));
  }
  doors(steel, glass, 0, -19.98, 5, silver, -3.24); const back: Parts = [], panes: Parts = [];
  doors(back, panes, 0, -36.8, 4, silver, 3.8);
  steel.push(...back.map(g => g.rotateY(pi))); glass.push(...panes.map(g => g.rotateY(pi)));
  canopy(steel, lamps, 0, -19.6, 15, 3.7, 3.68, dark);
  return group(atrium(glass), made(steel, 'paint'), lights(lamps, 0xffedca), lettering('THE SEATTLE PUBLIC LIBRARY', 10, 0.44, 0, 3.72, -23.49));
}

const sphereBase: P2[] = [[-38.4, -5], [-37.1, -12], [-32, -17.8], [-24, -20.3], [-17, -19], [-14, -16.6],
  [-7, -19.8], [-2.5, -20.3], [2, -19.9], [8, -17], [13.2, -19.5], [20, -19], [25.5, -14.6], [28.4, -8],
  [27, -1], [21.3, 4.3], [16, 5.7], [13, 12], [6, 17.4], [-2, 19.4], [-10.8, 17.4], [-16, 14], [-19.4, 9.3],
  [-26.4, 10], [-32, 7.4], [-37, 2]];
const globes = [[-2.5, -0.4, 19.8, 7.7], [-23.4, -5.2, 15.3, 3.7], [15.8, -7, 12.6, 2.9]];
function spheres() {
  const frames: number[] = [], seams: number[] = [], g: Parts = [], p: Parts = [], lamps: Parts = [];
  // Each triangular face gives three pentagons. The two kinks on a shared
  // edge bend in opposite directions, giving the shell its swirl.
  const ico = new THREE.IcosahedronGeometry(1).getAttribute('position');
  for (const [x, z, r, y] of globes) {
    const o = new THREE.Vector3(x, y, z), panes = [[], [], []] as number[][];
    const on = (v: V, h = 0) => v.clone().setLength(r + h).add(o);
    const mid = (a: V, b: V) => a.clone().add(b).normalize();
    const kink = (a: V, b: V) => a.clone().lerp(b, 0.34).addScaledVector(a.clone().cross(b), -0.136).normalize();
    const line = (a: V, b: V, thick: boolean) => {
      const n = mid(a, b), h = thick ? 0.13 : 0.058;
      strip(thick ? frames : seams, on(a, h), on(b, h), n, thick ? 0.28 : 0.07);
    };
    for (let i = 0; i < ico.count; i += 3) {
      const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(ico, i + k));
      const center = v[0].clone().add(v[1]).add(v[2]).normalize();
      for (let j = 0; j < 3; j++) {
        const a = v[j], b = v[(j + 1) % 3], c = v[(j + 2) % 3];
        const ring = [a, kink(a, b), kink(b, a), center, kink(a, c)];
        const m = ring.reduce((s, t) => s.add(t), new THREE.Vector3()).normalize();
        if (on(m).y < -0.48 * r) continue;
        ring.forEach((u, k) => {
          const t = ring[(k + 1) % 5], e = mid(u, t), f = mid(u, m), d = mid(t, m);
          const glass = panes[(i + j + k * 7) % 3];
          quad(glass, on(u), on(e), on(d), on(f));
          for (const q of [e, t, d, f, d, m]) glass.push(...on(q).toArray());
          // Neighbouring pentagons trace this edge in reverse. Draw its rib just once.
          if (u.x < t.x || (u.x === t.x && (u.y < t.y || (u.y === t.y && u.z < t.z)))) {
            line(u, e, true); line(e, t, true);
          }
          line(u, f, false); line(f, m, false); line(e, f, false); line(e, d, false); line(f, d, false);
        });
      }
    }
    panes.forEach((q, k) => {
      const pane = surface(q, [0x53817b, 0x618787, 0x4e746e][k]), n = pane.getAttribute('normal');
      for (let i = 0; i < q.length; i += 3) {
        const v = new THREE.Vector3(q[i], q[i + 1], q[i + 2]).sub(o).normalize();
        n.setXYZ(i / 3, v.x, v.y, v.z);
      }
      g.push(pane);
    });
    p.push(dye(rod(r * 0.94, r * 0.96, 6.3, x, -6, z, 40), dark));
  }
  g.push(block(5.35, 6.4, 3.04, -3, 0.36, -18.86, 0x394f50));
  for (const x of [-5.69, -0.31]) p.push(block(0.18, 6.6, 3.31, x, 0.33, -18.97, dark));
  doors(p, g, -3, -20.54, 2);
  canopy(p, lamps, -3, -19.43, 7.4, 2.97, 3.6, dark);
  p.push(surface(frames, 0xe1e1d9), surface(seams, 0x39474b));
  return group(atrium(g, true), made(p, 'paint'), lights(lamps, 0xffdbaa), lettering('THE SPHERES', 4.5, 0.42, -3, 3.6, -22.45));
}

const thirdBase: P2[] = [[-39.6, -26.8], [32.7, -26.8], [32.7, 43.2], [21.3, 43.2], [21.3, 31.2], [-30.4, 31.2], [-30.4, 44.4], [-39.6, 44.4]];
function third() {
  const walls = new Facade(), stone: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [];
  const pink = 0xaf9285, pale = 0xcab6a2, green = 0x385452;
  lobby(walls, stone, thirdBase, 12, pink, 6, 1.38);
  walls.ring(rect(52.4, 52.4), 12, 24, { style: 'bands', colour: pink, floor: 4, bay: 2.6, above: true });
  stone.push(prism(rect(53, 53), 23.3, 24.2, pale));
  // Four bowed walls stop short of the square corners. Only the cross continues above 189 m.
  const p: P2[] = [], cross = (r: number) => {
    const q: P2[] = [];
    for (let i = 0; i < 4; i++) for (const [x, z] of [[-13.4, -r], [13.4, -r], [13.4, -13.4]]) {
      const a = i * pi / 2;
      q.push([x * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + x * Math.sin(a)]);
    }
    return q;
  };
  for (let i = 0; i < 4; i++) {
    const a = i * pi / 2, side = (x: number, z: number) => p.push([x * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + x * Math.sin(a)]);
    side(-22.1, -22.1);
    for (const x of row(9, 26.8)) side(x, -26 + 3.9 * (x / 13.4) ** 2);
  }
  walls.ring(p, 24, 189, { style: 'bands', colour: pink, bay: 1.8, floor: 3.75, above: true });
  edges(p, (l, put) => {
    stone.push(put(block(l > 5 ? 1.4 : 0.32, 165.4, 0.55, -l / 2, 106.5, 0, pale)));
    if (l > 5) stone.push(put(block(0.54, 165, 0.5, 0, 106.5, 0, pink)));
  });
  for (const y of [27, 91, 94.7, 154, 157.7, 189]) metal.push(prism(p.map(([x, z]) => [x * 1.012, z * 1.012]), y - 0.9, y, green));
  for (const [i, r] of [22.1, 20.7, 19.2, 17.8].entries()) {
    const lo = 189 + i * 7.5, q = cross(r);
    walls.ring(q, lo, lo + 7.5, { style: 'bands', colour: pale, floor: 3.75, bay: 2.3, above: true });
    stone.push(prism(q, lo + 6.78, lo + 7.52, pink));
  }
  for (let k = 0; k < 4; k++) {
    const a = k * pi / 2;
    for (const x of row(9, 26)) stone.push(block(0.55, 29, 0.62, x, 203.5, -13.5, pale).rotateY(a));
    for (const x of [-13, 13]) stone.push(block(1.32, 30.5, 4.6, x, 204, -15.65, pink).rotateY(a));
  }
  for (let i = 0; i < 10; i++) {
    const w = 27.2 - 2.35 * i, y = 219 + 1.5 * i;
    metal.push(prism(rect(w, w), y, y + 1.5, green, rect(w - 2.3, w - 2.3)));
    stone.push(prism(rect(w + 0.34, w + 0.34), y, y + 0.44, pale));
  }
  for (const s of [-1, 1]) for (const x of row(6, 16)) {
    metal.push(block(0.32, 11.9, 0.36, s * 23 + x, 6, -27.2, green));
    for (const y of [3.8, 7.5]) stone.push(block(3.2, 0.48, 0.88, s * 23 + x, y, -26.9, pale));
  }
  metal.push(block(3.6, 1.6, 3.6, 0, 234.5, 0, dark));
  for (let i = 0; i < 4; i++) for (const x of row(7, 22)) {
    metal.push(block(0.36, 6.9, 0.52, x, 215, -17.85, green).rotateY(i * pi / 2));
    lamps.push(block(0.32, 0.6, 0.26, x, 218.4, -17.91, 0xfae3b8).rotateY(i * pi / 2));
  }
  // Third Avenue is nearly a storey above the centre of the block.
  glass.push(block(10.8, 6.2, 0.44, 0, 2.1, -26.98, 0x344d50));
  for (const u of row(9, 9.6)) metal.push(block(0.12, 5.3, 0.23, u, 2.44, -27.19, bronze));
  stone.push(block(10.9, 0.43, 1.4, 0, 4.46, -27.11, pale));
  doors(metal, glass, 0, -27.34, 4, bronze, 4.65);
  canopy(metal, lamps, 0, -27, 15, 3.8, 8.64, green);
  for (const s of [-1, 1]) for (const u of [6, 9, 12]) {
    stone.push(dye(rod(0.94, 0.88, 14, s * u, -2, -27.5, 14), pale));
    metal.push(dye(rod(1.07, 1.07, 0.56, s * u, 4.56, -27.5, 14), bronze));
  }
  return group(walls.mesh(), made(stone, 'stone'), made(metal, 'paint'), made(glass, 'glass'), lights(lamps, 0xffe4be), lettering('1201', 3.4, 1.38, 0, 10, -27.3));
}

const service: P2[] = [[-39, -19], [-21.5, -19], [-22.5, 2], [-39, 2], [-39, -2], [-45, -2], [-45, -6], [-52, -6], [-52, -11], [-39, -11]];
const unionBase: P2[] = [[-22, -5], [-21, -19], [-18, -25], [-10, -29], [0, -30], [12, -28], [19, -23], [21, -18], [22, -5], [22, 25], [16, 30], [9, 30], [-2, 27], [-12, 22], [-19, 15]];
function union() {
  const walls = new Facade(), p: Parts = [], g: Parts = [], lamps: Parts = [], flag: Parts = [];
  lobby(walls, p, unionBase, 6, silver, 5, 0.52);
  p.push(prism(service, -5, 11.5, 0x84817b));
  for (let i = 0; i < 9; i++) p.push(block(13, 0.26, 0.42, -30, 6 + i * 0.5, -19, dark));
  const back: P2[] = [[16, 28], [12, 28.7], [4, 27.4], [-4, 24.7], [-11, 20.4], [-17.4, 14.9]];
  const core: P2[] = [[-17.4, -26.3], [16, -26.3], ...back];
  const wings: P2[][] = [
    [[-10.4, -26.3], [-10.4, -28.8], [-4, -30], [6, -29.6], [9.4, -28.9], [9.4, -26.3]],
    [[-17.4, 10], [-20.6, 10], [-22.3, 0], [-22.2, -10], [-20.8, -20], [-17.4, -20]],
    [[16, -23.4], [18.8, -23.4], [20.7, -18], [21.7, -8], [21.6, 0], [19.7, 13], [20, 23], [16, 23]],
  ];
  [core, ...wings].forEach((q, i) => {
    const top = [226, 202, 214, 214][i];
    walls.ring(q, 6, top, { style: 'bands', colour: i ? 0xd9dcd9 : 0xbfcbd0, bay: 1.8, floor: 4, above: true, skip: i ? [q.length - 1] : [] });
    p.push(prism(q, top - 0.6, top + 0.3, 0xe4e7e4));
    edges(q, (l, put, j) => {
      if (i && j === q.length - 1) return;
      for (const y of [58, 118, 178, top - 4]) p.push(put(block(l + 0.1, 0.67, 0.32, 0, y, 0, silver)));
    });
  });
  // The two curved screens overlap like sails. The smaller one wraps around the mast.
  for (const [x, z, r, h, a] of [[-1, -10, 12.5, 235, pi], [-1, 10, 14.1, 243, 0]]) {
    const q: P2[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = a + i * pi / 18;
      q.push([x + r * Math.cos(t), z + r * Math.sin(t)]);
    }
    p.push(prism(q, 226, h, 0xc5cdd0));
    for (let y = 228; y < h; y += 2) p.push(prism(q.map(([u, v]) => [x + (u - x) * 1.02, z + (v - z) * 1.02]), y, y + 0.43, 0x82919b));
  }
  g.push(block(23, 15, 20, 0, 233, 0, 0x608395));
  p.push(dye(rod(0.34, 0.15, 20, 0, 240, 2), silver));
  for (let i = 0; i < 13; i++) {
    const start = i < 6 ? 0 : 4.1, w = 9.8 - start;
    flag.push(dye(new THREE.PlaneGeometry(w, 0.4, i < 6 ? 24 : 14).translate(start + w / 2, 254.8 + i * 0.4, 0), i % 2 ? 0xeee9de : 0xa73e3a));
  }
  flag.push(dye(new THREE.PlaneGeometry(4.1, 2.8, 10).translate(2.05, 258.4, 0), 0x273f6a));
  for (let i = 0; i < 9; i++) for (const x of row(i % 2 ? 5 : 6, i % 2 ? 2.72 : 3.4))
    flag.push(dye(new THREE.PlaneGeometry(0.16, 0.16).translate(2.05 + x, 257.19 + i * 0.3, 0.03), 0xfffff9));
  const cloth = made(flag, 'paint'); cloth.userData.flat = cloth.geometry.getAttribute('position').array.slice(); cloth.name = 'flag'; cloth.position.z = 2;
  for (const x of [-14, -12, -10, 10, 12, 14]) {
    const z = -30 + (Math.abs(x) - 10) * 0.34;
    p.push(dye(rod(0.24, 0.16, 9.9, x, -4, z), 0x617886));
    lamps.push(dye(rod(0.19, 0.19, 0.83, x, 3.5, z - 0.1), 0xffecd7));
  }
  doors(p, g, 0, -30.1, 3);
  canopy(p, lamps, 0, -29.8, 18, 4.7, 4, 0x677886);
  for (const s of [-1, 1]) for (const x of [6.8, 8.3]) p.push(dye(rod(0.35, 0.28, 10, s * x, -4, -29.7, 10), silver));
  const rear: Parts = [], glass: Parts = [], spots: Parts = [];
  doors(rear, glass, -9, -29.78, 3);
  canopy(rear, spots, -9, -29.6, 12, 3.5, 3.6, 0x405669);
  rear.push(block(11.8, 5.8, 2.4, -9, 2.9, -28.24, 0x455b66));
  p.push(...rear.map(q => q.rotateY(pi))); g.push(...glass.map(q => q.rotateY(pi))); lamps.push(...spots.map(q => q.rotateY(pi)));
  for (const u of row(5, 23)) {
    p.push(block(0.23, 12.9, 0.33, u, 232.5, 10.07, 0x95a9af));
    lamps.push(block(0.28, 0.28, 0.44, u, 239.1, 10.03, 0xffebcf));
  }
  const name = lettering('TWO UNION SQUARE', 8, 0.44, -9, 3.6, -33.19);
  return reverseFront(group(walls.mesh(), made(p, 'paint'), made(g, 'glass'), cloth, lights(lamps, 0xffead3), name.rotateY(pi)));
}

const bankBase: P2[] = [[-16.2, -38], [-2, -38], [-2, -36], [3, -38.5], [8.5, -36], [8.5, -38], [45, -38], [49, -36.5], [52, -31], [52, 31], [50, 35], [44, 38], [-47, 38], [-52, 34], [-52, 5.5], [-16.2, 5.5]];
function bank() {
  const p: Parts = [], metal: Parts = [], lamps: Parts = [], glass: Parts = [], walls = new Facade(), granite = 0xc3b8ac;
  lobby(walls, p, bankBase, 15, granite, 6.4, 1);
  const shaft: P2[] = [[-5, -19.3], [15.5, -19.3], [19, -21], [24, -21.7], [29, -21], [32.5, -19.3], [52.1, -19.3],
    [52.1, 19.3], [32.5, 19.3], [29, 21], [24, 21.7], [19, 21], [15.5, 19.3], [-5, 19.3]];
  walls.ring(shaft, 15, 159, { style: 'glass', colour: 0x698699, floor: 3.8, bay: 1.67, above: true });
  edges(shaft, (l, put, i) => {
    const center = (i > 0 && i < 5) || (i > 7 && i < 12);
    const n = Math.round(l / (center ? 2.1 : 4.9));
    for (const x of row(n + 1, l)) p.push(put(block(center ? 0.18 : 0.86, 145, 0.67, x, 87, 0, granite)));
    if (!center) for (const y of row(39, 144)) p.push(put(block(l + 0.15, 0.98, 0.37, 0, 87 + y, 0, 0xb7ada1)));
  });
  p.push(prism(shaft, 158.6, 159.4, granite));
  for (const [y, w, d, h] of [[159, 46, 28, 8], [167, 42, 23, 6], [173, 35, 18, 4]]) {
    const q = rect(w, d, 23.6);
    walls.ring(q, y, y + h, { style: 'bands', bay: 2.4, floor: 3.7, colour: granite, above: true });
    p.push(prism(q, y + h - 0.6, y + h + 0.14, cream));
  }
  for (const x of row(6, 28)) p.push(block(0.58, 4.33, 17.9, x + 23.6, 175, 0, 0x9b8d80));
  for (const s of [-1, 1]) {
    p.push(prism([[14, s * 8], [33, s * 8], [23.5, s * 19]], 159, 175, 0xb4a28f));
    for (const x of [-10, 16]) for (const i of row(6, 2.6)) metal.push(block(0.16, 14.5, 0.46, x + i, 7.3, -38.3 + s * 0.26, bronze));
  }
  for (const x of [-23, -34]) vent(metal, x, 15.07, 23, 8, 8);
  for (const x of row(10, 29)) {
    p.push(block(0.43, 14, 0.75, 28 + x, 7, -38.2, granite));
    metal.push(block(3.23, 0.45, 1.1, 28 + x, 4.9, -38.38, bronze));
  }
  doors(metal, glass, 3, -38.9, 4, bronze, -1.18);
  canopy(metal, lamps, 3, -38.6, 14, 3.8, 4.6, 0x443e37);
  for (const x of row(13, 13.8)) metal.push(block(0.085, 9.7, 0.31, x + 3, 9.5, -38.71, bronze));
  glass.push(block(14.5, 10, 3.3, 3, 9.5, -36.9, 0x667876));
  return group(walls.mesh(), made(p, 'stone'), made(metal, 'copper'), made(glass, 'glass'), lights(lamps, 0xffdab1), lettering('CEDAR HALL', 6, 0.48, 3, 4.6, -42.48));
}

const rainBase: P2[] = [[-36.2, -18.2], [12.3, -18.2], [14.2, -11.9], [18.3, -6.5], [18.3, 57], [-42, 57], [-42, 14], [-40.5, 14], [-40.5, 8], [-36.2, 8]];
function rainier() {
  const walls = new Facade(), p: Parts = [], glass: Parts = [], lamps: Parts = [];
  lobby(walls, p, rainBase, 9.15, 0x707c81, 5.5, 0.38);
  // The east wall retreats by more than three metres per floor at first, then only centimetres.
  const levels = [[9.15, 57, -25], [25.9, 57, -25], [34.28, 51.5, -25], [42.66, 46.2, -24.7], [51.04, 41.7, -23.8],
    [63.61, 36, -22.4], [76.18, 31.8, -21.6], [88.75, 28.2, -20.8], [97.14, 26.1, -20.3], [109.71, 24, -19.6],
    [126.47, 21.8, -19.2], [147.42, 19.9, -18.9], [164.18, 18.4, -18.5], [249, 21, -18.5], [259, 21.5, -18.5]];
  const outline = ([y, z, x]: number[]): P2[] => {
    const t = Math.min(1, y / 115);
    return [[x, -18.2], [12.3 + 4 * t, -18.2], [14.2 + 3 * t, -11.9 - t * 5.4], [18.3, -6.5 - t * 9.6], [18.3, z], [x, z]];
  };
  for (let i = 1; i < levels.length; i++) {
    const start = levels[i - 1], end = levels[i], a = outline(start), b = outline(end);
    walls.ring(a, start[0], end[0], { style: 'glass', colour: 0x86a4b0, floor: 4.19, bay: 1.55, above: true, top: b });
    for (const k of [0, 1, 3, 4, 5]) p.push(dye(bar([a[k][0], start[0], a[k][1]], [b[k][0], end[0], b[k][1]], 0.34, 0.34, 4), silver));
    if (i < 13) p.push(block(18.3 - end[2], 0.21, 0.34, (18.3 + end[2]) / 2, end[0], end[1], 0x91a5aa));
    // Fins along the curved side follow the changing tangent.
    for (const t of row(17, 1)) {
      const at = ([y, z, x]: number[]): P3 => [x + (t + 0.5) * (18.3 - x), y, z + 0.09];
      p.push(dye(bar(at(start), at(end), 0.13, 0.13, 4), 0xb4c1c4));
    }
  }
  p.push(prism(outline(levels[14]), 258.6, 259.2, 0x849096), block(20, 1.8, 24, 0, 260, 1, 0x667176));
  for (const x of [-12.5, 12.5]) for (const z of [-7, 0, 7]) vent(p, x, 259.16, z, 4, 5);
  for (const y of [19, 151, 155, 247, 252, 257]) p.push(block(30, 0.44, 0.42, -1, y, -18.35, silver));
  for (const x of row(17, 34)) p.push(block(0.15, 9.4, 0.61, x - 6, 4.3, -18.26, silver));
  for (const x of [-13.6, -11.48, 3.38, 5.5]) {
    p.push(block(0.31, 2.27, 0.31, x, 2.8, -18.61, 0x565e60));
    lamps.push(block(0.14, 1.97, 0.16, x, 2.8, -18.78, 0xfdf4de));
  }
  doors(p, glass, -4, -18.54, 4);
  canopy(p, lamps, -4, -18.4, 21, 3.2, 4.8, dark);
  return group(walls.mesh(), made(p, 'paint'), made(glass, 'glass'), lights(lamps, 0xffefdc), lettering('RAINIER SQUARE', 7, 0.48, -4, 4.8, -21.68));
}

// Stepped brickwork and pale terracotta caps pick out the summit of the old Northern Life tower.
function seattleTower() {
  const walls = new Facade(), p: Parts = [], metal: Parts = [], lamps: Parts = [], glass: Parts = [];
  lobby(walls, p, rect(36, 32), 7, 0x604940, 4, 1.2);
  const tiers = [[7, 19, 36, 32, 0, 0x593e35], [19, 35, 35.6, 31.5, 0, 0x725043], [35, 50, 35.6, 31.5, 0, 0x895d4d],
    [50, 65, 31, 28, -1.7, 0xab7760], [65, 76, 27, 21, -4, 0xb68a6b], [76, 84, 23, 20, -4, 0xc89b7b],
    [84, 92, 18, 19, -4, 0xd2a989], [92, 100, 12, 18, -4, 0xe0c09e], [100, 106, 7.6, 15.8, -4, cream]];
  for (const [lo, hi, w, d, z, c] of tiers) {
    const q = rect(w, d, 0, z);
    walls.ring(q, lo, hi, { style: 'piers', bay: 2.9, floor: 3.8, colour: c, above: true });
    p.push(prism(q, hi - 0.46, hi + 0.02, c));
    edges(q, (l, put) => {
      const n = Math.round(l / 2.9);
      for (let i = 0; i <= n; i++) {
        const x = (i / n - 0.5) * l, thick = i === 0 || i === n || i % 3 === 1;
        p.push(put(block(thick ? 0.83 : 0.38, hi - lo + 0.38, thick ? 0.78 : 0.51, x, (hi + lo) / 2, 0, c)));
        if (hi >= 50 && thick) {
          p.push(put(block(0.95, 1.2, 1.06, x, hi, 0, c)), put(block(0.71, 0.55, 0.8, x, hi + 0.78, 0, cream)));
          metal.push(put(block(0.34, 2.78, 0.24, x, hi - 0.8, -0.51, bronze)));
        }
      }
    });
  }
  for (const z of [-10, -4, 2]) {
    p.push(block(3, 3.2, 2.5, 0, 107, z, cream));
    metal.push(dye(rod(0.31, 0.075, z === -4 ? 11 : 7.5, 0, 108, z), bronze));
  }
  for (let i = 0; i < 4; i++) {
    const w = 8.6 - i * 1.07, h = 9.8 - 0.84 * i;
    for (const s of [-1, 1]) p.push(block(0.65, h + 3, 1.54 - i * 0.18, s * w / 2, (h - 3) / 2, -16.58, 0x534038));
    p.push(block(w, 0.68, 1.5 - i * 0.19, 0, h, -16.58, 0x685246));
  }
  glass.push(block(5.1, 7.1, 0.52, 0, 3.5, -16.32, 0x3b3a30));
  for (const x of [-6.1, 6.1, -10.3, 10.3]) metal.push(block(0.24, 6.86, 0.39, x, 1.02, -16.23, 0x785d3d));
  for (const x of row(13, 5)) metal.push(block(0.06, 5.43, 0.21, x, 4.21, -16.63, bronze));
  doors(metal, glass, 0, -16.85, 2, bronze, -2.13);
  for (const y of [1.74, 3.42, 6.7]) metal.push(block(5.2, 0.13, 0.29, 0, y, -16.7, bronze));
  for (const u of row(5, 4.1)) metal.push(block(0.68, 0.68, 0.12, 0, 0, 0, bronze).rotateZ(pi / 4).translate(u, 2.61, -16.77));
  metal.push(block(5.12, 0.84, 0.61, 0, 4.04, -16.74, dark));
  for (const x of [-3.8, 3.8]) {
    lamps.push(block(0.31, 1.9, 0.4, x, 2.18, -17.37, 0xffdf9e));
    for (const y of [1.2, 3.15]) metal.push(block(0.52, 0.18, 0.62, x, y, -17.28, bronze));
  }
  return group(walls.mesh(), made(p, 'brick'), made(metal, 'copper'), made(glass, 'glass'), lights(lamps, 0xffdfa3), lettering('SEATTLE TOWER', 4.6, 0.52, 0, 4, -17.08, '#eac480', false, true));
}

const hotelBase: P2[] = [[-38.5, -35], [-18, -35], [-18, -18], [16.5, -18], [16.5, -35], [38.5, -35], [38.5, 35], [-38.5, 35]];
function olympic() {
  const walls = new Facade(), p: Parts = [], g: Parts = [], metal: Parts = [], lamps: Parts = [];
  const sand = 0xb7a38d, warm = 0xc5b39d;
  lobby(walls, p, hotelBase, 6.4, sand, 5.2, 1.36);
  walls.ring(hotelBase, 6.4, 15, { style: 'hall', bay: 5.2, floor: 8.6, colour: cream, above: true });
  for (const [w, d, x, z, h] of [[17, 69.8, -29.9, 0, 52], [17, 69.8, 29.9, 0, 52], [43, 17, 0, 14, 56]]) {
    const q = rect(w, d, x, z);
    walls.ring(q, 15, h - 8, { style: 'plaster', bay: 2.86, floor: 3.8, colour: warm, above: true, seed: 0.18 });
    walls.ring(q, h - 8, h, { style: 'hall', bay: 2.86, floor: 8, colour: cream, above: true });
    for (const [y, t, depth, c] of [[h - 8, 0.58, 1.3, cream], [h - 1.2, 0.7, 1.4, sand], [h - 0.5, 0.5, 2.2, cream], [h, 0.84, 0.45, warm], [h + 0.53, 0.24, 0.82, cream]])
      p.push(prism(rect(w + depth, d + depth, x, z), y - t / 2, y + t / 2, c));
    p.push(prism(rect(w - 4, d - 6, x, z), h, h + 2.72, sand), prism(rect(w - 3.7, d - 5.7, x, z), h + 2.65, h + 3, 0x77766f));
    edges(q, (l, put) => {
      for (const u of row(Math.round(l / 2.86) + 1, l)) {
        p.push(put(block(0.35, 6.28, 0.52, u, h - 4.5, 0, cream)), put(block(0.64, 0.86, 1.29, u, h - 1.87, 0, sand)));
      }
      for (const u of [-l / 2 + 0.43, l / 2 - 0.43]) p.push(put(block(0.92, h - 23, 0.32, u, h / 2 + 3.5, 0, sand)));
    });
  }
  p.push(prism(hotelBase, 14.5, 15.3, sand));
  edges(hotelBase, (l, put) => {
    for (const y of [5.8, 6.5, 14.3, 15.2]) p.push(put(block(l + 0.48, 0.33, 1.26, 0, y, 0, cream)));
    if (l > 6) for (const x of row(Math.round(l / 5.2) + 1, l)) {
      p.push(put(block(1, 8.1, 0.87, x, 10.4, 0, warm)), put(block(1.29, 0.71, 1.2, x, 13.6, 0, cream)));
    }
  });
  for (const s of [-1, 1]) for (const y of row(8, 25.4)) for (const x of row(6, 14.16))
    p.push(block(1.8, 0.17, 0.59, 29.9 * s + x, y + 28.3, -34.97, cream));
  // Porte cochère in the open court on University Street.
  doors(metal, g, -1, -18.48, 4, bronze, -0.52);
  metal.push(block(16.15, 0.91, 0.16, -1, 5.38, -30.22, 0x39382f));
  for (const s of [-1, 1]) metal.push(block(16.32, 0.071, 0.32, -1, 5.38 + s * 0.43, -30.22, bronze));
  canopy(metal, lamps, -1, -18.2, 16, 12, 5.3, 0x383e38);
  for (const s of [-1, 1]) for (const z of [-28.5, -21]) {
    const x = s * 7 - 1;
    metal.push(dye(rod(0.26, 0.21, 7.2, x, -2, z, 12), 0x343c37));
    for (const y of [0.45, 4.87]) metal.push(dye(rod(0.43, 0.46, 0.38, x, y, z, 12), bronze));
    lamps.push(dye(rod(0.21, 0.24, 0.82, x, 2.3, z - 0.28), 0xffeac0));
  }
  return group(walls.mesh(), made(p, 'ashlar'), made(metal, 'copper'), made(g, 'glass'), lights(lamps, 0xffcb89), lettering('OLYMPIC HOTEL', 9, 0.65, -1, 5.38, -30.35, '#edce8c', false, true));
}

const theatre: P2[] = [[-18.3, -43], [18.3, -43], [18.3, 10], [14.4, 10], [14.4, 34], [6.8, 43], [-18.3, 43]];
function paramount() {
  const walls = new Facade(), p: Parts = [], metal: Parts = [], light: Parts = [], glass: Parts = [];
  const red = 0x9b241d, gold = 0xc5944b, buff = 0xc7aa84;
  lobby(walls, p, theatre, 5.9, buff, 5.2, 1);
  const office = rect(36.6, 31, 0, -27.5);
  walls.ring(office, 5.9, 14, { style: 'hall', colour: cream, floor: 8, bay: 5.2, above: true });
  walls.ring(office, 14, 34.6, { style: 'brick', colour: 0xb5906d, bay: 2.6, floor: 3.5, above: true, seed: 0.21 });
  const house: P2[] = [[-18.3, -12], [18.3, -12], ...theatre.slice(2)];
  p.push(prism(house, 5.9, 23.8, 0x97705a), prism(office, 34.4, 35.6, cream), block(27, 9, 14, -2, 28, 32, 0x82604f),
    block(27.6, 0.58, 14.6, -2, 32.7, 32, dark));
  for (const z of [4, 14]) vent(metal, 7, 23.75, z, 8.2, 8);
  for (const x of row(5, 21)) {
    p.push(block(0.64, 17.8, 0.54, x - 6.5, 14.9, 43, 0xac8365));
    metal.push(block(3.3, 2.3, 0.19, x - 2, 29, 39.04, dark));
    for (const y of row(7, 1.98)) metal.push(block(3.42, 0.095, 0.28, x - 2, 29 + y, 39.16, 0x756052));
  }
  p.push(prism(house, 23.75, 24.12, buff), block(25.8, 0.46, 0.78, -5.6, 21.2, 43, buff));
  for (const z of row(8, 50)) p.push(block(0.74, 17.8, 1.1, -18.35, 14.9, z + 14, 0xb38769));
  edges(office, (l, put, k) => {
    if (k === 2) return;
    for (const [y, h, d, c] of [[6, 0.42, 1.3, buff], [13.7, 0.28, 1, buff], [14.2, 0.54, 1.5, cream], [31.2, 0.45, 1.3, cream], [34.1, 0.72, 1.42, buff], [34.6, 0.24, 2, cream], [35.6, 0.27, 1.2, cream]])
      p.push(put(block(l + 0.65, h, d, 0, y, 0, c)));
    for (const u of row(Math.round(l / 5.2) + 1, l)) {
      p.push(put(block(0.74, 28, 0.55, u, 20, 0, cream)), put(block(1.1, 8, 0.94, u, 9.7, 0, buff)));
      for (const y of [12.7, 31.9, 34]) p.push(put(block(1.32, 0.68, 1.22, u, y, 0, cream)));
      p.push(put(block(0.72, 0.72, 0.32, 0, 0, 0, gold).rotateZ(pi / 4).translate(u, 32.95, -0.34)));
    }
  });
  for (const s of [-1, 1]) {
    doors(metal, glass, 5 * s, -43.47, 3, bronze, -0.8);
    for (const x of [3, 7.7]) metal.push(dye(bar([x * s, 5.8, -48], [x * s, 11, -43], 0.063), dark));
  }
  glass.push(dye(rod(1.54, 1.54, 7.1, 0, -3, -43.45, 20), 0x4a4843));
  for (const y of [-0.6, 0.55, 3.3]) metal.push(dye(rod(1.64, 1.64, 0.28, 0, y, -43.45, 20), gold));
  // Enamel blade above the changeable letter board, read from either way along Pine.
  metal.push(block(18, 2.1, 5.5, 0, 5.1, -45.75, red), block(0.85, 18.9, 3.75, 0, 15.7, -45.47, red));
  light.push(block(17.6, 1.4, 5.56, 0, 5.02, -45.78, 0xffefcf));
  for (const y of [4.1, 5.97, 6.22]) metal.push(block(18.3, 0.11, 5.72, 0, y, -45.81, gold));
  for (const z of row(5, 4)) for (const x of row(24, 16.8)) light.push(block(0.15, 0.1, 0.15, x, 4.03, z - 45.7, 0xffe39d));
  for (const y of [4.25, 5.79]) for (const x of row(60, 17.8)) light.push(block(0.105, 0.105, 0.1, x, y, -48.58, 0xffce74));
  for (const z of [-47.31, -43.61]) {
    metal.push(block(1.03, 19.3, 0.24, 0, 15.81, z, gold));
    for (const y of row(58, 18.7)) light.push(block(1.15, 0.14, 0.14, 0, 15.8 + y, z, 0xffce74));
  }
  for (let i = 0; i < 4; i++) metal.push(block(1, 0.44, 4.25 - i * 0.81, 0, 25.22 + i * 0.41, -45.47, i % 2 ? red : gold));
  for (const y of [8, 16, 24]) metal.push(block(0.6, 0.46, 1.3, 0, y, -43.1, dark));
  for (const s of [-1, 1]) for (const x of [10.7, 15.8]) {
    metal.push(block(1.81, 2.75, 0.42, s * x, 2.28, -43.26, bronze), block(1.63, 2.56, 0.15, s * x, 2.28, -43.48, dark));
    light.push(block(0.84, 0.84, 0.04, 0, 0, 0, 0xff9f61).rotateZ(pi / 4).translate(s * x, 2.63, -43.57));
    for (const h of [1.36, 1.56, 1.76]) metal.push(block(1.17, 0.08, 0.03, x * s, h, -43.57, cream));
  }
  const signs = [-1, 1].map(s => {
    const o = lettering('PARAMOUNT', 2.91, 18.6, 0, 15.7, 0, '#fff4b7', true);
    o.rotation.y = -s * pi / 2; o.position.set(s * 0.47, 0, -45.47); return o;
  });
  return group(walls.mesh(), made(p, 'ashlar'), made(metal, 'paint'), made(glass, 'glass'), lights(light, 0xffbd65), ...signs, lettering('P A R A M O U N T   T H E A T R E', 14.5, 0.97, 0, 5.05, -48.62, '#2e2022'));
}

const westBase: P2[] = [[-37.4, -51], [-28.8, -51], [33, -20.2], [37.2, -20], [37, 16.2], [3.5, 16.2], [3.3, 48], [-10.6, 48], [-12, 50], [-27.3, 51.2], [-37.4, 46]];
const park: P2[] = [[-3, -80], [36, -80], [36, -161]];
function westlake() {
  const walls = new Facade(), p: Parts = [], metal: Parts = [], g: Parts = [], lamps: Parts = [];
  const tower: P2[] = [[-37.5, 14.5], [-29, -2], [-12, -3.8], [-2.4, 1.4], [-2, 32.5], [-11.7, 49.6], [-27.3, 51.3], [-37.5, 46]];
  lobby(walls, p, westBase, 18.4, 0xb79b85, 5.7, 0.73);
  const annex = rect(33.2, 15.5, 20.1, 24);
  walls.ring(annex, 0, 17.5, { style: 'brick', colour: 0x906d59, bay: 3.1, floor: 4.25, shop: true });
  p.push(prism(annex, -4, 0.32, 0x52473e), prism(annex, 17.2, 17.8, 0xc3b6aa));
  walls.ring(tower, 18.4, 94, { style: 'bands', colour: 0x97897c, bay: 1.65, floor: 3.6, above: true });
  p.push(prism(tower, 93.6, 95, 0xa49489), block(22, 4, 31, -20, 96, 24, 0x837e74));
  for (const x of [11, 21]) vent(metal, x, 18.47, 4, 8, 10);
  edges(tower, (l, put) => {
    for (const x of row(Math.round(l / 4) + 1, l)) p.push(put(block(0.53, 76, 0.58, x, 56.5, 0, 0xb6aa99)));
  });
  // The mall follows the diagonal of Westlake Avenue. The monorail comes in on Fifth.
  edges(westBase, (l, put, i) => {
    for (const y of [5.3, 9.4, 13.6, 17.9]) p.push(put(block(l, 0.69, 1.12, 0, y, 0, 0xc5ae92)));
    if (i !== 1) return;
    g.push(put(block(21, 20, 2.2, -4, 10, -0.88, 0x527378)));
    for (const x of row(13, 21)) metal.push(put(block(0.17, 20.5, 0.4, x - 4, 10, -2, 0xc3c3b9)));
    for (const y of row(8, 15)) metal.push(put(block(21.4, 0.13, 0.32, -4, y + 12.5, -2.1, silver)));
    const trim: Parts = [], glass: Parts = [], glow: Parts = [];
    doors(trim, glass, -4, -2.48, 5, silver, 0.4);
    canopy(trim, glow, -4, -2.35, 21, 4.1, 4.9, 0x4f696a);
    metal.push(...trim.map(put)); g.push(...glass.map(put)); lamps.push(...glow.map(put));
  });
  g.push(block(4.4, 6, 38, -39.3, 14.8, -11.7, 0x445a61));
  metal.push(block(5, 0.5, 38.5, -39.3, 18, -11.7, silver), block(5, 1.2, 38.5, -39.3, 11.6, -11.7, dark));
  for (const z of row(14, 37)) metal.push(block(0.31, 6, 0.27, -41.55, 14.8, z - 11.7, silver));
  // Rows of planters with benches leave the centre of the triangle open. The trees in them come from the game.
  p.push(prism(park, -4.5, 0.08, 0x9d9282));
  // Interlocking red, grey and pale granite pavers.
  const paving: number[][] = [[], [], []];
  for (let j = 0; j < 54; j++) for (let i = 0; i < 26 - (j + 1) * 26 / 54 - 1; i++) {
    const u = 35.25 - 1.5 * i, v = -80.75 - 1.5 * j, across = (i + j) % 2;
    for (let k = -1; k <= 1; k++) {
      const x = u + (across ? 0 : k * 0.5), z = v + (across ? k * 0.5 : 0), w = across ? 0.738 : 0.238, d = across ? 0.238 : 0.738;
      const a = new THREE.Vector3(x - w, 0.087, z - d), b = new THREE.Vector3(x + w, 0.087, z + d);
      quad(paving[k === 0 ? 1 : across ? 0 : 2], a, a.clone().setZ(z + d), b, b.clone().setZ(z - d));
    }
  }
  paving.forEach((pts, i) => p.push(surface(pts, [0xa17666, 0xb4afa5, 0x898786][i])));
  for (let i = 0; i < 8; i++) {
    const z = -85 - 9.3 * i, w = 35 - 4.45 * i;
    p.push(block(w, 0.035, 0.62, 36 - w / 2, 0.09, z, 0x5a5a58));
    if (i > 6) break;
    for (const x of i < 5 ? [32, 5 + i * 4.5] : [32]) {
      p.push(block(3.4, 0.51, 3, x, 0.31, z, 0x70695e), block(3.12, 0.13, 2.66, x, 0.57, z, 0x4e5031));
      for (const t of row(5, 0.63)) metal.push(block(3.4, 0.084, 0.12, x, 0.64, z - 1.44 + t, 0x85543a));
    }
  }
  const sign = lettering('WESTLAKE CENTER', 15.6, 1.47, 0, 7, 0);
  sign.rotation.y = -0.462; sign.position.set(-0.4, 0, -39.6);
  return group(walls.mesh(), made(p, 'stone'), made(metal, 'paint'), made(g, 'glass'), lights(lamps, 0xffeacc), sign);
}

const store: P2[] = [[-16.9, -20.1], [16.8, -20.1], [16.8, 16], [11.5, 17.3], [6.8, 20.1], [-16.9, 9.6]];
function nordstrom() {
  const walls = new Facade(), p: Parts = [], metal: Parts = [], lamps: Parts = [], g: Parts = [];
  lobby(walls, p, store, 5.4, 0x948777, 5.6, 0.63);
  walls.ring(store, 5.4, 17.9, { style: 'loft', colour: 0xd5c7ae, bay: 2.8, floor: 3.13, above: true });
  p.push(prism(store, 17.5, 18.5, cream), block(13, 2.2, 15, -1, 19.5, 1, 0x8f887b));
  for (const x of [-4, 2]) vent(metal, x, 20.55, 0, 4, 8);
  edges(store, (l, put, i) => {
    for (const [y, h, d, c] of [[5.2, 0.93, 1.18, cream], [5.8, 0.16, 1.38, 0xac947c], [15, 0.27, 0.76, cream], [17.4, 0.61, 1.24, cream], [17.93, 0.29, 1.67, 0xe3d7bc], [18.48, 0.22, 0.9, 0xbfae95]]) p.push(put(block(l + 0.31, h, d, 0, y, 0, c)));
    const n = Math.max(1, Math.round(l / 5.6));
    for (const x of row(n + 1, l)) {
      p.push(put(block(0.71, 12, 0.69, x, 11.5, 0, cream)), put(block(1.07, 0.74, 1.05, x, 16.98, 0, 0xb8a48b)));
      for (const t of [-0.2, 0, 0.2]) p.push(put(block(0.095, 10.3, 0.11, x + t, 11.18, -0.37, 0xe4dac7)));
    }
    if (i === 1) return;
    for (const x of row(n, l - l / n)) {
      metal.push(put(block(l / n - 0.25, 0.18, 2.8, x, 3.71, -1.35, 0x373835)));
      for (const s of [-1, 1]) metal.push(put(dye(bar([x + 1.9 * s, 3.76, -2.51], [x + 1.9 * s, 5, 0], 0.04, 0.04, 5), bronze)));
    }
  });
  for (const x of [-14, -8.4, 8.4, 14]) {
    metal.push(block(4.6, 0.44, 0.48, x, 0.26, -20.27, dark));
    for (const s of [-1, 1]) metal.push(block(0.084, 3.3, 0.41, x + s * 2.18, 1.99, -20.24, bronze));
    lamps.push(block(4.3, 0.052, 0.16, x, 3.58, -20.45, 0xffe5bd));
  }
  doors(metal, g, 0, -20.52, 4, bronze);
  canopy(metal, lamps, 0, -20.45, 12, 3.38, 3.73, dark);
  metal.push(block(12.4, 1, 0.24, 0, 3.99, -23.86, dark));
  return group(walls.mesh(), made(p, 'stone'), made(metal, 'copper'), made(g, 'glass'), lights(lamps, 0xffdab2), lettering('N O R D S T R O M', 9, 0.74, 0, 4, -24.02));
}

const hall: P2[] = [[-52, 1.7], [-50.5, -4.5], [-47.6, -10.2], [-43.2, -15.1], [-40.7, -17], [-35, -19.4], [-26, -20.7],
  [16.4, -20.7], [16.4, -22], [31.2, -22], [31, -14.6], [29.4, -14.6], [29.4, 20.8], [50.5, 20.8], [50.5, 27.5], [-20.5, 27.5],
  [-28, 26.7], [-37, 24.8], [-42.7, 21.5], [-47.1, 16.9], [-50.2, 11.3]];
const recital: P2[] = [[31.2, -22], [31.2, -29.5], [49.4, -29.5], [49.4, -14.7], [51.8, -14.7], [51.8, 20.8], [29.4, 20.8], [29.4, -14.6], [31, -14.6]];
function benaroya() {
  const walls = new Facade(), p: Parts = [], metal: Parts = [], g: Parts = [], lamps: Parts = [];
  const sand = 0xc2a587, red = 0x93553e;
  lobby(walls, metal, hall, 18, 0x526066, 4.6, 0.27);
  p.push(prism(recital, -6, 24, red), prism(rect(56, 34.9, -0.7, 3.1), 18, 24.2, sand),
    block(57, 0.5, 35.9, -0.7, 24.4, 3.1, 0x94897d));
  for (const q of [rect(103, 8.2, -0.5, 31.6), rect(24, 5.9, 38.5, -32.5)]) lobby(walls, p, q, 12, sand);
  edges(hall, (l, put, i) => {
    if (i > 7 && i < 15) return;
    for (const y of [4.8, 9, 13.3, 17.9]) metal.push(put(block(l + 0.19, 0.19, 1, 0, y, 0, 0x66716d)));
    for (const u of row(Math.max(2, Math.round(l / 1.64) + 1), l)) metal.push(put(block(0.087, 22, 0.41, u, 7, -0.23, silver)));
  });
  edges(recital, (l, put) => {
    if (l < 4) return;
    for (const y of [13.4, 21.7, 24]) p.push(put(block(l + 0.22, 0.32, 0.7, 0, y, 0, sand)));
    for (const u of row(Math.round(l / 4) + 1, l - 1)) p.push(put(block(0.38, 9, 0.52, u, 17.5, 0, 0xb06a4c)));
  });
  for (const v of [-3.2, -2.1, -1, 0.1]) p.push(block(41.9, 0.17, 0.66, -4.8, v, -20.89, sand));
  for (const x of row(8, 39.9)) {
    p.push(dye(rod(0.46, 0.43, 24.6, x - 5, -7, -21.4, 12), sand));
    metal.push(dye(rod(0.62, 0.62, 0.58, x - 5, 17.45, -21.4, 12), dark));
  }
  // A deep roof follows the glass drum at Second and University.
  const lip = hall.map(([x, z]): P2 => [x < -26 ? x + (x + 26) * 0.1 : x, z < -17 && x < 16 ? z - 1.9 : z]);
  metal.push(prism(lip, 17.8, 18.67, 0x546362));
  for (const x of row(18, 55)) metal.push(block(0.1, 0.26, 34.8, x - 0.7, 24.66, 3.1, 0xa1998b));
  // Street doors for both halls on Third. The musicians' entrance faces Second.
  doors(metal, g, 37, -36, 2, bronze, -2.1);
  const trim: Parts = [], doorsEast: Parts = [], glow: Parts = [];
  for (const x of [-32, 12]) {
    doors(trim, doorsEast, x, -36.12, 5, bronze, 4.36);
    canopy(trim, glow, x, -35.96, 19, 3.36, 8.84, 0x354345);
    trim.push(block(19.2, 1.32, 0.34, x, 9.3, -39.3, dark));
    for (const u of row(9, 18.2)) trim.push(block(0.16, 3.06, 0.51, x + u, 10.24, -35.94, bronze));
  }
  metal.push(...trim.map(q => q.rotateY(pi))); g.push(...doorsEast.map(q => q.rotateY(pi))); lamps.push(...glow.map(q => q.rotateY(pi)));
  for (const x of [-38, -23, 8]) {
    metal.push(block(2.4, 8, 0.22, x, 11.1, -20.98, x === -23 ? 0x9b3920 : 0x225462));
    for (const y of [7.2, 15]) metal.push(block(2.7, 0.15, 2.4, x, y, -20, silver));
  }
  const name = lettering('B E N A R O Y A   H A L L', 16.4, 1.03, 12, 9.3, -39.52);
  return reverseFront(group(walls.mesh(), made(p, 'ashlar'), made(metal, 'paint'), made(g, 'glass'), lights(lamps, 0xffdd96), name.rotateY(pi)));
}

const museum: P2[] = [[-51, -7], [-49.8, -17.6], [-47.3, -24.1], [-45.4, -27.2], [-39.8, -31.7], [-35, -33], [-31, -34.5],
  [23.4, -34.5], [23.4, -36.7], [45.1, -36.7], [45.1, -32], [49.2, -32], [49.2, 0], [51, 0], [51, 36.5], [-39, 36.5], [-39, 34], [-51, 34]];
function hammeringMan() {
  const black = 0x1b1919, steel: Parts = [], moving: Parts = [];
  const cut = (p: P2[], z: number) => plate(shape(p), 0.35, z, black);
  steel.push(cut([[-1.42, 0], [-1.35, 3.8], [-1.56, 6.5], [-1.31, 8.8], [-1.67, 11.56], [-1.47, 12.36], [-0.68, 12.86],
    [-0.75, 13.67], [-0.46, 14.39], [0.23, 14.59], [0.97, 14.38], [1.28, 13.91], [1.25, 13.55], [1.61, 13.02], [1.34, 12.9],
    [1.24, 12.34], [0.62, 12.36], [0.5, 12.01], [0.96, 11.34], [1.12, 8.4], [0.87, 6.24], [0.71, 0.66], [1.84, 0.3],
    [1.84, 0], [0.08, 0], [-0.22, 5.47], [-0.48, 0.59], [-0.08, 0.3], [-0.08, 0]], 0),
    cut([[-0.7, 11.75], [0.52, 11.95], [1.66, 8.19], [3.5, 7.11], [4.17, 7.42], [4.58, 7.09], [4.42, 6.45], [3.58, 6.2], [0.83, 7.2]], 0.38),
    block(4, 8.2, 1.4, 0, -4, 0, 0x454445));
  moving.push(cut([[-0.56, 0.29], [-0.17, 0.67], [0.59, 0.46], [1.62, -1.72], [3.3, -2.89], [3.95, -2.99], [4.07, -3.66],
    [3.55, -3.94], [2.8, -3.75], [0.56, -2.58], [-0.49, -0.42]], -0.41), block(0.21, 1.64, 0.31, 3.66, -3.51, -0.25, black),
    block(1.27, 0.52, 0.56, 3.84, -4.16, -0.24, black), dye(rod(0.34, 0.34, 1.38, 0, -0.69, 0, 14).rotateX(pi / 2), 0x403c37));
  const arm = made(moving, 'paint'); arm.name = 'hammer'; arm.position.set(0, 11.7, 0);
  const o = group(made(steel, 'paint'), arm);
  o.position.set(-35, -5.24, -37.7);
  return o;
}

function sam() {
  const walls = new Facade(), stone: Parts = [], metal: Parts = [], glass: Parts = [], lamps: Parts = [];
  const tan = 0xc2a68a;
  lobby(walls, metal, museum, 22.9, 0x484c4a, 5.6, 0.44);
  // The 1991 museum and the later galleries share the whole block with the office tower.
  stone.push(block(25, 31.6, 44, -31.7, 11, 12, tan), block(32, 25, 31, -34.4, 10, 8, 0xbaa48e));
  for (const [x, z, w, d, h] of [[19, 6, 59.4, 11.4, 166.1], [12.3, 16.8, 61, 10.2, 178.3], [5.3, 26, 59.7, 8.2, 166.1], [13.7, -16.8, 62.3, 33.6, 66.8]]) {
    const q = rect(w, d, x, z);
    walls.ring(q, 22.9, h, { style: 'glass', colour: 0x66808a, floor: 3.69, bay: 1.63, above: true });
    metal.push(prism(q, h - 0.51, h + 0.2, 0x98a5a7));
    edges(q, (l, put) => {
      for (const u of row(Math.round(l / 5) + 1, l)) metal.push(put(block(0.26, h - 23, 0.37, u, (h + 23) / 2, 0, silver)));
    });
  }
  for (const x of [-12, 0, 12, 24]) vent(metal, x, 66.99, -8, 10, 6);
  edges(museum, (l, put, i) => {
    if (i > 5 && i < 13) return;
    for (const y of [5, 9.6, 14, 18.6, 22.8]) stone.push(put(block(l + 0.25, 0.49, 1.1, 0, y, 0, tan)));
    for (const u of row(Math.max(2, Math.round(l / 5.6) + 1), l)) stone.push(put(block(1.18, 30, 1.2, u, 8, 0, tan)));
  });
  // The street drops about five metres from mid-block to First Avenue.
  for (const x of row(12, 51)) metal.push(block(0.19, 29, 0.61, x - 4, 8.5, -34.6, 0x98a4a1));
  for (const x of row(8, 34)) {
    stone.push(block(3.92, 2.15, 0.38, x + 4.5, -4.09, -34.55, tan));
    metal.push(block(3.74, 1.76, 0.2, x + 4.5, -4.14, -34.71, 0x514d47));
    for (const y of row(8, 1.48)) metal.push(block(3.6, 0.076, 0.22, x + 4.5, y - 4.12, -34.84, 0x797b72));
  }
  glass.push(block(11.6, 6.2, 0.51, -20, -2.38, -34.67, 0x63716b));
  for (const x of [-11, -7, -3, 1]) {
    metal.push(block(3.65, 11.3, 0.18, x, 13.65, -35.25, x < -5 ? 0x993629 : 0x2f5f6a));
    for (const y of [8, 19.3]) metal.push(block(3.9, 0.18, 1.4, x, y, -34.91, dark));
  }
  doors(metal, glass, -20, -34.99, 4, silver, -4.95);
  canopy(metal, lamps, -20, -34.8, 19, 4.2, 0.42, dark);
  metal.push(block(19, 1.2, 0.3, -20, 0.86, -39, dark));
  return group(walls.mesh(), made(stone, 'ashlar'), made(metal, 'paint'), made(glass, 'glass'), lights(lamps, 0xffedd4),
    lettering('SEATTLE ART MUSEUM', 15, 0.95, -20, 0.89, -39.18), hammeringMan());
}

export const DOWNTOWN: Landmark[] = [
  { name: 'Seattle Central Library', lat: 47.606681, lon: -122.332670, look: 238.2, clear: 48, body: [foot], build: library, move: nightLights },
  { name: 'Amazon Spheres', lat: 47.615644, lon: -122.339543, look: 131.5, clear: 32,
    body: [sphereBase], build: spheres, move: nightLights },
  { name: '1201 Third Avenue', high: true, lat: 47.607197, lon: -122.336090, look: 58, clear: 20, body: [thirdBase], build: third, move: nightLights },
  { name: 'Two Union Square', high: true, lat: 47.610432, lon: -122.332059, look: 58, clear: 41, body: [unionBase, service].map(uphill), build: union,
    move(o, t, n) {
      shine(o, n);
      const flag = o.getObjectByName('flag') as THREE.Mesh, v = flag.geometry.getAttribute('position'), rest = flag.userData.flat as Float32Array;
      flag.rotation.y = 0.55 + 0.13 * Math.sin(2 * t);
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i), wave = x * 1.23 - t * 4;
        v.setZ(i, rest[i * 3 + 2] + x * 0.094 * Math.sin(wave));
        v.setY(i, rest[i * 3 + 1] + x * (0.033 * Math.sin(0.7 * wave) - 0.06));
      }
      v.needsUpdate = true;
    } },
  { name: 'U.S. Bank Center', high: true, lat: 47.610409, lon: -122.334558, look: 238.1, clear: 33, body: [bankBase], build: bank, move: nightLights },
  { name: 'Rainier Square Tower', high: true, lat: 47.609152, lon: -122.335218, look: 238.6, clear: 43, body: [rainBase], build: rainier, move: nightLights },
  { name: 'Seattle Tower (1929)', high: true, lat: 47.607688, lon: -122.335457, look: 238.5, clear: 21, body: [rect(36, 32)], build: seattleTower, move: nightLights },
  { name: 'Fairmont Olympic Hotel', lat: 47.608098, lon: -122.333960, look: 328.5, clear: 39, body: [hotelBase], build: olympic, move: nightLights },
  { name: 'Paramount Theatre', lat: 47.613247, lon: -122.331344, look: 328.3, clear: 22, body: [theatre], build: paramount, move: nightLights },
  { name: 'Westlake Center and Westlake Park', lat: 47.611964, lon: -122.337501, look: 148, clear: 44, body: [westBase, rect(33.2, 15.5, 20.1, 24)], build: westlake, move: nightLights },
  { name: 'Old Nordstrom flagship', lat: 47.611305, lon: -122.336623, look: 58.2, clear: 18, body: [store], build: nordstrom, move: nightLights },
  { name: 'Benaroya Hall', lat: 47.608058, lon: -122.337017, look: 58.6, clear: 52, body: [hall, recital, rect(103, 8.2, -0.5, 31.6), rect(24, 5.9, 38.5, -32.5)].map(uphill), build: benaroya, move: nightLights },
  { name: 'Seattle Art Museum and Hammering Man', high: true, lat: 47.607608, lon: -122.338149, look: 238.7, clear: 50, body: [museum, rect(4, 1.4, -35, -37.7)], build: sam,
    move(o, t, n) { shine(o, n); o.getObjectByName('hammer')!.rotation.z = 0.57 * (1 - Math.cos(2 * pi * t / 15)); } },
];
