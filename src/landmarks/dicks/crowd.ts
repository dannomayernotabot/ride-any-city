import type { Landmark } from '..';
import { scene } from '../corner';

export const PEOPLE: Landmark[] = [
  scene('Line at Dick’s, Broadway', 47.619322, -122.321193, 90, () => import('./people').then(m => site => m.people(site, 'broadway')), 0, 0, 125),
  scene('Line at Dick’s, Wallingford', 47.661063, -122.327798, 0, () => import('./people').then(m => site => m.people(site, 'wallingford')), 0, 0, 125),
  scene('Line at Dick’s, Lake City', 47.718219, -122.296935, 90, () => import('./people').then(m => site => m.people(site, 'lakecity')), 0, 0, 125),
  scene('Line at Dick’s, Queen Anne', 47.623467, -122.356393, 0, () => import('./people').then(m => site => m.people(site, 'queenanne')), 0, 0, 125),
  scene('Line at Dick’s, Holman Road', 47.696410, -122.371662, 0, () => import('./people').then(m => site => m.people(site, 'holman')), 0, 0, 125),
];
