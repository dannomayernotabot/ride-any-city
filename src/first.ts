// The very first thing that runs, before the page builds its bicycle and its trees: that takes half a second in which the map can already be on its way.
import { begin } from './crew';
import { HOME, readHash } from './places';

begin(readHash(location.hash) ?? HOME);
