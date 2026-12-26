import { market } from '../districts';

// The district is already here when it opens the hall. Use the loaded plan
// so a successful retry never has to wait for the original address.
export const { arcade, bay, corner, economy, footing, frame, front, grade, grid, main, north,
  promenade, sanitary, tables, terrace, theatre, triangle, vans, wall, width, wings } = market;
export type { Frame } from '../pikeplace';
