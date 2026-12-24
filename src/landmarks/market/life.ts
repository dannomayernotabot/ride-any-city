import * as THREE from 'three';
import type { Sound } from '../../audio';
import type { Land, Tick } from './batch';

// Stands in while the people of the market are rebuilt.
export function people(_hall: THREE.Group, _night: THREE.IUniform, _sound?: Sound, _land?: Land): Tick { return () => {}; }
