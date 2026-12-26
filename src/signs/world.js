import { drawing, panel, polygon, put, rect } from './drawing.js';
import { label } from './fonts.js';
import { abbreviate, outerRight } from './names.js';
export function london(sign) {
    const { name } = abbreviate('london', sign.name);
    const type = (text) => label(text, 'Archivo Narrow', 35, .95, .025);
    const red = type(String(sign.district ?? '').toUpperCase());
    const extra = red.width ? red.width + 20 : 0;
    let first = type(name), last = type('');
    if (first.width + extra > 352) {
        // Balance the two lines including the postcode, never orphan the postcode.
        let best = Infinity;
        for (const split of name.matchAll(/ /g)) {
            const a = type(name.slice(0, split.index)), b = type(name.slice(split.index + 1));
            const score = Math.max(a.width, b.width + extra);
            if (score < best) {
                best = score;
                first = a;
                last = b;
            }
        }
    }
    const end = last.width ? last : first;
    const w = Math.max(first.width, end.width + extra) + 48, h = last.width ? 117 : 72;
    const d = drawing(w, h, h * .0024);
    panel(d, '#f7f7f4', 6);
    rect(d, 1, 1, w - 2, h - 2, 5, '#7c7c78', 2.5);
    put(d, first, 24, 53, '#121214');
    if (last.width)
        put(d, last, 24, h - 19, '#121214');
    put(d, red, 44 + end.width, h - 19, '#b3122e');
    return d;
}
export function berlin(sign) {
    const main = label(sign.name, 'Overpass', 28, .9);
    const w = main.width + 44;
    const d = drawing(w, 56, .15);
    panel(d, '#f4f4f0', 6);
    rect(d, 3, 3, w - 6, 50, 4, '#15171a', 2);
    put(d, main, 22, 41, '#15171a');
    return d;
}
export function paris(sign) {
    const { name } = abbreviate('paris', sign.name);
    const district = String(sign.district ?? '').trim().replace(/(?:er|e|ème)$/i, '');
    const match = /^(RUE|AVENUE|BOULEVARD|QUAI|PLACE|IMPASSE|PASSAGE|ALLÉE|SQUARE|ROUTE|COURS) (.+)$/.exec(name);
    const kind = label(match?.[1] ?? '', 'Barlow Condensed', 20, 1, .04);
    const street = label(match?.[2] ?? name, 'Barlow Condensed', 26, 1, .04);
    const w = Math.max(250, kind.width + 44, street.width + 48);
    const top = district ? 24 : 0;
    const d = drawing(w, 96, .4, top);
    const green = '#1d6b3a', blue = '#17388f';
    if (district) {
        const arr = label(`${district}${district === '1' ? 'er' : 'e'} Arrt`, 'Barlow Condensed', 10);
        const arch = (half, height) => Array.from({ length: 33 }, (_, i) => {
            const t = i / 16 - 1;
            return [w / 2 + t * half, top - height * (1 - t * t)];
        });
        polygon(d, arch(57, 24), green, true);
        polygon(d, arch(43, 18), blue);
        put(d, arr, w / 2, top - 2, '#fff', 'center');
    }
    panel(d, green, 3);
    rect(d, 8, top + 8, w - 16, 80, 1, blue);
    put(d, kind, w / 2, top + 39, '#fff', 'center');
    put(d, street, w / 2, top + (match ? 74 : 61), '#fff', 'center');
    return d;
}
function pointed(width, h, right, korea) {
    const d = drawing(width, h, korea ? .35 : .3);
    const tip = korea ? 28 : 32;
    const edge = (inset) => {
        const points = [];
        function corner(x, y, r, start, end) {
            for (let i = 0; i <= 6; i++) {
                const a = start + (end - start) * i / 6;
                points.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
            }
        }
        const angle = Math.atan2(tip, h / 2), r = 10 - inset * .6;
        const p = tip + 6 + inset * .48;
        corner(p, inset + r, r, Math.PI + angle, 1.5 * Math.PI);
        corner(width - inset - r, inset + r, r, -Math.PI / 2, 0);
        corner(width - inset - r, h - inset - r, r, 0, Math.PI / 2);
        corner(p, h - inset - r, r, Math.PI / 2, Math.PI - angle);
        points.push([inset * 1.18, h / 2]);
        return right ? points.reverse().map(([x, y]) => [width - x, y]) : points;
    };
    polygon(d, edge(0), korea ? '#e6e9ec' : '#eef1f3', true);
    polygon(d, edge(korea ? 6 : 5), korea ? '#10318f' : '#1558b8');
    return d;
}
export function korea(sign) {
    const right = outerRight(sign);
    const main = label(sign.name, 'Gothic A1', 32, 1, .01);
    const roman = label(sign.name2 ?? '', 'Overpass', 20, .88);
    const from = label(String(sign.range?.from ?? ''), 'Overpass', 16, .94);
    const to = label(String(sign.range?.to ?? ''), 'Overpass', 16, .94);
    const range = sign.range ? from.width + to.width + 56 : 0;
    const w = Math.max(320, main.width + range + 76, roman.width + 81);
    const d = pointed(w, 96, right, true);
    const end = w - (right ? 42 : 18);
    if (sign.range) {
        const x = right ? 18 : 39;
        put(d, from, x, 41);
        put(d, to, x + from.width + 28, 41);
        const arrow = [[0, 0], [8, -8], [10, -6], [5, -1.6], [17, -1.6], [17, 1.6], [5, 1.6], [10, 6], [8, 8]];
        polygon(d, arrow.map(([a, b]) => [x + from.width + 5 + (sign.arrow === 'right' ? 17 - a : a), 33 + b]), '#fff');
    }
    put(d, main, end, roman.width ? 47 : 62, '#fff', 'right');
    put(d, roman, end, 80, '#fff', 'right');
    return d;
}
function bilingual(sign) {
    const second = sign.name2 ?? '';
    return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(sign.name)
        ? { local: sign.name, english: second } : { local: second, english: sign.name };
}
export function tokyo(sign) {
    const { local, english } = bilingual(sign);
    const main = label(local, 'Japanese', 28);
    const lower = label(english, 'Overpass', 17, .85);
    const w = Math.max(310, main.width + 76, lower.width + 76);
    const right = outerRight(sign);
    const d = pointed(w, 84, right, false);
    const x = w / 2 + (right ? -16 : 16);
    put(d, main, x, english ? 41 : 53, '#fff', 'center');
    put(d, lower, x, local ? 68 : 50, '#fff', 'center');
    return d;
}
export function hongKong(sign) {
    const { local, english } = bilingual(sign);
    const main = label(english, 'Overpass', 22, .9);
    const lower = label(local, 'Chinese', 26, 1, .22);
    const w = Math.max(310, main.width + 68, lower.width + 68);
    const d = drawing(w, 84, .3);
    const right = outerRight(sign);
    panel(d, '#f4f4f0', 5);
    const corner = d.outline[0];
    const end = corner.filter(([x]) => x <= 5);
    const points = [[34, 84], ...end, [34, 0], [8, 42]];
    polygon(d, right ? points.map(([x, y]) => [w - x, y]) : points, '#111');
    const x = w / 2 + (right ? -16 : 16);
    put(d, main, x, local ? 37 : 53, '#111', 'center');
    put(d, lower, x + lower.spacing / 2, english ? 72 : 53, '#111', 'center');
    return d;
}
