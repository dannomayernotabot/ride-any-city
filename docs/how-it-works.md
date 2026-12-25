# How it works

1. The world is cut into map tiles a mile or so wide. The nine around you are built in full detail and the sixteen around those in less. In Steamboat Springs only the nine are built, and the painted mountains of step 3 begin right behind them. A phone builds fewer: on the first visit only the one you are in and the next one ahead, later up to nine.
2. Web workers fetch the map and height data for each tile and turn it into meshes (`src/worker/`). Roads and sidewalks are cut along the triangles of the ground, so they lie flat on any hill. The ground itself is laid the way a city is built: a street is level from side to side, and water lies flat below its quays (`src/worker/terrain.ts`).
3. Farther out, a painted relief of the land carries on to the horizon, so that you can see mountains. Tall buildings around a city's center stay in sight for about 14 km.
4. The main thread draws it all with [three.js](https://threejs.org/), adds traffic and people, and lowers the resolution a little if your device cannot keep up. A phone starts with little and gets more the next time, once a ride has gone well (`src/machine.ts`).

| Where | What |
| --- | --- |
| `src/first.ts`, `src/crew.ts` | Set the workers to work before the page itself is ready, nearest tile first |
| `src/worker/net.ts`, `src/worker/pull.ts` | One worker fetches for all others, each file once, what lies closest to you first |
| `src/worker/build.ts` | Builds one tile |
| `src/worker/sources.ts` | Loads the map and the heights, and takes roofs out of the heights |
| `src/worker/aerial.ts` | Finds trees, roof colors and paved ground in aerial photos |
| `src/worker/lots.ts` | Parking bays |
| `src/worker/terrain.ts` | The ground: level streets, shores, quays and piers |
| `src/worker/streets.ts` | Roads, markings, crossings, and what stands beside them |
| `src/worker/kerbs.ts` | Sidewalks and curbs |
| `src/worker/overture.ts`, `src/worker/facts.ts` | What is known about each building |
| `src/worker/woods.ts` | Where satellites see trees |
| `src/worker/buildings.ts`, `src/worker/roofs.ts` | Walls and roofs |
| `src/worker/grand.ts` | Churches, mosques, temples and halls |
| `src/worker/ways.ts` | Bridges and their heights |
| `src/scene/materials.ts` | Shaders: building fronts, ground, water |
| `src/scene/people.ts`, `src/scene/cars.ts` | People and vehicles. `tools/people.mjs` and `tools/cars.mjs` make their files |
| `src/scene/life.ts` | Where they go |
| `src/shared/locals.ts` | Finds the middle of a town and the places its people know it by |
| `src/labels.ts` | Labels over the places around you |
| `src/map.ts`, `src/mapsearch.ts`, `src/drop.ts` | The large map, its search, and dropping in where you click |
| `src/thumb.ts`, `src/flight.ts` | Riding with one finger, and the jetpack |
| `src/worker/freeway.ts`, `src/worker/lanes.ts` | Freeways with their lanes |
| `src/guide.ts` | Finds places to see in cities without a list of their own |
| `src/shared/region.ts` | What differs between countries: side of the road, units, colors, trees |
| `src/cities.ts` | Cities that the search knows before it asks anybody |
| `src/shared/character.ts` | What single cities look like: the colors of their walls, bricks and roofs, their trees |
| `src/places.ts`, `cities/*/city.ts` | The start, the cities on the menu, and the places to see in them |
| `src/landmarks/`, `cities/*/landmarks.ts` | Models made by hand |

## What is real and what is made up

From an aerial photo, in the United States: where trees stand, the color of each roof, and whether open ground is asphalt, concrete, lawn or dry grass.

From the map: where streets run and what they are called, the outlines of buildings, the names of shops, parks, water, hills and mountains. How high a building is, what it is used for and what it is made of are real where somebody has recorded it.

Made up, because open maps do not have it:

- **Building fronts.** Windows, doors, shop fronts and roofs are drawn to suit the size, use and city of the building. About a hundred cities have a [character](../src/shared/character.ts) of their own, the others that of their country. Houses in American suburbs get gables, porches and garages that suit their outline. Churches, mosques and temples look the part, but not like the real one. Your house will have the right outline in the right place, but not its own face. The exception is several hundred known buildings in Seattle and Steamboat Springs. Their walls, floors and signs follow notes on the real ones.
- **Many building heights.** Where there is none, a building becomes about as high as those around it.
- **The ground in some countries.** Where the land was measured by laser, as in the United States, France, the Netherlands or Japan, hills are true to a metre or so. Elsewhere the only open data was measured from space and shows the tops of the houses. The ground below is worked out from the open spots between them, and can be a few metres off.
- **Bridge heights.** The map says that something is a bridge, not how high it is. The height is worked out from the land at both ends. Most bridges come out well, but decks that run side by side can end up at different heights. Seattle's floating bridges and a few high ones, such as the Brooklyn Bridge, are set by hand.
- **Many trees.** In the United States they stand where the aerial photo shows them, but what kind of tree it is and how tall is a guess from its color and from how close the trees stand. In other countries they stand where they plausibly would. In Seattle they come from the city’s own survey, with their real place and size, and for street trees the species too.
- **Lamps, signals and parked cars.** They stand where they plausibly would. In car parks the lanes are on the map and the asphalt in the photo, but the bays and the cars in them are made up. Which cars you meet depends on the country: pickups in the United States, small cars in Europe and Japan.
- **Traffic and people.** Nobody you meet lives there. The crowd is made of fourteen people in clothes of different colors.

Many landmarks are modelled by hand, most of them in Seattle and Steamboat Springs. All others are only as good as their outlines on the map, until somebody [adds them](../README.md#add-your-own-city).

If something in your city is missing or wrong, you can fix it at [OpenStreetMap](https://www.openstreetmap.org/). The change shows up here after the map tiles are next rebuilt.

## Riding, in detail

Houses, trees, lamps and parked cars are solid. You can ride into them, but not through them.

**Landmarks** lists what is worth a visit in the city you are in, and takes you there. For cities on the menu and some others the list is picked by hand. Everywhere else it comes from Wikipedia and the map. In a big city those are the best-known sights around you. In a small town its own main street, park, theater and library come first.

The link button copies a link to where you are. You can write such a link by hand too. It holds the latitude, the longitude, the compass direction to look in, the country code and a name. You start on the nearest street; put a `!` after the direction to stand on that very spot instead. Write `town` in place of the direction to start in the middle of town:

```
https://dannomayernotabot.github.io/ride-any-city/#47.60932,-122.33942,239,us,Seattle
```

## Building and testing

`npm run build` writes a static site to `dist/` that you can put on any web host. `npm test` runs the unit tests. With the dev server running on port 5199 (`npm run dev -- --port 5199`) and Chrome installed, `node test/ride.mjs seattle` takes a short ride and saves pictures of it in `shots/`.
