import * as THREE from 'three';
import { settled } from '../../shared/ask';
import type { Landmark } from '..';
import { scene } from '../corner';
import { made, prism, rect } from '../kit';

const stage = scene('Jimi Hendrix Statue', 47.615509, -122.320682, 235, () => import('./statue').then(m => m.statue()));

export const GUITARIST: Landmark[] = [{
  ...stage,
  // No bin between him and those who look at him. The tree 2.7 m to the north stays.
  frontage: { width: 0, noParking: 0, free: [[-.74, -.52, 2], [-2.45, -2.08, 1]] },
  visit(o, t, night, east, south, world, sound) {
    const inside = stage.visit!(o, t, night, east, south, world);
    // Even a jump straight to another stop must cut off the sound.
    o.children[0]?.userData.hear?.(sound, t, east, south);
    return inside;
  }
}];

// The corner house behind him. The start of the game does not wait for a file that comes late, and then he would be missing
// too. So this file stays small: a plain block of the same size stands there until somebody comes near.
const block = rect(33.4, 39, .1, 19.5);
export const HOUSE: Landmark[] = [{
  name: '1600 Broadway', lat: 47.615509, lon: -122.3206588, look: 269.3, clear: 21, body: [block],
  frontage: { width: 33.4, noParking: 0, wall: [-16.6, -.22, 16.6, -.22], lights: [[-3.5, 3.9, -.53, 8, 9, 0, 0, 1, .84, .63], [2.8, 3.9, -.53, 8, 9, 0, 0, 1, .84, .63], [.9, 1.7, -.14, 3, 6, 0, -1, 1, .89, .73]] },
  build() { const o = new THREE.Group(); o.add(made([prism(block, -3, 9.8, 0xe5d4ad)], 'stone')); return o; },
  visit(o, _t, _night, east, south) {
    const d = Math.hypot(east, south), state = o.userData;
    if (d < 900 && !state.loading) {
      state.loading = true;
      settled.then(() => import('./house')).then(m => { state.tick = m.house(o); }).catch(e => { console.warn('1600 Broadway', e); setTimeout(() => { state.loading = false; }, 15000); });
    }
    state.tick?.(d);
    return false;
  }
}];
