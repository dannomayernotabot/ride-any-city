import * as THREE from 'three';
import { waterMaterial } from '../../scene/water';
import type { P2 } from '../kit';
import type { Now } from '.';
import { BASINS, DAM, LAKE, LARGE, SALT, SMALL, SQUARE, type Lock, type Pair } from './plan';

/** The water of the map, for sheets of our own. It is also drawn in passes without haze. */
export function still() {
  const m = waterMaterial(), compile = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'lock water';
  m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
  return m;
}

function surface(points: P2[], material: THREE.Material, name: string) {
  const g = new THREE.BufferGeometry(), n = points.length;
  const tint = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
  // The colour the map mixes for the ship canal at this place.
  for (let i = 0; i < n; i++) tint.setXYZW(i, 71 / 255, 95 / 255, 95 / 255, 32 / 255);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, z]) => [x, .02, z]), 3));
  g.setIndex(THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, z)), []).flat().reverse());
  g.computeVertexNormals();
  g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(n * 2).fill(99), 2));
  g.setAttribute('tint', tint);
  const o = new THREE.Mesh(g, material); o.name = name; o.receiveShadow = true;
  return o;
}

// Both sheets end on the same line down the middle of the mitre. Beyond each pivot they run into the concrete.
const seam = (p: Pair): P2[] => [[p.a[0], p.a[1] - 1], p.a, p.tip, p.b, [p.b[0], p.b[1] + 1]];
export function water(root: THREE.Group) {
  const material = still();
  const pool = (l: Lock) => surface([...seam(l.west), ...seam(l.east).reverse()], material, l.name);
  const large = pool(LARGE), small = pool(SMALL), [shore, edge] = BASINS[1].slice(20);
  const lake = surface([...seam(LARGE.east), ...seam(SMALL.east), [DAM.sill, SMALL.east.b[1] + 1], [DAM.sill, DAM.v1],
    [shore, DAM.v1], [shore, SQUARE[1]], [SQUARE[2], SQUARE[1]], [SQUARE[2], edge], [104, edge], [104, LARGE.east.a[1] - 1]], material, 'Lake');
  lake.position.y = LAKE;
  root.add(large, small, lake);
  return (now: Now) => { large.position.y = now.large.level; small.position.y = now.small.level; };
}

// A broken spiral, feathered on both edges. The bubbles in a boil disperse as the ring expands.
export function foam(root: THREE.Group) {
  const pos: number[] = [], rgba: number[] = [], index: number[] = [];
  const segments = 20;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, a = t * 8.1, width = (.17 + .11 * Math.cos(a * 5)) * Math.sin(Math.PI * t);
    for (const k of [-1, 0, 1]) {
      const r = .34 + .7 * t + width * k + .042 * Math.sin(4 * a) + .063 * Math.cos(3 * a);
      pos.push(r * Math.cos(a), 0, r * Math.sin(a)); rgba.push(.6, .74, .72, k ? 0 : .5);
    }
    const j = i * 3;
    if (i) index.push(j - 3, j - 2, j, j, j - 2, j + 1, j - 2, j - 1, j + 1, j + 1, j - 1, j + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4)); g.setIndex(index);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -24 });
  m.forceSinglePass = true;
  const rings = new THREE.InstancedMesh(g, m, 84), mat = new THREE.Matrix4(), locks = [LARGE, SMALL];
  rings.name = 'Culverts'; rings.frustumCulled = false; root.add(rings);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(rings.count), 1);
  g.setAttribute('fade', fade);
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float fade;\n' + shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.a *= fade;');
  };
  let count = 0;
  const swirl = (x: number, y: number, z: number, w: number, depth: number, angle: number, opacity: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    mat.set(c * w, 0, -s * w, x, 0, 1, 0, y + .054, s * depth, 0, c * depth, z, 0, 0, 0, 1);
    rings.setMatrixAt(count, mat); fade.setX(count++, opacity);
  };
  return (now: Now) => {
    count = 0;
    for (let i = 0; i < locks.length; i++) {
      const l = locks[i], state = now[l.name], flow = state.flow, time = now.time, n = i ? 5 : 13;
      for (let k = 0; k < 2; k++) {
        const sign = k ? -1 : 1, z = k ? l.v1 : l.v0, gate = k ? l.east : l.west;
        const head = k ? LAKE - state.level : state.level - SALT;
        if (head > .05) {
          const t = (time * 1.7) % 1;
          swirl(gate.tip[0] - .67, k ? state.level : SALT, gate.tip[1], .3 + t * .6, .19 + t * .42, time, 1 - t);
        }
        if (!flow) continue;
        for (let j = 0; j < n; j++) {
          const t = (time * (flow > 0 ? .43 : .16) + j * .618 + k * .43) % 1, r = .26 + t * (i ? 1.38 : 2.17);
          const x = l.west.tip[0] + (l.east.a[0] - l.west.tip[0]) * (j + .57) / n;
          swirl(x + Math.sin(j * 8) * t, state.level, z + sign * (1.25 + t), r * 1.2, r, sign * (t * 4 + j), Math.sin(t * Math.PI) * (flow > 0 ? .83 : .22));
        }
        if (flow < 0) for (let j = 0; j < 7; j++) {
          const t = (time * .44 + j * .571) % 1;
          swirl(l.west.a[0] - 1.7 - t * 8, SALT, z + sign * (1 + t * (2 + .64 * Math.sin(j * 9))), 1.24 + t * 1.7, .56 + t, j + t * 3, (1 - t) * Math.min(1, 12 * t));
        }
      }
    }
    rings.count = count; rings.instanceMatrix.needsUpdate = fade.needsUpdate = true;
  };
}
