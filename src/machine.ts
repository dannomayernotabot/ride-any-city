// What kind of computer this is. Found out once, here, and everybody else asks this file.
// A phone kills a page that takes too much memory, without a word. So a phone starts small and gets more the next time, once a ride has gone well. Every start leaves a note of how far it has come.
// If the next one finds that note, the last one died: then it begins one step lighter, and stays with the step that worked. The note never leaves the phone.

const here = typeof window !== 'undefined' && typeof matchMedia === 'function', memory = here ? ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) : 8;
/** Something held in the hand, with fingers for a mouse. */
export const phone = here && matchMedia('(pointer: coarse)').matches;
export const kind: 'phone' | 'weak' | 'full' = phone ? 'phone' : memory < 8 ? 'weak' : 'full';

/** How much of everything there is. */
export interface Plan {
  /** Workers that build the map, and how many squares each has in hand at once. */ hands: number; jobs: number;
  /** Squares closer than this many metres have every kerb; 0 for all nine around the rider. How many squares there are in each direction. */ near: number; ring: number;
  /** So many bytes of the map are kept in case they are asked for again. */ cache: number;
  /** Where the picture begins and how good it may get (STEPS in scene/post.ts), and points for one point of the page at most. */ step: number; best: number; ratio: number;
  /** Width of the sharp pictures of the ground and of the walls. 0: the small ones do. */ ground: number; wall: number;
  /** Models of landmarks up to this far away, in metres. */ marks: number;
  /** People and cars that move. */ folk: number; cars: number;
  /** Scanned trees, or the simple ones for the whole ride. */ trees: boolean;
  /** Blades of grass, from 0 to 1. */ turf: number;
  /** Ships and whatever else only one town has. */ extras: boolean;
}
const cores = here ? navigator.hardwareConcurrency || 4 : 4, sheet = memory < 4 ? 512 : 1024;
const DESK: Plan = { hands: Math.max(2, Math.min(memory < 8 ? 3 : 6, cores - 2)), jobs: 2, near: 0, ring: 2, cache: 48e6, step: 1, best: 0, ratio: 1.75, ground: sheet, wall: sheet, marks: Infinity, folk: 340, cars: 60, trees: true, turf: 1, extras: true };
/** From what a good phone should carry down to what any of them can. The first ride begins with the second one. */
const PHONE: Plan[] = [
  { hands: 1, jobs: 1, near: 320, ring: 1, cache: 10e6, step: 5, best: 3, ratio: 1.5, ground: 512, wall: 0, marks: 1000, folk: 70, cars: 24, trees: true, turf: 0.35, extras: true },
  { hands: 1, jobs: 1, near: 240, ring: 1, cache: 6e6, step: 5, best: 4, ratio: 1.5, ground: 0, wall: 0, marks: 600, folk: 36, cars: 14, trees: true, turf: 0, extras: false },
  { hands: 1, jobs: 1, near: 160, ring: 1, cache: 4e6, step: 6, best: 5, ratio: 1, ground: 0, wall: 0, marks: 400, folk: 0, cars: 0, trees: false, turf: 0, extras: false },
  { hands: 1, jobs: 1, near: 120, ring: 0, cache: 2e6, step: 6, best: 6, ratio: 1, ground: 0, wall: 0, marks: 200, folk: 0, cars: 0, trees: false, turf: 0, extras: false },
];

/** What a start leaves behind for the next one. */
export interface Note {
  step: number; /** What it was at, empty when nothing was going on, and how many seconds after it began. */ stage: string; at: number;
  /** Somebody has ridden for a while, and nothing happened. */ well?: boolean;
  /** The page was closed or put aside. What becomes of it then says nothing about the phone. */ away?: boolean;
  /** The last death: where, when, and at which step. */ died?: { stage: string; at: number; step: number };
}
/** How to begin after what the last start has left. again: the person has asked for the page anew. */
export function after(last: Note | null, again: boolean, steps = PHONE.length): Note {
  if (!last || !(last.step >= 0)) return { step: 1, stage: '', at: 0 };
  // Whoever closes a page in the middle of a start had enough of waiting only if it took long and they try again at once.
  const dead = !!last.stage && (!last.away || (again && last.stage !== 'riding' && last.at > 25)), step = Math.min(steps - 1, Math.floor(last.step));
  if (dead) return { step: Math.min(steps - 1, step + 1), stage: '', at: 0, died: { stage: last.stage, at: last.at, step } };
  // More than last time, unless that was too much before.
  return { step: last.well && !last.died ? Math.max(0, step - 1) : step, stage: '', at: 0, died: last.died };
}

const KEY = 'start';
const read = (): Note | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Note | null; } catch { return null; } };
const note = phone ? after(read(), (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload') : { step: 0, stage: '', at: 0 } as Note;
const seconds = () => Math.round(performance.now() / 1000);
const write = () => { if (phone) try { localStorage.setItem(KEY, JSON.stringify(note)); } catch { /* not allowed here */ } };
/** What this computer gets. */
export const plan: Plan = phone ? PHONE[note.step] : DESK;
/** Says what the start is at. Nothing: it has come to an end, in one way or another. */
export function stage(name: string) { note.stage = name; note.at = seconds(); write(); }
/** From the next start on, less of everything. False if there is nothing left to leave out. */
export function lighter(why: string): boolean {
  const step = note.step, more = step < PHONE.length - 1;
  note.died = { stage: why, at: seconds(), step }; note.stage = ''; if (more) note.step++;
  write(); return more;
}
/** Everything from the beginning, as if this phone had never been here. */
export function anew() { Object.assign(note, { step: 0, stage: '', died: undefined, well: undefined }); write(); }
/** One line for people who tell us about it: which step this is, and where the last start ended. */
export function tells(): string {
  if (!phone) return '';
  const d = note.died;
  return `Detail ${PHONE.length - PHONE.indexOf(plan)} of ${PHONE.length} for this phone.${d ? ` Stopped before at “${d.stage}” after ${d.at} s, with detail ${PHONE.length - d.step}.` : ''}`;
}
/** Whether the last start did not end well and this one is lighter for it. */
export const eased = phone && note.step > 0 && !!note.died;
/** Whether there is more to be had than this. */
export const less = phone && note.step > 0;

if (phone) {
  stage('opening the page');
  const away = (on: boolean) => { if (!!note.away === on) return; note.away = on || undefined; if (on) note.at = seconds(); write(); };
  addEventListener('pagehide', () => away(true));
  addEventListener('pageshow', () => away(false));
  document.addEventListener('visibilitychange', () => away(document.hidden));
  // Once one is riding, the note says for how long.
  let rides = 0;
  setInterval(() => { if (note.stage !== 'riding' || note.away) return; note.well = ++rides >= 6 || undefined; stage('riding'); }, 10000);
}
