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
  /** Squares closer than this many metres have every kerb; 0 for all nine around the rider. How many squares there are in each direction, and besides them every one that is closer than so many metres. */ near: number; ring: number; ahead: number;
  /** Towers of the middle of town, seen from afar. */ skyline: boolean;
  /** After so many milliseconds without anything to build the workers go home. 0: they stay. */ idle: number;
  /** So many bytes of the map are kept in case they are asked for again. */ cache: number;
  /** Where the picture begins and how good it may get (STEPS in scene/post.ts), and points for one point of the page at most. */ step: number; best: number; ratio: number;
  /** Width of the sharp pictures of the ground and of the walls. 0: the small ones do. */ ground: number; wall: number;
  /** Models of landmarks up to this far away, in metres. */ marks: number;
  /** People and cars that move. */ folk: number; cars: number;
  /** Scanned trees, or the simple ones for the whole ride. */ trees: boolean;
  /** Sharp shadows of everything around, or only the wide ones of the houses. */ shade: boolean;
  /** Blades of grass, from 0 to 1. */ turf: number;
  /** Ships and whatever else only one town has. */ extras: boolean;
}
const cores = here ? navigator.hardwareConcurrency || 4 : 4, sheet = memory < 4 ? 512 : 1024;
const DESK: Plan = { hands: Math.max(2, Math.min(memory < 8 ? 3 : 6, cores - 2)), jobs: 2, near: 0, ring: 2, ahead: 0, skyline: true, idle: 0, cache: 48e6, step: 1, best: 0, ratio: 1.75, ground: sheet, wall: sheet, marks: Infinity, folk: 340, cars: 60, trees: true, shade: true, turf: 1, extras: true };
/** From what a good phone should carry down to what any of them can. The first ride begins with the last one: Safari shows a page that has died twice in a row no more, and nobody comes back to that. */
const PHONE: Plan[] = [
  { hands: 1, jobs: 1, near: 240, ring: 1, ahead: 0, skyline: true, idle: 2000, cache: 6e6, step: 5, best: 4, ratio: 1.5, ground: 512, wall: 0, marks: 700, folk: 50, cars: 20, trees: true, shade: true, turf: 0.3, extras: true },
  { hands: 1, jobs: 1, near: 240, ring: 1, ahead: 0, skyline: true, idle: 2500, cache: 6e6, step: 5, best: 4, ratio: 1.5, ground: 0, wall: 0, marks: 600, folk: 36, cars: 14, trees: true, shade: true, turf: 0, extras: false },
  { hands: 1, jobs: 1, near: 160, ring: 1, ahead: 0, skyline: true, idle: 2000, cache: 4e6, step: 6, best: 5, ratio: 1, ground: 0, wall: 0, marks: 400, folk: 0, cars: 0, trees: false, shade: true, turf: 0, extras: false },
  { hands: 1, jobs: 1, near: 120, ring: 0, ahead: 350, skyline: false, idle: 500, cache: 2e6, step: 6, best: 6, ratio: 1, ground: 0, wall: 0, marks: 200, folk: 0, cars: 0, trees: false, shade: false, turf: 0, extras: false },
];

/** What a start leaves behind for the next one. */
export interface Note {
  step: number; /** What it was at, empty when nothing was going on, and how many seconds after the city was asked for. */ stage: string; at: number;
  /** Somebody has ridden for a while, and nothing happened. */ well?: boolean;
  /** The page was closed or put aside. What becomes of it then says nothing about the phone. */ away?: boolean;
  /** Good rides with this step, one after the other. */ good?: number;
  /** The last death: where, when, and at which step. */ died?: { stage: string; at: number; step: number };
  /** Never again more than this step: the phone has died twice with more. */ most?: number;
  /** Deaths in a row with nothing left to leave out. */ ends?: number;
}
const death = (n: Note, step: number, stage: string, at: number, less: number) => {
  // The second death at the same step is the last one there.
  return { step: less, died: { stage, at, step }, most: n.died?.step === step && less > step ? less : n.most };
};
/** How to begin after what the last start has left. again: the person has asked for the page anew. */
export function after(last: Note | null, again: boolean, steps = PHONE.length): Note {
  if (!last || !(last.step >= 0)) return { step: steps - 1, stage: '', at: 0 };
  const step = Math.min(steps - 1, Math.floor(last.step)), d = last.died, less = Math.min(steps - 1, step + 1);
  if (last.stage && !last.away) return { stage: '', at: 0, ...death(last, step, last.stage, last.at, less), ends: step === less ? (last.ends ?? 0) + 1 : undefined };
  // Nothing died if somebody opens the page anew in the middle of a start. But if they have waited that long, less will be there sooner.
  if (again && last.stage && last.stage !== 'riding' && last.at > 45) return { step: less, stage: '', at: 0, died: d, most: last.most };
  // After a good ride there is more, but the first step of all only comes when somebody asks for it. A step that the phone has died at gets another chance after two of them, but only one.
  const good = (last.good ?? 0) + (last.well ? 1 : 0), more = last.well && step > Math.max(1, last.most ?? 0) && (!d || step - 1 > d.step || good > 1);
  return { step: more ? step - 1 : step, stage: '', at: 0, good: more ? 0 : good, died: d, most: last.most };
}

const KEY = 'start';
const read = (): Note | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Note | null; } catch { return null; } };
const note = phone ? after(read(), (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload') : { step: 0, stage: '', at: 0 } as Note;
let since = 0;
const seconds = () => Math.round((performance.now() - since) / 1000);
const write = () => { if (phone) try { localStorage.setItem(KEY, JSON.stringify(note)); } catch { /* not allowed here */ } };
/** What this computer gets. */
export const plan: Plan = phone ? PHONE[note.step] : DESK;
/** Says what the start is at. Nothing: it has come to an end, in one way or another. */
export function stage(name: string) {
  // Another city, and with it another start.
  if (name !== 'riding' && (!note.stage || note.stage === 'riding')) since = performance.now();
  note.stage = name; note.at = seconds(); write();
}
/** From the next start on, less of everything. False if there is nothing left to leave out. */
export function lighter(why: string): boolean {
  const step = note.step, more = step < PHONE.length - 1;
  Object.assign(note, { stage: '', good: 0, well: undefined }, death(note, step, why, seconds(), more ? step + 1 : step));
  write(); return more;
}
/** Everything from the beginning, as if this phone had never been here. */
export function anew() { Object.assign(note, { step: 0, stage: '', died: undefined, most: undefined, well: undefined, good: 0, ends: undefined }); write(); }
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
/** The page has died twice in a row although there is nothing left to leave out. Then it does not begin by itself again. */
export const stuck = phone && (note.ends ?? 0) > 1;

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
