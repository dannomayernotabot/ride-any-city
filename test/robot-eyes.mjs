// Installed by Playwright before the game starts. Keep just positions and indices, only on nearby tiles.
export function prepare() {
  window.rideRobot = ({ World, ...tools }) => {
    const sheet = World.prototype.sheet;
    World.prototype.sheet = function (tile, name, data) {
      const mesh = sheet.call(this, tile, name, data);
      if (!tile.lod) {
        mesh.name = name;
        mesh.geometry.attributes.position.onUpload(() => {});
        mesh.geometry.index.onUpload(() => {});
      }
      return mesh;
    };
    window.robot = tools;
  };
}

/** Installed in the page. All distances are in metres. */
export function eyes() {
  const { Ray, Cells, WHEELS } = window.robot, { rider: r, city } = window.ride, w = city().world;
  const ray = new Ray(), vector = () => ray.origin.clone(), a = vector(), b = vector(), c = vector(), point = vector();
  const bins = new WeakMap();
  // A whole tile can have millions of triangles. Look only in the square under the ray.
  function nearby(mesh, x, z) {
    const g = mesh.geometry, p = g.attributes.position.array, idx = g.index.array;
    let grid = bins.get(g);
    if (!grid) {
      if (!idx.length || !p.length) throw Error('Missing triangles for ' + mesh.name);
      grid = new Cells(8);
      const pad = mesh.name === 'wall' ? 4 : 1;
      for (let i = 0; i < idx.length; i += 3) {
        const j = idx[i] * 3, k = idx[i + 1] * 3, l = idx[i + 2] * 3;
        grid.add(i, Math.min(p[j], p[k], p[l]), Math.min(p[j+2], p[k+2], p[l+2]), Math.max(p[j], p[k], p[l]), Math.max(p[j+2], p[k+2], p[l+2]), pad);
      }
      bins.set(g, grid);
    }
    return grid.get(x, z);
  }
  function cast(names, x, y, z, dx, dy, dz, far, both = false) {
    let hit;
    ray.direction.set(dx, dy, dz).normalize();
    for (const t of w.around(x, z, 5)) for (const mesh of t.group.children) {
      // The robot rides with rendering paused. Alpine tiles still have the last camera's visibility.
      if (!names.includes(mesh.name) || (!mesh.visible && !w.region.alpine)) continue;
      const g = mesh.geometry, p = g.attributes.position, idx = g.index.array;
      ray.origin.set(x - t.data.x, y - mesh.position.y, z - t.data.z);
      for (const i of nearby(mesh, ray.origin.x, ray.origin.z)) {
        a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i+1]); c.fromBufferAttribute(p, idx[i+2]);
        if (!ray.intersectTriangle(a, b, c, !both, point)) continue;
        const d = ray.origin.distanceTo(point);
        if (d > far) continue;
        far = d; hit = { name: mesh.name, y: point.y + mesh.position.y, back: b.sub(a).cross(c.sub(a)).dot(ray.direction) > 0 };
      }
    }
    return hit;
  }
  const ground = ['land', 'use', 'green', 'road', 'walk', 'curb', 'mark', 'deck'];
  const down = (x, z, y) => cast(ground, x, y + 1, z, 0, -1, 0, Infinity);
  function wheels() {
    if (r.air) return;
    const { y, pitch } = r.stands, { wheel, rear, front } = WHEELS;
    let worst;
    for (const offset of [rear, front]) {
      const far = -offset * Math.cos(pitch) - wheel * Math.sin(pitch), axle = y - offset * Math.sin(pitch) + wheel * Math.cos(pitch);
      // A tyre can rest on the lip of a kerb before its centre reaches it.
      let gap = Infinity, layer;
      for (let i = -3; i <= 3; i++) {
        const s = i * 0.1, x = r.x + (far + s) * Math.sin(r.yaw), z = r.z - (far + s) * Math.cos(r.yaw);
        if (w.tile(x, z)?.data.lod !== 0 || w.walkway(x, z, w.land(x, z), r.y) !== undefined) return;
        const hit = down(x, z, axle - wheel);
        if (!hit) continue;
        const space = axle - Math.sqrt(wheel * wheel - s * s) - hit.y;
        if (space < gap) { gap = space; layer = hit.name; }
      }
      if (!layer) return { kind: 'hole', why: 'no ground under the wheel' };
      if (Math.abs(gap) > 0.12001 && Math.abs(gap) > Math.abs(worst?.into ?? 0))
        worst = { kind: gap > 0 ? 'floating' : 'sinking', why: `${Math.round(Math.abs(gap) * 100)} cm at the ${layer}`, into: gap, wheel: offset === rear ? 'rear' : 'front' };
    }
    return worst;
  }
  function camera() {
    const { x, y, z } = r.chase.at;
    if (w.tile(x, z)?.data.lod !== 0) return;
    // Looking back at the rider, the first wall must face away from us to put us inside.
    const dx = r.x - x, dy = r.y + 1.2 - y, dz = r.z - z;
    if (cast(['wall'], x, y, z, dx, dy, dz, Math.hypot(dx, dy, dz), true)?.back) return 'inside a wall';
    if (cast(r.deck ? ground : ground.slice(0, -1), x, y + 2, z, 0, -1, 0, 2)?.y > y + 0.01) return 'under the ground';
  }
  // Only the part the chest really travelled, never a wall we stopped short of.
  function through(from) {
    const dx = r.x - from.x, dy = r.y - from.y, dz = r.z - from.z, d = Math.hypot(dx, dy, dz);
    if (d > 0.001 && d < 1 && !r.bump) return cast(['wall', 'roof', 'deck', 'curb'], from.x, from.y + 1.2, from.z, dx, dy, dz, d)?.name;
  }
  function inside() {
    // Two unrelated walls can face away across open ground. Check overhead as well.
    if (!cast(['roof'], r.x, r.y + 1.2, r.z, 0, 1, 0, Infinity, true)) return false;
    return [-1, 1].every((dx) => {
      for (let s = 0; s < 80; s += 4) {
        const hit = cast(['wall'], r.x + dx * s, r.y + 1.2, r.z, dx, 0, 0, 4, true);
        if (hit) return hit.back;
      }
      return false;
    });
  }
  function roof() {
    const y = cast(['roof'], r.x, r.y + 0.2, r.z, 0, -1, 0, 0.4, true)?.y ?? -Infinity;
    return Math.abs(Math.max(y, w.perch.under(r.x, r.z, r.y + 0.2)) - r.y) < 0.15;
  }
  window.robot.eyes = { wheels, camera, through, down, inside, roof };
}
