import * as THREE from 'three';

// Every part of the locks comes with its own mesh of concrete, of painted steel, of small things and of lamps, so that the first wall stands early.
// When all of them are there, those of one kind become one mesh. The sun draws everything up to three times more, so each mesh less saves up to four draws.

export type Weld = 'concrete' | 'steel' | 'fine' | 'lamps';
export const weld = <T extends THREE.Mesh>(o: T, kind: Weld): T => { o.userData.weld = kind; return o; };
/** Makes one mesh of all that were marked alike below root, and takes them away. Copies one of them in each step. */
export function* welded(root: THREE.Group): Generator<void, Partial<Record<Weld, THREE.Mesh>>> {
  const kinds: Partial<Record<Weld, THREE.Mesh[]>> = {}, out: Partial<Record<Weld, THREE.Mesh>> = {};
  root.traverse((o) => { const k = o.userData.weld as Weld | undefined; if (k) (kinds[k] ??= []).push(o as THREE.Mesh); });
  for (const [kind, all] of Object.entries(kinds) as [Weld, THREE.Mesh[]][]) {
    const size = all.reduce((n, o) => n + o.geometry.attributes.position.count, 0), g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const to = new Float32Array(size * 3); let at = 0; yield;
      for (const o of all) { const a = o.geometry.attributes[name]; to.set(a.array as Float32Array, at); at += a.count * 3; yield; }
      g.setAttribute(name, new THREE.BufferAttribute(to, 3));
    }
    g.computeBoundingSphere(); yield;
    const first = all[0], one = new THREE.Mesh(g, first.material);
    one.name = `All ${kind}`; one.castShadow = first.castShadow; one.receiveShadow = first.receiveShadow; one.userData = { ...first.userData, weld: undefined };
    for (const o of all) { o.removeFromParent(); o.geometry.dispose(); }
    root.add(one); out[kind] = one; yield;
  }
  return out;
}
