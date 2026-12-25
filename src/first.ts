// The very first thing that runs, before the page builds its bicycle and its trees: that takes half a second in which the map can already be on its way.
import { begin } from './crew';
import { districts } from './landmarks/districts';
import { stuck } from './machine';
import { HOME, readHash } from './places';

const place = readHash(location.hash) ?? HOME;
if (!stuck) {
  begin(place);
  // Warm the module cache. The deadline for using these files still starts in landmarksNear.
  if (place === HOME) void Promise.allSettled(districts.map((f) => f.load()));
}
