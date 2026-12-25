// Give the real rider a short, flat test street. The page closes without drawing it.
export function selfTest() {
  window.robot.prove = async ({ home, passage, survey, follow, explore, land, look, ready, found }) => {
    const { rider: r, city } = window.ride, w = city().world, d = w.tile(r.x, r.z).data;
    const mid = d.size / 2, x = d.x + mid, z = d.z + mid, results = [];
    const check = (label, ok) => results.push({ label, ok: !!ok });
    const has = (kind, why) => found.some((f) => (f.kind === kind || f.also === kind) && (!why || f.why === why));
    const road = { pts: [x, 0, z, x, 0, z - 250], half: 4, walk: 2, verge: 0, rank: 3, oneway: 1 };
    const ring = [x-2,z-2, x+2,z-2, x+2,z+2, x-2,z+2, x-2,z-2], solid = [];
    for (let i = 0; i < 8; i += 2) solid.push(...ring.slice(i, i + 4));
    const quad = (points) => ({
      pos: new Float32Array(points.map((v, i) => i % 3 === 1 ? v : mid + v)), idx: new Uint16Array([0,1,2, 0,2,3]),
      nor: new Int8Array(16), uv: new Float32Array(8), col: new Uint8Array(16),
    });
    const flat = (a, b, y, l = -4, h = 4) => quad([l,y,-a, h,y,-a, h,y,-b, l,y,-b]);
    Object.assign(home, { x, z });
    w.dead = true; w.tiles.clear(); w.rising = false; w.update = () => {};
    w.walkways = []; w.bystanders = []; w.marks = w.models = null; w.bodies = []; w.still = new window.robot.Cells(24);
    w.put({ ...d, cells: 1, heights: new Float32Array(4), roads: [road], streets: [{ name: 'Test St', pts: new Float32Array([x,z,x,z-250]) }],
      relief: undefined, level: undefined,
      courts: [], corners: [], posts: [x+2,z-30,0.1,3, x+2,z-45,0.1,3], solid, firm: solid.length, fixed: solid.length, meshes: { road: flat(-10, 60, 0.06) } });
    const t = w.tile(x, z), add = (name, data) => t.group.add(w.sheet(t.data, name, data));
    add('road', flat(9, 15, 0.18));
    add('road', flat(60, 100, -0.2)); add('road', flat(100, 140, 0.33)); // missing entirely from 140 to 185
    add('road', flat(185, 250, 0.06));
    add('walk', flat(0, 250, 0.19, 4, 6)); add('walk', flat(0, 250, 0.19, -6, -4));
    add('wall', quad([-7,0,-38, 7,0,-38, 7,4,-38, -7,4,-38]));
    w.wet = (_, b) => b < z - 230;
    w.land = (_, b) => b > z - 190 ? 0 : 0.6 + Math.min(8, (z - 190 - b) / 2);
    r.put(x, z - 52, 0, w);
    look(); await land(x, z - 52, 0, 15);
    check('clear street and safe landing', !found.length);
    r.put(x, z - 12, 0, w);
    check('12 cm is allowed', !window.robot.eyes.wheels());
    r.put(x, z - 80, 0, w); r.air = true;
    check('jump is allowed', !window.robot.eyes.wheels());
    r.put(x, z - 229, 0, w);
    check('can turn back at water', passage());
    t.posts.add(t.data.posts.length, x-5, z-20, x-5, z-20, 1);
    t.data.posts.push(x-5, z-20, 0.2, 3);
    r.put(x-5, z-19, 0, w);
    check('can pass a sidewalk post', passage(0));
    survey();
    check('two posts, one finding', found.filter((f) => f.kind === 'in the roadway').length === 1 && found.find((f) => f.kind === 'in the roadway')?.count === 2);
    check('flood', has('street under water'));
    explore({ x, z, yaw: 0 });
    check('closed ring', has('trap'));
    r.put(x, z, 0, w); r.v = 5;
    await follow(false, 200);
    for (const kind of ['stuck', 'bump', 'rode through', 'floating', 'sinking', 'hole', 'step', 'steep']) check(kind, has(kind));
    check('no steps between rides', found.find((f) => f.kind === 'step')?.count === 1);
    const before = found.find((f) => f.kind === 'rode through')?.count ?? 0;
    await follow(true, 50);
    check('wall across sidewalk', found.some((f) => f.kind === 'rode through' && f.count > before));
    r.put(x, z - 36, 0, w); r.chase.at.set(x, 1.6, z - 39); look();
    check('camera in wall', has('camera', 'inside a wall'));
    r.chase.at.set(x, -0.4, z - 35); look();
    check('camera below street', has('camera', 'under the ground'));
    await land(x, z - 52, 0, 800);
    check('landing timeout', has('jetpack', 'still flying after 10 s'));
    await land(x, z - 80, 0, 15);
    check('landing above street', has('jetpack', 'floating on landing'));
    await land(x, z - 150, 0, 15);
    check('landing over a hole', has('jetpack', 'no dry ground'));
    t.posts.add(t.data.posts.length, x, z - 52, x, z - 52, 1);
    t.data.posts.push(x, z - 52, 0.3, 2);
    await land(x, z - 52, 0, 15);
    check('lands clear of a post', !has('jetpack', 'inside an obstacle') && Math.hypot(r.x - x, r.z - z + 52) > 0.62);
    w.tiles.delete(d.key); await ready(x, z, 0);
    check('missing tile', has('no city'));
    return { results, found };
  };
}
