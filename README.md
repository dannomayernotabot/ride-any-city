# Ride Any City

Ride a bike through Seattle in your browser. Or type in your own city, or your own street, and ride there.

**[Start riding](https://dannomayernotabot.github.io/ride-any-city/)**

![Riding down Pike Street to the Public Market sign at golden hour](docs/pike-street.jpg)

| New York | San Francisco | Paris |
| --- | --- | --- |
| ![The Brooklyn Bridge and Lower Manhattan across the East River](docs/new-york.jpg) | ![The Golden Gate Bridge at golden hour](docs/san-francisco.jpg) | ![Sacré-Cœur above the lawns of Montmartre](docs/paris.jpg) |

| Tokyo | Rio de Janeiro | Seattle |
| --- | --- | --- |
| ![The halls of Sensō-ji](docs/tokyo.jpg) | ![Christ the Redeemer](docs/rio.jpg) | ![The Space Needle and downtown from Kerry Park](docs/kerry-park.jpg) |

There is nothing to install, no account and no key. Your browser downloads open map data for the place you picked and builds the streets, hills, buildings, bridges and trees from it while you ride.

## Riding

| Key | What it does |
| --- | --- |
| `W` or `↑` | Pedal |
| `A` `D` or `←` `→` | Steer |
| `S` or `↓` | Brake, then roll back |
| `Shift` | Sprint |
| `Space` | Hop, onto a curb for example |
| `J` | Put on the jetpack, and again to land on the nearest street and ride on |
| `L` | Landmarks |
| `N` | Name tags on or off |
| `B` | Ring the bell |
| `T` | Switch between an October afternoon and a wet night |
| `R` | Back to the street, if you got stuck |
| `C` or `/` | Ride in another city |
| `M` | Sound on or off |
| Drag | Look around |

On a phone or tablet, use the buttons on the screen.

Houses, trees, lamps and parked cars are solid. You can ride into them, but not through them.

**Landmarks** lists what is worth a visit in the city you are in, and takes you there. For cities on the menu the list is picked by hand. Everywhere else it comes from Wikipedia and the map. In a big city those are the best-known sights around you. In a small town its own main street, park, theater and library come first.

The [Steamboat Springs guide](docs/steamboat-springs.md) takes you from Ninth and Lincoln to the ski hills, the hot springs and the grocery stores along the Yampa Valley.

With the jetpack, `Space` takes you up and `Q` down, `W` flies ahead, `Shift` makes it faster, and when you let go of everything you hang in the air and can look around. You can land on roofs, too.

The button with the city's name takes you to any other city, neighborhood, address or pair of coordinates. If you pick a whole town, you start in the middle of it, on the street with the most shops. **Copy link** gives you a link to the exact spot where you are.

You can write such a link by hand too. It holds the latitude, the longitude, the compass direction to look in, the country code and a name. You start on the nearest street; put a `!` after the direction to stand on that very spot instead. Write `town` in place of the direction to start in the middle of town:

```
https://dannomayernotabot.github.io/ride-any-city/#48.8722,2.3003,296,fr,Paris
```

## What is real and what is made up

From an aerial photo, in the United States: where trees stand, the color of each roof, and whether open ground is asphalt, concrete, lawn or dry grass.

From the map: where streets run and what they are called, the outlines of buildings, the names of shops, parks, water, hills and mountains. How high a building is, what it is used for and what it is made of are real where somebody has recorded it. In downtown Detroit that is nine heights out of ten, in central Paris seven out of ten, in Copacabana one in four.

Made up, because open maps do not have it:

- **Building fronts.** Windows, doors, shop fronts and roofs are drawn to suit the size, use and city of the building: zinc attics in Paris, brick lofts and towers of the 1920s in Detroit, tiled roofs in Lisbon. About ninety cities have a [character](src/shared/character.ts) of their own, the others that of their country. Houses in American suburbs get gables, porches and garages that suit their outline. Churches, mosques and temples look the part, but not like the real one. Your house will have the right outline in the right place, but not its own face.
- **Many building heights.** Where there is none, a building becomes about as high as those around it.
- **The ground in some countries.** Where the land was measured by laser, as in the United States, France, the Netherlands or Japan, hills are true to a metre or so. Elsewhere the only open data was measured from space and shows the tops of the houses. The ground below is worked out from the open spots between them, and can be a few metres off.
- **Bridge heights.** The map says that something is a bridge, not how high it is. The height is worked out from the land at both ends. Most bridges come out well, but decks that run side by side can end up at different heights. Seattle's floating bridges and a few high ones, such as the Brooklyn Bridge, are set by hand.
- **Trees outside the United States.** They stand where they plausibly would. In the United States they stand where the aerial photo shows them, but what kind of tree it is and how tall is a guess from its color and from how close the trees stand.
- **Lamps, signals and parked cars.** They stand where they plausibly would. In car parks the lanes are on the map and the asphalt in the photo, but the bays and the cars in them are made up. Which cars you meet depends on the country: pickups in the United States, small cars in Europe and Japan.
- **Traffic and people.** Nobody you meet lives there. The crowd is made of fourteen people in clothes of different colors.

Some landmarks are modelled by hand, among them the Space Needle and eight more sights of Seattle, the Empire State Building, the Golden Gate and Brooklyn bridges, the Eiffel Tower, Big Ben, Tokyo Tower, the Colosseum, the Sydney Opera House, Cloud Gate and four more sights of Chicago, the Capitol, the White House and the memorials of Washington, the Hollywood Sign and five more sights of Los Angeles, the Sagrada Família and two more sights of Barcelona, the Puerta de Alcalá and the Metropolis building in Madrid, the Belém Tower and the arch of Lisbon, and six sights of Detroit. All others are only as good as their outlines on the map, until somebody [adds them](#add-your-own-city).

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
2. Web workers fetch the map and height data for each tile and turn it into meshes (`src/worker/`). Roads and sidewalks are cut along the triangles of the ground, so they lie flat on any hill. The ground itself is laid the way a city is built: a street is level from side to side, and water lies flat below its quays (`src/worker/terrain.ts`).
3. Farther out, a painted relief of the land carries on to the horizon, so that you can see mountains. Tall buildings around a city's center stay in sight for about 14 km.
4. The main thread draws it all with [three.js](https://threejs.org/), adds traffic and people, and lowers the resolution a little if your computer cannot keep up.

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
| `src/labels.ts` | Name tags over the places around you |
| `src/guide.ts` | Finds places to see in cities without a list of their own |
| `src/shared/region.ts` | What differs between countries: side of the road, units, colors, trees |
| `src/cities.ts` | Cities that the search knows before it asks anybody |
| `src/shared/character.ts` | What single cities look like: the colors of their walls, bricks and roofs, their trees |
| `src/places.ts` | The start, the cities on the menu, and the places to see in them |
| `src/landmarks/` | Models made by hand |

## Add your own city

**Give one prompt to your AI agent. It does all the work.** We expect nothing else from you. No coding, no design:

1. Copy the prompt below.
2. Replace `<city>` with the city, region and country.
3. Paste it into any AI coding agent on your computer: Codex, Cursor, Claude Code, Gemini CLI, GitHub Copilot or any other. A plain chat can’t do it.

```text
Add <city> to the bike game Ride Any City. Clone https://github.com/dannomayernotabot/ride-any-city and follow cities/README.md. Do all the work yourself, setup included, until it passes the checklist there. Then open a pull request. Only ask me if you need a sign-in or my OK.
```

That’s it, you’re done. Your agent builds and tests the city, asks for your OK and sends it to us from your free GitHub account. We review it, then the city joins the menu. Your agent follows the [city guide](cities/README.md), and you can too if you would rather build one by hand.

## Privacy

This site sets no cookies and does no tracking, and its author sees nothing about you. The only thing kept in your browser is whether you switched the sound or the name tags off. The pages are hosted by GitHub Pages, and your browser talks directly to the services below. All of them see your IP address. The map services also see which tiles you load, and the search service sees what you type or the coordinates you enter. When you start in a city that is not on the menu, your browser also asks Wikipedia for the sights around that spot, so Wikipedia sees which area you are in.

## Data and thanks

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL, in [OpenMapTiles](https://openmaptiles.org/) form, served by [OpenFreeMap](https://openfreemap.org/).
- Heights from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, with [these sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Heights, uses and materials of buildings from [Overture Maps](https://overturemaps.org/), under the ODbL, with [these sources](https://docs.overturemaps.org/attribution/). If it cannot be reached, the street map has to do.
- Woods from [ESA WorldCover](https://esa-worldcover.org/) 2021 (CC BY 4.0), as part of Overture Maps. © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
- Finer heights of the land, where there are any, from [Mapterhorn](https://mapterhorn.com/), with [these sources](https://mapterhorn.com/attribution).
- Aerial photos of the United States from [The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) of the U.S. Geological Survey, in the public domain. You never see the photos themselves. Without them, trees are scattered by chance.
- The shapes of the houses and trees along Aspen Street in Steamboat Springs were measured on a public [3DEP](https://www.usgs.gov/3d-elevation-program) laser scan of the U.S. Geological Survey, in the public domain.
- The trees of Seattle: [City of Seattle open data](https://data-seattlecitygis.opendata.arcgis.com/) (street trees; tree crowns 2021, made by the University of Vermont Spatial Analysis Laboratory for the city), published for public access and use, no formal licence stated. The files in `public/seattle/` are made from it by `tools/seattle/`.
- The bus stops and street corners of Seattle: [City of Seattle open data](https://data-seattlecitygis.opendata.arcgis.com/) (street signs; traffic signals), published for public access and use, no formal licence stated. `src/assets/seattle/transit.json` is made from it by `tools/seattle/transit.mjs`.
- Search by [Photon](https://photon.komoot.io/).
- Suggestions for places to see from [Wikipedia](https://www.wikipedia.org/), whose text is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Brick, stone, asphalt, bark and the other surfaces are scans from [Poly Haven](https://polyhaven.com/textures), free for any use under CC0. The copies in `src/assets/mat/` and, with their heights, in `src/assets/ground/` are made smaller (`tools/pack-ground.mjs`). The lawn there is Grass004 from [ambientCG](https://ambientcg.com), also CC0.
- Trees, shrubs and ferns are put together from scanned needles, leaves and bark by [Poly Haven](https://polyhaven.com/models) and [ambientCG](https://ambientcg.com/), free for any use under CC0. `tools/plants/` makes the pictures in `src/assets/flora/`.
- People from the [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) library, under the MIT License. The copies in `src/assets/folk/` are made smaller.
- Vehicles by Open Robotics from [Gazebo Fuel](https://app.gazebosim.org/fuel), in the public domain except for the box truck, which is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The copies in `src/assets/cars/` are rounded off, repainted and without badges.
- The street signs are set in [Overpass](https://overpassfont.org/), under the SIL Open Font License.

These services are free and shared by everybody. If you expect a lot of visitors on your own copy, please host the tiles yourself or support the people who do.

The idea comes from [bikearoundnyc.com](https://bikearoundnyc.com) and [ridearoundsf.com](https://ridearoundsf.com). Go ride those too. This project shares no code or art with them.

## License

[MIT](LICENSE) for the code. The map data keeps its own licenses, listed above. The terms for the people, vehicles, surfaces and the trees and bus stops of Seattle are in [licenses.txt](public/licenses.txt).
