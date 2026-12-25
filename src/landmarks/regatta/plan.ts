/** What the ground (src/worker/cut.ts) and the models have to agree on. The deck of the Montlake Bridge ends this far north and south of its middle. */
export const DECK_END = 50.65;
/** How high its roadway lies above the water, z metres south of the middle: nearly level, a little higher in the middle, and as high as the streets at both ends. */
export const deckRise = (z: number) => 12.9 + (0.3 * z) / DECK_END + 0.5 * (1 - (z / DECK_END) ** 2);

/** Small lamps on arms light the words BOYS IN THE BOAT: metres east of the bridge, and how far south of it they hang (less than zero: north). */
export const SIGN = [228, 235, 242, 249, 256, 263], SIGN_Z = -22;
/**
 * The masts of the floodlights for the races in the evening: metres east and south of the middle of the bridge, and 1 where they shine north, -1 where they shine south.
 * They stand on the grass between the walk and the bank, and HIGH metres above the walk are their lamps.
 */
export const HIGH = 8.5;
export const MASTS: [number, number, number][] = [
  ...[[-318, 34.6], [-282, 34.2], [-226, 32], [-170, 31.6], [-104, 28.4], [-44, 28.4], [44, 28.4], [100, 28.6], [160, 33.5], [190, 33.8], [244, 38.6], [276, 40.4]].map(([x, z]): [number, number, number] => [x, z, 1]),
  ...[[-300, -60.4], [-258, -53.2], [-186, -36.6], [-128, -30.6], [-52, -30.4], [52, -30.4], [112, -31.2], [170, -28.2], [232, -30.2], [286, -30.6]].map(([x, z]): [number, number, number] => [x, z, -1]),
];
