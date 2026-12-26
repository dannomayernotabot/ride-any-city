/** Ordinary blocks: estimated shares of parked sedans, tall and small hatchbacks, pickups and SUVs, and old lots between the homes. */
export const habits = { parked: [34, 7, 5, 28, 26], vacant: true,
  // The streets of large prewar houses. Indian Village from Jefferson to
  // Mack, Boston–Edison from Woodward to Linwood.
  historicHomes: [
    [[42.36792,-83.00412],[42.36965,-83.00003],[42.35505,-82.98936],[42.35269,-82.99315]],
    [[42.37833,-83.11211],[42.38826,-83.08560],[42.38429,-83.08284],[42.37438,-83.10937]],
  ],
  // The centre is a city point and the island is an outline. Neither is a
  // neighbourhood point, so Greektown and the mainland used to spill over.
  areas: [
    { name: 'Downtown', lat: 42.33155, lon: -83.04664, reach: 630 },
    // The Renaissance Center and RiverWalk, south of Jefferson.
    { name: 'Downtown', lat: 42.32898, lon: -83.03976, reach: 485 },
    { name: 'Downtown', lat: 42.3375, lon: -83.0501, reach: 340 },
    // The museum and library face each other on Woodward in Midtown.
    { name: 'Midtown', lat: 42.359, lon: -83.0658, reach: 250 },
    { name: 'Belle Isle', lat: 42.3351, lon: -83.0001, reach: 560 },
    { name: 'Belle Isle', lat: 42.3372, lon: -82.989, reach: 740 },
    { name: 'Belle Isle', lat: 42.34, lon: -82.976, reach: 770 },
    { name: 'Belle Isle', lat: 42.3449, lon: -82.966, reach: 680 },
    { name: 'Belle Isle', lat: 42.349, lon: -82.958, reach: 550 },
  ],
};

// Each place lists its landmarks by default. This one has none.
export default [];
