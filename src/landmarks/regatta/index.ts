import * as THREE from 'three';
import { settled } from '../../shared/ask';
import type { Landmark } from '..';
import { shellHouse } from './shellhouse';
import { conibear } from './conibear';
import type { Day } from './day';

interface Visit { day?: Day; retry?: number; close(): void }

const cut: Landmark = {
  name: 'Montlake Cut', lat: 47.647291, lon: -122.304620, look: 0,
  build: () => new THREE.Group(),
  visit(o, time, night, x, z, world, sound) {
    const d = Math.hypot(x,z), parent = o.parent!;
    const state: Visit | undefined = o.userData.visit;
    if (d > 900) { state?.close(); return false; }
    if (state?.day) { state.day.visit(night); return false; }
    if (d > 620 || (state && (!state.retry || time < state.retry))) return false;
    state?.close();
    const here: Visit = { close() {
      parent.removeEventListener('removed', here.close);
      delete o.userData.visit; here.day?.close(); o.visible = false;
    } };
    o.userData.visit = here;
    // Landmarks.close removes the whole parent in one go, even halfway through a build.
    parent.addEventListener('removed', here.close);
    settled.then(async () => {
      if (o.userData.visit !== here) return;
      const { Day } = await import('./day');
      if (o.userData.visit === here && parent.parent) here.day = new Day(o, world, sound);
    }).catch(e => { console.warn(cut.name, e); here.retry = time + 15; });
    return false;
  },
};

export const regatta: Landmark[] = [cut, shellHouse, conibear];
