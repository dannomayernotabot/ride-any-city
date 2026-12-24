import * as THREE from 'three';
import { originAt, toLocal } from '../shared/geo';
import { DETROIT } from './detroit';
import { FAMOUS } from './famous';
import { MORE } from './more';
import { SEATTLE } from './seattle';

/**
 * Something the map cannot describe well enough, modelled by hand.
 * To add one for your own city, write a file like seattle.ts and list it below.
 */
export interface Landmark {
  name: string; lat: number; lon: number;
  /** Buildings from the map whose middle is this close (metres) are left out, because the model stands there. */
  clear?: number;
  /** Compass bearing the front looks to. */
  look?: number;
  build(): THREE.Object3D;
  /** Called every frame with the seconds since the start. */
  move?(o: THREE.Object3D, time: number, night: number): void;
}
export const LANDMARKS: Landmark[] = [...SEATTLE, ...FAMOUS, ...MORE, ...DETROIT];

const REACH = 12000;
export function landmarksNear(lat: number, lon: number): { mark: Landmark; x: number; z: number }[] {
  const o = originAt(lat, lon);
  return LANDMARKS.map((mark) => { const [x, z] = toLocal(o, mark.lat, mark.lon); return { mark, x, z }; }).filter((m) => Math.hypot(m.x, m.z) < REACH);
}

export class Landmarks {
  readonly group = new THREE.Group();
  private all: { mark: Landmark; o: THREE.Object3D; placed: boolean }[] = [];
  constructor(list: ReturnType<typeof landmarksNear>) {
    for (const { mark, x, z } of list) {
      const o = mark.build();
      o.position.set(x, 0, z);
      o.rotation.y = -((mark.look ?? 0) * Math.PI) / 180;
      o.visible = false;
      this.group.add(o);
      this.all.push({ mark, o, placed: false });
    }
  }
  /** Puts each model on the ground as soon as the ground there is known. */
  update(time: number, night: number, land: (x: number, z: number) => number | null) {
    for (const m of this.all) {
      const y = m.placed ? null : land(m.o.position.x, m.o.position.z);
      if (y !== null) { m.o.position.y = y; m.o.visible = m.placed = true; }
      if (m.placed) m.mark.move?.(m.o, time, night);
    }
  }
  close() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}
