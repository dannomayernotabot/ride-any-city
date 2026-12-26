import type { World } from '../world';

// Front and rear hubs from the origin, then half the track, in metres on the
// scaled meshes. Mixing the cars at the edge of a square can change all three.
export const tyres = [
  [1.45525, 1.4105, .751], [1.36956, 1.50883, .786], [1.212, 1.33525, .730],
  [1.92475, 1.6825, .888], [1.66112, 1.52363, .871], [2.19225, 2.221, .891],
  [3.0378, 2.65513, 1.063], [2.4895, 1.54545, .872], [3.22644, 2.08549, .929],
];
export type Stance = [height: number, pitch: number, roll: number, travel: number];

/** Fit the four feet on the rider's floor. A level hint keeps a parking lot
 * under a viaduct on the lower street. The two diagonals of a car can move
 * opposite ways on the springs. Leave a space across a drop empty. */
export function stand(w: Pick<World, 'floor'>, x: number, z: number, yaw: number, level: number, [front, rear, side, offset = 0]: number[], springs = false): Stance | null {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  let y = level, pitch = 0, roll = 0, travel = 0;
  for (let i = 0; i < 4; i++) {
    // The tyres move inwards on a slope. Same axes as place() in many.ts.
    const p = Math.cos(pitch), q = Math.sin(pitch), l = Math.cos(roll), m = Math.sin(roll);
    const at = (u: number, v: number) => w.floor(x + s * (p * u - q * m * v) + c * l * v, z - c * (p * u - q * m * v) + s * l * v, y).y;
    const a = at(front, offset - side), b = at(front, offset + side), d = at(-rear, offset - side), e = at(-rear, offset + side);
    const along = (a + b - d - e) / (2 * (front + rear) * p), across = ((b + e - a - d) / (4 * side) + along * q * m) / l;
    const top = ((a + b) * rear + (d + e) * front) / (2 * (front + rear)), twist = (b - a - e + d) / 4;
    const up = Math.atan(along), bank = Math.atan(across * Math.cos(up));
    if (!springs) return [top - offset * across, up, bank, 0];
    if (i && Math.abs(y - top) + Math.abs(travel - twist) + 2 * Math.abs(pitch - up) + Math.abs(roll - bank) < .012)
      return Math.abs(travel) <= .075 && Math.abs(y - at(0, 0)) < .14 ? [y, pitch, roll, travel] : null;
    y = top; pitch = up; roll = bank; travel = twist;
  }
  return null;
}
