import { clamp, mix, smooth } from '../../shared/geo';

// One stroke of the oar, from which the oars, the rowers and the hull all take what they do. Everything is in metres and radians in the
// frame of the hull: forward is -z, right (starboard) is +x, y counts from the water. The rowers look back to the cox, that is to +z.

/** Eight seats, 1.35 m apart; seat 1 sits in the bow, seat 8 (the stroke) in front of the cox. */
export const SEATS = 8, APART = 1.35;
/** The pin that an oar turns around: how far from the middle, how high above the water, and how far along the hull for each seat. */
export const PIN_X = 0.84, PIN_Y = 0.37;
export const pinZ = (seat: number) => 4.75 - (SEATS - seat) * APART;
/** 1 starboard, -1 port. The stroke rows on port, and the sides take turns. */
export const sideOf = (seat: number) => (seat % 2 ? 1 : -1);
/** From the pin to the end of the handle, and from the pin to the middle of the blade. The blade is 0.55 m long and 0.25 m tall. */
export const INBOARD = 1.14, OUTBOARD = 2.4, BLADE = 0.55, TALL = 0.25;
/** The seat and the heels above the water. The heels stand this far aft of the pin and never move. */
export const SEAT_Y = 0.14, HEEL_Y = 0.09, HEEL_Z = 0.265;
/** Where the cox sits, looking forward over the crew, and how low. */
export const COX_Z = 6.55, COX_Y = 0.02;
export const LONG = 17.5, WIDE = 0.56, BOW_Z = -8.6;

export interface Stroke {
  /** How far the hips are aft of the pin (below 0: toward the bow). Legs bent at the catch, straight at the finish. */ hips: number;
  /** How far the back leans aft: above 0 reaching for the catch, below 0 laid back at the finish. */ lean: number;
  /** How far the oar is turned from square across: above 0 the handle is aft and the blade ahead of the pin. */ sweep: number;
  /** How high the middle of the blade is above the water. */ dip: number;
  /** 0 the blade stands upright, 1 it lies flat. */ flat: number;
}
const RAD = Math.PI / 180, CATCH = 55 * RAD, FINISH = -33 * RAD;

/** u from 0 to 1: 0 is the catch, up to 0.5 the blade is in the water, then it swings back through the air. */
export function stroke(u: number, to: Stroke = { hips: 0, lean: 0, sweep: 0, dip: 0, flat: 0 }): Stroke {
  u -= Math.floor(u);
  const drive = u < 0.5, t = drive ? u * 2 : u * 2 - 1, s = smooth(0, 1, t);
  // Legs first, then the back, the arms last; and home again the other way round.
  to.hips = -0.01 - 0.60 * (drive ? smooth(0, 0.65, t) : 1 - smooth(0.34, 1, t));
  to.lean = mix(32, -23, drive ? smooth(0.24, 0.99, t) : 1 - smooth(0.07, 0.68, t)) * RAD;
  to.sweep = mix(CATCH, FINISH, drive ? mix(t, s, 0.5) : 1 - mix(t, s, 0.6));
  // In at the catch within a tenth of a second, out just as clean, and turned flat as soon as it is out.
  to.dip = drive ? mix(0.02, -0.15, smooth(0, 0.07, t) * (1 - smooth(0.93, 1, t))) : 0.02 + 0.13 * smooth(0, 0.1, t) * (1 - smooth(0.92, 1, t));
  to.flat = drive ? 0 : smooth(0.02, 0.14, t) * (1 - smooth(0.7, 0.9, t));
  return to;
}
/** A point on the oar, r metres from the pin toward the hand: [x from the middle of the hull for an oar on starboard, y, how far aft of the pin]. Below 0 it lies outboard. */
export const onOar = (s: Stroke, r: number): [number, number, number] => [PIN_X - r * Math.cos(s.sweep), PIN_Y + (r * (PIN_Y - s.dip)) / OUTBOARD, r * Math.sin(s.sweep)];

/** Turns the share p of a whole stroke, as time goes by, into u. At a racing pace the blade is in the water more than half of the time; when a crew paddles easily it glides far longer. rate: strokes a minute. */
export function beat(p: number, rate: number): number {
  p -= Math.floor(p);
  const drive = clamp(0.36 + (rate - 20) * 0.0111, 0.34, 0.58);
  return p < drive ? (p / drive) * 0.5 : 0.5 + ((p - drive) / (1 - drive)) * 0.5;
}
/** How far the hull is ahead of a steady way (metres): it is slowest just after the catch and runs fastest while the crew comes forward. */
export const surge = (u: number) => -0.11 * Math.sin((u - 0.1) * Math.PI * 2);

/** One boat as everything else sees it. x and z are metres east and south of the middle of the Montlake Bridge. */
export interface Shell {
  x: number; z: number; /** 0 looks north, a quarter turn east, as everywhere in the game: forward is (sin yaw, -cos yaw). */ yaw: number;
  /** Metres a second. */ v: number;
  /** All strokes since the start, with the share of the one under way. */ strokes: number; /** Strokes a minute. */ rate: number; /** Where the stroke is: beat(strokes, rate). */ u: number;
  /** How much they rest: 0 they row, 1 they sit easy, hands low before them and the blades flat on the water. */ easy: number;
  /** Which colours it has: 0 purple and gold, 1 and 2 the two rivals, 3 the old one of cedar, 4 a training crew. */ livery: number;
  /** Not drawn while it is moved to the start. */ away: boolean;
}
