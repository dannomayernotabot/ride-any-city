import { canvas, painted } from '../corner/detail';
import { hash } from '../../shared/geo';

// Brush centres on a seven by ten grid, from the top left. A space lifts the brush.
const pen: Record<string, string> = {
  A: '09204069 1555', B: '09005061635404 5465685909', C: '6150100108195968', D: '09004061684909',
  E: '60000969 0454', F: '600009 0454', G: '61501001081959686535', H: '0009 6069 0565', I: '0060 3039 0969',
  K: '0009 6005 2469', L: '000969', M: '0900356069', N: '09006960', O: '105061685919080110', P: '09005061635404',
  R: '09005061635404 3469', S: '615010010314556668591908', T: '0060 3039', U: '000819596860',
  W: '0019345960', Y: '003560 3539', '0': '20506168591908011020', '1': '123039 0959', '3': '015061634465685909 2444',
  '5': '600004546568591908', '6': '605010010819596865541404', '9': '09596861501001031464', '!': '3036 3839',
};
const purple = '#4b2e83', faded = '#554e96', pale = '#d6d4df', black = '#1c1c20', sea = '#6fc3c4', orange = '#d08a3a', gold = '#e0c040', white = '#e6e4ea', red = '#b8323c', blue = '#3a5fa8';
// Text, ground, ink, share of bare concrete showing through.
const signs: [string, string, string, number][] = [
  ['THE HOME OF THE BOYS IN THE BOAT', '#493c8a', '#f3f1ec', 0.02], ['BOYS IN THE BOAT', purple, '#f5f3ee', 0.01],
  ['500|METERS', purple, white, 0.04], ['FINISH|LINE', '#392e74', white, 0.04],
  ['WELCOME TO THE CUT', purple, white, 0.08], ['ONE MORE STROKE', black, white, 0.25],
  ['ROW HARD', black, orange, 0.19], ['CATCH TOGETHER', white, red, 0.23], ['PULL AS ONE', sea, orange, 0.17], ['EASY OAR', blue, white, 0.37],
  ['SWING', red, white, 0.31], ['BOW DOWN!', faded, pale, 0.06], ['CLASS OF 1936', black, white, 0.12], ['hands', white, sea, 0.26],
  ['oars', purple, gold, 0.14], ['stripes', black, sea, 0.39], ['', faded, pale, 0.06], ['FINISH', purple, white, 0],
  ['15', '#176449', white, 0], ['ROW HARD', purple, white, 0.39], ['SWING', gold, purple, 0.08], ['PULL AS ONE', blue, gold, 0.36],
];

export function tile(i: number) {
  const w = i < 2 ? 2048 : i < 6 ? 1024 : 512, h = i < 2 ? 128 : 96;
  const x = i < 2 ? 0 : i < 6 ? (i % 2) * w : ((i - 6) % 4) * w, y = i < 2 ? i * h : i < 6 ? 256 + Math.floor((i - 2) / 2) * h : 448 + Math.floor((i - 6) / 4) * h;
  return { x: x + 8, y: y + 6, w: i === 18 ? 100 : w - 16, h: h - 12 };
}

export function* lettering() {
  const g = canvas(2048, 1024);
  yield;
  let seed = 74;
  const rand = () => hash(++seed), jitter = () => rand() - 0.5;
  const rect = (c: string, a: number, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c; g.globalAlpha = a; g.fillRect(x, y, w, h);
  };
  g.lineJoin = g.lineCap = 'round';
  const stroke = (c: string, d: number, ...p: number[]) => {
    g.strokeStyle = c; g.lineWidth = d; g.globalAlpha = 1; g.beginPath(); g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  };
  for (const [i, [words, bg, fg, age]] of signs.entries()) {
    const { x, y, w, h } = tile(i), banner = i === 17 || i === 18, base = y + h * 0.88;
    if (banner) rect(bg, 1, x - 4, y - 4, w + 8, h + 8);
    else for (let a = 0; a < w;) {
      const size = Math.min(12 + rand() * 34, w - a), end = base + jitter() * 5, start = y + 2 * jitter();
      rect(bg, 1, x + a, start, size + 1, end - start);
      if (rand() < 0.6) rect(bg, 0.88, x + a, end - 1, 1 + rand() * 2, rand() * 9 + 2);
      a += size;
    }
    yield;
    const write = (s: string, left: number, width: number, high: number) => {
      const unit = (c: string) => c === ' ' ? 0.57 : c === '!' ? 0.48 : 1;
      const pitch = width / [...s].reduce((n, c) => n + unit(c), 0), thick = i < 2 ? Math.min(high * 0.25, pitch * 0.24) : Math.min(high * 0.19, pitch * 0.207);
      let at = left;
      for (const c of s) {
        const cw = pitch * unit(c), top = y + h * (banner ? 0.5 : 0.44) - high / 2 + thick / 2 + jitter() * 2;
        if (c !== ' ') for (const line of pen[c].split(' ')) {
          const p: number[] = [];
          for (let j = 0; j < line.length; j += 2) {
            const v = +line[j + 1] / 9, lean = (0.5 - v) * (banner ? 0 : 0.16) * Math.min(high, pitch);
            p.push(at + cw / 2 + (+line[j] / 6 - 0.5) * (pitch * 0.78 - thick) + lean + jitter() * 1.6, top + v * (high - thick) + jitter() * 2);
          }
          stroke(fg, thick * (1 + jitter() * 0.09), ...p);
          if (age && rand() < 0.23) rect(fg, 0.65, p[0], p[1], 1.3, thick * 0.8);
        }
        at += cw;
      }
    };
    if (words.includes('|')) {
      const [l, r] = words.split('|');
      const a = i === 2 ? 0.31 : 0.425, b = i === 2 ? 0.425 : 0.365;
      write(l, x + w * (0.47-a), w*a, h * 0.68); write(r, x + w * 0.53, w*b, h * 0.68);
      rect(gold, 1, x + w * 0.492, y, w * 0.016, h * 0.89);
    } else if (words === 'hands') {
      for (let a = x + 32; a < x + w; a += 55) {
        const ink = rand() < 0.5 ? fg : red, b = y + 46 + jitter() * 13;
        stroke(ink, 26, a, b, a + 1, b + 5); stroke(ink, 7, a - 8, b, a - 20, b - 11);
        for (let n = -1.5; n < 2; n++) stroke(ink, 5, a + n * 6, b - 7, a + n * 9, b - 31 + rand() * 9);
      }
    } else if (words === 'oars') {
      for (let a = x + 64; a < x + w; a += 122) for (const s of [-1, 1]) {
        stroke(white, 4, a - s * 41, y + 8, a + s * 40, y + 64); stroke(fg, 11, a + s * 30, y + 57, a + s * 43, y + 65);
      }
      for (const b of [y + 2, base - 5]) rect(gold, 1, x, b, w, 4);
    } else if (words === 'stripes') {
      for (let a = x + 25; a < x + w - 26; a += 49) stroke(rand() > 0.32 ? fg : white, 14, a + 14, y + 11, a - 10, y + 36, a + 14, y + 62);
    } else if (i === 0) {
      write('THE HOME OF THE', x + 13, w * 0.272, h * 0.6);
      yield;
      write('BOYS IN THE BOAT', x + w * 0.297, w * 0.697, h * 0.84);
    } else if (words) write(words, x + w * 0.03, w * 0.94, h * (i === 1 ? 0.83 : 0.69));
    yield;
    if (age) {
      // Fade whole passes of the roller and chip through to the boards near the tide mark.
      for (let j = 0; j < w / 4; j++) {
        const a = x + rand() * (w - 17), b = y + rand() * h * 0.73;
        rect(rand() < 0.5 ? '#c0b9a9' : '#4a433c', 0.04 + 0.6 * rand() * age, a, b, rand() * 8, rand() * (base - b));
        rect('#b6b1a5', 0.12 + 0.6 * rand() * age, a, b, 1 + rand() * 7, rand() * 2);
        if (rand() < age) g.clearRect(a, base - rand() * 19, 1 + rand() * 8, rand() * 13);
        if (j % 96 === 95) yield;
      }
      rect('#aaa89e', age, x, y + 2, w, h * 0.81);
    }
    yield;
  }
  // Two pours of concrete. The lower third continues below water.
  rect('#a7a397', 1, 0, 832, 2048, 192);
  for (let j = 0; j < 12; j++) {
    const b = 834 + j * 15;
    rect('#766f61', 0.36, 0, b, 2048, 1); rect('#ece3ce', 0.23, 0, b + 1, 2048, 1);
    for (let k = 0; k < 26; k++) rect('#6e675e', rand() * 0.13, rand() * 2048, b, rand() * 107, 15);
    if (j % 4 === 3) yield;
  }
  rect('#484547', 1, 0, 921, 2048, 103);
  for (let j = 0; j < 2048; j++) {
    const a = rand() * 2048;
    rect('#474c31', rand() * 0.63, a, 913 + jitter() * 12, rand() * 25, 6 + rand() * 30);
    rect(rand() < 0.5 ? '#463d35' : '#dcd7c1', rand() * 0.18, a, 837 + rand() * 119, rand() * 6, rand() * 39);
    if (j % 64 === 0) yield;
  }
  for (let j = 0; j < 20; j++) {
    const a = rand() * 2048, b = 845 + rand() * 41;
    if (j % 3 === 0) rect('#c3c1b6', 0.57, a, b, 18 + rand() * 42, 13 + rand() * 16);
    else for (let k = 0; k < 8; k++) rect('#8c4624', 0.08 + rand() * 0.21, a + jitter() * 12, b, 1 + rand() * 5, rand() * 52);
  }
  const m = painted(g, { vertexColors: true, roughness: 0.91 });
  m.map!.anisotropy = 16;
  return m;
}
