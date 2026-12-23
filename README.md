# Ride Any City

Ride a bike through Seattle in your browser. Or type in your own city, or your own street, and ride there.

**[Start riding](https://dannomayernotabot.github.io/ride-any-city/)**

![Riding down Pike Street to the Public Market sign at golden hour](docs/pike-street.jpg)

| Kerry Park, Seattle | San Francisco | Lisbon |
| --- | --- | --- |
| ![The Space Needle, downtown and Mount Rainier from Kerry Park](docs/kerry-park.jpg) | ![Looking down California Street](docs/san-francisco.jpg) | ![Yellow buildings on Praça do Comércio](docs/lisbon.jpg) |

There is nothing to install, no account and no key. Your browser downloads open map data for the place you picked and builds the streets, hills, buildings, bridges and trees from it while you ride.

## Riding

| Key | What it does |
| --- | --- |
| `W` or `↑` | Pedal |
| `A` `D` or `←` `→` | Steer |
| `S`, `↓` or `Space` | Brake, then roll back |
| `Shift` | Sprint |
| `B` | Ring the bell |
| `T` | Change the light: morning, golden hour, drizzle, night |
| `R` | Back to the street, if you got stuck |
| `C` or `/` | Ride in another city |
| `M` | Sound on or off |
| Drag | Look around |

On a phone or tablet, use the buttons on the screen.

**Ride another city** takes a city, a neighborhood, an address or a pair of coordinates. **Copy link** gives you a link to the exact spot where you are.

You can write such a link by hand too. It holds the latitude, the longitude, the compass direction to look in, the country code and a name:

```
https://dannomayernotabot.github.io/ride-any-city/#48.8722,2.3003,296,fr,Paris
```

## What is real and what is made up

From the map: where streets run and what they are called, the outlines of buildings, the names of shops, parks, water, hills and mountains. Building heights and colors are real where somebody has mapped them.

Made up, because open maps do not have it:

- **Building fronts.** Windows, doors, shop fronts and roofs are drawn to suit the size and kind of building. Your house will have the right outline in the right place, but not its own face.
- **Many building heights.** Where the map has none, a likely one is chosen.
- **Bridge heights.** The map says that something is a bridge, not how high it is. The height is worked out from the land at both ends. Most bridges come out well, but decks that run side by side can end up at different heights. Seattle's two floating bridges are set by hand, because the map does not say that a bridge floats.
- **Trees, lamps, signals and parked cars.** They stand where they plausibly would.
- **Traffic and people.**

Seattle also has some landmarks modelled by hand: the Space Needle, the Great Wheel, the Public Market sign, the ferries and the harbor cranes. Landmarks in other cities are only as good as their outlines on the map, until somebody [adds them](#add-a-landmark-to-your-city).

If something in your city is missing or wrong, you can fix it at [OpenStreetMap](https://www.openstreetmap.org/). The change shows up here after the map tiles are next rebuilt.

## Run it yourself

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```sh
git clone https://github.com/dannomayernotabot/ride-any-city.git
cd ride-any-city
npm install
npm run dev
```

`npm run build` writes a static site to `dist/` that you can put on any web host. `npm test` runs the unit tests. With the dev server running on port 5199 (`npm run dev -- --port 5199`) and Chrome installed, `node test/ride.mjs seattle` takes a short ride and saves pictures of it in `shots/`.

## How it works

1. The world is cut into map tiles a mile or so wide. The nine around you are built in full detail and the sixteen around those in less.
2. Web workers fetch the map and height data for each tile and turn it into meshes (`src/worker/`). Roads and sidewalks are cut along the triangles of the ground, so they lie flat on any hill.
3. Farther out, a painted relief of the land carries on to the horizon, so that you can see mountains. Tall buildings around a city's center stay in sight for about 14 km.
4. The main thread draws it all with [three.js](https://threejs.org/), adds traffic and people, and lowers the resolution a little if your computer cannot keep up.

| Where | What |
| --- | --- |
| `src/worker/build.ts` | Builds one tile |
| `src/worker/streets.ts` | Roads, markings, crossings, and what stands beside them |
| `src/worker/buildings.ts` | Walls and roofs |
| `src/worker/ways.ts` | Bridges and their heights |
| `src/scene/materials.ts` | Shaders: building fronts, ground, water |
| `src/shared/region.ts` | What differs between countries: side of the road, units, colors, trees |
| `src/places.ts` | The start, the cities on the menu, stops within a city |
| `src/landmarks/` | Models made by hand |

## Add a landmark to your city

Copy an entry from [`src/landmarks/seattle.ts`](src/landmarks/seattle.ts) into a new file and add it to the list in [`src/landmarks/index.ts`](src/landmarks/index.ts). A landmark is a position and a function that returns a three.js object, in metres, standing on `y = 0`:

```ts
export const PARIS: Landmark[] = [
  { name: 'Eiffel Tower', lat: 48.85837, lon: 2.29448, clear: 70, build: tower },
];
```

`clear` removes the map's own building within that many metres, so that yours can take its place. To put your city or its best corners on the menu, add them to `src/places.ts`. Pull requests are welcome.

## Privacy

This site sets no cookies and does no tracking, and its author sees nothing about you. The only thing kept in your browser is whether you switched the sound off. The pages are hosted by GitHub Pages, and your browser talks directly to the services below. All of them see your IP address. The map services also see which tiles you load, and the search service sees what you type or the coordinates you enter.

## Data and thanks

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL, in [OpenMapTiles](https://openmaptiles.org/) form, served by [OpenFreeMap](https://openfreemap.org/).
- Heights from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, with [these sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Search by [Photon](https://photon.komoot.io/).
- The typeface is [Overpass](https://overpassfont.org/), under the SIL Open Font License.

These services are free and shared by everybody. If you expect a lot of visitors on your own copy, please host the tiles yourself or support the people who do.

The idea comes from [bikearoundnyc.com](https://bikearoundnyc.com) and [ridearoundsf.com](https://ridearoundsf.com). Go ride those too. This project shares no code or art with them.

## License

[MIT](LICENSE) for the code. The map data keeps its own licenses, listed above.
