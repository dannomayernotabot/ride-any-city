import * as THREE from 'three';
import { waterMaterial as lake } from '../scene/water';
import type { Landmark } from './index';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from './kit';

const tau = Math.PI * 2, sides = [-1, 1], iron = 0x293337, cream = 0xd5cbb2;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 12) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * .62)).scale(w, h, d).translate(x, y, z), c);
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - .5) * w);
const shape = (pts: P2[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const beam = (a: P3, b: P3, r: number, c: number, t = r, n = 4) => dye(bar(a, b, r, t, n), c);

// The road tiles supply the running surface. The steel floor and both trusses pivot as one leaf.
function bascule(fremont: boolean) {
  const blue = fremont ? 0x215984 : 0x406660, rim = fremont ? 0x387bae : 0x739087, accent = fremont ? 0xe27c31 : 0x567a71;
  const span = fremont ? 36.85 : 33.2, y = fremont ? 8.12 : 9.12, half = fremont ? 6.75 : 7.48, edge = 9.45;
  const p: Parts = [], base: Parts = [], panes: Parts = [], bulbs: Parts = [], leaf: Parts = [];
  const length = fremont ? 28 : 138;
  leaf.push(block(span - .04, .43, edge * 2, span / 2, -.58, 0, 0x505859));
  for (const s of sides) {
    // Road markings on the grating are visible when the span is up.
    leaf.push(block(span - .14, .018, .089, span / 2, -.356, s * .135, 0xd7a744));
    for (const x of row(5, span - 4)) leaf.push(block(2.78, .018, .111, x + span / 2, -.356, s * 3.19, 0xc2beb3));
  }
  for (const x of row(10, span - .7)) leaf.push(block(.32, .63, 18.98, x + span / 2, -.96, 0, blue));
  for (const s of sides) {
    const a = s * (span + 6), h = y - .6;
    p.push(block(12.9, .48, 18.95, a + s * .41, y - .43, 0, 0x525a59));
    for (const t of sides) {
      const Z = t * half;
      p.push(beam([s * span, y + (fremont ? 3.28 : -.45), Z], [a + s * 6.8, y + .11, Z], .33, blue),
        block(12.95, .29, .4, a + s * .4, y + .05, Z, blue), block(12.92, .12, .15, a + s * .4, y + 1.2, t * 8.92, accent));
      for (const u of row(9, 12.7)) p.push(block(.11, 1.61, .12, a + s * .4 + u, y + .46, t * 8.92, blue));
      if (fremont) for (const u of [0, 4.3, 8.6]) {
        const x = s * (span + u), H = 3.27 - u * .244;
        p.push(block(.34, H, .38, x, y + H / 2, Z, blue), beam([x, y, Z], [x + s * 4.3, y + H - 1.03, Z], .17, accent));
      }
    }
    base.push(prism(rect(14, 25, a), -2, h, 0x898781, rect(13.5, 24.5, a)), block(14.1, .58, 25.1, a, h - .12, 0, 0xb4aa98),
      block(14.3, 1.25, 25.3, a, .19, 0, 0x50534b));
    for (const t of sides) {
      const z = t * 12.4, x = s * (span + 12.8 + length / 2);
      if (fremont) {
        base.push(block(1.6, y + .26, 1.62, x + s * 9, y / 2 - 1, t * 6.9, 0x88857b),
          block(2.3, .7, 9.1, x + s * 9, y - 1.12, t * 4.56, 0xaca897));
      }
      for (const u of [-5, -3.6, 3.6, 5]) base.push(block(.65, h, .51, a + u, h / 2, z, 0xaba393));
      for (const u of row(8, 11.6)) p.push(dye(rod(.25, .23, 4.3, a + u, -1, t * 13.2, 7), 0x53473d));
      for (const b of [.5, 2, 2.85]) p.push(block(13, .32, .24, a, b, t * 13.46, 0x605345));
      p.push(block(length, 1.32, .36, x, y - 1.07, t * 8.9, blue), block(length, .32, 9.38, x, y - .58, t * 4.71, 0x767772));
      for (const b of [-1.7, -.39, .63, 1.2]) p.push(block(length, b < 0 ? .16 : .085, b < 0 ? .65 : .12, x, y + b, t * 9, rim));
      for (const u of row(fremont ? 12 : 45, length - .15)) p.push(block(.115, 1.74, .13, x + u, y + .4, t * 9, blue));
      for (const u of row(fremont ? 2 : 5, length - 11)) {
        const X = x + u, Z = t * 8.8;
        p.push(dye(rod(.12, .068, 7.3, X, y - .45, Z), blue), beam([X, y + 6.8, Z], [X, y + 7.4, Z - t * 2.4], .082, blue),
          block(.44, .16, .97, X, y + 7.38, Z - t * 2.38, iron));
        bulbs.push(block(.36, .09, .8, X, y + 7.26, Z - t * 2.38, 0xffe6b0));
      }
      if (!fremont) for (const u of row(4, 102)) base.push(block(2, y + .9, 2.4, x + u, y / 2 - 1.5, t * 6.6, 0x999688),
        block(2.45, 1.16, 9.2, x + u, y - 2, t * 4.58, 0xada696));
      if (!fremont && (t < 0 || s > 0)) continue;
      const Z = t * (fremont ? 11.14 : 10.4), w = fremont ? 4.46 : 5.6, d = fremont ? 3.08 : 4.8, top = y + (fremont ? s < 0 && t > 0 ? 10.4 : 7.7 : 9.1);
      // Narrow raised panels below a continuous row of lookout windows.
      p.push(block(w, top - y - 1.3, d, a, (top + y) / 2 - 1.05, Z, blue), block(w + .56, .38, d + .56, a, top - 2, Z, rim),
        block(w + .77, .3, d + .77, a, top, Z, accent), block(w + .83, .13, d + .83, a, top + .2, Z, blue),
        prism(rect(w + .7, d + .7, a, Z), top + .24, top + 1.13, blue, rect(w - 2, d - 2, a, Z)), block(w - 1.85, .17, d - 1.85, a, top + 1.18, Z, accent));
      panes.push(block(w - .08, 1.75, d - .08, a, top - 1, Z, 0x71919b));
      for (const v of sides) {
        for (const u of row(6, w)) p.push(block(.12, 1.94, .16, a + u, top - 1, Z + v * d / 2, accent));
        for (const u of row(4, d - .1)) p.push(block(.14, 1.9, .13, a + v * w / 2, top - 1, Z + u, accent));
        for (const u of row(4, w - .34)) p.push(block(.19, top - y - 1.72, .18, a + u, (top + y) / 2 - 1.08, Z + v * d / 2, rim));
        for (const u of row(3, d - .32)) p.push(block(.19, top - y - 1.7, .2, a + v * w / 2, (top + y) / 2 - 1.08, Z + u, rim));
        p.push(block(w + .1, .09, .12, a, top - .54, Z + v * d / 2, blue), block(.13, .09, d + .1, a + v * w / 2, top - .54, Z, blue));
      }
      p.push(block(1, 2.36, .13, a, y + 1.13, Z - t * d / 2, iron), dye(rod(.051, .024, 2.3, a, top + 1.21, Z), iron));
      if (fremont && s < 0 && t > 0) {
        p.push(block(w + .28, .21, d + .28, a, top - 4.71, Z, accent));
        panes.push(block(w + .048, 1.39, d + .04, a, top - 3.69, Z, 0x537c82));
      }
      if (fremont && s > 0 && t < 0) {
        // The cascade of neon in the northwest lookout.
        for (const v of [-.044, .044]) for (let i = 0; i < 23; i++) {
          const at = (j: number): P3 => [a + 1.72 + v + .13 * Math.sin(j * .84), top - .48 - j * .202, Z + d / 2 + .37];
          bulbs.push(beam(at(i), at(i + 1), .03, 0xffcf55));
        }
      }
      bulbs.push(oval(a, top + 3.5, Z, .093, .13, .093, 0xff9a56));
    }
    // Deck lamps and the small signals outboard of the hinges.
    for (const t of sides) {
      const x = s * (span + 10.6), z = t * 7.84;
      p.push(block(.2, 3.27, .19, x, y + 1.36, z, iron), block(.29, .96, .76, x, y + 2.83, z, iron),
        block(.76, 1.11, .67, x, y + .51, z, accent));
      for (const u of [-.187, .187]) bulbs.push(beam([x + s * .14, y + 2.98, z + u], [x + s * .19, y + 2.98, z + u], .131, 0xf04220, .131, 12));
    }
    const z = s * half, at = (i: number, upper: boolean): P3 => {
      const f = i / 8;
      return [f * span, upper ? fremont ? 3.28 : -.45 : -1.33 - (fremont ? 3.03 : 4.65) * (1 - f) ** 2, z];
    };
    for (let i = 0; i <= 8; i++) {
      const b = at(i, false), u = at(i, true);
      leaf.push(beam(b, u, .22, blue), block(.66, .62, .34, u[0], u[1] - .12, z, rim));
      if (i === 8) break;
      leaf.push(beam(b, at(i + 1, false), .33, blue), beam(u, at(i + 1, true), .31, blue),
        beam(i % 2 ? b : u, at(i + 1, !!(i % 2)), .204, accent));
      for (const j of [1, 2, 3]) leaf.push(block(.09, .18, .56, b[0] + span * j / 32, -.56, s * 9.18, accent));
    }
    leaf.push(block(span, .48, .38, span / 2, -.53, s * 9.35, blue), block(span, .13, .14, span / 2, 1.2, s * 9.37, accent));
    for (const v of [.26, .74]) leaf.push(block(span, .07, .08, span / 2, v, s * 9.37, rim));
    for (const x of row(33, span - .21)) leaf.push(block(.072, 1.65, .087, x + span / 2, .45, s * 9.37, blue));
  }
  if (fremont) {
    // The north-bank trail passes below the approach to 34th.
    const start = span + 12.8 + length, end = 161, w = end - start, x = (start + end) / 2;
    base.push(block(w, .84, 18.6, x, y - .84, 0, 0x797a77));
    for (const t of sides) {
      p.push(block(w, .93, .32, x, y - 1.06, t * 8.92, blue), block(w, .105, .147, x, y + 1.26, t * 9, rim));
      for (const u of row(27, w)) p.push(block(.11, 1.8, .134, x + u, y + .38, t * 9, blue));
      for (const a of [96, 120, 144, 160]) base.push(block(1.48, y + 1, 1.67, a, y / 2 - 1.17, t * 6.89, 0x89877e),
        block(1.89, .85, 9.04, a, y - 1.61, t * 4.5, 0x989587));
    }
  }
  const o = group(made(p, 'paint'), made(base, 'concrete'), made(panes, 'glass'), lights(bulbs, 0xffcb86));
  const deck = made(leaf, 'paint');
  for (const s of sides) {
    const hinge = group(s < 0 ? deck : deck.clone().rotateY(Math.PI));
    // A clone shares the material. Keep its uniform by reference too.
    hinge.children[0].userData.flood = deck.userData.flood;
    hinge.position.set(span * s, y, 0);
    hinge.name = s < 0 ? 'south' : 'north';
    o.add(hinge);
  }
  return o;
}
function opening(o: THREE.Object3D, time: number, night: number) {
  const t = time % 168, a = Math.min(1, Math.max(0, (19 - Math.abs(t - 131)) / 14));
  for (const name of ['north', 'south']) o.getObjectByName(name)!.rotation.z = (name === 'north' ? -1 : 1) * 1.29 * a * a * (3 - 2 * a);
  shine(o, night); flood(o, night, 0xffdbb0, .31, 14);
}

// The 46 m suspended span hangs between the cantilevers. The deck climbs south to Queen Anne.
function aurora() {
  const p: Parts = [], piers: Parts = [], lamps: Parts = [], green = 0x517872, pale = 0x799890, dark = 0x345651;
  const grade = (x: number) => 47.25 - .026 * x + Math.max(0, -x - 78) * .019;
  const spans = [-319, -269, -219, -171.5, -72.5, -23, 23, 72.5, 171.5, 219, 269, 319];
  for (const x of spans) {
    const X = Math.abs(x), main = X === 72.5;
    if (X === 23) continue;
    if (main) for (const s of sides) {
      const z = s * 10.56;
      p.push(block(4.26, .46, .72, x, grade(x) - 1.14, z, dark));
      for (const u of row(3, 3.21)) lamps.push(block(.34, .26, .23, x + u, grade(x) - 1.5, z, 0xffb663));
    }
    if (X === 319) piers.push(block(5.1, 6.5, 19.9, x, grade(x) - 4, 0, 0x958f82));
    const h = grade(x) - (main ? 21.5 : 7.3), w = main ? 7 : 3.4;
    for (const s of sides) {
      const z = s * 7;
      piers.push(prism(rect(w + 1, w, x, z), -3, h, 0x958f82, rect(w - .4, w - .66, x, z)),
        block(w + .64, 1.43, w + .57, x, h - .45, z, 0xada899), block(w + 2, 4, w + 2, x, .6, z, 0x757469));
      for (const d of sides) piers.push(block(.42, h - 2, .65, x + d * (w * .5 - .77), h / 2, z + s * (w / 2 - .29), 0xb4ac98));
      p.push(block(w * .55, 1.23, 2.45, x, h + .68, z, dark));
    }
    for (const y of [h - 2, h * .47]) piers.push(block(w - .5, 2.2, 14, x, y, 0, 0xa59e90));
  }
  const bottom = (x: number) => grade(x) - 6.3 - 14.1 * Math.max(0, 1 - Math.abs(Math.abs(x) - 72.5) / (Math.abs(x) > 72.5 ? 99 : 49.5)) ** 1.65;
  for (let i = 1; i < spans.length; i++) {
    const l = spans[i - 1], r = spans[i], n = Math.round((r - l) / 8), angle = Math.atan2(grade(r) - grade(l), r - l);
    const slab = (h: number, d: number, y: number, z: number, c: number) => block((r - l) / Math.cos(angle) + .045, h, d, 0, y, z, c).rotateZ(angle).translate((l + r) / 2, (grade(l) + grade(r)) / 2, 0);
    piers.push(slab(.58, 21.6, -.61, 0, 0x898b86));
    for (const s of sides) {
      p.push(slab(1.18, .55, -1.2, s * 9.68, green), slab(.19, .25, 1.03, s * 10.64, pale), slab(.12, .15, 2.57, s * 10.64, dark));
      for (const x of row(2 * n + 1, r - l - .24)) p.push(block(.11, 3.37, .15, (l + r) / 2 + x, grade((l + r) / 2 + x) + .9, s * 10.64, dark));
      const z = 7 * s, foot = (x: number): P3 => [x, bottom(x), z], top = (x: number): P3 => [x, grade(x) - 1.28, z];
      for (let j = 0; j < n; j++) {
        const a = l + j * (r - l) / n, b = l + (j + 1) * (r - l) / n, left = j % 2 === 0;
        p.push(beam(top(a), top(b), .57, green), beam(foot(a), foot(b), .56, green), beam(top(a), foot(a), .29, dark),
          beam(left ? foot(a) : top(a), left ? top(b) : foot(b), .38, pale), block(1.57, .95, .88, a, bottom(a) + .18, z, green),
          beam(foot(a), [b, bottom(b), -z], .2, dark));
        if (s > 0) p.push(block(.53, 1.03, 20.55, a, grade(a) - 1.32, 0, green), block(.42, .37, 14, a, bottom(a), 0, dark));
      }
    }
  }
  for (const x of row(19, 624)) for (const s of sides) {
    const h = grade(x), z = s * 10.41;
    p.push(dye(rod(.14, .075, 8.65, x, h - .6, z), dark), beam([x, h + 8, z], [x, h + 8.75, z - s * 2.6], .106, green));
    lamps.push(block(.52, .22, 1.04, x, h + 8.69, z - s * 2.67, 0xffe0aa));
  }
  return group(made(p, 'paint'), made(piers, 'concrete'), lights(lamps, 0xffcf91));
}

function legend(text: string, w: number, h: number, x: number, y: number, z: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 95px Georgia'; ctx.textAlign = 'center'; ctx.fillStyle = '#f6e3b7';
  ctx.fillText(text, 512, 97, 990);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, alphaTest: .45 }));
  o.rotation.y = Math.PI; o.position.set(x, y, z);
  return o;
}

// The salvaged aircraft tail boom stands above the corner of 35th and Evanston.
function rocket() {
  const skin: Parts = [], frame: Parts = [], neon: Parts = [], red = 0x9a3427, silver = 0xadb2b2;
  const pod = (x: number, y: number, k: number, a: number) => {
    const turn = (g: THREE.BufferGeometry) => g.scale(k, k, k).translate(x, y, 0).rotateY(a);
    skin.push(turn(lathe([[0, 0], [.13, .06], [.17, .25], [.15, 1.24], [.23, 1.36], [.17, 1.47], [.085, 1.61], [0, 2.18]], silver, 18)));
    for (const v of [.33, .58, .83, 1.08, 1.33]) neon.push(turn(dye(rod(.247, .247, .09, 0, v, 0, 16), 0xff5031)));
  };
  skin.push(lathe([[0, 4.4], [1.05, 4.4], [1.1, 4.6], [.78, 5.7], [.96, 7], [1.18, 9.4], [1.22, 12.8],
    [1.13, 15.1], [.95, 16.54], [.69, 17.68], [.34, 18.61], [.06, 19.08], [0, 19.1]], silver));
  for (const [y, r] of [[4.5, 1.1], [7, .97], [9.4, 1.19], [11.1, 1.21], [12.8, 1.23], [15.1, 1.14], [16.55, .96]]) {
    skin.push(dye(rod(r, r, .065, 0, y, 0, 40), 0x767e82));
    for (const [x, z] of ngon(r, 24)) frame.push(oval(x, y + .03, z, .032, .032, .032, 0x697173, 6));
  }
  for (const [x, z] of ngon(1.178, 8)) {
    const a = Math.atan2(x, z);
    frame.push(dye(new THREE.TorusGeometry(.207, .034, 8, 20).rotateY(a).translate(x, 13.94, z), 0x666563),
      oval(0, 0, 0, .188, .188, .036, 0x263c44).rotateY(a).translate(x, 13.94, z));
  }
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3 + .52;
    const fin = shape([[.72, 5.75], [1.06, 10.2], [1.37, 9.83], [2.79, 5.95], [2.78, 3.6], [2.58, 3.6], [2.18, 4.91]]);
    skin.push(plate(fin, .14, -.07, 0xa3a6a6).rotateY(a));
    frame.push(beam([1.26, 9.94, 0], [2.77, 5.88, 0], .105, red).rotateY(a), block(.22, 2.37, .22, 2.68, 4.72, 0, red).rotateY(a));
    pod(2.75, 5.3, 1, a);
  }
  pod(0, 18.65, .84, 0);
  for (const s of sides) for (const t of sides) {
    const x = 2 * s, z = 2 * t;
    frame.push(block(.22, 5.6, .22, x, .8, z, iron), beam([x, .28, z], [-x, 3.47, z], .09, iron), beam([x, .28, z], [x, 3.47, -z], .09, iron));
  }
  frame.push(block(5.72, .28, 5.72, 0, 3.5, 0, 0x454947), dye(rod(1.38, 1.1, .93, 0, 3.55, 0, 24), iron),
    block(5.53, .76, .15, 0, 3.34, -2.87, red));
  return group(made(skin, 'steel'), made(frame, 'paint'), lights(neon, 0xff3623), legend('DE LIBERTAS QUIRKAS', 5.07, .64, 0, 3.33, -2.96));
}

// Shaped cross sections for coats and trousers. The flutes get deeper toward the loose hem.
function cloth(lines: number[][], c: number, n = 24) {
  const pos: number[] = [], ix: number[] = [];
  lines.forEach(([y, x, z, w, d, f = 0], i) => {
    for (let j = 0; j < n; j++) {
      const a = j * tau / n, k = 1 + f * (Math.cos(7 * a + .27 * y) + .46 * Math.sin(5 * a));
      pos.push(x + w * k * Math.cos(a), y, z + d * k * Math.sin(a));
      const b = i * n + j, t = i * n + (j + 1) % n;
      if (i) ix.push(b - n, b, t, b - n, t, t - n);
      if (j > 0 && j < n - 1) {
        if (!i) ix.push(0, b, t);
        if (i === lines.length - 1) ix.push(i * n, t, b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  return dye(g, c);
}

function lenin() {
  const p: Parts = [], bronze = 0x605747, patina = 0x42483e, lit = 0x82715a, red = 0x992a21;
  const base = [prism(rect(3.18, 2.54), -2, .47, 0x716e64), prism(rect(3.32, 2.67), .46, .61, 0xaaa391)];
  p.push(prism([[-1.44, -.82], [.64, -1.19], [1.45, -.83], [1.4, 1.12], [-1.31, 1.14]], .6, .76, patina));
  for (const s of sides) {
    const z = s * .53, x = s * .34;
    p.push(oval(x, .88, z - .17, .205, .16, .45, patina), cloth([[.91, x, z, .19, .24], [1.1, x, z, .24, .28, .1],
      [1.24, x, z, .2, .25], [1.86, x, z * .53 - .19, .236, .28, .06], [2.73, x * .75, 0, .3, .33]], bronze));
  }
  // The rifles and banners fan out behind the advancing figure.
  for (let i = 0; i < 9; i++) {
    const f = i / 8, x = (f - .5) * 2.42, h = 1.4 + 2.94 * f + .42 * Math.sin(i * 2.7);
    p.push(plate(shape([[x * .57 - .23, .73], [x * .57 + .23, .73], [x + .21, h - .65], [x + .14, h + .1], [x - .12, h - .57]]), .27, .71 + .11 * Math.sin(i * 3), i % 2 ? patina : bronze));
    if (i > 4) p.push(beam([x * .7, 1.36, .84], [x + .25, h + .47, .82], .077, bronze, .044, 8));
  }
  p.push(cloth([[1.76, .11, .3, .81, .57, .096], [2.04, .1, .24, .76, .62, .08], [2.68, 0, .03, .64, .49, .05],
    [3.23, 0, -.07, .55, .43, .032], [3.98, 0, -.16, .68, .5, .016], [4.34, 0, -.16, .68, .39], [4.48, 0, -.19, .28, .29]], bronze, 48),
    beam([0, 4.19, -.15], [0, 4.71, -.29], .29, patina, .22, 12), plate(shape([[-.3, 4.4], [.29, 4.39], [.02, 3.55]]), .19, -.676, patina));
  for (const s of sides) {
    p.push(plate(shape([[0, 3.57], [.38 * s, 4.45], [.56 * s, 4.24], [.36 * s, 4.15], [.49 * s, 4.06]]), .25, -.701, 0x74644e));
    const elbow: P3 = [s * .82, 3.57, -.05], hand: P3 = s > 0 ? [1.01, 2.87, -.53] : [-.26, 3.55, -.78];
    p.push(oval(s * .58, 4.13, -.14, .28, .28, .32, bronze), beam([s * .59, 4.22, -.14], elbow, .271, bronze, .22, 12),
      oval(...elbow, .225, .229, .237, bronze), beam(elbow, hand, .221, bronze, .162, 12), oval(...hand, .149, .19, .157, s > 0 ? red : 0x893c2c));
    for (let i = 0; i < 4; i++) p.push(oval(hand[0] + (i - 1.5) * .06, hand[1] - .082, hand[2] - .093, .045, .119, .072, s > 0 ? red : 0x893c2c, 8));
  }
  for (const s of sides) p.push(beam([s * .32, 4.43, -.39], [s * .054, 3.56, -.709], .049, lit, .015, 9),
    beam([s * .1, 3.04, -.41], [s * .42, 1.83, -.225], .069, patina, .026, 9));
  for (const y of [2.74, 3, 3.24]) p.push(oval(.1, y, -.528, .047, .048, .04, lit));
  const head: Parts = [oval(0, .12, .02, .296, .356, .326, bronze, 28), oval(0, -.053, -.09, .248, .256, .251, bronze, 20),
    beam([0, .11, -.299], [0, -.055, -.383], .045, lit, .065, 10), oval(0, -.219, -.297, .13, .135, .09, patina)];
  for (const s of sides) head.push(oval(.28 * s, .003, -.02, .062, .114, .066, bronze),
    oval(.119 * s, .064, -.293, .097, .031, .027, patina), beam([.03 * s, .096, -.323], [.21 * s, .146, -.221], .046, lit, .033, 8),
    beam([0, -.09, -.346], [s * .182, -.166, -.29], .046, patina, .027, 9), oval(s * .16, -.033, -.243, .086, .078, .068, bronze));
  p.push(join(head).rotateY(.32).rotateX(.08).translate(-.05, 4.77, -.32));
  return group(made(base, 'concrete'), made(p, 'copper'));
}

function interurban() {
  const p: Parts = [], steel: Parts = [], grey = 0x969e9c, dark = 0x646e6c, frame = 0x38504e;
  const face = (x: number, y: number, z: number, k: number, tilt: number) => {
    const q = [oval(0, 0, 0, .115, .145, .119, grey, 14), oval(0, -.059, -.054, .087, .089, .083, grey),
      oval(0, -.019, -.129, .023, .041, .031, grey, 8), oval(0, -.083, -.129, .037, .008, .008, dark, 7)];
    for (const s of sides) q.push(oval(s * .046, .008, -.113, .025, .012, .012, dark, 7), oval(s * .108, 0, 0, .021, .042, .026, grey, 7));
    return join(q).scale(k, k, k).rotateX(tilt).translate(x, y, z);
  };
  for (let i = 0; i < 5; i++) {
    const q: Parts = [], skirt = i === 1 || i === 3, h = [1.69, 1.53, 1.5, 1.59, 1.65][i];
    for (const s of sides) {
      const x = s * .121, z = s * .085;
      q.push(oval(x, .053, z - .069, .084, .063, .162, dark, 9), cloth([[.076, x, z, .077, .083], [.19, x, z, .094, .099, .09],
        [.55, x, z - .054, .09, .096, .06], [.96, s * .096, 0, .111, .137]], grey, 16));
      const a: P3 = [s * (i === 4 ? .284 : .242), h - .55, i === 0 ? .052 : -.057], b: P3 = i === 1 && s === 1 ? [.03, h - .15, -.21] :
        i === 2 ? [s * .148, h - .441, -.334] : i === 3 ? [.12 + s * .126, h - .46, -.252] : i === 4 && s < 0 ? [-.164, h - .69, -.161] : [s * .275, h - .84, -.082];
      q.push(beam([s * .187, h - .237, 0], a, .094, grey, .076, 9), oval(...a, .081, .085, .079, grey, 8),
        beam(a, b, .075, grey, .055, 8), oval(...b, .053, .081, .057, grey, 8));
    }
    q.push(cloth([[skirt ? .28 : .76, 0, 0, skirt ? .272 : .231, .185, .067], [1.01, 0, 0, .2, .16, .045],
      [h - .32, 0, 0, .247, .16, .033], [h - .216, 0, 0, .232, .136], [h - .16, 0, 0, .092, .102]], grey),
      dye(rod(.092, .075, .19, 0, h - .23, 0), dark), face(0, 0, 0, 1, [0, -.13, -.48, -.2, .12][i]).rotateY([.17, -.32, .26, -.44, .13][i]).translate(0, h, -.045));
    if (i === 1 || i === 2) {
      q.push(dye(new THREE.TorusGeometry(.126, .036, 7, 18).rotateX(1.3).translate(0, h - .178, 0), dark));
      q.push(beam([-.046, h - .21, -.137], [-.098, h - .675, -.167], .056, dark, .035, 6));
    }
    if (skirt || i === 2) q.push(oval(0, h + .063, -.009, .13, .112, .128, dark), oval(0, h - .024, .056, .136, .152, .084, dark));
    else q.push(oval(0, h + .096, -.06, i ? .144 : .187, .024, .184, dark), dye(rod(.128, .108, i ? .068 : .112, 0, h + .097, -.042, 16), grey));
    if (i === 0 || i === 4) for (const s of sides) q.push(plate(shape([[s * .057, h - .168], [s * .151, h - .298], [0, h - .644]]), .09, -.171, 0x90938f));
    if (i === 1) q.push(oval(.024, h - .131, -.213, .061, .06, .057, dark, 10));
    if (i === 0) q.push(plate(shape([[-.044, 1.49], [0, 1.12], [.045, 1.49]]), .052, -.178, dark), block(.119, .3, .405, -.284, .642, -.076, dark));
    if (i === 2) for (const s of sides) q.push(block(.176, .216, .03, 0, 0, 0, dark).rotateY(.35 * s).translate(s * .082, h - .415, -.337));
    if (i === 3) q.push(face(.132, 1.492, -.278, .79, .16), oval(.121, 1.26, -.266, .134, .192, .116, grey),
      beam([.12, 1.3, -.3], [-.115, 1.439, -.224], .054, grey), beam([.12, 1.15, -.258], [-.068, 1, -.263], .071, grey));
    if (i === 4) q.push(dye(rod(.112, .146, .245, .282, .42, -.074, 16), dark), dye(new THREE.TorusGeometry(.14, .012, 5, 14, Math.PI).rotateY(1.57).translate(.282, .66, -.074), grey));
    for (const s of sides) {
      q.push(oval(s * .177, h - .289, 0, .103, .115, .117, grey, 9));
      if (!skirt) q.push(beam([s * .125, .199, s * .085 - .079], [s * .128, .553, s * .085 - .145], .012, dark));
    }
    p.push(join(q).rotateY([.38, -.14, -.42, .11, -.24][i]).translate((i - 2) * .862, .21, [.08, .24, -.07, .155, .04][i]));
  }
  p.push(dye(rod(.138, .139, .041, -.47, .638, -.507, 12), dark));
  p.push(oval(-.47, .537, -.31, .133, .154, .304, grey), face(-.47, .716, -.562, .92, .17),
    beam([-.47, .54, -.077], [-.38, .741, .13], .052, grey, .024));
  for (const s of sides) {
    p.push(oval(-.47 + s * .112, .73, -.53, .041, .09, .042, dark));
    for (const z of [-.48, -.137]) p.push(beam([-.47 + s * .08, .53, z], [-.47 + s * .1, .21, z - .074], .049, grey, .036, 8));
    steel.push(block(.094, 2.49, .095, 2.331 * s, 1.43, .23, frame), block(5.38, .097, .092, 0, 2.64, s * .824, frame),
      beam([2.33 * s, 2.08, .23], [1.72 * s, 2.65, .23], .054, frame));
    for (const t of sides) steel.push(beam([2.33 * s, 2.11, .23], [2.33 * s, 2.66, .814 * t], .049, frame));
  }
  for (const x of row(9, 5.28)) steel.push(block(.043, .072, 1.66, x, 2.657, 0, frame));
  steel.push(block(5.29, .084, .093, 0, 2.61, .23, frame), block(4.71, .071, .07, 0, 1.034, .23, frame));
  const shelter = group(made([block(5.26, 2.35, 1.77, 0, -.965, 0, 0x938e81)], 'concrete'), made(steel, 'paint'),
    made(p, 'copper'), made([block(5.35, .036, 1.67, 0, 2.715, 0, 0x879da0)], 'glass'));
  shelter.position.y = .14;
  return group(shelter);
}

// The island between the chambers carries the control tower. Six spill gates lead south to the ladder.
function locks() {
  const stone: Parts = [], p: Parts = [], panes: Parts = [], pools: Parts = [], foam: Parts = [], lamps: Parts = [];
  const green = 0x3c625c, white = 0xcac3ae, rail = 0x8d9489, water = 0x366566;
  for (const [x, z, w, d] of [[0, -2, 266, 13], [0, -38.1, 256, 10.5], [20, 19, 98, 10.6], [13.3, -46.19, 19.6, 6.06]]) {
    stone.push(block(w, 5.6, d, x, .52, z, 0x837f72), block(w + .14, .48, d + .2, x, 3.4, z, 0xb8ac94));
    for (const t of sides) {
      for (const a of row(Math.round(w / 6), w - 2)) {
        const X = x + a, Z = z + t * (d / 2 - .74);
        p.push(dye(rod(.18, .14, .47, X, 3.62, Z), iron), dye(rod(.25, .24, .1, X, 4.04, Z), iron),
          block(.26, 3.24, .22, X, 1.97, Z + t * .89, 0x4f493c));
      }
    }
    for (const u of row(Math.ceil(w / 5.6), w - .8)) p.push(block(.038, .015, d, x + u, 3.645, z, 0x625e52));
    if (w > 90) for (const v of sides) {
      for (const h of [4.1, 4.72]) p.push(block(w - 1, .071, .075, x, h, z + v * (d / 2 - 1.48), green));
      for (const u of row(Math.ceil(w / 3.7), w - 1)) p.push(block(.083, 1.12, .082, x + u, 4.19, z + v * (d / 2 - 1.48), green));
    }
    for (const a of row(Math.round(w / 24), w - 4)) {
      const X = x + a, Z = z + d * .29;
      p.push(dye(rod(.084, .05, 4.4, X, 3.59, Z), green), dye(rod(.24, .15, .18, X, 8.32, Z), green));
      lamps.push(oval(X, 8.12, Z, .191, .27, .191, 0xffebc8, 8));
    }
  }
  for (const [z, w, length, x] of [[-20.68, 24.38, 251.46, 0], [9.08, 9.14, 45.72, 18]]) {
    pools.push(block(length, .15, w, x, 1.59, z, water));
    // A pair of mitre gates folds upstream. Each carries a narrow footway.
    for (const a of w > 10 ? [-127.5, 16, 119.38] : [-4.5, 40.2]) for (const s of sides) {
      const X = a + .164 * w, Z = z + s * (w / 2 + .76);
      p.push(block(1.42, .91, .87, X, 4.04, Z, green), block(1.49, .095, .92, X, 4.52, Z, 0xb68842),
        block(.107, 2.25, .113, X + .45, 4.76, Z, iron), block(.33, .66, .33, X + .45, 5.84, Z, iron));
      lamps.push(block(.23, .19, .38, X + .45, 5.96, Z, 0xf54b32));
      const l = w * .528, along = (g: THREE.BufferGeometry) => g.rotateY(-s * .325).translate(a + .164 * w, 0, z + s * w / 2);
      p.push(along(block(.7, 4.9, l, 0, 1.03, -s * l / 2, green)), along(block(1.97, .23, l, 0, 3.5, -s * l / 2, rail)));
      for (const t of sides) {
        for (const h of [1.26, 2.88, 4.19, 4.71]) p.push(along(block(.107, .118, l, t * (h > 4 ? .88 : .407), h, -s * l / 2, h > 4 ? white : iron)));
        for (const u of row(w > 10 ? 9 : 4, l - .12)) {
          const b = u - s * l / 2;
          p.push(along(block(.17, 3.4, .13, t * .37, 1.74, b, iron)), along(block(.075, 1.17, .074, t * .88, 4.13, b, white)));
        }
      }
    }
  }
  for (const [x, z, w, d, h] of [[57, -1.8, 8.7, 6.9, 8.7], [20.3, -1.8, 7, 4.5, 4.6], [-40, -39.4, 6.5, 3.8, 4.6], [13.3, -46.3, 17.8, 4.7, 4.2]]) {
    const y = 3.63 + h;
    p.push(block(1.17, 2.26, .14, x, 4.76, z - d / 2, green));
    panes.push(block(.81, .95, .075, x, 5.2, z - d / 2 - .064, 0x658387));
    stone.push(block(w, h - 1.67, d, x, 3.58 + (h - 1.67) / 2, z, white), block(w + .68, .32, d + .68, x, y - 1.72, z, 0xaca38f));
    panes.push(block(w, 1.65, d, x, y - .91, z, 0x6e9397));
    p.push(block(w + .82, .24, d + .82, x, y, z, green), prism(rect(w + .66, d + .66, x, z), y + .11, y + 1.43, 0x5c6d60, rect(w - 2.9, .2, x, z)));
    for (const t of sides) {
      for (const u of row(Math.ceil(w), w)) p.push(block(.11, 1.74, .19, x + u, y - .92, z + t * d / 2, white));
      for (const u of row(Math.ceil(d), d)) p.push(block(.19, 1.74, .11, x + t * w / 2, y - .92, z + u, white));
    }
  }
  stone.push(block(10, .74, 72.4, 39, 4.05, 60.27, white));
  for (let i = 0; i < 7; i++) {
    const z = 24 + i * 12;
    stone.push(block(14, 7.4, 2.22, 39, 1.85, z, 0x9d9887), block(14.3, .29, 2.47, 39, 5.51, z, white));
    if (i < 6) {
      p.push(block(.68, 4.1, 9.91, 40, 1.72, z + 6, green));
      pools.push(block(8, .19, 9.84, 44.34, 2.72, z + 6, water), block(14.56, .2, 9.84, 0, 0, z + 6, 0x71a3a0).rotateZ(.184).translate(32.62, 1.47, 0));
      for (let j = 0; j < 17; j++) foam.push(oval(25.9 + Math.sin(j * 5) * 1.42, .24, z + 1.3 + j * .56, .8 + .6 * Math.cos(j), .23, .53, 0xc2d7cd, 6));
    }
  }
  for (const x of [34.24, 43.76]) {
    for (const h of [4.96, 5.56]) p.push(block(.1, .093, 72, x, h, 60, white));
    for (const z of row(32, 72)) p.push(block(.09, 1.16, .09, x, 4.99, z + 60, white));
  }
  for (let i = 0; i < 21; i++) {
    const x = 5.5 + i * 2.42, y = .34 + i * .139;
    stone.push(block(.31, y + 1.3, 4.9, x, (y - .7) / 2, 99.1, white));
    for (const s of sides) stone.push(block(2.45, y + 2.1, .58, x + 1.21, (y - .5) / 2, 99.1 + s * 2.67, 0x959385));
    pools.push(block(2.41, .22, 4.88, x + 1.24, y, 99.1, 0x508083));
    foam.push(block(.39, .12, 3.65, x - .21, y + .11, 99.1, 0xb9d9d6));
  }
  // Rail over the downstream pools. The low end is open to the salt water.
  for (const s of sides) {
    const z = 99.1 + 2.67 * s;
    for (const h of [1.58, 2.19]) p.push(beam([5.55, h, z], [56.3, h + 2.89, z], .061, green));
    for (let j = 0; j <= 21; j++) p.push(block(.086, 1.14, .09, 5.6 + j * 2.41, 1.64 + j * .137, z, green));
  }
  for (const x of [10, 26, 42]) {
    stone.push(block(1.28, .23, 6.1, x, 1.49 + (x - 5) * .057, 99.1, white));
    for (const s of sides) p.push(block(.094, .11, 5.49, x + s * .56, 2.11 + (x - 5) * .057, 99.1, green));
  }
  // The same water as in the canal, but as calm as it gets (a quarter in the last number), and far from any shore, so that no surf runs over it.
  const surface = join(pools), col = surface.getAttribute('color'), tint = new THREE.BufferAttribute(new Float32Array(col.count * 4), 4);
  for (let i = 0; i < col.count; i++) tint.setXYZW(i, col.getX(i) ** .455, col.getY(i) ** .455, col.getZ(i) ** .455, .25);
  surface.setAttribute('tint', tint); surface.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(col.count * 2).fill(99), 2));
  const material = lake(), compile = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'lock water';
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + shader.fragmentShader;
  };
  const flow = made(foam, 'paint'); flow.name = 'outflow';
  return group(made(stone, 'concrete'), made(p, 'paint'), made(panes, 'glass'), new THREE.Mesh(surface, material), flow, lights(lamps, 0xffdb9d));
}

// Three lots on the northeast side of Ballard Avenue. Recessed doors sit between the display windows.
const lots = [[-11.17, 8.48, 28.26, 17, 0x884637], [0, 13.78, 28, 17, 0x994e3b], [14.01, 13.94, 26.83, 12.6, 0x784032]];
function avenue() {
  const walls = new Facade(), brick: Parts = [], trim: Parts = [], wood: Parts = [], panes: Parts = [], ironwork: Parts = [], lamps: Parts = [];
  for (const [i, [x, w, d, h, c]] of lots.entries()) {
    const z = -14, lintel = i === 1 ? 4.85 : 4.36, colour = [0x20423f, 0x443831, 0x343d46][i], bay = w / (i ? 5 : 3);
    const lot = rect(w, d, x, z + d / 2);
    walls.ring(lot, lintel, h - 1.15, { style: i === 2 ? 'loft' : 'brick', colour: c, above: true, bay, floor: 3.78, seed: .31 + i * .22 });
    walls.ring(lot, 0, lintel, { style: 'brick', colour: c, bay: 3.8, floor: 4.4, skip: [0] });
    brick.push(prism(lot, -2, .22, 0x695543), prism(lot, h - 1.16, h, c), block(w, lintel, .3, x, lintel / 2, z + 1.31, 0x302921));
    ironwork.push(block(w - .51, .13, d - .58, x, h + .04, z + d / 2, 0x575758));
    for (const a of row(3, w - 3)) {
      brick.push(block(.74, 1.86, .92, x + a, h + .82, 9.85, c));
      trim.push(block(.88, .14, 1.12, x + a, h + 1.75, 9.85, cream));
    }
    // Cast iron fire escape to the alley. A small landing outside each upper window.
    const rear = z + d;
    for (const u of sides) ironwork.push(dye(rod(.071, .071, h + .14, x + u * (w / 2 - .19), 0, rear + .18, 7), iron));
    if (i !== 2) {
      for (const b of [lintel + .47, lintel + 4.14, lintel + 7.83]) {
        ironwork.push(block(4.1, .13, 1.28, x, b, rear + .61, iron), block(4.1, .08, .07, x, b + 1, rear + 1.22, iron));
        for (const u of row(14, 4.02)) ironwork.push(block(.035, 1, .037, x + u, b + .5, rear + 1.22, iron));
        for (const u of sides) ironwork.push(beam([x + u * 1.86, b - 1.24, rear], [x + u * 1.86, b, rear + 1.22], .062, iron));
      }
      for (const u of sides) ironwork.push(block(.067, h - 3.8, .072, x + .36 * u, h / 2 + 1.9, rear + 1.33, iron));
      for (const y of row(37, h - 4.08)) ironwork.push(block(.75, .036, .043, x, y + h / 2 + 1.89, rear + 1.33, iron));
    }
    const stone = i === 2 ? 0xb09777 : 0xc7ad87;
    for (const [y, depth, height] of [[lintel, .65, .26], [lintel + .28, .4, .18], [h - 1, .35, .19], [h - .44, .56, .19], [h - .14, .82, .255]])
      trim.push(block(w + .04, height, depth, x, y, z - .14, stone));
    for (const a of row(Math.round(w * 2.5), w - .45)) trim.push(block(.18, .28, .41, x + a, h - .68, z - .185, stone));
    for (const a of row(i ? 6 : 4, w - .42)) {
      brick.push(block(.41, h - lintel - .96, .31, x + a, (h + lintel - .96) / 2, z - .075, c));
      trim.push(block(.51, .29, .46, x + a, h - 1.22, z - .203, stone));
    }
    for (const a of row(i ? 5 : 3, w - bay)) {
      const X = x + a, floors = i === 2 ? 2 : 3;
      for (let j = 0; j < floors; j++) {
        const y = lintel + (h - 1.15 - lintel) / floors * (j + .21);
        trim.push(block(bay * .74, .153, .372, X, y, z - .12, stone));
        if (i < 2) {
          const band = new THREE.Shape(), r = bay * .366;
          band.moveTo(-r, 0); band.quadraticCurveTo(0, .48, r, 0); band.lineTo(r, .238); band.quadraticCurveTo(0, .78, -r, .238);
          brick.push(plate(band, .22, z - .205, 0x703a2b).translate(X, y + 2.23, 0));
          trim.push(block(.205, .32, .29, X, y + 2.59, z - .106, stone));
        }
      }
    }
    for (const t of sides) {
      const X = x + t * (w / 4 + .5), span = w / 2 - 1.38;
      brick.push(block(.46, lintel, .83, x + t * (w / 2 - .23), lintel / 2, z + .14, c));
      wood.push(block(span, .52, .37, X, .49, z + .16, colour), block(.14, 3.67, 1.14, x + t * .906, 1.96, z + .55, colour));
      panes.push(block(span, 3.02, .062, X, 2.18, z + .16, 0x647d81));
      for (const a of row(i ? 5 : 3, span)) wood.push(block(.073, 3.14, .14, X + a, 2.156, z + .071, colour));
      for (const u of row(i ? 15 : 8, span - .05)) wood.push(block(.041, .63, .105, X + u, 3.28, z - .037, stone));
      wood.push(block(span + .16, .164, .25, X, .44, z - .13, colour));
      for (const y of [.71, 2.95, 3.58]) wood.push(block(span + .18, .116, .22, X, y, z + .021, colour));
      trim.push(block(span + .26, .16, .37, X, .65, z - .058, stone));
      ironwork.push(block(.043, .4, .081, x + t * .12, 1.22, z + .833, 0xab905b));
      lamps.push(oval(x + t * 1.21, 3.12, z - .216, .111, .168, .111, 0xffd799));
      ironwork.push(block(.062, .078, .42, x + t * 1.21, 3.31, z - .121, iron));
    }
    wood.push(block(1.88, 3.64, .18, x, 1.9, z + 1.04, colour), block(w - .53, lintel - 3.61, .62, x, (lintel + 3.61) / 2, z + .13, colour));
    for (const s of sides) panes.push(block(.698, 2.22, .062, x + s * .42, 1.7, z + .935, 0x567477));
    if (i) {
      for (const u of row(i === 2 ? 6 : 8, w - 1.72)) {
        wood.push(block(1.39, .34, .068, x + u, 4.026, z - .196, 0x292820));
        trim.push(block(1.25, .226, .069, x + u, 4.024, z - .201, stone));
      }
      const awning = i === 1 ? 0x38594e : 0x79362c;
      wood.push(block(w - .93, .094, 1.85, 0, 0, 0, awning).rotateX(-.338).translate(x, 3.48, z - .83), block(w - .91, .264, .086, x, 3.07, z - 1.69, awning));
      for (const t of sides) {
        const X = x + t * (w / 2 - 1.19);
        wood.push(block(1.07, .48, .61, X, .38, z - .48, 0x6e4e36));
        for (const v of [-.14, .14]) ironwork.push(block(1.1, .054, .65, X, .38 + v, z - .48, iron));
        for (let j = 0; j < 17; j++) {
          const a = j * 2.4, dx = .42 * Math.cos(a), dz = .2 * Math.sin(a);
          wood.push(beam([X + dx * .73, .55, z - .48 + dz * .7], [X + dx * 1.4, .89 + .28 * Math.cos(j), z - .48 + dz * 2], .107, j % 2 ? 0x445932 : 0x6a703c, .012));
        }
      }
      for (const u of row(5, w - 1.16)) ironwork.push(beam([x + u, 2.87, z], [x + u, 3.11, z - 1.67], .036, iron));
    }
  }
  return group(walls.mesh(), made(brick, 'brick'), made(trim, 'stone'), made(wood, 'wood'), made(panes, 'glass'), made(ironwork, 'paint'),
    lights(lamps, 0xffcd85), legend('BALLARD INN', 5.74, .63, -11.17, 3.94, -14.197));
}

// The public dock by the terminal. Flared bows, wheelhouses, booms, stabilizers and net drums.
function terminal() {
  const dock: Parts = [], paint: Parts = [], glass: Parts = [], steel: Parts = [], lamps: Parts = [], timber = 0x71604c;
  dock.push(block(4.3, .68, 99, 0, .72, 0, timber), block(69, .74, 4.4, 0, .75, 47.66, timber));
  for (const s of sides) {
    dock.push(block(.17, .22, 98.96, 2.09 * s, 1.13, 0, 0xb3a285));
    for (const z of row(14, 97.88)) dock.push(dye(rod(.28, .24, 4.3, s * 2.44, -1.5, z, 10), 0x493c2f), dye(rod(.273, .056, .23, s * 2.44, 2.79, z, 10), cream));
  }
  for (const x of row(10, 67.1)) {
    dock.push(dye(rod(.31, .27, 3.57, x, -1.44, 45.61, 9), 0x544436), dye(rod(.29, .04, .24, x, 2.12, 45.61), cream));
    steel.push(block(.43, .15, .29, x, 1.17, 46.11, iron));
  }
  const boats = [[-1, -34, 1.11, 0x25495a], [-1, -3, .85, 0x793629], [-1, 27, 1.05, 0x325751],
    [1, -29, 1.25, 0x303a42], [1, 5, 1, 0x9f4d34], [1, 31, .72, 0x3b586e]];
  for (const [i, [s, z, k, c]] of boats.entries()) {
    const hull: Parts = [], panes: Parts = [], rig: Parts = [], lit: Parts = [], turn = i % 3 === 1 ? Math.PI : 0;
    const line = (r: number, a: number, b: number): P2[] => [[0, -a], [1.41 * r, -a + 1.12], [2.89 * r, -a + 3.33],
      [3.42 * r, -a + 6.64], [3.45 * r, b - 2.65], [3.13 * r, b - .45], [2.65 * r, b], [-2.65 * r, b], [-3.13 * r, b - .45],
      [-3.45 * r, b - 2.65], [-3.42 * r, -a + 6.64], [-2.89 * r, -a + 3.33], [-1.41 * r, -a + 1.12]];
    hull.push(prism(line(.68, 10, 10.6), -1.24, .32, 0x743125, line(.95, 11.31, 11.08)),
      prism(line(.95, 11.31, 11.08), .316, 2.18, c, line(1, 12.46, 11.2)), prism(line(1.02, 12.51, 11.25), 2.12, 2.31, 0x262e30),
      prism(line(.98, 12.4, 11.12), 2.3, 2.37, 0x918473), block(5.31, 2.24, 6.64, 0, 3.42, -3.23, cream),
      block(5.72, .22, 7.12, 0, 4.56, -3.18, c), block(4.6, .83, 3.76, 0, 4.95, -4.3, 0xe5deca),
      block(5.34, .26, 4.64, 0, 6.49, -4.42, c), block(5.27, .14, 4.54, 0, 6.68, -4.42, cream));
    panes.push(prism(rect(4.53, 3.73, 0, -4.3), 5.31, 6.4, 0x45636a, rect(4.89, 4.21, 0, -4.44)));
    for (const t of sides) {
      for (const x of row(6, 4.51)) hull.push(beam([x, 5.29, -4.3 + t * 1.87], [x * 1.079, 6.42, -4.44 + t * 2.11], .069, cream));
      for (const x of row(4, 3.7)) hull.push(beam([t * 2.27, 5.29, -4.3 + x], [t * 2.46, 6.4, -4.44 + x * 1.14], .067, cream));
      for (const v of [-5.5, -3.97, -2.46, -.95]) panes.push(block(.07, .81, .99, t * 2.663, 3.69, v, 0x334954));
      for (const u of row(5, 12)) rig.push(dye(new THREE.TorusGeometry(.42, .124, 6, 14).rotateY(Math.PI / 2).translate(t * 3.45, 1.64, u + 1.9), 0x252926));
      const mast: P3 = [t * 1.6, 11.64, 1.64], boom: P3 = [t * 2.54, 7 + i * .6, 8.46];
      rig.push(beam([t * 1.74, 2.3, 1.64], mast, .169, cream, .112, 8), beam([t * 1.74, 3.52, 1.64], boom, .114, 0xbe833e, .091, 7),
        beam(mast, boom, .028, iron), beam(mast, [0, 8, -4], .028, iron), beam(boom, [t * 2.54, 2.37, 8.46], .024, iron),
        beam([t * 3.24, 3.18, 9], [t * 3.24, 3.18, -5.64], .052, cream), beam([t * 3.24, 3.18, -5.64], [0, 3.33, -12.18], .047, cream));
      for (const u of [.17, .43, .71, 1]) {
        const X = t * 3.24 * (1 - u), Z = -5.64 - 6.54 * u;
        rig.push(beam([X, 2.28, Z], [X, 3.18 + u * .15, Z], .049, cream));
      }
      hull.push(beam([t * 2.65, 2.36, -6.81], [t * .04, 2.51, -12.31], .136, c));
      for (const u of row(9, 14.65)) rig.push(block(.053, .87, .057, t * 3.24, 2.76, u + 1.68, cream));
      for (let j = 0; j < 3; j++) hull.push(oval(t * 2.98, 2.76, 5 + j * .69, .3, .398, .3, j === 2 ? cream : 0xd46623, 8));
      lit.push(oval(...mast, .144, .125, .144, 0xffe2af, 7));
      hull.push(beam([t * 1.8, 3.49, 4], [t * 1.65, 3.49, 4], 1.14, 0x596361, 1.14, 16), block(.24, 1.52, 1, t * 1.74, 2.99, 4, c));
    }
    for (const t of sides) {
      const X = t * 3.43;
      rig.push(beam([X, 1.99, -5.86], [X, 1.99, 8.47], .074, cream),
        beam([X, 1.99, -5.86], [t * 2.91, 1.99, -9], .074, cream),
        beam([t * 2.91, 1.99, -9], [t * 1.41, 1.99, -11.27], .074, cream),
        beam([t * 1.41, 1.99, -11.27], [0, 1.99, -12.39], .074, cream));
    }
    rig.push(dye(new THREE.TorusGeometry(.47, .11, 7, 20).translate(.85, 3.54, -6.63), 0xd65520),
      block(1.57, .84, .14, -.89, 3.52, -6.563, c), block(.12, 7.4, .12, 0, 8.21, 1.65, cream));
    for (const s of sides) for (const x of row(4, 2.8)) rig.push(beam([x, 11.57, 1.6], [s * 1.57, 8.52, 1.6], .021, iron));
    hull.push(beam([-1.75, 3.49, 4], [1.75, 3.49, 4], .88, 0x636c59, .88, 16), dye(rod(.42, .44, 2.9, 0, 4.53, -.96, 12), iron),
      dye(rod(.46, .46, .62, 0, 6.31, -.96, 12), c));
    rig.push(block(4.38, .19, .19, 0, 11.58, 1.64, cream), dye(rod(.103, .05, 3.22, 0, 6.66, -4.1), cream), block(1.63, .24, .27, 0, 8, -4.1, cream));
    const at = (q: Parts) => join(q).scale(k, k, k).rotateY(turn).translate((3.45 + k * 3.56) * s, 0, z);
    paint.push(at(hull)); glass.push(at(panes)); steel.push(at(rig)); lamps.push(at(lit));
    for (const t of sides) dock.push(beam([2 * s, 1.14, z + t * 11 * k], [4.38 * s, 2.3 * k, z + t * 7 * k], .046, 0x918676));
  }
  const fleet = group(made(paint, 'paint'), made(glass, 'glass'), made(steel, 'copper'), lights(lamps, 0xffd192));
  fleet.name = 'fleet';
  return group(made(dock, 'wood'), fleet);
}

// Floating homes on the Eastlake shore, with a shared walk on the landward end.
const floats = [[-10.88, 9.3, 12.1, 0x9c4938], [0, 8, 12, 0xb29569], [10.14, 8.1, 10.5, 0x547575]];
function houseboats() {
  const walls = new Facade(), p: Parts = [], roof: Parts = [], glass: Parts = [], metal: Parts = [], lamps: Parts = [];
  p.push(block(34, .55, 1.57, 0, .54, 7.38, 0x7d6a50));
  for (const [i, [x, w, d, c]] of floats.entries()) {
    const z = 5.9 - d, y = i === 1 ? 5.99 : 4.15, a = w / 2, wood = i ? 0xcdc1a4 : 0xe5d9bd;
    p.push(block(w + .62, .91, d + 2.87, x, .25, z + d / 2 - .57, 0x514941), block(w + .82, .18, d + 2.91, x, .73, z + d / 2 - .57, 0x998267));
    walls.ring(rect(w, d, x, z + d / 2), .8, y, { style: 'plaster', colour: c, floor: 2.76, above: true, bay: 2.4, skip: [0], seed: .2 * i });
    const peak = i === 2 ? .74 : 2.18, gable = shape([[-a, 0], [a, 0], [i === 2 ? a : 0, peak]]);
    for (const b of [z, 5.75]) p.push(plate(gable, .17, b, c).translate(x, y, 0));
    for (const t of sides) {
      const pitch = Math.atan2(peak, a), length = (a + .57) / Math.cos(pitch);
      if (i < 2) {
        roof.push(block(length, .177, d + 1.34, 0, 0, 0, 0x494d4e).rotateZ(-t * pitch).translate(x + t * (a + .57) / 2, y + peak / 2 - .075, z + d / 2));
        p.push(block(length + .05, .21, .154, 0, 0, 0, wood).rotateZ(-t * pitch).translate(x + t * (a + .57) / 2, y + peak / 2 - .1, z - .67));
      }
      p.push(block(.178, y - .68, .185, x + t * (a - .06), y / 2 + .39, z, wood),
        block(w + .58, .12, .09, x, 1.89, z - 1.84, 0x745744).translate(0, t === 1 ? 0 : -.56, 0));
      metal.push(dye(rod(.144, .14, 3.32, x + t * (a + .19), -.65, z - 1.8), iron));
      for (const v of [.23, .54]) metal.push(dye(new THREE.TorusGeometry(.31, .094, 6, 12).rotateY(1.57).translate(x + t * (a + .41), .47, z + v * d), iron));
    }
    if (i === 2) {
      roof.push(block(w + 1, .22, d + 1.48, 0, 0, 0, 0x384d51).rotateZ(.092).translate(x, y + .46, z + d / 2));
      p.push(block(.18, .76, d, x + a - .09, y + .35, z + d / 2, c));
    }
    p.push(block(w, .18, d, x, y - .067, z + d / 2, wood));
    p.push(block(w, y - .8, .21, x, y / 2 + .39, z + .29, c));
    if (i < 2) {
      glass.push(block(1.48, .76, .117, x, y + .66, z - .037, 0x65818c));
      for (const t of [-1, 0, 1]) p.push(block(.096, .86, .17, x + t * .74, y + .66, z - .096, wood));
      for (const t of sides) p.push(block(1.74, .098, .23, x, y + .66 + t * .39, z - .097, wood));
    }
    // The kitchen doors open onto the common float.
    for (const v of row(3, w - .92)) {
      p.push(block(.095, 1.01, .105, x + v, 1.32, 7.92, wood));
      metal.push(block(.162, .08, .16, x + v, 1.82, 7.92, iron));
    }
    p.push(block(w - .84, .085, .094, x, 1.72, 7.92, wood));
    const entry = x + (i === 1 ? 0 : w / 3);
    p.push(block(1.38, 2.38, .14, entry, 1.98, 5.995, wood), block(1.08, 2.19, .09, entry, 1.91, 6.099, i === 1 ? 0x864031 : 0x33514c),
      block(1.82, .135, .88, entry, 3.27, 6.25, wood));
    glass.push(block(.74, 1.06, .052, entry, 2.25, 6.155, 0x6d9193));
    for (const t of sides) p.push(beam([entry + .59 * t, 2.91, 6.06], [entry + .59 * t, 3.27, 6.54], .052, wood));
    if (i < 2) {
      metal.push(dye(new THREE.TorusGeometry(.37, .058, 6, 24).translate(x, y + .72, 5.96), wood));
      glass.push(beam([x, y + .72, 5.88], [x, y + .72, 5.97], .35, 0x486772, .35, 24));
      for (const t of sides) p.push(block((a + .57) / Math.cos(Math.atan2(peak, a)), .215, .145, 0, 0, 0, wood).rotateZ(-t * Math.atan2(peak, a)).translate(x + t * (a + .57) / 2, y + peak / 2 - .1, 6.58));
    }
    const door = x + (i === 1 ? 0 : (i ? 1 : -1) * (w - .84) * .4);
    p.push(block((w - .84) / 5, 2.41, .11, door, 2, z - .052, i === 2 ? 0x8d4231 : 0x335455),
      block(w - .76, .13, .168, x, 2.82, z - .053, wood), block(w - .74, .39, .16, x, 1.18, z - .04, c));
    glass.push(block(.85, 1.36, .047, door, 2.11, z - .118, 0x68818a));
    metal.push(oval(door + .48, 1.74, z - .18, .064, .065, .069, 0xc0a462, 8));
    for (const t of sides) {
      const X = x + (a - .54) * t;
      p.push(dye(rod(.23, .32, .49, X, .79, z - .86, 12), 0x9c5031));
      for (let j = 0; j < 18; j++) {
        const u = Math.sin(j * 2.4), v = Math.cos(j * 2.4);
        p.push(beam([X, 1.21, z - .86], [X + u * .45, 1.52 + .31 * v * v, z - .86 + v * .4], .094, j % 3 ? 0x496439 : 0x758352, .015));
      }
    }
    for (const u of row(6, w - .84)) {
      p.push(block(.102, 2.79, .13, x + u, 2.32, z, wood));
      if (i === 1) p.push(block(.107, 1.96, .12, x + u, 4.74, z, wood));
    }
    for (const h of i === 1 ? [1.05, 3.26, 3.79, 5.61] : [1.05, 3.52]) p.push(block(w - .73, .133, .27, x, h, z, wood));
    glass.push(block(w - .84, i === 1 ? 2.21 : 2.46, .079, x, i === 1 ? 2.16 : 2.28, z + .077, 0x79999c));
    if (i === 1) glass.push(block(w - .84, 1.78, .079, x, 4.72, z + .077, 0x79999c));
    for (const u of row(9, w + .44)) p.push(block(.065, 1.11, .07, x + u, 1.36, z - 1.84, wood));
    metal.push(dye(rod(.155, .155, 2.7, x - 1.78, y + .44, z + 3.2), iron), dye(rod(.275, .219, .14, x - 1.78, y + 3.09, z + 3.2), iron));
    lamps.push(oval(x + a - .21, 2.84, z - .12, .107, .178, .127, 0xffcd86, 8));
  }
  return group(walls.mesh(), made(p, 'wood'), made(glass, 'glass'), made(roof, 'slate'), made(metal, 'paint'), lights(lamps, 0xffd793));
}

const seats = [-16, -10, -5, 10, 15, 20], viewers = [2.1, 14];
const terrace = [ngon(2.52, 32), rect(44, .38, 2, 10), ...seats.map(x => rect(1.9, .65, x, 4.7)), ...viewers.map(x => ngon(.35, 12, 0, x, 9))];
function overlook() {
  const stone: Parts = [], rail: Parts = [], wood: Parts = [], metal: Parts = [], grey = 0x70797b;
  stone.push(block(44, 1.6, .38, 2, -.54, 10, 0xa7a294), block(44, .07, .42, 2, .285, 10, 0xccc5b4),
    block(44, .2, .44, 2, -.1, 9.58, 0x847f78), block(44, .21, .32, 2, -.1, 4.76, 0xb6ab98));
  for (const y of [.45, 1.22]) rail.push(beam([-20, y, 10], [24, y, 10], y > 1 ? .032 : .019, grey, undefined, 10));
  for (const [i, x] of row(353, 44).entries()) {
    const post = !(i % 16), r = post ? .044 : .023;
    rail.push(block(r, post ? .9 : .77, r, x + 2, post ? .77 : .835, 10, grey));
    if (i % 16 === 1) for (const y of [.59, 1.08]) rail.push(block(.25, .025, .025, x + 2, y, 10, grey));
  }
  for (const x of seats) {
    stone.push(block(2.1, .2, 1.04, x, -.1, 4.38, 0xb6ab98));
    for (let i = 0; i < 5; i++) wood.push(block(1.88, .045, .091, x, .43, 4.52 + i * .1, 0xb6a27c),
      block(1.88, .084, .044, x, .51 + i * .094, 4.49 - i * .022, 0xab936d));
    for (const s of sides) {
      const a = x + s * .8;
      for (const z of [4.54, 4.94]) rail.push(block(.052, .42, .06, a, .2, z, iron));
      rail.push(beam([a, .39, 4.5], [a, .96, 4.37], .034, iron), block(.058, .048, .56, a, .39, 4.72, iron),
        beam([a, .67, 4.44], [a, .65, 4.95], .024, iron), beam([a, .65, 4.95], [a, .41, 4.94], .024, iron));
    }
  }
  for (const x of viewers) {
    rail.push(dye(rod(.34, .28, .1, x, 0, 9, 24), iron), dye(rod(.11, .078, 1.13, x, .09, 9, 16), iron));
    metal.push(oval(x, 1.39, 9, .21, .27, .15, 0xa8aeab, 20), block(.14, .23, .08, x, 1.19, 8.88, grey));
    rail.push(block(.06, .014, .01, x, 1.23, 8.835, iron));
    for (const s of sides) {
      const a = x + s * .23;
      metal.push(beam([a, 1.38, 9], [x + s * .1, 1.1, 9], .035, grey), beam([a, 1.38, 9], [x, 1.38, 9], .05, grey));
      rail.push(beam([x + s * .055, 1.48, 8.82], [x + s * .055, 1.48, 9.16], .039, iron, .05, 12));
    }
  }
  return group(made([block(44, .3, 4.45, 2, -.15, 7.14, 0x976754)], 'brick'), made(stone, 'concrete'), made(rail, 'paint'), made(wood, 'wood'), made(metal, 'steel'));
}

// Changing Form. The four throats meet inside along the bisectors of the openings.
function kerry() {
  const steel: Parts = [], plinth: Parts = [], c = 0x492e24;
  for (const [r, y, a] of [[2.52, .17, -2], [2.27, .31, .16], [2.02, .45, .3]]) plinth.push(dye(rod(r, r, y - a, 0, a, 0, 72), 0x874532));
  for (const top of [false, true]) {
    const y = top ? 3.692 : 1.535, h = top ? 1.23 : 1.09, w = top ? .914 : .949, d = .675, n = 112;
    const pos: number[] = [], indices: number[] = [];
    for (let face = 0; face < 4; face++) {
      const s = face < 2 ? 1 : -1, side = face % 2, start = pos.length / 3;
      for (let j = 0; j <= n; j++) {
        const a = tau * j / n, u = Math.cos(a), v = Math.sin(a);
        const point = (x: number, b: number, z: number) => pos.push(s * w * (side ? z : x), y + h * b, s * d * (side ? -x : z));
        // A rounded outer edge and a rolled lip around each opening.
        const power = top ? 3.08 : 6.8, k = top ? .64 : .762;
        const depth = (x: number, b: number) => Math.max(0, 1 - Math.abs(x) ** power - Math.abs(b) ** power) ** (1 / power);
        point(u * k, v * k, Math.abs(u) * k);
        for (const [r, l] of [[k, .46], [k, .8], [k + .008, .92], [k + .032, .98], [k + .076, 1]]) {
          const z = depth(u * r, v * r);
          point(u * r, v * r, Math.abs(u) * k * (1 - l) + z * l);
        }
        const border = (2 * Math.abs(u) ** power + Math.abs(v) ** power) ** (-1 / power);
        for (let j = 1; j <= 6; j++) {
          const r = k + .076 + (border - k - .076) * j / 6;
          point(u * r, v * r, j === 6 ? Math.abs(u) * border : depth(u * r, v * r));
        }
        if (j) for (let i = 0; i < 11; i++) {
          const b = start + j * 12 + i;
          indices.push(b - 12, b - 11, b, b, b - 11, b + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(indices); g.computeVertexNormals();
    steel.push(dye(g, c));
  }
  steel.push(block(.46, .12, .162, 0, .597, -.578, 0x97764a));
  return group(overlook(), made(plinth, 'brick'), made(steel, 'copper'));
}

// West to east, KIRO, KOMO and KING. The stations stand several blocks apart.
const towers = [[-206.4, -120.7, 185.3, -13.9], [0, 0, 169.5, 0], [229.4, 30.9, 173.7, -10.3]];
function broadcasts() {
  const p: Parts = [], lamps: Parts = [], base: Parts = [], rust = 0x9c4437, pale = 0xccc7ba;
  for (const [i, [x, z, high, y]] of towers.entries()) {
    const n = [19, 20, 18][i], h = high - [31, 30, 40][i], at = (j: number) => y + j * h / n;
    const corner = (j: number, k: number): P3 => {
      const w = 1.24 + (7.9 + i * .38) * (1 - j / n) ** 1.7;
      return [x + (k % 4 < 2 ? -w : w), at(j), z + ((k + 1) % 4 < 2 ? -w : w)];
    };
    for (let j = 0; j < n; j++) {
      const c = Math.floor((j + .5) * 7 / n) % 2 ? pale : rust;
      for (let k = 0; k < 4; k++) {
        const a = corner(j, k), b = corner(j, k + 1), u = corner(j + 1, k), v = corner(j + 1, k + 1);
        p.push(beam(a, u, .376 - .15 * j / n, c), beam(a, v, .139, c), beam(b, u, .139, c), beam(u, v, .188, c));
        if (j === 0) base.push(block(2.3, 6, 2.3, a[0], y - 2.39, a[2], 0x847f74));
        if ((j + 1) % 5 === 0 || j === n - 1) lamps.push(oval(u[0], u[1] + .19, u[2], .385, .461, .385, 0xfc3c23, 8));
      }
      const w = corner(j + 1, 2)[0] - x;
      p.push(block(.35, h / n + .1, .43, x, at(j + .5), z, iron));
      if ((j + 1) % 5 === 0 || j === n - 1) {
        p.push(block(2 * w + 1, .29, 2 * w + 1, x, at(j + 1), z, c));
        for (const t of sides) p.push(block(.45, 3.74, .51, x + t * (w + .23), at(j + 1) + 1.82, z, pale));
      }
      if (j > n * .58 && j % 2 === i % 2) {
        const [X, Y, Z] = corner(j, i + 1);
        p.push(dye(new THREE.SphereGeometry(1, 12, 7).scale(1.25, 1.25, .36).translate(X, Y, Z), pale),
          beam([X, Y, Z - 1.17], [X, Y, Z], .11, iron));
      }
    }
    const Y = y + h;
    p.push(block(4.58, .62, 4.58, x, Y, z, rust), dye(rod(.93, .65, 7, x, Y, z, 12), pale));
    for (let k = 0; k < 6; k++) {
      const step = (high - h - 7) / 6;
      p.push(dye(rod(.51 - .052 * k, .46 - .052 * k, step + .012, x, Y + 7 + k * step, z, 10), k % 2 ? rust : pale));
    }
    lamps.push(oval(x, y + high, z, .65, .81, .65, 0xff3826, 9));
  }
  return group(made(base, 'concrete'), made(p, 'paint'), lights(lamps, 0xff2211));
}

export const FREMONT: Landmark[] = [
  { name: 'Fremont Bridge', lat: 47.647617, lon: -122.349759, look: 270, clear: 46, build: () => bascule(true), move: opening },
  { name: 'George Washington Memorial Bridge (Aurora Bridge)', lat: 47.64690, lon: -122.347301, look: 270, build: aurora, move: (o, _, n) => shine(o, n) },
  { name: 'Fremont Rocket', lat: 47.65061, lon: -122.35118, look: 322, body: [rect(4.2, 4.2)], build: rocket, move: (o, _, n) => shine(o, n) },
  { name: 'Statue of Lenin', lat: 47.65136, lon: -122.35095, look: 236, body: [rect(3.2, 2.55)], build: lenin },
  { name: 'Waiting for the Interurban', lat: 47.64946, lon: -122.34948, look: 193, body: [rect(5.26, 1.77)], build: interurban },
  { name: 'Ballard Locks', lat: 47.66565, lon: -122.3977, look: 20, clear: 61, build: locks,
    body: [rect(8.7, 6.9, 57, -1.8), rect(7, 4.5, 20.3, -1.8), rect(6.5, 3.8, -40, -39.4), rect(17.8, 4.7, 13.3, -46.3)],
    move: (o, t, n) => { o.getObjectByName('outflow')!.position.y = .073 * Math.sin(t * 3.7); shine(o, n); } },
  { name: 'Ballard Bridge', lat: 47.659774, lon: -122.376231, look: 270, clear: 43, build: () => bascule(false), move: (o, _, n) => shine(o, n) },
  { name: 'Ballard Avenue', lat: 47.666714, lon: -122.383145, look: 231, clear: 19, build: avenue,
    body: lots.map(([x, w, d]) => rect(w, d, x, d / 2 - 14)), move: (o, _, n) => shine(o, n) },
  { name: 'Fishermen’s Terminal', lat: 47.65638, lon: -122.38024, look: 0, build: terminal,
    move: (o, t, n) => { o.getObjectByName('fleet')!.position.y = .054 * Math.sin(t * 1.38); shine(o, n); } },
  { name: 'Houseboats of Lake Union', lat: 47.640401, lon: -122.33003, look: 359, clear: 13, build: houseboats,
    body: floats.map(([x, w, d]) => rect(w, d, x, 5.9 - d / 2)), move: (o, _, n) => shine(o, n) },
  { name: 'Changing Form, Kerry Park', lat: 47.629515, lon: -122.35997, look: 0, body: terrace, build: kerry,
    fit(o, land) {
      // The path slopes gently east and drops steeply just beyond the wall.
      const { x, y, z } = o.position, path = o.children[0], at = (a: number, b: number) => (land(x + a, z + b) ?? y) - y;
      path.rotation.z = (at(18, 6) - at(-18, 6)) / 36;
      path.rotation.x = (at(0, 4) - at(0, 9)) / 5;
      path.position.y = at(0, 6) + 6 * path.rotation.x + .075;
    } },
  { name: 'Queen Anne Radio Towers', lat: 47.631944, lon: -122.353889, look: 0, build: broadcasts,
    body: towers.flatMap(([x, z], i) => rect(18.28 + .76 * i, 18.28 + .76 * i, x, z).map(([u, v]) => rect(2.3, 2.3, u, v))),
    move: (o, t, n) => shine(o, n, 1.1 + 3.8 * Math.max(0, Math.cos(3.2 * t)) ** 4) },
];
