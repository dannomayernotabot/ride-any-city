// What is known about Lincoln Avenue beyond the map of the game. Data only: the workers that lay the street and the models that stand on it both read it.
// Lights and bus stops are those of OpenStreetMap (December 2026); shelters stand where the pavement of the game has room for them.

/** Ninth and Lincoln. All other places are in metres from here: along the avenue towards Third, and across it towards the river. */
export const NINTH = { lat: 40.486779, lon: -106.835722 };
/** The same as metres to the east and to the south. */
export const along = (a: number, c: number): [number, number] => [0.788 * a - 0.616 * c, 0.616 * a + 0.788 * c];

/** The corners with traffic lights: Thirteenth, Eleventh, Ninth, Eighth, Seventh, Fifth and Third. Only there a crosswalk leads over the avenue, and it is of red bricks. */
export const LIGHTS = [-505, -230.8, 0, 114.6, 231.1, 462.5, 695.9];
/** At Eleventh the corner shop leaves only two metres along the uphill kerb. */
export const NARROW: [number, number][] = [[-230.8, -9]];
/** The middle of each bus shelter. */
export const STOPS: [number, number][] = [[739, 11], [649, -13.6], [495, 12], [419, -12], [265, 12], [186, -13], [37, 12], [-44.6, -11.6], [-183, 12.4], [-285, -10.9], [-479, 12.9]];
/** Where the lit trees stand (places/lincoln-tree-lights.ts), in metres along the avenue: on the side of the courthouse, and on the side of the river. No lantern stands in front of a trunk. */
export const TRUNKS = [
  [-337.8, -330.8, -323.5, -303.4, -174.1, -141.7, -95.5, -85.7, -58.8, -25.8, 34.7, 41.2, 51.5, 64.4, 81.5, 90.6, 98.2, 129.3, 134, 145, 152.1, 164, 172.5, 207.2, 212.8, 277.1, 292.6, 312.1, 363, 397.5, 437.4, 479, 493, 516.1, 556.7],
  [-317.4, -270.5, -262.3, -171.3, -150.3, -143.6, -131, -95.8, -82.7, -72.6, -69.1, -49.4, -35.6, 26.9, 46.9, 59.8, 67, 91.6, 99.4, 135.6, 154.8, 162.2, 178.8, 187.7, 196.9, 205.7, 215.3, 253.3, 296.4, 319.3, 332, 368, 387.5, 413.6, 426.8, 482.2, 490, 510.2, 525.8, 561.8, 597.9, 606.1, 617.1, 625.4, 635, 644.4, 654, 663.2, 672.8],
];
/** In front of the courthouse, from Sixth to Fifth, the pavement is of red bricks behind a strip of concrete. */
export const BRICKS = { from: 346, to: 463, side: -1 };
/** How high the lanterns are, the usual ones and those by the corners. The worker writes a post of this height wherever one stands, and the model finds it by that. */
export const LANTERN = { low: 3.75, tall: 6.25, /** How far the tall one reaches over the road. */ arm: 1.1 };
