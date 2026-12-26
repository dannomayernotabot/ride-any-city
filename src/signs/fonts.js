import { metrics, syllables } from './advances.js';
const capRatio = {
    'Archivo Narrow': .686, 'Barlow Condensed': .7, 'Gothic A1': .8,
    'Libre Baskerville': .77, Overpass: .7, Tinos: .655, Japanese: .85, Chinese: .85,
};
// Separate CSS names prevent a late Latin-ext load from replacing the base face.
const catalog = Object.entries(metrics).map(([file, [family, weight, em, chars, widths]]) => {
    const extra = file.includes('latin-ext') ? ' Ext' : file.includes('cyrillic') ? ' Cyrillic' : '';
    const font = { family: `SMS ${family}${extra}`, weight, file };
    const advances = new Map(Array.from(chars, (ch, i) => [ch, widths[i] / em]));
    if (family === 'Gothic A1')
        for (const ch of syllables)
            advances.set(ch, 1020 / em);
    return { family, font, advances };
});
export function label(value, face, cap, sx = 1, tracking = 0) {
    value = value.normalize('NFC');
    const size = cap / capRatio[face];
    const parts = catalog.filter(f => f.family === face);
    const used = new Set();
    let advance = 0;
    for (const ch of value) {
        const part = parts.find(f => f.advances.has(ch));
        if (part)
            used.add(part.font);
        // Unbundled characters stay in the run for the device's script fallback.
        advance += (part?.advances.get(ch) ?? (/\p{M}/u.test(ch) ? 0 : 1)) + tracking;
    }
    if (value && parts.length && !used.size)
        used.add(parts[0].font);
    const fonts = parts.map(p => p.font).filter(f => used.has(f));
    const device = face === 'Japanese' ? '"Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", '
        : face === 'Chinese' ? '"PingFang HK", "Microsoft JhengHei", "Noto Sans CJK HK", '
            : face === 'Gothic A1' ? '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", ' : '';
    const family = fonts.map(f => `"${f.family}", `).join('') + device + 'sans-serif';
    return { kind: 'text', value, size, sx, spacing: tracking * size,
        family, weight: fonts[0]?.weight ?? 700, fonts, width: advance * size * sx };
}
const loads = new WeakMap();
function defaultSet() {
    return globalThis.fonts ?? globalThis.document?.fonts;
}
export async function load(fonts, { base, fontSet = defaultSet() }) {
    if (!fonts.length)
        return;
    if (!fontSet)
        throw new Error('No FontFaceSet available; supply fontSet to loadFonts');
    let cache = loads.get(fontSet);
    if (!cache)
        loads.set(fontSet, cache = new Map());
    const root = String(base).replace(/\/?$/, '/');
    await Promise.all(fonts.map(async ({ family, weight, file }) => {
        let pending = cache.get(file);
        if (!pending) {
            const url = new URL(file, new URL(root, globalThis.location?.href));
            const face = new FontFace(family, `url("${url.href}")`, { weight: String(weight) });
            pending = face.load();
            cache.set(file, pending);
        }
        try {
            const face = await pending;
            if (!fontSet.has(face))
                fontSet.add(face);
        }
        catch (error) {
            if (cache.get(file) === pending)
                cache.delete(file);
            throw error;
        }
    }));
}
export function requireFonts(fonts, set = defaultSet()) {
    for (const font of fonts) {
        if (!set || !Array.from(set).some(face => face.family.replace(/["']/g, '') === font.family &&
            face.weight === String(font.weight) && face.status === 'loaded')) {
            throw new Error(`Missing ${font.file}; await loadFonts before draw`);
        }
    }
}
