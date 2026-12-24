import { expect, it } from 'vitest';
import * as THREE from 'three';
import { inView } from '../src/scene/blocks';
import { blocks, RUN } from '../src/shared/blocks';

it('keeps whole triangles in view even across several blocks and outside a tile', () => {
  const pos = new Float32Array([95, 20, 90, -10, -1, 0, 20, 3, 50, 92, 8, 104]);
  for (const indices of [Uint16Array, Uint32Array]) {
    const original = new indices([0, 1, 2, 1, 3, 0, 3, 0, 2]);
    const { idx, runs } = blocks(pos, original, 100, 10);
    expect(idx).toEqual(new indices([1, 3, 0, 0, 1, 2, 3, 0, 2]));
    expect(runs.length).toBe(2 * RUN);
    expect(Array.from(runs.slice(RUN))).toEqual([-10, -1, 0, 95, 20, 104, 3, 6]);
  }
});

it('selects a fresh range for the rider and each shadow without rewriting the index', () => {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  const g = mesh.geometry.setIndex([0, 1, 2, 3, 4, 5]);
  mesh.position.x = 20; mesh.updateMatrixWorld();
  inView(mesh, new Float32Array([0, 0, -5, 1, 1, -4, 0, 3, 10, 0, -5, 11, 1, -4, 3, 3]));
  const scene = new THREE.Scene(), renderer = {} as THREE.WebGLRenderer, group = new THREE.Group();
  const eye = new THREE.PerspectiveCamera(45, 1, 0.1, 20), sun = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
  eye.position.x = 20; eye.updateMatrixWorld();
  sun.position.x = 30; sun.updateMatrixWorld();
  const draw = () => mesh.onBeforeRender(renderer, scene, eye, g, mesh.material, group);
  draw();
  expect(g.drawRange).toEqual({ start: 0, count: 3 });
  mesh.onBeforeShadow(renderer, scene, eye, sun, g, mesh.material, group);
  expect(g.drawRange).toEqual({ start: 3, count: 3 });
  eye.position.x = 25; eye.updateMatrixWorld(); draw();
  expect(g.drawRange.count).toBe(0);
  expect(g.index!.version).toBe(0);
});
