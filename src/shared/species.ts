/**
 * Groups of trees that look alike from the street. The number is the place in this list and is written into the files of surveyed trees, so new groups go to the end.
 * kind is what the tree is drawn as where there is no model of its own: 0 broadleaf, 1 conifer, 2 palm. trunk is how thick the trunk usually is, as a share of the height.
 */
export const SPECIES = [
  { name: 'broadleaf', kind: 0, trunk: 0.024 }, { name: 'conifer', kind: 1, trunk: 0.02 }, { name: 'palm', kind: 2, trunk: 0.03 },
  { name: 'douglas fir', kind: 1, trunk: 0.02 }, { name: 'red cedar', kind: 1, trunk: 0.028 }, { name: 'hemlock', kind: 1, trunk: 0.018 }, { name: 'pine', kind: 1, trunk: 0.024 },
  { name: 'spruce', kind: 1, trunk: 0.02 }, { name: 'cedar', kind: 1, trunk: 0.03 }, { name: 'cypress', kind: 1, trunk: 0.02 },
  { name: 'bigleaf maple', kind: 0, trunk: 0.03 }, { name: 'maple', kind: 0, trunk: 0.028 }, { name: 'red maple', kind: 0, trunk: 0.022 }, { name: 'japanese maple', kind: 0, trunk: 0.025 },
  { name: 'plane', kind: 0, trunk: 0.028 }, { name: 'cherry', kind: 0, trunk: 0.035 }, { name: 'small blossom', kind: 0, trunk: 0.025 }, { name: 'pear', kind: 0, trunk: 0.022 },
  { name: 'oak', kind: 0, trunk: 0.028 }, { name: 'elm', kind: 0, trunk: 0.026 }, { name: 'birch', kind: 0, trunk: 0.018 }, { name: 'ash', kind: 0, trunk: 0.022 },
  { name: 'linden', kind: 0, trunk: 0.024 }, { name: 'hornbeam', kind: 0, trunk: 0.02 }, { name: 'sweetgum', kind: 0, trunk: 0.022 }, { name: 'ginkgo', kind: 0, trunk: 0.02 },
  { name: 'poplar', kind: 0, trunk: 0.022 }, { name: 'alder', kind: 0, trunk: 0.016 }, { name: 'holly', kind: 0, trunk: 0.024 }, { name: 'madrona', kind: 0, trunk: 0.026 },
  { name: 'willow', kind: 0, trunk: 0.04 }, { name: 'chestnut', kind: 0, trunk: 0.032 }, { name: 'shrub', kind: 0, trunk: 0.02 },
] as const;
/** How high each kind of TREE is drawn at size 1, and how far its crown reaches from the trunk. */
export const FORM = [[7, 2.6], [12, 2.85], [12.5, 2.5], [12, 2.4], [19, 1.8], [10.5, 3.2], [8.3, 3.2], [10.9, 0.95]];
export type Species = (typeof SPECIES)[number]['name'];
export const speciesOf = (name: Species) => SPECIES.findIndex((s) => s.name === name);

/** Trees along one street were planted together: they are of one kind, and turn together. */
export const grove = (x: number, z: number, k: number) => { const s = Math.sin(Math.floor(x / 95) * 127.1 + Math.floor(z / 95) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
