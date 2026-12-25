// A cyclist that rides the streets by itself and writes down where it gets stuck.
//   node test/robot.mjs <base url> <name=lat,lon>...        for example  capitol=47.6190,-122.3210
// It rides without drawing, so a kilometre takes about a second. Then it goes back and photographs.
// Afterwards shots/robot/<name>/ holds report.json, a picture of each finding and, with FRONTS, of both sides of the street.
// Settings: METRES=6000 to ride, WANDER=40 trips off the streets, FRONTS=0 stops to photograph the houses, FINDINGS=12 findings to photograph,
//           PLACE=us,Seattle as in the address of the page, QUEUE=a module that waits for a turn at the graphics card.
// SELF=1 plants faults on a short street in the page instead of surveying the neighbourhood.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { selfTest } from './robot-self.mjs';
import { prepare, eyes } from './robot-eyes.mjs';
import { chromium } from 'playwright-core';

const [base, ...places] = process.argv.slice(2);
const { METRES = 6000, WANDER = 40, FRONTS = 0, FINDINGS = 12, PLACE = 'us,Seattle', SELF, QUEUE } = process.env;
if (!base || !places.length) { console.log('node test/robot.mjs <base url> <name=lat,lon>...'); process.exit(2); }
if (QUEUE) await import(QUEUE);

/** Runs inside the page. */
async function ride({ metres, wander, self }) {
  const { rider: r, city } = window.ride, w = city().world, DT = 1 / 30, side = w.region.left ? -1 : 1;
  const nap = (ms) => new Promise((done) => setTimeout(done, ms));
  // No limbs to move. The camera still follows every turn.
  const own = ['pose', 'move'], { eyes, pack } = window.robot;
  for (const n of own) r[n] = () => {};
  w.grow(2);
  const found = [], path = [], seen = new Set(), cell = (x, z, n = 10) => `${Math.round(x / n)},${Math.round(z / n)}`;
  let went = 0;
  const { scale, x: ox, y: oy } = w.origin;
  const where = (x, z) => { const m = z / scale + oy; return [(Math.atan(Math.sinh(Math.PI * (1 - 2 * m))) * 180) / Math.PI, (x / scale + ox) * 360 - 180]; };
  const noted = new Map();
  const note = (kind, x, z, yaw, why, more = {}) => {
    const street = w.street(x, z, Math.sin(yaw), -Math.cos(yaw)), [a, b] = where(x, z);
    const id = JSON.stringify([kind === 'bump' ? 'stuck' : kind, street || cell(x, z, 80), why.replace(/-?[\d.]+/g, '#')]), old = noted.get(id);
    const item = { kind, why, street, at: `${a.toFixed(6)},${b.toFixed(6)},${((Math.round(yaw * 180 / Math.PI) % 360) + 360) % 360}`, x, z, yaw, ...more };
    if (!old) { item.count = 1; noted.set(id, item); found.push(item); }
    else {
      old.count++;
      if (kind !== old.kind) old.also = 'bump';
      if ((kind === 'stuck' && old.kind === 'bump') || Math.abs(item.into) > Math.abs(old.into)) Object.assign(old, item);
    }
  };
  /** Waits until the city is there. */
  const ready = async (x, z, yaw) => {
    const until = performance.now() + (self ? 50 : 15000);
    do {
      if ([[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]].every(([i, j]) => w.tile(x + i, z + j)?.data.lod === 0)) { while (w.hidden.length) w.grow(0.1); return true; } // a better square stays hidden until it is drawn
      w.update(x, z, {}); w.grow(0.1); await nap(50);
    } while (performance.now() < until);
    note('no city', x, z, yaw, 'tile did not arrive');
    return false;
  };
  /** What stands in the way at this point. */
  const culprit = (x, z, reach = 0.75) => {
    const names = [];
    const gap = (s, i) => { const dx = s[i + 2] - s[i], dz = s[i + 3] - s[i + 1], k = Math.min(1, Math.max(0, ((x - s[i]) * dx + (z - s[i + 1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - s[i] - dx * k, z - s[i + 1] - dz * k); };
    for (const t of w.around(x, z, 60)) {
      const d = t.data;
      for (const i of t.walls.get(x, z)) if (gap(d.solid, i) < reach && (i < d.fixed || (w.parked && w.canPark(d.cars, Math.floor((i - d.fixed) / 12) * 7)))) names.push(i < d.firm ? 'wall of a house' : i < d.fixed ? 'fence' : 'parked car');
      for (const i of t.posts.get(x, z)) if (Math.hypot(d.posts[i] - x, d.posts[i + 1] - z) < reach + d.posts[i + 2]) {
        const px = d.posts[i], pz = d.posts[i + 1], what = [];
        const is = (list, n, name) => { for (let k = 0; k < (list?.length ?? 0); k += n) if (Math.hypot(list[k] - px, list[k + 2] - pz) < 0.5) { what.push(name(list, k)); return; } };
        is(d.trees, 6, () => 'tree'); is(d.lamps, 5, () => 'street lamp'); is(d.signals, 5, () => 'traffic light'); is(d.poles, 5, () => 'power pole');
        is(d.things, 6, (l, k) => ['hydrant', 'bin', 'bench', 'planter', 'bike rack', 'cabinet', 'bollard', 'café table', 'table', 'parked bikes'][l[k + 4]] ?? 'street furniture'); is(d.yard, 8, () => 'garden plant or fence');
        if (d.posts[i + 3] === 30) what.push('bridge support');
        if (d.corners.some((c) => Math.hypot(c.px - px, c.pz - pz) < 0.1)) what.push('street sign');
        names.push(what[0] ?? `post ${d.posts[i + 3].toFixed(1)} m high`);
      }
    }
    for (const i of w.still.get(x, z)) if (gap(w.bodies, i) < reach) names.push('model of a landmark');
    return [...new Set(names)];
  };
  const blame = () => {
    const names = new Set();
    for (const far of [0, 0.7, 1.2]) for (const n of culprit(r.x + Math.sin(r.yaw) * far, r.z - Math.cos(r.yaw) * far)) names.add(n);
    const x = r.x + Math.sin(r.yaw) * 1.2, z = r.z - Math.cos(r.yaw) * 1.2, f = w.floor(x, z, r.y);
    if (!f.deck && w.wet(x, z)) names.add('water');
    if (r.base - f.y > 1.6) names.add(`edge ${(r.base - f.y).toFixed(1)} m deep`);
    return [...names].sort().join(' and ') || 'nothing visible to me';
  };
  const turnTo = (x, z) => { const a = Math.atan2(x - r.x, -(z - r.z)) - r.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
  const pedal = (turn, go = 1, brake = 0) => { r.update(DT, { go, brake, turn: Math.max(-1, Math.min(1, turn)), sprint: false, hop: false }, w); };

  /** All streets for cars that are loaded. */
  const streets = () => { const out = []; for (const t of w.tiles.values()) if (!t.data.lod) for (const road of t.data.roads) if (road.rank > 1 && road.rank < 6 && road.pts.length > 5) out.push(road); return out; };
  /** The line to ride along a street, a point every three metres in the lane one keeps to. */
  const lane = (road, back, walk = false) => {
    const p = road.pts, n = p.length / 3, order = [...Array(n).keys()], out = [], off = walk ? side * (road.half + (road.walk + road.verge) / 2) : w.ridingOffset(road, back);
    if (back) order.reverse();
    for (let k = 0; k + 1 < n; k++) {
      const a = order[k] * 3, b = order[k + 1] * 3, dx = p[b] - p[a], dz = p[b + 2] - p[a + 2], l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      for (let s = 0; s < l; s += 3) out.push({ x: p[a] + (dx * s - dz * off) / l, z: p[a + 2] + (dz * s + dx * off) / l, y: p[a + 1] + ((p[b + 1] - p[a + 1]) * s) / l, yaw: Math.atan2(dx, -dz) });
    }
    return out;
  };
  const fresh = (line) => line.filter((q) => !seen.has(cell(q.x, q.z))).length;

  // Survey the same neighbourhood regardless of which distant tiles arrived first.
  const home = { x: r.x, z: r.z }, local = (x, z) => Math.hypot(x - home.x, z - home.z) <= 1500;
  let checked = 0;
  const survey = () => {
    for (const t of w.tiles.values()) if (!t.data.lod && !t.robot) {
      t.robot = true; checked++;
      const d = t.data;
      for (let i = 0; i < d.posts.length; i += 4) {
        const x = d.posts[i], z = d.posts[i + 1];
        if (!local(x, z)) continue;
        for (const [road, far] of w.lanesAt(x, z)) if (road.rank > 1 && road.rank < 6 && far < road.half - 0.35) {
          if (!['road', 'mark'].includes(eyes.down(x, z, w.land(x, z))?.name)) continue;
          const p = road.pts, end = p.length - 3;
          note('in the roadway', x, z, Math.atan2(p[end] - p[0], p[2] - p[end + 2]), culprit(x, z, 0.2)[0] ?? 'post', { into: +(road.half - far).toFixed(1) }); break;
        }
      }
      for (const road of d.roads) if (road.rank > 1 && road.rank < 6 && !road.bridge) for (const q of lane(road)) if (local(q.x, q.z) && w.tile(q.x, q.z) === t && w.wet(q.x, q.z) && !w.floor(q.x, q.z, q.y + 1).deck) note('street under water', q.x, q.z, q.yaw, 'water');
    }
  };

  let sampled = 0, nextWheel = 40, nextCamera = 0, sidewalk = 0, checks = 0;
  const look = () => {
    const why = eyes.camera();
    if (why) note('camera', r.x, r.z, r.yaw, why, { camera: r.chase.at.toArray(), turn: r.chase.turn.toArray() });
  };
  const inspect = (was, far) => {
    sampled += far;
    const hit = eyes.through(was);
    if (hit) note('rode through', r.x, r.z, r.yaw, hit);
    if (sampled >= nextCamera) { nextCamera = sampled + 0.75; look(); }
    if (sampled >= nextWheel && !r.air) {
      nextWheel += 40; checks++;
      const gap = eyes.wheels();
      if (gap) note(gap.kind, r.x, r.z, r.yaw, gap.why, gap);
    }
  };
  let line = [], k = 0, idle = 0, last = 0, tries = 0;
  const walks = () => streets().filter((s) => !s.bridge && s.walk - s.verge >= 1.2 && Math.hypot(s.pts[0] - home.x, s.pts[2] - home.z) < 700)
    .sort((a, b) => Math.hypot(a.pts[0] - home.x, a.pts[2] - home.z) - Math.hypot(b.pts[0] - home.x, b.pts[2] - home.z))
    .flatMap((s) => [lane(s, false, true), lane(s, true, true)]).filter((l) => l.length >= 10);
  const next = () => {
    let best = null, most = -1e9;
    for (const road of streets()) for (const back of road.oneway ? [road.oneway < 0] : [false, true]) {
      const p = road.pts, e = back ? p.length - 3 : 0, far = Math.hypot(p[e] - r.x, p[e + 2] - r.z);
      if (!local(p[e], p[e + 2])) continue;
      const mid = ((p.length / 6) | 0) * 3, news = !seen.has(cell(p[mid], p[mid + 2])) + !seen.has(cell(p[e], p[e + 2])) + !seen.has(cell(p[p.length - 3 - e], p[p.length - 1 - e]));
      const score = (news ? news * 40 : -400) - Math.min(far, 600) * (far < 25 ? 0.5 : 1) - Math.abs(far < 25 ? turnTo(p[e], p[e + 2]) : 1) * 5 + Math.min(60, p.length);
      if (score > most) { most = score; best = lane(road, back); }
    }
    if (!best?.length || !fresh(best)) { if (++tries > 40) return false; }
    line = best ?? []; k = 0; last = went; idle = 0;
    return !!line.length;
  };
  // A bad turn isn't a trap. Try every way out, or a way past a tree on the same sidewalk.
  const passage = (yaw) => {
    const queue = [[0, 0, r.base]], visited = new Set([0]);
    for (const [a, b, y] of queue) for (const [i, j] of [[a+1,b], [a-1,b], [a,b+1], [a,b-1]]) {
      const id = i * 100 + j;
      if (visited.has(id)) continue;
      visited.add(id);
      const dx = i * 0.3, dz = j * 0.3, x = r.x + dx, z = r.z + dz, f = w.floor(x, z, y);
      if (y - f.y > 1.6 || (!f.deck && w.wet(x, z)) || w.push({ x, z }, 0.38) > 0) continue;
      if (yaw === undefined) {
        if (Math.hypot(dx, dz) > 7) return true;
      } else {
        if (Math.hypot(dx, dz) > 5 || !['walk', 'slabs', 'setts'].includes(w.surface(x, z))) continue;
        if (dx * Math.sin(yaw) - dz * Math.cos(yaw) > 2.5) return true;
      }
      queue.push([i, j, f.y]);
    }
    return false;
  };
  const reached = (q) => Math.hypot(q.x - r.x, q.z - r.z) < 4.5;
  const from = performance.now();
  let steps = 0, missing = 0, told = from;
  const follow = async (walk, limit) => {
    const routes = walk ? walks() : [];
    line = []; k = 0;
    while ((walk ? sidewalk : went) < limit && performance.now() - from < 32000) {
      if (k >= line.length) {
        if (walk) {
          line = routes.shift(); k = 0; idle = 0;
          if (!line) break;
        } else if (!next()) break;
        const q = line[0];
        if (!(await ready(q.x, q.z, q.yaw))) { if (++missing > 5) break; k = line.length; seen.add(cell(q.x, q.z)); continue; }
        survey();
        // A short segment can put the third point under the wheels. Judge the turn
        // by a point we will actually steer towards, or we can start backwards.
        let ahead = Math.min(2, line.length - 1);
        while (ahead + 1 < line.length && reached(line[ahead])) ahead++;
        if (walk || Math.hypot(q.x - r.x, q.z - r.z) > 7 || Math.abs(turnTo(line[ahead].x, line[ahead].z)) > 1.9) { r.put(q.x, q.z, q.yaw, w); r.v = 5; }
      }
      if (steps++ % 40 === 0) { if (!(await ready(r.x, r.z, r.yaw))) { k = line.length; continue; } await nap(0); }
      while (k < line.length && reached(line[k])) { seen.add(cell(line[k].x, line[k].z)); k++; idle = 0; }
      if (k >= line.length) continue;
      const q = line[k], turn = turnTo(q.x, q.z), was = { x: r.x, y: r.y, z: r.z, base: r.base };
      pedal(turn * 2.4, Math.abs(turn) > 0.9 && r.v > 3 ? 0 : r.v < 9 ? 1 : 0, r.v > 10 || (Math.abs(turn) > 0.9 && r.v > 4) ? 0.5 : 0);
      const far = Math.hypot(r.x - was.x, r.z - was.z), close = Math.hypot(q.x - r.x, q.z - r.z) < 9;
      inspect(was, far);
      if (walk) {
        if (r.surface === 'walk' || r.surface === 'slabs' || r.surface === 'setts') sidewalk += far;
      } else went += far;
      if (!walk && r.bump > 1.5 && close) note('bump', r.x, r.z, r.yaw, blame());
      if (close && !r.air && Math.abs(r.base - was.base) > 0.35 && far < 0.8) note('step', r.x, r.z, r.yaw, `the street jumps by ${(r.base - was.base).toFixed(2)} m`, { into: r.base - was.base });
      if (Math.abs(r.slope) > 0.33 && close) note('steep', r.x, r.z, r.yaw, `${Math.round(Math.tan(r.slope) * 100)} %`, { into: Math.tan(r.slope) });

      if (went - last > 160) { last = went; path.push({ x: r.x, z: r.z, yaw: line[k].yaw, street: w.street(r.x, r.z, Math.sin(line[k].yaw), -Math.cos(line[k].yaw)), at: where(r.x, r.z).map((n) => n.toFixed(6)).join(',') }); }
      if (performance.now() - told > 10000) { told = performance.now(); console.log(`robot ${Math.round(went)} m, ${found.length} findings`); }
      if ((idle += DT) > 3.5) {
        if (close && Math.abs(r.v) < 0.5 && r.ridden - r.struck < 1 && (!walk || !passage(q.yaw))) note('stuck', r.x, r.z, r.yaw, blame(), { sidewalk: walk });
        for (let i = 0; i < 7 && k < line.length; i++) seen.add(cell(line[k].x, line[k++].z));
        if (k < line.length) r.put(line[k].x, line[k].z, line[k].yaw, w);
        idle = 0;
      }
    }
  };
  // Off the streets, as people do: towards some point behind the houses, and out again when there is no way on.
  let seed = 7, trips = 0;
  const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const explore = (s) => {
    r.put(s.x, s.z, s.yaw, w);
    const pick = () => { const a = chance() * 6.283, d = 30 + chance() * 90; return { x: s.x + Math.sin(a) * d, z: s.z + Math.cos(a) * d }; };
    /** Where one sees the farthest, as somebody looks who wants to get out. */
    const open = () => { let far = 3, to = null; for (let a = 0; a < 6.28; a += 0.262) { const x = r.x + Math.sin(a) * 25, z = r.z - Math.cos(a) * 25, d = w.reach(r.x, r.z, x, z, 0.4) * 25 * (0.8 + chance() * 0.4); if (d > far) { far = d; to = { x: r.x + Math.sin(a) * d, z: r.z - Math.cos(a) * d }; } } return to; };
    let goal = pick(), spot = [s.x, s.z], wait = 0, back = 0, twist = 0, box = [r.x, r.z, r.x, r.z], since = 0;
    for (let t = 0; t < 70; t += DT) {
      if (Math.hypot(goal.x - r.x, goal.z - r.z) < 4) goal = pick();
      const was = { x: r.x, y: r.y, z: r.z };
      if (back > 0) { back -= DT; pedal(turnTo(goal.x, goal.z) > 0 ? -1 : 1, 0, 1); }
      else { pedal(turnTo(goal.x, goal.z) * 2, r.v < 6 ? 1 : 0); wait += DT; if (Math.hypot(r.x - spot[0], r.z - spot[1]) > 1.5) { spot = [r.x, r.z]; wait = 0; } if (wait > 1.5) { wait = 0; goal = open() ?? pick(); if (Math.abs(turnTo(goal.x, goal.z)) > 1 && ++twist % 2) back = 1.5; } }
      inspect(was, Math.hypot(r.x - was.x, r.z - was.z));
      box = [Math.min(box[0], r.x), Math.min(box[1], r.z), Math.max(box[2], r.x), Math.max(box[3], r.z)];
      if (box[2] - box[0] > 7 || box[3] - box[1] > 7) { box = [r.x, r.z, r.x, r.z]; since = t; }
      if (t - since > 25) { if (!passage()) note('trap', r.x, r.z, r.yaw, `no way out for 25 s: ${blame()}`); break; }
    }
  };

  let fell = 0;
  const land = async (x, z, yaw, height) => {
    r.put(x, z, yaw, w);
    r.fly(true, w);
    r.y = Math.max(w.top(x, z), r.base) + height;
    const f = r.flight;
    f.begin(r, 0, 0); f.landed = false; f.stand = 0;
    await pack();
    const life = self ? undefined : city().life;
    // The models nearby arrive while the game goes on, and it stands still.
    for (let i = 0; !self && i < 100 && !w.gather(x, z); i++) { city().marks.update(0, 0, w, r); await nap(50); }
    // Ten seconds, and from far out on the water the time that the way ashore takes at 20 m a second.
    let most = 300, i = 0, home = null;
    for (; i < most && f.on; i++) {
      w.soar(r.x, r.z);
      r.update(DT, { go: 0, brake: 0, turn: 0, sprint: false, hop: false }, w, life);
      if (f.home?.far && !home) { home = f.home; most += Math.hypot(home.x - r.x, home.z - r.z) * 1.5; }
    }
    // On the ground the bicycle must have both wheels down.
    const roof = r.roof, gap = !f.on && !roof && eyes.wheels(), surface = roof && eyes.roof() ? 'roof' : eyes.down(r.x, r.z, r.y)?.name;
    const p = { x: r.x, z: r.z };
    const why = f.on ? `still flying after ${Math.round(i * DT)} s` : r.air || Math.abs(r.y - r.base) > 0.12 ? 'off the ground'
      : roof && (surface !== 'roof' || f.wet || f.high > 0.02) ? 'unsupported roof landing'
      : (roof ? w.shove(p, 0.42, r.y) : w.push(p, 0.42)) > 0.01 || life?.push(p, 0.42, r.y) || (!roof && (w.indoors(r.x, r.z) || eyes.inside())) ? 'inside an obstacle'
      : !surface || (!roof && !r.deck && w.wet(r.x, r.z)) ? 'no dry ground'
      : gap ? gap.kind + ' on landing' : '';
    if (why) note('jetpack', r.x, r.z, r.yaw, why, { from: where(x, z), height, surface });
    if (f.on) { r.fly(false, w); return; }
    if (!roof) return;
    // Off the roof: ride on until the wheels are on the ground, and look whether they got into a house.
    for (let i = 0, turn = 0; i < 900 && (r.roof || r.air); i++) {
      if (i % 45 === 0) turn = r.bump || r.v < 1 ? 1 : (chance() - 0.5) * 0.6;
      r.update(DT, { go: i < 600 ? 1 : 0, brake: 0, turn, sprint: false, hop: i < 600 && r.v > 5 && i % 20 === 0 }, w, life);
    }
    if (r.air || r.y < w.land(r.x, r.z) - 0.3 || (!r.roof && eyes.inside())) note('jetpack', r.x, r.z, r.yaw, r.air ? 'still falling' : 'inside a house after riding off its roof', { from: where(x, z) });
    if (!r.roof) fell++;
  };
  if (self) return window.robot.prove({ home, passage, survey, follow, explore, land, look, ready, found });
  await follow(false, metres);
  await follow(true, Math.min(600, metres / 4));
  const near = streets().filter((s) => !s.bridge && Math.hypot(s.pts[0] - home.x, s.pts[2] - home.z) < 900);
  for (; trips < wander && near.length && performance.now() - from < 38000; trips++) {
    const start = lane(near[(chance() * near.length) | 0], false), s = start[(chance() * start.length) | 0];
    if (s && await ready(s.x, s.z, s.yaw)) explore(s);
    await nap(0);
  }
  let landings = 0;
  for (; landings < 40; landings++) {
    const a = chance() * Math.PI * 2, d = chance() * 500, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d;
    if (!(await ready(x, z, 0))) throw Error('no city for landing');
    await land(x, z, chance() * Math.PI * 2, 12 + chance() * 30);
  }
  for (const n of own) delete r[n];
  return { rode: Math.round(went), seconds: Math.round((performance.now() - from) / 1000), sidewalk: Math.round(sidewalk), checks, landings, fell, tiles: checked, trips, found, path };
}

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = ['trap', 'stuck', 'jetpack', 'no city', 'hole', 'street under water', 'rode through', 'camera', 'step', 'floating', 'sinking', 'bump', 'in the roadway', 'steep'];
let worst = 0;
for (const place of places) {
  const [name, at] = place.split('='), dir = `shots/robot/${name}${SELF === '1' ? '-self' : ''}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = [];
  const began = Date.now(), timer = setTimeout(() => page.context().close().catch(() => {}), 59000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.text().startsWith('robot ')) console.log(`  ${m.text()}`); });
  try {
    await page.addInitScript(prepare);
    await page.goto(`${base}#${at},0,${PLACE}`);
    await page.waitForFunction(() => window.ride && window.ride.info().mode !== 'loading', null, { timeout: 60000 });
    await page.evaluate(() => window.ride.skip());
    await page.waitForFunction(() => window.ride.info().mode === 'riding', null, { timeout: 60000 });
    // The game stands still while the robot rides, and goes on for the pictures.
    await page.evaluate(() => { window.resting = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.resting }); });
    await page.evaluate(eyes);
    if (SELF === '1') await page.evaluate(selfTest);
    const got = await page.evaluate(ride, { metres: Number(METRES), wander: Number(WANDER), self: SELF === '1' });
    if (got.results) {
      for (const { label, ok } of got.results) console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
      if (errors.length || got.results.some((q) => !q.ok)) worst = 99;
      writeFileSync(`${dir}/report.json`, JSON.stringify({ ...got, errors }, null, 1));
      continue;
    }
    got.found.sort((a, c) => bad.indexOf(a.kind) - bad.indexOf(c.kind) || c.count - a.count || Math.abs(c.into ?? 0) - Math.abs(a.into ?? 0));
    await page.addStyleTag({ content: '#hud, #bar, #keys, #credit, #tip, #note, #tools, #spot { display: none !important }' });
    await page.keyboard.press('KeyN');
    const shoot = async (q, file, look, eyes) => {
      await page.evaluate(async ({ q, look, eyes }) => {
        const { rider, city } = window.ride, w = city().world, nap = (ms) => new Promise((done) => setTimeout(done, ms));
        delete rider.chase.update;
        rider.outside = !eyes;
        rider.put(q.x, q.z, q.yaw, w, q.yaw + look);
        for (let i = 0; i < 100 && w.tile(q.x, q.z)?.data.lod !== 0; i++) { w.update(q.x, q.z, {}); w.grow(0.1); await nap(50); }
        rider.put(q.x, q.z, q.yaw, w, q.yaw + look);
        if (q.camera) {
          rider.chase.at.fromArray(q.camera); rider.chase.turn.fromArray(q.turn);
          rider.chase.update = () => {};
        }
        window.resting = false;
      }, { q, look, eyes });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 82 });
      await page.evaluate(() => { window.resting = true; });
      return `${file}.jpg`;
    };
    for (const [i, f] of got.found.slice(0, Number(FINDINGS)).entries()) {
      const back = f.camera || f.wheel || f.kind === 'jetpack' ? 0 : 2.5;
      f.picture = await shoot({ ...f, x: f.x - Math.sin(f.yaw) * back, z: f.z + Math.cos(f.yaw) * back }, `${String(i).padStart(2, '0')}-${f.kind.replaceAll(' ', '-')}`, f.wheel ? 1.4 : f.kind === 'in the roadway' ? 0.35 : 0, false);
    }
    const every = Math.max(1, Math.floor(got.path.length / Math.max(1, Number(FRONTS)))), stops = got.path.filter((_, i) => i % every === 0).slice(0, Number(FRONTS));
    for (const [i, s] of stops.entries()) { s.pictures = []; for (const [word, look] of [['left', -1.25], ['right', 1.25]]) s.pictures.push(await shoot(s, `front-${String(i).padStart(2, '0')}-${word}`, look, true)); }
    const count = {};
    for (const f of got.found) count[f.kind] = (count[f.kind] ?? 0) + 1;
    got.totalSeconds = Math.round((Date.now() - began) / 1000);
    writeFileSync(`${dir}/report.json`, JSON.stringify({ name, at, ...got, path: undefined, count, errors, stops }, null, 1));
    console.log(`${name}: ${(got.rode / 1000).toFixed(1)} km in ${got.seconds} s, ${got.sidewalk} m on sidewalks, ${got.checks} wheel checks, ${got.landings} landings, ${got.fell} rides off a roof, ${got.trips} trips off the streets, ${got.tiles} tiles. ${got.totalSeconds} s including pictures.`, Object.entries(count).map(([k, n]) => `${n} × ${k}`).join(', ') || 'nothing found', errors.length ? `ERRORS ${errors.join(' | ')}` : '');
    for (const f of got.found.slice(0, 8)) console.log(`  ${f.count} × ${f.kind.padEnd(8)} ${f.at.padEnd(26)} ${f.street || '(no name)'}: ${f.why}`);
    worst = Math.max(worst, got.found.filter((x) => bad.indexOf(x.kind) < 2).length);
  } catch (e) { console.log(`${name}: the robot failed. ${e.message.slice(0, 300)}`); worst = 99; }
  finally { clearTimeout(timer); await page.context().close(); }
}
await b.close();
process.exit(worst ? 1 : 0);
