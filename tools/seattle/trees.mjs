// Every tree of the city. A laser survey from the air knows each crown: where it is, how high, how wide, needles or leaves. The city's list of street trees knows
// the species and how thick the trunk is. A listed tree below a crown is that tree.
import { speciesOf } from '../../src/shared/species.ts';
import { clamp, FOOT, INCH, Near, SIZE } from './shape.mjs';

const GENUS = {
  Pseudotsuga: 'douglas fir', Thuja: 'red cedar', Calocedrus: 'red cedar', Tsuga: 'hemlock', Pinus: 'pine', Picea: 'spruce', Abies: 'spruce', Cedrus: 'cedar', Sequoia: 'red cedar', Sequoiadendron: 'red cedar', Metasequoia: 'conifer', Taxodium: 'conifer', Larix: 'conifer', Cryptomeria: 'red cedar',
  Chamaecyparis: 'cypress', Cupressus: 'cypress', Cupressocyparis: 'cypress', Hesperocyparis: 'cypress', Juniperus: 'cypress', Taxus: 'cypress', Trachycarpus: 'palm', Acer: 'maple', Platanus: 'plane', Prunus: 'cherry', Pyrus: 'pear', Quercus: 'oak', Ulmus: 'elm', Zelkova: 'elm', Celtis: 'elm', Betula: 'birch',
  Fraxinus: 'ash', Robinia: 'ash', Gleditsia: 'ash', Gymnocladus: 'ash', Sophora: 'ash', Styphnolobium: 'ash', Koelreuteria: 'ash', Phellodendron: 'ash', Ailanthus: 'ash', Cladrastis: 'ash', Tilia: 'linden', Cercidiphyllum: 'linden', Davidia: 'linden', Carpinus: 'hornbeam', Fagus: 'hornbeam', Ostrya: 'hornbeam', Nothofagus: 'hornbeam',
  Liquidambar: 'sweetgum', Liriodendron: 'sweetgum', Nyssa: 'sweetgum', Ginkgo: 'ginkgo', Populus: 'poplar', Alnus: 'alder', Ilex: 'holly', Laurus: 'holly', Photinia: 'holly', Umbellularia: 'holly', Arbutus: 'madrona', Salix: 'willow', Aesculus: 'chestnut', Catalpa: 'chestnut', Juglans: 'chestnut', Paulownia: 'chestnut', Castanea: 'chestnut',
  Malus: 'small blossom', Cornus: 'small blossom', Crataegus: 'small blossom', Magnolia: 'small blossom', Amelanchier: 'small blossom', Styrax: 'small blossom', Parrotia: 'small blossom', Cercis: 'small blossom', Sorbus: 'small blossom', Lagerstroemia: 'small blossom', Syringa: 'small blossom', Stewartia: 'small blossom', Laburnum: 'small blossom', Hamamelis: 'small blossom', Cotinus: 'small blossom', Corylus: 'small blossom', Chionanthus: 'small blossom', Ficus: 'small blossom', Halesia: 'small blossom', Oxydendrum: 'small blossom',
};
function groupOf(latin = '', common = '') {
  const g = latin.split(' ')[0];
  if (g === 'Acer') return /macrophyllum/.test(latin) ? 'bigleaf maple' : /rubrum|freemanii|saccharum|saccharinum/.test(latin) ? 'red maple' : /palmatum|japonicum|circinatum|griseum|ginnala|shirasawanum/.test(latin) ? 'japanese maple' : 'maple';
  if (/Laurel/.test(common) && g === 'Prunus' || /Evergreen/.test(common)) return 'holly';
  return GENUS[g] ?? (/Palm/.test(common) ? 'palm' : 'broadleaf');
}
const FIRS = new Set(['conifer', 'douglas fir', 'red cedar', 'hemlock', 'pine', 'spruce', 'cedar', 'cypress']);
/** The same number between 0 and 1 for the same place. */
const chance = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

/** All trees that stand in a square, those one sees best first. */
export function trees(get, out) {
  const crowns = [], near = new Near(12), list = [];
  for (const { a, p } of get('crowns')) {
    const h = a.Hgt_Q98 * FOOT, r = a.Radius * FOOT, [x, z] = p[0][0];
    // Cranes, towers and wires were taken for trees too.
    if (!(h > 1.8) || h > 66 || r < 0.6 || h > r * 16) continue;
    const c = { ax: x - r, az: z - r, bx: x + r, bz: z + r, x, z, h, r, fir: a.Type === 'Coniferous', own: [] };
    crowns.push(c); near.add(c, 2);
  }
  for (const { a, p } of get('trees')) {
    const [x, z] = p[0]?.[0] ?? [], inch = +a.DIAM || 0;
    if (!(x > -45)) continue;
    const t = { x, z, name: groupOf(a.SCIENTIFIC_NAME, a.COMMON_NAME), trunk: inch > 0 && inch < 80 ? inch * INCH : 0, pit: /GRATE|PAVER|PIT/.test(a.SPACETYPE ?? '') };
    let best = null, least = 1;
    for (const c of near.at(x, z)) { const d = Math.hypot(c.x - x, c.z - z) / (c.r + 1.5); if (d < least) { least = d; best = c; } }
    if (best) best.own.push(t);
    // Planted after the survey, or too small for it. A thick trunk without a crown above it is a tree that is gone.
    else if (t.trunk < 0.24) { const h = clamp(2.4 + t.trunk * 24, 2.4, 8); list.push({ ...t, h, r: clamp(h * 0.24, 0.6, 2) }); }
  }
  for (const c of crowns) {
    if (!c.own.length) {
      const q = chance(c.x, c.z), name = c.h < 4.5 ? (c.fir && q < 0.5 ? 'cypress' : 'shrub') : c.fir ? (c.h > 16 ? (q < 0.62 ? 'douglas fir' : q < 0.88 ? 'red cedar' : 'hemlock') : q < 0.4 ? 'red cedar' : q < 0.65 ? 'pine' : q < 0.85 ? 'spruce' : 'douglas fir')
        : c.h > 16 ? (q < 0.6 ? 'bigleaf maple' : q < 0.8 ? 'alder' : q < 0.9 ? 'poplar' : 'maple') : c.h > 9 ? (q < 0.3 ? 'maple' : q < 0.5 ? 'alder' : q < 0.65 ? 'birch' : q < 0.8 ? 'cherry' : 'broadleaf') : q < 0.45 ? 'small blossom' : q < 0.7 ? 'cherry' : q < 0.85 ? 'japanese maple' : 'broadleaf';
      // A crown much wider than any single tree of its height is a clump, which the laser could not tell apart. Only its highest top is as high as was measured.
      const alone = c.h * (c.fir ? 0.36 : 0.62) + 0.6, n = c.r > alone * 1.35 ? Math.min(9, Math.round((c.r / alone) ** 2)) : 1, r = n > 1 ? (c.r / Math.sqrt(n)) * 1.1 : c.r;
      for (let i = 0; i < n; i++) { const d = i ? Math.sqrt((i + 0.4) / n) * c.r * 0.92 : 0, a = i * 2.39996 + q * 6.28; list.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, h: i ? Math.max(1.8, c.h * (0.5 + 0.35 * chance(c.x, c.z, i))) : c.h, r: i ? r * (0.8 + 0.3 * chance(c.z, c.x, i)) : r, name, trunk: 0 }); }
      continue;
    }
    // Several listed trees below one large crown share it.
    const n = c.own.length, r = n > 1 ? Math.min(c.r, (c.r / Math.sqrt(n)) * 1.15) : c.r;
    c.own.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
    c.own.forEach((t, i) => list.push({ ...t, h: i ? c.h * (0.8 + 0.18 * chance(t.x, t.z)) : c.h, r }));
  }
  const own = list.filter((t) => t.x >= 0 && t.z >= 0 && t.x < SIZE && t.z < SIZE);
  treeSpots(out, own);
  return { all: own.length, named: own.filter((t) => t.trunk).length, firs: own.filter((t) => FIRS.has(t.name)).length };
}

export function treeSpots(out, own) {
  out.spots('tree', own, { h: (t) => Math.min(255, t.h * 4), r: (t) => Math.min(120, t.r * 10), s: (t) => speciesOf(t.name), t: (t) => t.trunk * 50, p: (t) => +!!t.pit }, 8);
}
