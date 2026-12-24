// On one 2048 square sheet: left, top, width and height in pixels, then metres.
// On a diamond (0, 0) is home plate, on the others the middle of the field.
export const games = {
  american_football: [0, 0, 1024, 544, 116, 56],
  soccer: [1024, 0, 1024, 672, 107, 70],
  baseball: [0, 560, 1024, 960, 172, 144],
  track: [1024, 688, 1024, 544, 178, 94],
  tennis: [1024, 1248, 512, 304, 25, 12],
  basketball: [1536, 1248, 512, 304, 29, 16],
};
export type Game = keyof typeof games;
