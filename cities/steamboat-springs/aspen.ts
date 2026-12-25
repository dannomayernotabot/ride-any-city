import type { House, Street, Tree } from './houses';
import { fences } from './fences';

// Aspen Street from Ninth to Sixth. Roofs, porches and trees were fitted to the public laser scan of 2024.
// What covers the roofs, drives, walks and fences was seen on an aerial. Nobody has measured walls, doors, windows and colours: those are what is usual in Old Town.
// x runs along the street from Ninth to Sixth, z to the side: minus is the hill, plus is the town. Heights are metres above the ground at the house.

const houses: House[] = [
  // From Ninth to Eighth, on the hill side.
  { id: 'n1', turn: [-4, -40, -21], roofs: [[-7.2, 3.2, -12, 11.6, 'z', 2.9, -2.2, 5.66, 3.2], [3.2, 8, 4.4, 11.4, 'X', 3.2, 2.1]], wall: ['log', 0x5b3d28], trim: 0x2f4a38, cover: ['seam', 0x2f5a45],
    base: ['stone', 0.45], door: ['down', -3, 0x7a2e22], porch: { side: 'down', from: -6, to: 1.5, deep: 2.1 }, chimney: [[0.6, 5.5, 'stone']], things: ['wood', 'skis'] },
  { id: 'n3', roofs: [[43.5, 55.6, -28.8, -22.3, 'x', 4.9, -25.6, 7.67, 4.9], [36.4, 43.5, -35, -25.2, 'Z', 1.99, 4.32], [43.5, 50.5, -35, -28.8, 'Z', 2.07, 3.61]], wall: ['lap', 0xd9d2c1], trim: 0x77685a, cover: ['iron', 0x8a5a41],
    base: ['concrete', 0.35], door: ['town', 48.4, 0x40584c], porch: { side: 'town', from: 46.4, to: 50.6, deep: 1.8 }, chimney: [[47.4, -25.6, 'pipe']], things: ['wood', 'shovel'] },
  { id: 'n4', roofs: [[87.4, 96.8, -25.6, -14.3, 'z', 3.35, 91.8, 6.22, 3.33], [96, 98.2, -21.8, -18.2, 'x', 3.75, -20, 4.76, 3.75, 'open']], wall: ['lap', 0x9aa58d], trim: 0xf0ebdf, cover: ['seam', 0xb7bcc0],
    base: ['concrete', 0.75], door: ['down', -20, 0x8b2f25], garage: [['town', 89.3, 2.6, 'cellar']], chimney: [[92.6, -23, 'brick']], things: ['shovel'] },
  // The town side.
  { id: 's1', roofs: [[15.2, 23.4, 15.4, 25.2, 'z', 3.31, 19.4, 6.05, 3.5]], wall: ['lap', 0xe3d6ae], gable: ['shake', 0xcfc09a], trim: 0xf4f0e6, cover: ['seam', 0xc3c8ca], base: ['concrete', 0.4],
    door: ['hill', 21.4, 0x3d6b72], porch: { side: 'hill', from: 19.8, to: 23, deep: 1.7 }, chimney: [[18.2, 21.5, 'brick']], things: ['skis'] },
  { id: 's2', roofs: [[31.2, 37.8, 12.6, 30.6, 'z', 5.31, 34.6, 8.55, 5.33], [28.6, 31.2, 16.4, 25, 'X', 3.05, 3.65, 'open'], [37.8, 39.3, 15.5, 27, 'X', 3.65, 3.25]], wall: ['batten', 0xe9e6de], trim: 0x24272a, cover: ['seam', 0x3c4246],
    base: ['concrete', 0.25], door: ['up', 20.6, 0x9b5a2c], modern: true, chimney: [[36, 25, 'pipe']], things: ['bench', 'skis'] },
  { id: 's2b', roofs: [[28.8, 36.8, 33, 42, 'x', 3.3, 37.6, 6.23, 3.3]], wall: ['batten', 0xe9e6de], trim: 0x24272a, cover: ['seam', 0x3c4246], base: ['concrete', 0.2], garage: [['up', 37.5, 4.9]], modern: true },
  { id: 's3', roofs: [[45, 52.4, 13.5, 25.4, 'z', 3.43, 48.5, 5.82, 3.86], [48.5, 54.2, 11.4, 18.3, 'X', 5.55, 3.4]], wall: ['shake', 0x86613f], trim: 0x3b5a45, cover: ['seam', 0x5f8a73], base: ['stone', 0.4],
    door: ['hill', 46.6, 0x3b5a45], porch: { side: 'hill', from: 45.2, to: 48.3, deep: 1.9 }, chimney: [[49.4, 21.5, 'pipe']], things: ['wood', 'shovel'] },
  { id: 's4', roofs: [[81.4, 88, 11, 22.4, 'x', 4.6, 16.6, 7.64, 4.4], [88, 97.2, 11.6, 21.8, 'x', 4.4, 16.6, 7.7, 4.4], [81.4, 88.4, 8.9, 11.2, 'Z', 3.3, 4.6], [77.4, 81.4, 13, 21, 'X', 1.9, 2.73]], wall: ['lap', 0x7e929f], gable: ['shake', 0x71838f], trim: 0xf2eee4, cover: ['seam', 0xaeb3b5],
    base: ['stone', 0.5], door: ['down', 15.7, 0xb8502e], porch: { side: 'down', from: 13.4, to: 18, deep: 2 }, chimney: [[92.2, 18.4, 'brick']], things: ['bench', 'skis'] },
  { id: 's5', roofs: [[77.2, 96.8, 23.2, 34, 'x', 4.27, 28.6, 7.75, 4.34], [96.8, 100, 23.8, 33.4, 'X', 4.1, 3, 'open']], wall: ['lap', 0x47594c], trim: 0xe6dfcd, cover: ['shingle', 0x3f4244], base: ['concrete', 0.4],
    door: ['down', 28.6, 0xc89a3f], chimney: [[84.6, 27.6, 'brick']], things: ['wood'] },
  { id: 's6', roofs: [[62.4, 66.6, 37.4, 45.4, 'x', 2.56, 41.4, 4.42, 2.53], [66.6, 80.2, 37, 45.6, 'x', 4.47, 41.3, 6.37, 4.6]], wall: ['batten', 0x8a8d8a], trim: 0xe9e4d8, cover: ['seam', 0xa7acac], base: ['concrete', 0.3], door: ['up', 41.4, 0x5b3d28], chimney: [[77, 40.6, 'pipe']] },
  { id: 's7', roofs: [[83.4, 91, 41.6, 48.6, 'x', 3, 45, 5.76, 3], [91, 98.6, 42, 48, 'x', 2.8, 45, 5.5, 2.8]], wall: ['lap', 0xe0d3b2], trim: 0x6b4a35, cover: ['seam', 0x9b8674], base: ['stone', 0.35], door: ['down', 45, 0x6b2e26], porch: { side: 'down', from: 43, to: 47, deep: 1.8 }, chimney: [[89, 44.5, 'brick']] },
  // From Eighth to Seventh.
  { id: 'n5', roofs: [[135.4, 145.4, -24.4, -12.8, 'z', 2.87, 140.8, 7.2, 3.24], [145.4, 150.4, -19.4, -12.4, 'Z', 2.1, 3.4, 'open'], [151.4, 158.4, -19.4, -12.6, 'Z', 3.38, 4.9]], dormers: [['up', -21.4, 1.9], ['up', -15.8, 1.9]], wall: ['lap', 0xd8c49b], trim: 0xf1ece0, cover: ['seam', 0x6d5140],
    base: ['brick', 0.6], door: ['up', -18.6, 0x6d2a20], porch: { side: 'up', from: -20, to: -17.2, deep: 1.5 }, garage: [['town', 154.9, 4.9, '', 2]], chimney: [[144.2, -15, 'brick']], things: ['shovel', 'skis'] },
  { id: 'n6', roofs: [[146.2, 155, -35.4, -26.4, 'x', 4.66, -30, 7.32, 5.2], [141.2, 146.2, -32, -26.8, 'x', 3, -29.2, 4.32, 3], [155, 161.4, -32, -26.6, 'x', 3, -29.2, 4.16, 3], [162.2, 170.4, -31.4, -26.4, 'x', 2.5, -29, 3.9, 2.5]], wall: ['shake', 0x8a6a4c], trim: 0x3a3f3c, cover: ['shingle', 0x424648], base: ['stone', 0.5], door: ['up', -29.4, 0x2f5a57], garage: [['down', -29, 2.8, '', 3]], chimney: [[150.2, -35, 'stone']] },
  { id: 'n7', roofs: [[137.4, 149.6, -48.4, -41, 'x', 2.92, -44.6, 5.34, 3.1]], wall: ['lap', 0xe8e4d9], trim: 0x4a6a7a, cover: ['shingle', 0x5a5650], base: ['concrete', 0.4], door: ['up', -44.6, 0x4a6a7a], porch: { side: 'up', from: -47.4, to: -42, deep: 1.9 }, chimney: [[144, -45, 'brick']] },
  { id: 'n8', roofs: [[160, 169.8, -45, -37.8, 'x', 2.75, -41.4, 4.59, 2.95]], wall: ['batten', 0x6a4d36], trim: 0x2d2f30, cover: ['seam', 0x4a4d52], base: ['concrete', 0.2], garage: [['down', -41.4, 4.9]] },
  { id: 'n9', roofs: [[177.4, 185.2, -19.6, -10.2, 'z', 3.73, 181.3, 5.7, 3.84], [178, 184.4, -25.2, -20.4, 'x', 2.1, -22.6, 3.8, 2.1]], wall: ['batten', 0x7d6146], trim: 0xd9d3c4, cover: ['seam', 0xb2b7b5], base: ['concrete', 0.3], door: ['town', 183, 0x2f5a57], porch: { side: 'town', from: 182, to: 184.6, deep: 1.3 }, chimney: [[180, -16, 'pipe']], things: ['shovel'] },
  { id: 'n10', roofs: [[178.4, 186.4, -39.4, -30.6, 'x', 5.16, -35, 8.28, 5.3]], wall: ['batten', 0x6f4b35], trim: 0xcfc6b3, cover: ['shingle', 0x5b4a3c], base: ['concrete', 0.2], garage: [['up', -35, 4.9]] },
  { id: 'n11', roofs: [[197.2, 212.4, -22, -14.2, 'x', 6.4, -18, 8.35, 6.3], [205.6, 215, -26.2, -21.6, 'flat', 6.03], [198, 205.6, -24.6, -21.6, 'Z', 3.6, 4.1], [207.4, 213, -14.6, -12.2, 'Z', 3.7, 3.1, 'open']], wall: ['lap', 0xece8dd], trim: 0x54707c, cover: ['seam', 0xc5c9ca], base: ['stone', 0.5], door: ['town', 210.2, 0xa4482c], chimney: [[212.6, -22.4, 'brick']], things: ['bench', 'skis'] },
  { id: 'n12', roofs: [[196.2, 213.6, -39.6, -32.8, 'z', 3.73, 204.9, 8.84, 4.2]], wall: ['lap', 0x86352a], trim: 0xf0ebdf, cover: ['seam', 0x4a4e53], base: ['stone', 0.4], door: ['down', -36.2, 0xf0ebdf], porch: { side: 'down', from: -39, to: -33.4, deep: 1.8 }, chimney: [[203, -34.6, 'brick']] },
  { id: 'n13', roofs: [[197, 211.6, -56.6, -45, 'hip', 5.7, -50.8, 8.52, 5.7]], wall: ['lap', 0xe5dcc2], trim: 0xf5f1e6, cover: ['seam', 0xb9bec0], base: ['stone', 0.5], door: ['down', -48, 0x34503f], porch: { side: 'down', from: -54.6, to: -46, deep: 2.2 }, chimney: [[201, -50, 'brick']] },
  // From Seventh to Sixth.
  { id: 'n14', roofs: [[253.6, 268.8, -25.4, -16.3, 'x', 2.6, -19.1, 6.93, 4.05], [253.6, 268.8, -16.3, -14.2, 'Z', 4.05, 3.13, 'open'], [250.4, 253.6, -24.6, -18.6, 'x', 2.8, -21.5, 5.13, 3]], wall: ['log', 0x9a6a3c], trim: 0x3f5d48, cover: ['seam', 0x83898d],
    base: ['stone', 0.55], door: ['town', 256.4, 0x3f5d48], chimney: [[264, -20.6, 'stone']], things: ['wood', 'bench', 'skis'] },
  { id: 'n15', roofs: [[276.4, 286.6, -21.6, -7.4, 'z', 5.47, 281.6, 9.18, 5.8]], wall: ['batten', 0x776350], lower: ['iron', 0x7a4a34], trim: 0x2b2d2e, cover: ['seam', 0x7d8387], base: ['concrete', 0.2], door: ['down', -9.6, 0x2b2d2e], garage: [['down', -13.4, 3], ['down', -17.6, 3]], modern: true, balcony: ['town', 279, 284.2], things: ['skis'] },
  { id: 'n16', roofs: [[255, 265, -39.6, -30.6, 'x', 3.8, -34.6, 6, 4.2], [265, 286.4, -39.6, -31.4, 'x', 3.7, -34.6, 5.64, 3.88]], wall: ['lap', 0xb9a27e], trim: 0xefe9da, cover: ['shingle', 0x7a6a58], base: ['concrete', 0.4], door: ['up', -35, 0x54382a], porch: { side: 'up', from: -37.6, to: -32.4, deep: 1.8 }, chimney: [[262, -36.4, 'brick']] },
  { id: 'n17', roofs: [[251, 264.6, -52.6, -43, 'x', 2.95, -47.5, 5.89, 3.2]], wall: ['lap', 0xe6e2d8], trim: 0x5c5a54, cover: ['shingle', 0x7b7b77], base: ['stone', 0.4], door: ['up', -47.6, 0x2e4a62], porch: { side: 'up', from: -51, to: -44.4, deep: 2 }, chimney: [[258.6, -48.6, 'brick']] },
  { id: 'n18', roofs: [[274.4, 283.2, -52, -41.2, 'x', 5.3, -46.7, 8.21, 5.2]], wall: ['batten', 0x8d9088], trim: 0xe9e4d8, cover: ['shingle', 0x74746f], base: ['concrete', 0.2], garage: [['down', -46.6, 4.9]] },
  { id: 'n19', roofs: [[303, 328.4, -24, -12.8, 'z', 2.13, 317.8, 8.49, 3.37], [303, 311.6, -31.2, -24, 'z', 2.17, 307.3, 3.9, 2.11]], dormers: [['down', -18.4, 3.2]], wall: ['plank', 0x8a5a34], trim: 0x33291f, cover: ['seam', 0x878d91], base: ['stone', 0.9],
    door: ['town', 315.6, 0x33453d], porch: { side: 'town', from: 313.6, to: 318, deep: 1.7 }, garage: [['town', 307.6, 4.9]], chimney: [[319.4, -21.4, 'stone']], things: ['wood', 'skis'] },
  { id: 'n20', roofs: [[294.4, 306.2, -46.4, -37, 'Z', 3.02, 4.94]], wall: ['plank', 0x6e4c34], trim: 0x3a3028, cover: ['seam', 0xb06f3f], base: ['concrete', 0.2], garage: [['town', 300.2, 4.9]] },
  { id: 'n21', roofs: [[310.4, 327.6, -46, -36.8, 'x', 2.95, -41.4, 6.8, 3.08], [319, 323.8, -46.2, -36.4, 'x', 5.3, -41.4, 6.75, 5.3], [307.6, 314.6, -37.8, -33, 'x', 1.95, -35.4, 3.65, 1.95]], wall: ['lap', 0xe4d8b8], trim: 0x335a48, cover: ['seam', 0x3f6b57], base: ['stone', 0.5], door: ['down', -41.4, 0x335a48], porch: { side: 'down', from: -44.6, to: -38.2, deep: 2 }, chimney: [[316, -42.6, 'brick']] },
  { id: 's10', roofs: [[257.4, 263.8, 15.4, 27.2, 'z', 4.58, 260.5, 6.81, 4.4], [250.8, 260, 19.4, 26, 'x', 3.9, 21.9, 5.58, 3.1], [250.8, 257.4, 15.4, 19.4, 'Z', 3.01, 3.95]], wall: ['stucco', 0xddd0b3], gable: ['timber', 0x4a3527], trim: 0x4a3527, cover: ['shingle', 0x6a5646],
    base: ['brick', 0.6], door: ['hill', 256, 0x5a2c1e], porch: { side: 'hill', from: 254.4, to: 257.4, deep: 1.5 }, chimney: [[250.9, 21, 'brick'], [260.9, 22.9, 'brick']], things: ['shovel'] },
  { id: 's11', roofs: [[276.4, 285, 25.4, 39.4, 'z', 5.91, 280.5, 7.96, 5.77], [275, 285.6, 39.4, 48.4, 'x', 4, 42.8, 6.6, 3.74]], wall: ['lap', 0x7f5640], trim: 0xd9cfba, cover: ['shingle', 0x68584a], base: ['stone', 0.5], door: ['up', 30, 0x2f4b58], porch: { side: 'up', from: 27.6, to: 32.4, deep: 1.8 }, chimney: [[282, 34, 'pipe']] },
  { id: 's12', roofs: [[302.4, 313.6, 11.6, 22, 'x', 5.2, 17, 8.2, 5.3], [294.8, 302.4, 12, 22, 'x', 3.07, 17.1, 5.2, 3.21], [313.6, 315.8, 12.6, 21.4, 'X', 3.6, 2.9, 'open']], dormers: [['hill', 307, 5]], wall: ['lap', 0x737a55], gable: ['shake', 0x8a6f4d], trim: 0xe4dac0, cover: ['shingle', 0x65564a],
    base: ['stone', 0.8], door: ['down', 16.8, 0x7a3421], garage: [['up', 17, 4.9, '', 1]], chimney: [[306, 21, 'stone']], things: ['bench', 'skis'] },
  { id: 's13', roofs: [[294.6, 302.4, 31, 38.2, 'x', 3.4, 33.4, 5.09, 2.7]], wall: ['plank', 0x7a6552], trim: 0xd9d3c4, cover: ['seam', 0x71867d], base: ['concrete', 0.2], garage: [['up', 34.6, 4.6]] },
  { id: 's14', roofs: [[321.6, 328, 26.4, 36, 'z', 4.4, 324.2, 6.84, 3.4], [314, 324, 27.4, 34.6, 'x', 4, 30.8, 6.5, 3.6], [328, 331.6, 28, 34.6, 'X', 3.5, 2.9, 'open']], wall: ['lap', 0xeeeae0], trim: 0x3f6485, cover: ['seam', 0xc6cacb], base: ['concrete', 0.5], door: ['down', 31, 0x3f6485], chimney: [[318, 30, 'brick']], things: ['shovel'] },
  { id: 'e1', roofs: [[361.2, 371.6, -21, -9, 'z', 4.6, 364.6, 5.99, 4]], wall: ['lap', 0xa7a79a], trim: 0xf0ebdf, cover: ['seam', 0x8a7b6b], base: ['concrete', 0.4], door: ['up', -14, 0x86352a], porch: { side: 'up', from: -16.4, to: -11.6, deep: 1.7 }, chimney: [[366, -18, 'pipe']] },
  { id: 'e2', roofs: [[361.6, 371.6, 0.4, 7.8, 'x', 4.4, 3.7, 7.11, 3.9]], wall: ['log', 0x7a5232], trim: 0x3b4d3f, cover: ['seam', 0xaeb3b5], base: ['stone', 0.4], door: ['up', 3.9, 0x3b4d3f], porch: { side: 'up', from: 1, to: 7, deep: 1.7 }, chimney: [[367, 4.6, 'stone']] },
  { id: 'shed', roofs: [[281, 285.2, 17.2, 23.4, 'z', 2, 283.1, 2.7, 2]], wall: ['plank', 0x84735f], trim: 0x5b4a3a, cover: ['iron', 0x9a968c], base: ['concrete', 0.1], door: ['hill', 283.1, 0x5b4a3a] },
  // OSM way 234309727 turns slightly away from the street. Set zero at the front doors.
  // The two metre samples give the heights. The map gives the ends of the wings.
  { id: 'school', turn: [155, 11.3, 1.36], roofs: [
    [-15.9,-12.5,2.8,19.7,'rim',3.7], [-12.5,-7,0,19.7,'rim',3.7], [-7,14.6,0,19.7,'rim',4.5],
    [-4,12.8,.8,14.9,'x',4.9,7.6,6.6,4.9],
    [14.6,41.9,14.7,19.7,'rim',3.6], [41.9,56.8,10.2,19.7,'rim',3.6], [12.5,56.8,19.7,25.1,'rim',3.6],
    [-18.6,-15,25.1,57.1,'rim',3.6], [-15,13,25.1,45.6,'rim',4.45], [-15.3,13.3,24.7,46,'x',4.7,35.3,8.5,4.7],
    [13,18.3,25.1,45.6,'rim',4.7], [-15,18.3,45.6,57.1,'rim',3.6], [18.3,35.6,25.1,53.2,'rim',3.7],
    [35.6,56.8,25.1,27.9,'rim',3.6], [35.6,53.7,27.9,53.2,'rim',11.3], [53.7,56.8,27.9,29.2,'rim',3.6],
    [53.7,56.35,32.7,53.2,'rim',11.3], [18.3,53.7,53.2,60.1,'rim',3.7], [15.9,18.3,57.1,60.1,'rim',3.7],
    [20.4,53.7,60.1,65.6,'rim',3.7],
  ], wall: ['brick', 0xa35c43], trim: 0xd6cdb7, cover: ['seam', 0xe2d8bd], base: ['concrete', .5], modern: true },
  {
    id: 'n2',
    // Measured: two storeys, a bump towards Ninth with a small flat roof beside it, a low part behind.
    roofs: [[27.3, 35.4, -38.3, -22.4, 'flat', 6.04], [26, 27.3, -31, -28.8, 'flat', 6], [27.3, 35.4, -43.2, -38.3, 'Z', 3.05, 3.3], [25.7, 27.3, -28.8, -24.5, 'flat', 3.2, 'open']],
    // Seen on the aerial or in the scan: a white flat roof, a narrow ledge above the ground floor, the drive.
    cover: ['sheet', 0xd8d8d4], ledges: [['town', 2.58, 0.24, 0x6e6455]],
    // The rest is chosen, not known. Walls: lap, batten, plank, shake, log, stucco, iron, timber.
    wall: ['batten', 0x8b8171], lower: ['stucco', 0xd2c6ad], split: 2.95, trim: 0xefeade, sash: 0xf6f2e8, fascia: 0x6e6455, base: ['concrete', 0.3],
    door: ['up', -27.5, 0x9c3b2c], doorStyle: 'panel', storm: false,
    stoop: { posts: 'square', colour: 0x6e6455, rail: false, steps: 'end', floor: 0x8d8a84 },
    garage: [['town', 29.45, 2.6], ['town', 33.1, 2.6]], garageDoor: [0xe6e0d2, 'panel'],
    // side, middle, sill, width, height, panes across, panes up
    windows: [
      ['town', 29.45, 3.72, 2.1, 1.3, 3, 2], ['town', 33.1, 3.72, 2.1, 1.3, 3, 2],
      ['up', -25.6, 1.2, 1.2, 1.15, 1, 4], ['up', -25.4, 3.85, 1.5, 1.15, 2, 4], ['up', -29.9, 3.85, 0.75, 1.15, 1, 4], ['up', -33.6, 1.2, 1.2, 1.15, 1, 4], ['up', -33.6, 3.85, 1.2, 1.15, 1, 4], ['up', -36.6, 3.85, 0.8, 0.9, 1, 2],
      ['down', -25.4, 3.85, 1.2, 1.15, 1, 4], ['down', -30, 3.85, 0.8, 0.9, 1, 2], ['down', -34.6, 3.85, 1.2, 1.15, 1, 4], ['down', -26, 1.2, 1.2, 0.9, 1, 2],
      ['hill', 31.3, 4, 1.8, 1.1, 2, 2], ['hill', 29.4, 1.2, 1.2, 1.1, 1, 4], ['hill', 33.3, 1.2, 1.2, 1.1, 1, 4],
    ],
    chimney: [[30.2, -33.4, 'pipe']], things: ['bench', 'shovel', 'skis'],
  },
];

// Drives, walks, fences, taken from the aerial. A drive is cleared down to the ice, a walk is a shovel wide.
export const ways: Street['ways'] = [
  ['drive', 3.4, [8.5, -7.5, 10.5, -16, 15, -26, 14, -38], 'open'], ['walk', 1.1, [6.5, -16, -1, -27], 'open'], ['drive', 5, [40.5, -7.5, 40.5, -21], 'open'], ['walk', 1, [40.5, -20, 48.4, -20.4]],
  ['drive', 3.2, [89.3, -7.5, 89.3, -14]], ['walk', 1.2, [109, -20, 98.6, -20]], ['walk', 1, [21.4, 3.5, 21.4, 13.2]], ['walk', 1.1, [30, 3.5, 29.4, 15.6], 'open'], ['walk', 1, [46.6, 3.5, 46.6, 11.2]], ['drive', 4, [58.2, 3.5, 58.2, 40], 'open'], ['walk', 1.3, [104, 15.7, 99.4, 15.7]], ['walk', 1.2, [104, 28.6, 100.4, 28.6]],
  ['walk', 1.2, [123, -18.6, 133.6, -18.6]], ['drive', 13, [151, -7.5, 151, -12]], ['drive', 3.4, [180, -7.5, 180, -9.8]], ['walk', 1.1, [210.2, -7.5, 210.2, -11.8]], ['walk', 1.1, [252.4, -7.5, 252.4, -12.6, 256.4, -13.6]], ['walk', 1, [270.4, -7.5, 270.4, -14], 'open'],
  ['drive', 6.6, [307.6, -7.5, 307.6, -12.4]], ['walk', 1, [315.6, -7.5, 315.6, -11]], ['walk', 1.2, [256, 3.5, 256, 13.6]],
  ['drive', 7, [31.3, -7.5, 31.3, -22.6]], ['walk', 1.2, [28.3, -18.5, 27.6, -18.9, 27, -19.7, 26.7, -20.8, 26.6, -23.8]],
  // The paved walks follow the two wings and the recess on OSM way 234309727.
  // The doors and the shortcuts across the snow are estimates.
  ['plough', 2, [137.2, 28, 137.5, 15, 138, 13, 139.6, 11.3, 141.7, 9.9, 143.6, 9.5, 149, 9.5, 152, 7.6, 158, 7.7, 161, 9.8, 168.5, 10.1, 170.2, 10.6, 171.2, 12.3,
    170.95, 22.5, 171.6, 24, 173.2, 24.8, 183, 25, 185, 25]],
  ['plough', 2, [185, 25, 187, 25, 192.8, 25.2, 194.4, 24.4, 195.2, 22.3, 196.6, 21.1, 198.4, 20.9, 201, 19, 207, 19.1, 210.4, 21.2, 212, 21.7, 213.1, 23.2, 213, 30]],
  ['plough', 1.8, [126.3, 22.4, 137.35, 22.7]], ['plough', 1.8, [155.2, 3.5, 155.05, 8.78]], ['plough', 1.8, [204.1, 19, 204.05, 20.14]],
  ['trail', .85, [135, 3.5, 137.4, 6.1, 141, 8.9, 143.5, 9.45]],
  ['trail', .9, [186, 3.5, 185.4, 10, 184.1, 14.2, 185.6, 18, 191.2, 21.2, 198.4, 20.9]],
  ['trail', .78, [220, 3.5, 217.7, 7.6, 211.4, 14, 208.7, 17.4, 204.1, 19.2]],
  ['heap', 2.4, [127.7, 14, 127.6, 19.9]], ['heap', 3, [128, 24.8, 127.8, 31.3]],
];

/** Every larger tree near the street: x, z, height and reach of the crown in metres. s: blue spruce, c: cottonwood or aspen, a: apple, crab apple or chokecherry. */
export const TREES: Tree[] = [
  [16.2, 9.2, 23, 5, 's'], [25.5, 10.5, 18, 4.3, 's'], [31, 7, 9, 4, 'a'], [37, 8.6, 9.3, 4.4, 'a'], [46, 7.6, 7.4, 2.6, 'a'], [54.5, 6.5, 6, 3, 'a'], [64.8, 9.5, 19.5, 4.5, 's'], [76.8, 7.5, 16.7, 3.4, 's'], [98.6, 7.6, 16.5, 3.4, 's'], [102, 22.6, 14.2, 3.6, 's'],
  [23.5, 47, 23.5, 5, 's'], [13, 35, 8, 3.5, 'a'], [52, 30.5, 6, 4, 'a'], [53.5, 46, 17, 4.5, 's'], [-16, 16, 20, 6, 'c'], [-13.8, 23, 22.9, 6, 'c'], [-9.5, 29, 22.5, 6, 'c'], [-10, 42, 17, 5, 'c'],
  [-2.8, -15.2, 18.5, 5, 's'], [19, -34, 14, 5, 'c'], [21, -20, 12.6, 3, 's'], [24.6, -14.5, 12, 3.2, 's'], [18.5, -12, 5, 2.5, 'a'], [52.2, -14, 18.5, 4.5, 's'], [64.5, -17.5, 18.5, 4.5, 's'], [60.5, -31, 3, 2.4, 'a'], [73.5, -29, 6, 4.5, 'a'], [74, -14.5, 5.5, 3.2, 'a'],
  [80.6, -26, 10, 5, 'a'], [86.3, -33, 21.5, 5, 's'], [84, -12.5, 7, 2.5, 'a'], [96.3, -31.4, 15, 3.5, 's'], [107, -28.5, 16, 4.5, 's'], [93, -49, 10, 6, 'a'], [105, -49, 20, 4.5, 's'], [101.4, -24.4, 6, 2.2, 's'], [40, -48, 17, 6, 'c'], [52, -49, 22, 7, 'c'],
  [130.5, -9, 16.5, 6, 'c'], [131.5, -46, 19, 4.6, 's'], [138.6, -37.2, 19.5, 4.4, 's'], [161.5, -9, 14.3, 4, 'c'], [148.4, -23.4, 11, 2.2, 's'], [155, -22.6, 12, 2.6, 's'], [162.4, -22.4, 9, 2.6, 's'], [167.6, -18, 8.5, 2.8, 's'], [134, 13, 16.4, 4, 'c'], [131, 32, 14.5, 4, 'c'], [131, 41, 15.5, 4, 'c'],
  [191, -22, 26.3, 5, 's'], [187.4, -16.4, 17.5, 3, 's'], [190, -42, 9, 4, 'a'], [201, -29, 3.5, 2.6, 'a'], [193.5, -9.2, 12.6, 3, 'c'], [202, -9.2, 14.6, 3.2, 'c'], [214.6, -8.6, 14.4, 3.2, 'c'], [218.6, -13, 9, 3.6, 'a'], [217.6, -43, 16, 5, 'c'], [222.4, -47, 19, 4.4, 'c'], [215, 27, 12, 4.4, 'c'],
  [245.4, -19.4, 23.5, 5, 's'], [246, -30, 14.5, 3.6, 's'], [243, -42, 16, 4.4, 'c'], [250, -35, 12, 3, 'a'], [258.6, 7, 10.5, 4.2, 'c'], [270, 7.4, 10, 5, 'c'], [248, 10.5, 11.5, 3.4, 's'], [244.6, 17, 15.5, 4, 's'], [245, 24, 8, 2.6, 's'], [244.6, 33, 12.5, 3.8, 's'],
  [272.6, -26, 16.4, 4.4, 's'], [281, -27, 13.5, 3.4, 's'], [272.4, -11, 19, 4, 's'], [285, 10, 8.6, 2.8, 's'], [334, -22, 23.2, 4.8, 's'], [334.5, -11.6, 20.6, 4.8, 's'], [313, -8.6, 13.5, 3.2, 'c'], [300.5, -8.6, 5, 1.8, 's'], [324, -9, 5.5, 2.4, 'a'], [330, -33, 12.6, 4.6, 'c'],
  [318, 8, 12, 3.4, 'a'], [326, 10.5, 13.7, 4, 'c'], [337, 11, 7, 3.6, 'a'], [297.4, 26.4, 18, 5, 'c'], [306.4, 28.6, 18.7, 5, 'c'], [331, 22.6, 17, 4, 's'], [338.6, 27, 19, 4.6, 'c'], [338.6, 35, 16, 4.4, 'c'], [356.5, -2, 12.2, 3.4, 'c'],
];

// Hair: short, chin, long. Jackets: down, shell, fleece. Hats: beanie, cap, none. scan picks one of the figures by name instead of by hair.
const greeters: Street['greeters'] = [
  { body: 'woman', height: 1.68, hair: 'chin', hairColour: 0x743c27, jacket: ['down', 0xc34b31], trousers: 0x263649,
    hat: ['none', 0x48322b], scarf: 0x2b6266, gloves: 0x3c4650, wave: 'arm', at: [28.9, -16.4], look: 23 },
  { body: 'man', height: 1.84, hair: 'short', hairColour: 0x38291f, jacket: ['down', 0x1d5c63], trousers: 0x54483b,
    hat: ['beanie', 0x2c3a4c], gloves: 0x54402e, wave: 'hand', at: [29.95, -16], look: -35, scan: 'm013' },
];

export const frame = { name: 'Aspen Street', lat: 40.4893471, lon: -106.8331238, look: 37.4, length: 347.6 };
export const ASPEN: Street = { ...frame, houses, ways, fences, greeters };
