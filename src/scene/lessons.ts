import * as THREE from 'three';
import type { Person } from './people';
import { bake, type Clip, ROWS } from './poses';

/** Keep drawing from the old sheet until the new one is complete. Columns are in pixels, including last frame's motion marks. */
export function* teach(p: Person, clips: Record<string, Clip>): Generator<unknown, number> {
  const { uMove, uSize } = p.uniforms, extra = Object.values(clips).reduce((w, c) => w + c.n + 1, 0), strip = new Uint16Array(extra * ROWS * 4);
  yield* bake(p.joints, p.walk, p.frames, clips, extra, (i, v) => { strip[i] = THREE.DataUtils.toHalfFloat(v); });
  // Another lesson can finish in between frames. Keep the baked strip and copy from the newest sheet.
  for (;;) {
    const old: THREE.DataTexture = uMove.value, first = old.image.width, src = old.image.data as Uint16Array;
    const width = first + extra, data = new Uint16Array(width * ROWS * 4);
    for (let y = 0; y < ROWS; y++) {
      data.set(src.subarray(y * first * 4, (y + 1) * first * 4), y * width * 4);
      data.set(strip.subarray(y * extra * 4, (y + 1) * extra * 4), (y * width + first) * 4);
      if (y % 24 === 23) yield;
    }
    if (uMove.value !== old) continue;
    const bones = new THREE.DataTexture(data, width, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
    bones.magFilter = bones.minFilter = THREE.LinearFilter; bones.needsUpdate = true;
    uMove.value = bones; uSize.value.x = width; old.dispose();
    return first;
  }
}
