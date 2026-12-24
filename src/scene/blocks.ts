import * as THREE from 'three';
import { RUN } from '../shared/blocks';

const frustum = new THREE.Frustum(), clip = new THREE.Matrix4(), box = new THREE.Box3();

/** The index never changes. Let each camera draw from the first block in its view through the last.
 * Drawing some extra triangles in between costs less than sending a new index for every shadow. */
export function inView(mesh: THREE.Mesh, runs: Float32Array) {
  const g = mesh.geometry, bounds = g.boundingBox = new THREE.Box3();
  for (let i = 0; i < runs.length; i += RUN) bounds.expandByPoint(box.min.fromArray(runs, i)).expandByPoint(box.max.fromArray(runs, i + 3));
  g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  const visible = (i: number) => {
    box.min.fromArray(runs, i); box.max.fromArray(runs, i + 3);
    return frustum.intersectsBox(box);
  };
  const select = (camera: THREE.Camera) => {
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld));
    let first = 0, last = runs.length - RUN;
    if (!frustum.intersectsBox(bounds)) return g.setDrawRange(0, 0);
    while (first <= last && !visible(first)) first += RUN;
    if (first > last) return g.setDrawRange(0, 0);
    while (last > first && !visible(last)) last -= RUN;
    g.setDrawRange(runs[first + 6], runs[last + 6] + runs[last + 7] - runs[first + 6]);
  };
  mesh.onBeforeRender = (_, _scene, camera) => select(camera);
  mesh.onBeforeShadow = (_, _o, _camera, shadow) => select(shadow);
}
