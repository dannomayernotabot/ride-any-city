import type { Place } from '.';
import { hash, mix, smooth, tint } from '../../shared/geo';
import type { P2, P3 } from '../kit';
import { APRON, BASINS, BRIDGE, CHAMBER, DAM, DOWN, GUIDES, IDLE, LAKE, LANDING, LARGE, LEG, LOW, MIDDLE, MIDDLE_LOW, NORTH, NORTH_LOW, PLAZA, SALT, SMALL, SOUTH, SOUTH_LOW, SQUARE, STEPS, TOP, type Pair, type Ring } from './plan';
import { bed, dry, Faces, pipe, rail, yellow } from './works-geometry';

const points = (ring: Ring): P2[] => Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2], ring[i * 2 + 1]]);
const direction = (a: P2, b: P2) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const chain = (f: Faces, a: P2, b: P2, y: number) => rail(f, [a[0], y, a[1]], [b[0], y, b[1]]);

// Both sides of the stair join the guard pipes on the high wall.
function stairs(f: Faces, fine: Faces, s: typeof STEPS[number]) {
  const { u0, u1, v0, v1, a, b, n } = s, step = (u1 - u0) / n, rise = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const x = u0 + step * i, y = a + rise * (i + .5);
    f.quad([x, y, v0], [x, y, v1], [x + step, y, v1], [x + step, y, v0], i % 3 ? dry : 0x999487);
    f.quad([x, Math.max(a, y - rise), v1], [x, Math.max(a, y - rise), v0], [x, y, v0], [x, y, v1], 0x77736b);
    fine.quad([x + .02, y + .006, v0], [x + .02, y + .006, v1], [x + .06, y + .006, v1], [x + .06, y + .006, v0], 0xc6b895);
  }
  for (const z of [v0, v1]) {
    f.beam([u0, a, z], [u1, b, z], .21, .42, 0xa09b8f);
    for (const k of [-.1, .1]) f.quad([u0, a, z + k], [u1, a, z + k], [u1, b, z + k], [u1, b, z + k], dry);
    rail(fine, [u0, a + .21, z], [u1, b + .21, z]);
  }
}

// The middle pier divides the two locks. The back of the south pier meets the dam.
function waterLimits(ring: Ring, a: P2, b: P2): [number, number] {
  const eastward = b[0] > a[0], across = b[0] === a[0], v = (a[1] + b[1]) / 2;
  if (ring === SOUTH && (across ? v > (SMALL.v1 + DAM.v0) / 2 : !eastward)) return [DAM.sill, DAM.sill];
  const large = ring === NORTH || (ring === MIDDLE && (across ? v < (LARGE.v1 + SMALL.v0) / 2 : eastward));
  // The idle pair stands open. The lake reaches as far west as the working upper gates.
  const lock = large ? LARGE : SMALL;
  return [lock.west.a[0], lock.east.a[0]];
}

// Sample the same patch of concrete on either side of a pour joint or a corner.
function weather(u: number, v: number, scale: number, seed: number) {
  const x = u / scale, z = v / scale, i = Math.floor(x), j = Math.floor(z), t = smooth(0, 1, x - i);
  const row = (k: number) => mix(hash(i, k, seed), hash(i + 1, k, seed), t);
  return mix(row(j), row(j + 1), smooth(0, 1, z - j));
}

type Water = 'salt' | 'chamber' | 'lake';
type Course = [height: number, colour: number, above?: number];
function stains(u: number, v: number, top: number, water: Water): Course[] {
  const broad = weather(u, v, 7, 1), run = weather(u, v, 1.1, 2), fleck = weather(u, v, .83, 3);
  const streak = smooth(.46, .93, run), stone = tint(0x948f83, 0xaaa595, broad);
  const rim: Course = [top, tint(stone, 0x5e5c55, streak * .83)];
  const foot: Course = [bed, 0x393933];
  if (water === 'salt') {
    const tide = SALT + 2.64 + .55 * broad + .24 * fleck, shells = SALT + .41 + .12 * run;
    const wet = tint(0x655e52, 0x403e37, run), weed = smooth(.56, .83, weather(u, v, 2.3, 4));
    return [foot, [shells - .08 - .09 * fleck, wet, tint(0x706959, 0xaaa088, fleck)],
      [shells, 0x807662, tint(wet, 0x4b5230, weed)], [SALT + .87 + .52 * fleck, wet],
      [tide, tint(0x746f63, 0x4c4a43, run)], [tide + .14 + .28 * run, rim[1]], rim];
  }
  if (water === 'lake') {
    const line = LAKE + .04 + .09 * fleck;
    return [foot, [line, tint(0x48463f, 0x454e30, smooth(.77, .92, run))],
      [line + .06 + .1 * broad, tint(0x888274, 0x69675d, streak)], rim];
  }
  // The freshest growth clings just below full pool. Longer strands trail off into silt.
  const patch = weather(u, v, 3.6, 5), cover = smooth(.28, .59, .48 * broad + .36 * patch + .16 * run);
  const fresh = smooth(.73, .94, .6 * patch + .4 * fleck), edge = LAKE - .025 - .19 * run;
  const end = LAKE - 1 - 1.6 * (.7 * fleck + .3 * patch), brown = tint(0x5a5145, 0x464238, streak);
  return [foot, [end, brown], [end + .21 + .29 * fleck, tint(brown, 0x4c4a35, cover)],
    [LAKE - .48 - .27 * patch, tint(brown, 0x3a4526, cover)],
    [edge - .07 - .15 * fleck, tint(brown, tint(0x42512a, 0x54702a, fresh), cover)],
    [edge, tint(0x7c7667, 0x5d594d, run)], rim];
}

function* quay(site: Place, f: Faces, fine: Faces, ring: Ring, high: number, stair: typeof STEPS[number]) {
  const p = points(ring), n = p.length, north = ring === NORTH || ring === NORTH_LOW, side = north ? -1 : 1;
  const inset = ring === SOUTH_LOW || ring === SOUTH ? .22 : .46;
  f.top(p, high, dry);
  const corners = p.map(([x, z], i): P2 => {
    const a = direction(p[(i + n - 1) % n], p[i]), b = direction(p[i], p[(i + 1) % n]);
    const d = side * inset / (1 + Math.cos(a - b));
    return [x - (Math.sin(a) + Math.sin(b)) * d, z + (Math.cos(a) + Math.cos(b)) * d];
  });
  yield;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = p[i], b = p[j], [x, z] = a, angle = direction(a, b), c = Math.cos(angle), s = Math.sin(angle);
    const len = Math.hypot(b[0] - x, b[1] - z), rear = north && i >= (ring === NORTH ? 14 : 4) && j !== 0;
    const at = (u: number, y: number, out = 0): P3 => [x + u * c + s * side * out, y, z + u * s - c * side * out];
    const strip = (u: number, v: number, y: number, h: number, col: number, out = 0, end = out, tint = col) =>
      f.quad(at(u, y, out), at(v, y, out), at(v, h, end), at(u, h, end), col, tint);
    if (rear) {
      // The lawn rises above the lower quay beside the north stairs.
      if (ring === NORTH_LOW && i === 4) {
        const hAt = (t: number) => Math.max(LOW, site.land(x - t, z));
        for (let j = 0; j < 12; j++) {
          const l = len * j / 12, r = len * (j + 1) / 12;
          f.quad(at(l, LOW), at(r, LOW), at(r, hAt(r)), at(l, hAt(l)), 0x6e695d, dry);
          f.quad(at(l, hAt(l)), at(r, hAt(r)), at(r, hAt(r) - .12, 1), at(l, hAt(l) - .12, 1), dry);
        }
        rail(fine, at(0, hAt(0), .23), at(len * .46, hAt(len * .46), .23));
        rail(fine, at(len * .46, hAt(len * .46), .23), at(len * .84, hAt(len * .84), .23));
      }
      strip(0, len, ring === NORTH && i === n - 2 ? high - 2.5 : bed, high, 0x746f65);
      f.beam(at(0, high - .105, .09), at(len, high - .105, .09), .18, .21, 0xb4ad9b);
      if (ring === NORTH && i < n - 3) chain(fine, corners[i], corners[j], high);
      yield; continue;
    }
    const large = (ring === NORTH || ring === MIDDLE) && [4, 8, 12].includes(i);
    const small = (ring === SOUTH && i === 4) || (ring === MIDDLE && i === 22);
    const gate: Pair | undefined = (ring === NORTH || ring === MIDDLE) && i === 2 ? LARGE.west
      : (ring === NORTH || ring === MIDDLE) && i === 6 ? LARGE.east
      : (ring === NORTH || ring === MIDDLE) && i === 10 ? IDLE
      : (ring === SOUTH && i === 2) || (ring === MIDDLE && i === 24) ? SMALL.west
      : (ring === SOUTH && i === 6) || (ring === MIDDLE && i === 20) ? SMALL.east : undefined;
    const step = x === b[0] && x === stair.u1;
    if (step && high === LOW) continue;
    const k = corners[i], l = corners[j];
    const gap = (lo: number, hi: number, across: boolean) => {
      const axis = across ? 1 : 0;
      for (const e of [k, l]) {
        const v = Math.max(lo, Math.min(hi, e[axis]));
        const limit: P2 = across ? [e[0], v] : [v, e[1]];
        chain(fine, e, limit, high);
        if (across) chain(fine, limit, [x, v], high);
        else if (gate) {
          const [u, hinge] = Math.abs(z - gate.a[1]) < Math.abs(z - gate.b[1]) ? gate.a : gate.b;
          chain(fine, limit, [u + Math.sign(v - u) * .77, hinge + Math.sign(z - hinge) * .1], high);
        }
      }
    };
    if (step) gap(stair.v0, stair.v1, true);
    else if (gate && gate !== IDLE) gap(gate.a[0] - .91, gate.a[0] + .91, false);
    else if (ring === SOUTH && i === 14) gap(DAM.walk[0], DAM.walk[1], false);
    else chain(fine, k, l, high);
    yield;
    const count = Math.max(1, Math.round(len / 7.6)), bay = len / count, top = high - .11;
    const [west, east] = high === LOW ? [Infinity, Infinity] : waterLimits(ring, a, b);
    const cuts = (c > 0 ? [west, east] : [east, west]).filter(h => h > Math.min(x, b[0]) && h < Math.max(x, b[0])).map(h => (h - x) / c);
    const wall = (from: number, to: number) => {
      const mid = x + c * (from + to) / 2;
      const water: Water = mid < west ? 'salt' : mid < east ? 'chamber' : 'lake';
      const columns = Math.max(1, Math.round((to - from) / 1.5));
      const profile = (d: number) => stains(x + d * c, z + d * s, step ? high : top, water);
      let left = from, start = profile(left);
      for (let k = 1; k <= columns; k++) {
        const right = mix(from, to, k / columns), end = profile(right);
        for (let r = 1; r < start.length; r++) {
          const a = start[r - 1], b = end[r - 1], c = end[r], d = start[r];
          f.panel(at(left, a[0]), at(right, b[0]), at(right, c[0]), at(left, d[0]), a[2] ?? a[1], b[2] ?? b[1], c[1], d[1]);
        }
        left = right; start = end;
      }
      if (water !== 'salt' || step) return;
      // Rain runs off the coping and carries a little rust down from the rail feet.
      const spacing = len / Math.ceil(len / 2);
      for (let d = Math.ceil((from + .22) / spacing) * spacing; d < to - .22; d += spacing) {
        const run = weather(x + d * c, z + d * s, 1.4, 7);
        if (run < .32) continue;
        const rust = run > .78, w = .035 + .11 * weather(x + d * c, z + d * s, 1, 8);
        const y = Math.max(SALT + 1.8, top - .65 - run * 3.4);
        fine.quad(at(d - .3 * w, y, .004), at(d + .14 * w, y + .21, .004), at(d + w, top, .004), at(d - w, top, .004),
          rust ? 0x796450 : 0x807e75, rust ? 0x794d33 : 0x55544e);
      }
    };
    if (step) { wall(0, len); continue; }
    const band = (a: number, b: number) => {
      for (const cut of cuts) if (cut > a && cut < b) { wall(a, cut); a = cut; }
      wall(a, b);
    };
    const zone = (u: number, v: number, y: number, h: number, out: number, col: number) => fine.quad(at(u, y, out), at(v, y, out), at(v, h, out), at(u, h, out), col);
    // The coping projects just past the wall, with a curved nose.
    strip(0, len, top, top + .055, 0xada697, 0, .016);
    strip(0, len, top + .055, top + .093, 0xb5afa1, .016, -.012);
    strip(0, len, top + .093, high + .004, 0xb5afa1, -.012, -.092);
    if (large) strip(0, len, high + .009, high + .009, yellow, -.19, -.28);
    const deep = ring === SOUTH || ring === SOUTH_LOW ? 1.76 : 2.9;
    for (let m = 0; m < count; m++) {
      const u = m * bay, v = u + bay, mid = (u + v) / 2, tint = (m + i) % 3;
      const ladder = (large && m % 6 === 2) || (small && m === 2);
      if (ladder) {
        const left = mid - .42, right = mid + .42;
        band(u, left); band(right, v);
        strip(left, right, bed, top, 0x2d2a23, -.35, -.35);
        for (const a of [left, right]) f.quad(at(a, bed), at(a, bed, -.35), at(a, top, -.35), at(a, top), 0x4b473c);
        for (const a of [mid - .26, mid + .26]) {
          const [xx, , zz] = at(a, 0, -.08);
          fine.post(xx, zz, SALT - .4, top, .038, 0xa39472, 4);
        }
        for (let y = top - .26; y > SALT - .2; y -= .32) zone(mid - .28, mid + .28, y, y + .047, -.055, 0xc1b591);
      } else band(u, v);
      if (m) {
        zone(u - .018, u + .018, SALT, top, .009, 0x443e31);
        fine.quad(at(u - .018, high + .007), at(u + .018, high + .007), at(u + .018, high + .007, -deep), at(u - .018, high + .007, -deep), 0x58544d);
      }
      if (bay > 5 && tint === 1 && !gate) {
        fine.quad(at(u + .4, high + .005, -.64), at(u + 2, high + .005, -.64), at(u + 2, high + .005, -1.53), at(u + .4, high + .005, -1.53), 0x79746a);
      }
      if (large || small || (high === TOP && len > 20)) {
        for (const y of [1.6, 3.2, LAKE + .28]) if (!ladder) zone(u, v, y, y + .025, .008, 0x413d2f);
      }
      if (large || small) {
        // Mooring pockets have a dark back and a broad sill below the opening.
        if (!ladder) for (const y of [2.16, LAKE - .7]) {
          const a = mid - .36, b = mid + .36;
          zone(a, b, y, y + .54, .014, 0x282920);
          fine.quad(at(a, y, .017), at(b, y, .017), at(b - .1, y + .105, .017), at(a + .1, y + .105, .017), 0x908260);
          fine.quad(at(b, y, .018), at(b, y + .54, .018), at(b - .1, y + .43, .018), at(b - .1, y + .1, .018), 0x555640);
        }
        zone(mid - .9, mid + .9, bed + .3, bed + 2.1, .03, 0x171a17);
        if (m || small) {
          const guide = small ? (m ? u : .36) : u, [gx, , gz] = at(guide, 0, .045);
          f.box(gx, (top + bed) / 2, gz, .29, top - bed, .16, 0x3c2f2a);
          zone(guide - .072, guide + .072, SALT, top, .14, 0x7d7466);
          for (let y = top - .26; y > SALT; y -= .56) zone(guide - .034, guide + .034, y, y + .08, .145, 0x231f1c);
          fine.box(gx, high - .044, gz, .38, .12, .3, yellow);
        }
        if (large) {
          for (const t of [.24, .74]) {
            const [bx, , bz] = at(u + t * bay, high, -.84);
            fine.post(bx, bz, high, high + .13, .085, yellow, 5, .062);
            fine.post(bx, bz, high + .13, high + .19, .11, 0xe2b543, 5, .105, true);
          }
          const [bx, , bz] = at(mid, high, -1.22);
          if (m % 5 === 1) {
            fine.post(bx, bz, high, high + .014, .56, yellow, 12, .56, true);
            fine.post(bx, bz, high + .014, high + .21, .24, 0x28282a, 8, .15);
            fine.post(bx, bz, high + .21, high + .29, .25, 0x333538, 8, .23, true);
          } else if (m % 4 === 0) {
            fine.box(bx, high + .04, bz, .99, .08, .45, 0xa57d29);
            for (const x of [bx - .25, bx + .25]) {
              fine.post(x, bz, high + .08, high + .46, .135, yellow, 7);
              fine.post(x, bz, high + .46, high + .54, .19, 0xeabc54, 7, .18, true);
            }
          }
        }
      }
      if (m % 4 === 3) yield;
    }
  }
}

// Cast seats on two short feet, set into the slope at the back of the square.
function bench(f: Faces, x: number, z: number, floor: number) {
  for (const d of [-.76, .76]) f.box(x + d, floor + .04, z, .19, .56, .46, 0x747064);
  f.box(x, floor + .38, z, 2.14, .15, .57, 0xb4ab96);
  f.box(x, floor + .65, z + .23, 2.09, .39, .11, 0x9c9483);
  f.box(x, floor + .85, z + .23, 2.13, .06, .14, 0xb8af9b);
}

// The lettering on both sides of the bronze direction board reads from left to right.
function sign(f: Faces) {
  const x = 37.6, z = 101.2, y = PLAZA + 1.44, gold = 0xffe6ae;
  for (const d of [-.76, .76]) f.box(x + d, y - .78, z, .081, 1.39, .084, 0x564331);
  f.box(x, y, z, 2.14, .49, .092, 0xb7995f);
  f.box(x, y, z, 2.07, .425, .108, 0x63482f);
  const letters: Record<string, string> = { F: '602 34', I: '02 17 68', S: '203586', H: '06 35 28', L: '068', A: '6028 35', D: '601576', E: '2068 34', R: '60253 48' };
  for (const d of [-1, 1]) {
    const pt = (a: number, b: number): P3 => [x + a, y + b, z + d * .058];
    const tip = pt(-.94, 0);
    f.quad(pt(-.77, .13), pt(-.77, -.13), tip, tip, gold);
    f.quad(pt(-.8, -.027), pt(-.61, -.027), pt(-.61, .027), pt(-.8, .027), gold);
    for (const [i, c] of [...'FISH LADDER'].entries()) for (const path of (letters[c] ?? '').split(' ')) for (let j = 1; j < path.length; j++) {
      const a = +path[j - 1], b = +path[j], dx = b % 3 - a % 3, dy = Math.floor(a / 3) - Math.floor(b / 3), w = .013 / Math.hypot(dx, dy);
      const at = (k: number, s: number, t: number) => pt(.17 + d * ((i - 5) * .142 + (k % 3 - 1) * .044 + w * (s * dy + t * dx)), (1 - Math.floor(k / 3)) * .104 + w * (t * dy - s * dx));
      f.quad(at(a, -1, -1), at(a, 1, -1), at(b, 1, 1), at(b, -1, 1), gold);
    }
  }
}

// One grid of poured slabs from the fish windows to the house on the hill.
function* square(f: Faces, fine: Faces, site: Place) {
  const [west, north, east] = SQUARE, { u0: left, u1: right, v0: edge, v1: end } = APRON, kerb = .18;
  const [x, z, u, , , v] = BRIDGE, soffit = PLAZA - .5;
  yield;
  const side = (a: P3, b: P3, y: number, h = y, col = 0x817c71) => f.quad([a[0], y, a[2]], [b[0], h, b[2]], b, a, col);
  const a: P3 = [x, TOP, z], b: P3 = [x, PLAZA, v], c: P3 = [u, PLAZA, v], d: P3 = [u, TOP, z];
  f.quad(a, b, c, d, dry);
  f.quad([u, TOP - .5, z], [u, soffit, v], [x, soffit, v], [x, TOP - .5, z], 0x666159);
  side(a, b, TOP - .5, soffit); side(c, d, soffit, TOP - .5); side(d, a, TOP - .5);
  side(c, [east, PLAZA, north], soffit);
  f.quad([east, soffit, north], [east, soffit, edge], [west, soffit, edge], [west, soffit, north], 0x666159);
  const pier = (x: number, u: number, z: number, v: number) => f.box((x + u) / 2, (soffit + bed) / 2, (z + v) / 2, u - x, soffit - bed, v - z, 0x7b766b);
  pier(CHAMBER[2] + .04, east, north, edge);
  pier(west, CHAMBER[0] - .02, DOWN.v1, edge);
  pier(CHAMBER[0], CHAMBER[2], CHAMBER[5] + .02, edge);
  rail(fine, [west + .28, PLAZA, north], [west + .28, PLAZA, DOWN.v1]);
  rail(fine, [east - .28, PLAZA, north], [east - .28, PLAZA, DOWN.v1]);
  yield;

  // Average the hill in a 1.5 m circle. Keep the top above the highest local paving.
  const apron = (x: number, z: number) => {
    const y = site.land(x, z);
    let sum = 2 * y;
    for (const d of [-1, 1]) sum += site.land(x + d * 1.5, z) + site.land(x, z + d * 1.5);
    const margin = Math.max(0, 1 - (right - x) / 3);
    return y + .064 + Math.min(.014, Math.max(0, sum / 6 - y)) + .06 * margin;
  };
  const joint = .022, seam = 0x655f53, border = 0xaba593;
  const rows = [north, DOWN.v1, DOWN.v1 + joint];
  for (let v = DOWN.v1 + .25; v < edge; v += .25) {
    if (v > edge - .8) rows.push(v - .125);
    rows.push(v);
    if (v === DOWN.v1 + 3) rows.push(v + joint);
  }
  rows.push(edge, edge + kerb);
  for (let v = DOWN.v1 + 3; v < end - kerb; v += .75) {
    rows.push(v);
    if ((v - DOWN.v1) % 3 === 0) rows.push(v + joint);
  }
  rows.push(end - kerb, end);
  let prev: P3[] = [];
  for (let j = 0; j < rows.length; j++) {
    const z = rows[j], outside = z >= edge, row: P3[] = [];
    const height = (x: number) => outside ? apron(x, z) : z <= DOWN.v1 ? PLAZA : PLAZA + Math.max(0, site.land(x, z) - PLAZA) * (z - DOWN.v1) / (edge - DOWN.v1);
    const point = (x: number): P3 => [x, height(x), z];
    if (outside) row.push(point(left));
    // Keep the breaks in the slope of the roof, and the saw cuts every three metres.
    for (let x = west; x < east; x += 3) {
      const u = Math.min(east, x + 3), step = outside ? (x === west || z < SQUARE[5] + .5 ? .5 : 1) : (z > edge - .8 ? .125 : .25);
      if (x === west) row.push(point(x));
      if (x > west) row.push(point(x + joint));
      else if (outside) row.push(point(left + kerb));
      if (z > DOWN.v1) {
        let last = row[row.length - 1], slope = 0;
        for (let t = x + step; t <= u + .001; t += step) {
          const p = point(t), k = (p[1] - last[1]) / (t - last[0]);
          if (t > x + step && (Math.abs(k - slope) > (outside ? .004 : .002) || (outside && t - row[row.length - 1][0] > 1.8))) row.push(last);
          last = p; slope = k;
        }
        row.push(last);
        if (u < x + 3) row.push(point(u));
      } else row.push(point(u));
      if ((x - west) % 9 === 6) yield;
    }
    if (outside) row.push(point(east + 1), point(right - kerb), point(right));
    if (prev.length) {
      let i = 0, k = z === edge ? 1 : 0;
      const last = row.length - (z === edge ? 4 : 1);
      while (i < prev.length - 1 || k < last) {
        const a = prev[i], b = row[k], advance = k === last || (i + 1 < prev.length && prev[i + 1][0] + a[0] <= row[k + 1][0] + b[0]);
        const c = advance ? prev[++i] : row[++k], lo = advance ? a[0] : b[0];
        const rim = z === end || lo >= right - kerb || (z > edge && lo < left + kerb) || (z === edge + kerb && lo >= east);
        const col = rim ? border : c[0] - lo < .03 || z - prev[0][2] < .03 ? seam : dry;
        f.quad(a, b, c, c, col);
      }
      for (const westSide of [true, false]) {
        const p = prev[westSide ? 0 : prev.length - 1], q = row[westSide ? (z === edge ? 1 : 0) : last];
        if (z <= edge) side(p, q, soffit);
        else side(p, q, p[1] - .4, q[1] - .4);
      }
      if (z === edge) {
        // The lip of the upper ramp meets a short return in the hill wall.
        side(row[0], row[1], soffit);
        side(row[0], [left, row[0][1], LEG.v1], soffit);
        rail(fine, [east - .28, PLAZA, DOWN.v1], [east - .28, row[last][1], edge]);
        for (let i = last; i + 1 < row.length; i++) side(row[i], row[i + 1], row[i][1] - .4, row[i + 1][1] - .4);
      }
      if (z === end) for (let i = 1; i < row.length; i++) side(row[i - 1], row[i], row[i - 1][1] - .4, row[i][1] - .4);
    }
    prev = row;
    yield;
  }
  for (const x of [45, 69]) {
    const z = 107.6, rim = apron(x, z) + .54;
    const at = (i: number, r: number, y: number): P3 => [x + r * Math.cos(i * Math.PI / 12), rim + y, z + r * Math.sin(i * Math.PI / 12)];
    const centre: P3 = [x, rim - .12, z];
    for (let i = 0; i < 24; i++) {
      const j = i + 1;
      f.quad(at(j, 1.4, -1.12), at(i, 1.4, -1.12), at(i, 1.4, 0), at(j, 1.4, 0), 0x787363, 0xa59c88);
      f.quad(at(j, 1.4, 0), at(i, 1.4, 0), at(i, 1.21, 0), at(j, 1.21, 0), 0xbab19a);
      f.quad(at(i, 1.21, -.12), at(j, 1.21, -.12), at(j, 1.21, 0), at(i, 1.21, 0), 0x6a604e);
      f.quad(at(j, 1.21, -.12), at(i, 1.21, -.12), centre, centre, 0x513e2d);
    }
    const seat = x + (x < (west + east) / 2 ? 3.2 : -3.2);
    bench(f, seat, z, apron(seat, z));
    yield;
  }
  sign(fine);
}

const climb = (x: number) => LEG.a + (LEG.b - LEG.a) * Math.max(0, Math.min(1, (x - LEG.u0) / (LEG.u1 - LEG.u0)));

// The sea wall turns twice around the foot of the ramp. The coping follows the hill.
function* retaining(f: Faces, fine: Faces, site: Place) {
  const bank = BASINS[1], west = bank[12], sea = bank[13], south = bank[15], east = bank[16], foot = LANDING[0];
  const height = (x: number, z: number, dx: number, dz: number) => Math.max(site.land(x + dx * .5, z + dz * .5), site.land(x + dx * 2, z + dz * 2)) + .2;
  const turn = height(west, sea, 0, 1), corner = height(west, south, 0, 1);
  for (const wall of [0, 1, 2]) {
    const start = [west - 15, sea, foot][wall], end = [foot, LEG.v1, east][wall];
    const at = (t: number, y: number, out = 0): P3 => wall === 1 ? [foot + out, y, t] : [t, y, (wall ? LEG.v1 : sea) - out];
    const high = (t: number) => wall === 0 ? t === end ? turn : height(t, sea, 0, 1)
      : wall === 1 ? t === start ? turn : t === end ? corner : height(west, t, -1, 0)
      : t === start ? corner : height(t, south, 0, 1);
    const n = Math.ceil((end - start) / 2), step = (end - start) / n;
    // The thick head of the wall overhangs the drain and hides the rough cut in the bank.
    const reach = wall === 2 ? .59 : 0, face = (t: number, y: number, out = 0) => at(t, y, reach + out);
    // At the top of the ramp the head comes down and rests on the paving.
    const ledge = (t: number) => Math.max(climb(t) + .36 - .44 * Math.max(0, Math.min(1, (t - east + 5) / 3)), site.land(t, LEG.v1 - reach) - .19);
    const heights = Array.from({ length: n + 1 }, (_, i) => high(i === n ? end : start + i * step));
    let h = heights[0], post = start;
    for (let i = 0; i < n; i++) {
      const l = start + i * step, r = i === n - 1 ? end : l + step, top = heights[i + 1], y = wall === 0 ? SALT : wall === 1 ? LOW : climb(l);
      const floor = wall === 2 ? climb(r) : y, mid = (l + r) / 2;
      const band = (a: number, b: number, c: number, d: number, col: number, tint = col) => f.quad(at(l, a), at(r, b), at(r, d), at(l, c), col, tint);
      if (!wall) {
        band(bed, bed, SALT + .46, SALT + .46, 0x4a4035, 0x89835f);
        band(SALT + .46, SALT + .46, SALT + 1.4, SALT + 1.4, 0x584f41, 0x535734);
      }
      band(wall ? bed : SALT + 1.4, wall ? bed : SALT + 1.4, y + (wall ? .23 : 1.79), floor + (wall ? .23 : 1.79), 0x565647, wall ? 0x746f61 : 0x646a3b);
      const lo = y + (wall ? .23 : 1.79), hi = floor + (wall ? .23 : 1.79);
      const low = reach ? ledge(l) : lo, highEnd = reach ? ledge(r) : hi;
      if (reach) {
        band(lo, hi, low - .12, highEnd - .12, 0x79766b, dry);
        f.quad(at(l, low - .12), at(r, highEnd - .12), face(r, highEnd), face(l, low), 0x6e695d);
      }
      f.quad(face(l, low), face(r, highEnd), face(r, top - .24), face(l, h - .24), 0x79766b, i % 3 ? dry : 0x938e82);
      f.quad(face(l, h - .24), face(r, top - .24), face(r, top - .18), face(l, h - .18), 0x645f53);
      f.quad(face(l, h - .18), face(r, top - .18), face(r, top, .045), face(l, h, .045), 0x9d9786, 0xb4ad9b);
      f.quad(face(l, h, .045), face(r, top, .045), at(r, top, -.46), at(l, h, -.46), 0xb4ad9b);
      const skirt = (t: number): P3 => {
        const [x, , z] = at(t, 0, -1.5);
        return [x, site.land(x, z) - .15, z];
      };
      f.quad(at(l, h, -.46), at(r, top, -.46), skirt(r), skirt(l), 0x817b68);
      // Continue a single pair of pipes across adjoining straight sections of coping.
      if (i === n - 1 || Math.abs(heights[i + 2] - 2 * top + h) > .009) {
        if (Math.max(h - y, top - floor) > 1) rail(fine, face(post, high(post), -.21), face(r, top, -.21));
        post = r;
      }
      // Weep holes above the damp foot, with mineral streaks below them.
      if (i % 2 === 0 && (!reach || low - y > 1.1)) {
        const base = (y + floor) / 2, hole = Math.min(base + (wall ? .84 : 2.73), (h + top) / 2 - .38);
        fine.quad(at(mid - .036, hole - .74, .008), at(mid + .02, hole - .58, .008), at(mid + .095, hole, .008), at(mid - .09, hole, .008), 0x777461, 0x484532);
        fine.quad(at(mid - .066, hole - .057, .014), at(mid + .066, hole - .057, .014), at(mid + .066, hole + .057, .014), at(mid - .066, hole + .057, .014), 0x252521);
      }
      if ((i + wall) % 4 === 1) {
        // Ivy: strands of small leaves that creep over the coping and hang down in uneven lengths.
        for (let j = -6; j <= 6; j++) {
          const t = mid + .1 * j + .04 * Math.sin(j * 5 + i), peak = h + (top - h) * (t - l) / step, long = 3 + Math.floor((9 - .9 * Math.abs(j)) * Math.sin(j * 2.7 + i) ** 2);
          for (let k = -2; k < long; k++) {
            const phase = j * 9 + i + k * 2.4, s = .042 + .016 * Math.sin(phase * 1.9), turn = .7 * Math.sin(phase * 1.3), a = s * Math.cos(turn), b = s * Math.sin(turn);
            const x = t + .045 * Math.sin(phase) + .012 * j * Math.max(k, 0) * Math.cos(i), col = k % 3 ? 0x43552a : 0x5a6b38;
            if (k < 0) { const d = k * .12 + .13; fine.quad(at(x - a, peak + .03, d - b), at(x - b, peak + .05, d + a), at(x + a, peak + .03, d + b), at(x + b, peak + .045, d - a), col, 0x38482a); continue; }
            const y = peak - .02 - k * .076, d = .05 + .03 * Math.cos(phase);
            fine.quad(face(x + b, y + a, d), face(x + a, y - b, d + .02), face(x - 1.7 * b, y - 1.7 * a, d + .035), face(x - a, y + b, d + .01), col, 0x2f3f22);
          }
        }
      }
      h = top;
      if (i % 4 === 3) yield;
    }
    for (const t of [start, end]) {
      if ((wall === 0 && t === end) || (wall === 1 && t === start)) continue;
      const y = high(t);
      f.quad(at(t, bed), at(t, bed, -.46), at(t, y, -.46), at(t, y), dry);
      if (reach) f.quad(at(t, ledge(t) - .12), face(t, ledge(t)), face(t, y, .045), at(t, y), dry);
      const [x, , z] = at(t, 0, -1.5), back: P3 = [x, site.land(x, z) - .15, z];
      f.quad(at(t, y, -.46), at(t, bed, -.46), back, back, 0x817b68);
    }
    yield;
  }
}

function* landing(f: Faces, fine: Faces, site: Place) {
  yield* square(f, fine, site); yield;
  yield* retaining(f, fine, site);
  const { u0, u1, v0, v1, a, b } = DOWN, [left, front] = LANDING;
  const path = 0xa29b89, seam = 0x635e53;
  f.top(points(LANDING), LOW, path); yield;
  const course = (y: number, h: number, col: number, tint: number) => f.quad([left, y, front], [u0, y, front], [u0, h, front], [left, h, front], col, tint);
  course(bed, SALT + .48, 0x3f382a, 0x8a8460);
  course(SALT + .48, SALT + 1.45, 0x5a5145, 0x585c35);
  course(SALT + 1.45, LOW - .14, 0x676154, dry);
  course(LOW - .14, LOW, 0x9b9586, 0xb5afa1);
  rail(fine, [left + .11, LOW, front + .09], [u0, LOW, front + .09]);
  rail(fine, [left + .11, LOW, front + .09], [left + .11, LOW, LEG.v1]);
  bench(f, left + 4.7, LEG.v1 - .59, LOW);
  yield;
  // Brushed panels and the slotted drain against the hill.
  const leg = (x: number, z: number, dy = 0): P3 => [x, climb(x) + dy, z];
  const drain = LEG.v1 - .18;
  for (let x: number = LEG.u0; x < LEG.u1; x += 3) {
    const u = Math.min(x + 3, LEG.u1), l = x + .022;
    f.quad(leg(x, LEG.v0), leg(x, drain), leg(l, drain), leg(l, LEG.v0), seam);
    f.quad(leg(l, LEG.v0), leg(l, drain), leg(u, drain), leg(u, LEG.v0), x % 2 > 1 ? path : 0x9e9787);
  }
  f.quad(leg(LEG.u0, drain), leg(LEG.u0, LEG.v1), leg(LEG.u1, LEG.v1), leg(LEG.u1, drain), 0x49473f);
  for (let x: number = LEG.u0; x < LEG.u1 - .04; x += .23) fine.quad(leg(x, drain, .005), leg(x, LEG.v1, .005), leg(x + .038, LEG.v1, .005), leg(x + .038, drain, .005), 0x989488);
  yield;

  // A single dividing wall carries the upper rail and the handrail down to the gallery.
  const mid = (v1 + LEG.v0) / 2;
  for (const z of [v1, LEG.v0]) {
    f.quad([LEG.u0, bed, z], [LEG.u1, bed, z], leg(LEG.u1, z, .035), leg(LEG.u0, z, .035), 0x554f44, dry);
    f.quad(leg(LEG.u0, z, .035), leg(LEG.u1, z, .035), leg(LEG.u1, z, .15), leg(LEG.u0, z, .15), 0xb4ad9b);
  }
  f.quad(leg(LEG.u0, v1, .15), leg(LEG.u0, LEG.v0, .15), leg(LEG.u1, LEG.v0, .15), leg(LEG.u1, v1, .15), 0xb4ad9b);
  f.quad([LEG.u0, bed, v1], [LEG.u0, bed, LEG.v0], leg(LEG.u0, LEG.v0, .15), leg(LEG.u0, v1, .15), dry);
  rail(fine, leg(LEG.u0, mid, .15), leg(LEG.u1, mid, .15)); yield;
  f.quad([u0, a, v0], [u0, a, v1], [u1, b, v1], [u1, b, v0], path);
  const lip = a + .18;
  f.box((u0 + LEG.u1) / 2, (bed + lip) / 2, (front + v0) / 2, LEG.u1 - u0, lip - bed, v0 - front, dry);
  rail(fine, [u0, lip, v0 - .11], [LEG.u1, lip, v0 - .11]);
  fine.beam([u0, a + .94, v1 - .12], [u1, b + .94, v1 - .12], .067, .067, pipe);
  for (let i = 0; i < 9; i++) {
    const x = u0 + (u1 - u0) * i / 9, y = a + (b - a) * i / 9;
    fine.box(x, y + .89, v1 - .06, .04, .12, .15, 0x565756);
  }
}

function* guide(f: Faces, path: Ring, y: number) {
  const line = points(path), timber = 0x4a4038;
  for (let j = 1; j < line.length; j++) {
    const [x, z] = line[j - 1], [u, v] = line[j], dx = u - x, dz = v - z, long = Math.hypot(dx, dz);
    const at = (t: number, h: number, d: number): P3 => [x + dx * t - dz / long * d, h, z + dz * t + dx / long * d];
    const beam = (a: number, b: number, d: number, w: number, col: number) => f.beam(at(0, (a + b) / 2, d), at(1, (a + b) / 2, d), w, b - a, col);
    beam(bed, y - .36, 0, 2.8, 0x403a32); beam(y - .36, y, 0, 3, dry);
    for (const sign of [-1, 1]) {
      for (let k = 0; k < 5; k++) beam(y - .72 - k * .43, y - .35 - k * .43, sign * 1.49, .2, k % 2 ? 0x61564a : 0x736758);
      const count = Math.ceil(long / 4.2);
      for (let i = 0; i < count; i++) {
        const [a, , b] = at(i / count, y, sign * 1.59);
        f.post(a, b, bed, y + .18, .22, timber, 4, .205, true);
        if (i % 24 === 23) yield;
      }
    }
  }
  const [x, z] = line[line.length - 1];
  f.post(x, z, y, y + 2.2, .15, pipe, 7, .1);
  f.post(x, z, y + 2.2, y + 2.5, .19, 0x303039, 8, .19, true);
}

export function* walls(f: Faces, fine: Faces, site: Place) {
  for (const [i, s] of STEPS.entries()) {
    yield* quay(site, f, fine, [NORTH, MIDDLE, SOUTH][i], TOP, s);
    yield* quay(site, f, fine, [NORTH_LOW, MIDDLE_LOW, SOUTH_LOW][i], LOW, s);
    stairs(f, fine, s); yield;
  }
  yield* landing(f, fine, site); yield;
  for (const [i, path] of GUIDES.entries()) { yield* guide(f, path, i ? LAKE + 1.6 : LOW); yield; }
}
