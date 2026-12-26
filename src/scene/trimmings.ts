import { frost } from './snow';
import * as THREE from 'three';
import { BIT, BITS_ACROSS, FIT } from '../shared/types';
import type { World } from '../world';
import { fit } from './fittings';

/** How far off larger pieces, thin bars and the small things on the walls are still drawn, in metres. */
const REACH = [430, 150], ALPINE = [205, 85], SMALL = 75;

/**
 * Steps, railings, door frames, fire escapes: hundreds of thousands of plain boxes in a tile. They arrive as short records,
 * and only the blocks around the rider are turned into boxes.
 */
export class Trimmings {
  readonly group = new THREE.Group();
  private cube = new THREE.BoxGeometry(2, 2, 2);
  private stuff = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0.05, envMapIntensity: 0.55 });
  private blocks = new Map<string, THREE.InstancedMesh>();
  /** The small things on the walls around, all in one, and where the rider was when they were made. */
  private small?: THREE.InstancedMesh; private last = [Infinity, Infinity, -1];
  private x = Infinity; private z = Infinity; private seen = -1;
  constructor(private world: World) { if (world.region.snow) frost(this.stuff); }

  update(x: number, z: number, high: boolean) {
    this.group.visible = !high;
    if (!high && (this.last[2] !== this.world.version || Math.hypot(x - this.last[0], z - this.last[1]) > 12)) this.hang(Math.round(x), Math.round(z));
    // Once all the blocks are up, check again only after moving or receiving another tile.
    if (high || (this.seen === this.world.version && Math.hypot(x - this.x, z - this.z) < 6)) return;
    const reach = this.world.region.alpine ? ALPINE : REACH;
    const far = (cx: number, cz: number, side: number) => Math.hypot(Math.max(cx - x, 0, x - cx - side), Math.max(cz - z, 0, z - cz - side));
    for (const [id, m] of this.blocks) {
      const { x: bx, z: bz, side, thin, key } = m.userData;
      if (this.world.tiles.get(key)?.data.bits === m.userData.bits && far(bx, bz, side) < reach[thin] + 40) continue;
      this.group.remove(m); m.dispose(); this.blocks.delete(id);
    }
    let made = 0;
    for (const [key, { data: d }] of this.world.tiles) {
      if (d.lod || !d.bits.length || far(d.x, d.z, d.size) > reach[0] + 6) continue;
      const side = d.size / BITS_ACROSS, n = BITS_ACROSS * BITS_ACROSS;
      for (let thin = 0; thin < 2; thin++) for (let k = 0; k < n; k++) {
        const bx = d.x + Math.floor(k / BITS_ACROSS) * side, bz = d.z + (k % BITS_ACROSS) * side, slot = thin * n + k, from = d.bitStarts[slot], to = d.bitStarts[slot + 1], id = `${key}/${slot}`;
        if (to === from || this.blocks.has(id) || far(bx, bz, side) > reach[thin] + 6) continue;
        const m = this.build(d.bits, from, to);
        m.userData = { x: bx, z: bz, side, thin, key, bits: d.bits };
        m.position.set(d.x, 0, d.z);
        this.blocks.set(id, m);
        this.group.add(m);
        if (++made >= 4) return; // the rest follows in the next frames
      }
    }
    this.x = x; this.z = z; this.seen = this.world.version;
  }
  private hang(x: number, z: number) {
    const a: number[] = [];
    for (const { data: d } of this.world.tiles.values()) if (!d.lod && d.fits && x > d.x - SMALL && z > d.z - SMALL && x < d.x + d.size + SMALL && z < d.z + d.size + SMALL) {
      const k = d.fitScale ?? 1, ox = (d.x - x) / k, oz = (d.z - z) / k;
      for (let i = 0; i < d.fits.length; i += FIT) {
        const ax = d.fits[i], az = d.fits[i + 1], bx = d.fits[i + 2], bz = d.fits[i + 3];
        if (Math.hypot((ax + bx) / 2 + ox, (az + bz) / 2 + oz) - Math.hypot(bx - ax, bz - az) / 2 < SMALL / k) fit(a, d.fits, i / FIT, d.x - x, d.z - z, k);
      }
    }
    if (this.small) { this.group.remove(this.small); this.small.dispose(); }
    this.small = a.length ? this.build(new Float32Array(a), 0, a.length / BIT) : undefined;
    if (this.small) { this.small.position.set(x, 0, z); this.group.add(this.small); }
    this.last = [x, z, this.world.version];
  }
  private build(a: Float32Array, from: number, to: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.cube, this.stuff, to - from), m = mesh.instanceMatrix.array as Float32Array, tint = new Float32Array((to - from) * 3), c = new THREE.Color(), box = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = from, o = 0, q = 0; i < to; i++, o += 16, q += 3) {
      const [ax, ay, az, bx, by, bz, w, h, rgb] = a.subarray(i * BIT, i * BIT + BIT), dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz);
      // Across the bar and level; then up from both.
      const sx = flat > 0.02 * l ? dz / flat : 1, sz = flat > 0.02 * l ? -dx / flat : 0, ux = (dy * sz) / l, uy = (dz * sx - dx * sz) / l, uz = (-dy * sx) / l;
      m[o] = sx * w; m[o + 2] = sz * w;
      m[o + 4] = ux * h; m[o + 5] = uy * h; m[o + 6] = uz * h;
      m[o + 8] = dx / 2; m[o + 9] = dy / 2; m[o + 10] = dz / 2;
      m[o + 12] = (ax + bx) / 2; m[o + 13] = (ay + by) / 2; m[o + 14] = (az + bz) / 2; m[o + 15] = 1;
      c.set(rgb).toArray(tint, q);
      box.expandByPoint(p.set(ax, ay, az)).expandByPoint(p.set(bx, by, bz));
    }
    mesh.instanceColor = new THREE.InstancedBufferAttribute(tint, 3);
    mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    mesh.boundingSphere.radius += 1.5;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  close() { this.group.removeFromParent(); this.small?.dispose(); for (const m of this.blocks.values()) m.dispose(); this.blocks.clear(); this.cube.dispose(); this.stuff.dispose(); }
}
