// The signs above Seattle's freeways. The exits, their numbers and where they lead come from the map; a few boards follow photos of the road.
// The places are worked out: as far up the road from the exit as the board says, not where each real sign bridge was measured. Speeds and minutes are only examples.
// Made from OpenStreetMap, © OpenStreetMap contributors, Open Database License 1.0, as public/seattle/lanes.bin is.

/** South, west, north and east of what is known here. Elsewhere the exits of the map have to do. */
export const KNOWN = [47.54, -122.38, 47.716, -122.235];

/**
 * One for each sign bridge: latitude, longitude and the way the cars go; then its boards from left to right, and the lines of each from top to bottom.
 * '#' is the number of an exit. '<' before a board: it hangs over the left lanes, because one leaves to the left there. A line with 'v', '>' or '<' has arrows, '!' makes it yellow: EXIT ONLY.
 * '*' is a line of red or green lamps, '+' one of amber lamps, '@' a black board over each lane with the speed.
 */
export const GANTRIES = `
47.54190,-122.30354,N|<#162/Corson Ave/Michigan St/LEFT ½ MILE|#161/Swift Ave/Albro Pl/>
47.54873,-122.31202,N|<#162/Corson Ave/Michigan St/<|#163/West Seattle Br/Columbian Way/1 ¼ MILES
47.55086,-122.31554,N|@60
47.55832,-122.32086,N|@60
47.55939,-122.32125,N|#163/West Seattle Br/Columbian Way/½ MILE
47.56478,-122.32085,N|@60
47.56639,-122.32054,N|#164A/I-90 EAST/Spokane/2 MILES|#163/West Seattle Br/Columbian Way/!v
47.57135,-122.31993,N|@60
47.57450,-122.31975,N|+I-90  2 MIN/+NORTHGATE  11 MIN
47.57942,-122.31897,N|@60
47.58000,-122.31901,N|#164A/I-90 EAST/Spokane/½ MILE
47.58571,-122.32004,N|@60
47.58700,-122.32013,N|Dearborn St/James St/Madison St/v|#164A/I-90 EAST/Spokane/>
47.58965,-122.32066,N|<EXPRESS/LANES/*OPEN/1 MILE|<#165/Seneca St/LEFT 1 ¼ MILES|#164B/E Martinez Dr/>
47.59312,-122.32071,N|@60
47.60063,-122.32312,N|<EXPRESS/LANES/*OPEN/LEFT ¼ MILE
47.60327,-122.32642,N|<EXPRESS/LANES/*OPEN/!v|<#165/Seneca St/!v
47.60575,-122.32857,N|<#165/Seneca St/!<|I-5 NORTH/Everett/Vancouver BC/v   v
47.60804,-122.33056,N|<#167/Mercer St/Seattle Center/LEFT ¾ MILE|#166/Olive Way/RIGHT ¼ MILE
47.61313,-122.33008,N|<#167/Mercer St/Seattle Center/LEFT ½ MILE|#166/Olive Way/>
47.61901,-122.32825,N|<#167/Mercer St/Seattle Center/<|#168A/Lakeview Blvd/1 MILE
47.62921,-122.32694,N|#168A/Lakeview Blvd/¼ MILE
47.63212,-122.32419,N|#168B/SR 520 EAST/Bellevue/Kirkland/½ MILE|#168A/Lakeview Blvd/>
47.63840,-122.32264,N|I-5 NORTH/Vancouver BC/v   v|#168B/SR 520 EAST/Bellevue/Kirkland/!>
47.64921,-122.32246,N|#169/NE 45th St/NE 50th St/½ MILE
47.65652,-122.32232,N|#170/Ravenna Blvd/NE 65th St/1 MILE|#169/NE 45th St/NE 50th St/>
47.66623,-122.32177,N|#170/Ravenna Blvd/NE 65th St/¼ MILE
47.66969,-122.32173,N|#171/SR 522/Lake City Way/Bothell/½ MILE|#170/Ravenna Blvd/NE 65th St/>
47.67701,-122.32042,N|#172/N 85th St/Aurora Ave N/¾ MILE|#171/SR 522/Lake City Way/Bothell/>
47.68593,-122.32492,N|#173/Northgate Way/1st Ave NE/1 ¼ MILES|#172/N 85th St/Aurora Ave N/>
47.69644,-122.32906,N|#173/Northgate Way/1st Ave NE/½ MILE
47.70349,-122.32941,N|I-5 NORTH/Everett/v   v|#173/Northgate Way/1st Ave NE/>
47.71345,-122.32759,S|#172/N 85th St/NE 80th St/1 ¼ MILES|#173/Northgate Way/1st Ave NE/>
47.70213,-122.33017,S|#172/N 85th St/NE 80th St/½ MILE
47.69510,-122.32953,S|#171/NE 71st St/NE 65th St/¾ MILE|#172/N 85th St/NE 80th St/>
47.69044,-122.32940,S|+DOWNTOWN  7 MIN/+I-90  8 MIN
47.68678,-122.32656,S|#171/NE 71st St/NE 65th St/¼ MILE
47.68415,-122.32323,S|#169/NE 50th St/NE 45th St/1 MILE|#171/NE 71st St/NE 65th St/>
47.67366,-122.32162,S|#169/NE 50th St/NE 45th St/¼ MILE
47.67024,-122.32238,S|I-5 SOUTH/Seattle/v   v|#169/NE 50th St/NE 45th St/>
47.66107,-122.32247,S|<#168B/SR 520 EAST/Bellevue/Kirkland/1 MILE|#168A/Boylston Ave/Roanoke St/1 MILE
47.65386,-122.32262,S|#168A/Boylston Ave/Roanoke St/½ MILE
47.64684,-122.32288,S|<#168B/SR 520 EAST/Bellevue/Kirkland/LEFT ¼ MILE|#168A/Boylston Ave/Roanoke St/>
47.64558,-122.32302,S|<#168B/SR 520 EAST/Bellevue/Kirkland/<|#167/Mercer St/Seattle Center/1 MILE
47.63345,-122.32419,S|#167/Mercer St/Seattle Center/¼ MILE
47.63042,-122.32654,S|#166/Stewart St/Denny Way/½ MILE|#167/Mercer St/Seattle Center/>
47.62356,-122.32868,S|#165B/Union St/¾ MILE|#166/Stewart St/Denny Way/>
47.61689,-122.32901,S|Dearborn St/4th Ave S/Airport Way/USE EXIT 164|#165B/Union St/¼ MILE
47.61377,-122.33024,S|TO I-90 EAST/Bellevue/½ MILE/!v|#165A/James St/!v|#165B/Union St/!>
47.61070,-122.33135,S|#164/I-90 EAST/Bellevue/Spokane/¼ MILE|#165A/James St/!v
47.60735,-122.33031,S|I-5 SOUTH/Tacoma/Portland/v   v|#164/I-90 EAST/Bellevue/Spokane/!>
47.58719,-122.32045,S|#163B/Forest St/6th Ave S/½ MILE
47.58019,-122.31932,S|#163A/West Seattle Br/Columbian Way/¼ MILE|#163B/Forest St/6th Ave S/>
47.57743,-122.31965,S|#162/Corson Ave/Michigan St/1 ¼ MILES|#163A/West Seattle Br/Columbian Way/>
47.56588,-122.32110,S|#162/Corson Ave/Michigan St/½ MILE
47.55890,-122.32171,S|#161/Albro Pl/Swift Ave/½ MILE|#162/Corson Ave/Michigan St/>
47.55200,-122.31733,S|I-5 SOUTH/Tacoma/Portland/v   v|#161/Albro Pl/Swift Ave/>
47.65556,-122.32246,N|<SR 522/Lake City Way/Bothell/LEFT 1 ½ MILES|#169/NE 42nd St/Univ of Washington/>
47.67044,-122.32194,N|<SR 522/Lake City Way/Bothell/LEFT ½ MILE
47.67743,-122.32068,N|<SR 522/Lake City Way/Bothell/<|NE 103rd St/1st Ave NE/1 ½ MILES
47.69090,-122.32927,N|NE 103rd St/1st Ave NE/½ MILE
47.69794,-122.32964,N|NE 103rd St/1st Ave NE/>
47.59230,-122.32606,E|<#2B/I-5 NORTH/Vancouver BC/LEFT ¼ MILE|#2A/I-5 SOUTH/Portland/>
47.59282,-122.32381,E|<#2B/I-5 NORTH/Vancouver BC/<|I-90 EAST/Bellevue/v
47.59272,-122.31212,E|I-90 EAST/Bellevue/v   v|#3/Rainier Ave S/>
47.58988,-122.28400,E|@60
47.58947,-122.26531,E|#6/W Mercer Way/½ MILE
47.58923,-122.25486,E|#7A/77th Ave SE/¾ MILE|#6/W Mercer Way/>
47.59195,-122.24409,E|#7A/77th Ave SE/¼ MILE
47.59056,-122.23953,E|<#7B/Island Crest Way/<|#7A/77th Ave SE/>
47.58997,-122.26799,W|+I-5  4 MIN/+SEATTLE  6 MIN
47.58984,-122.26199,W|@60
47.59057,-122.30333,W|#3A/Rainier Ave S/SOUTH/¼ MILE|#3B/Rainier Ave S/NORTH/>
47.59059,-122.30771,W|#2C/I-5 NORTH/Vancouver BC/½ MILE|#3A/Rainier Ave S/SOUTH/>
47.59486,-122.31390,W|<#2B/I-5 SOUTH/Tacoma/Portland/LEFT ¼ MILE|#2C/I-5 NORTH/Vancouver BC/>
47.59445,-122.31824,W|<#2B/I-5 SOUTH/Tacoma/Portland/<|City Center/4th Ave S/v
47.64317,-122.30987,E|Montlake Blvd/Univ of Washington/>
47.64433,-122.28168,E|@50
47.64102,-122.26082,E|@50
47.64522,-122.29176,W|<Montlake Blvd/Univ of Washington/LEFT ¼ MILE|Lake Washington Blvd/Montlake Blvd/>
47.64319,-122.31146,W|I-5 SOUTH/Portland/¼ MILE
47.64295,-122.31657,W|I-5 SOUTH/Portland/>
47.62483,-122.34376,S|Denny Way/Downtown/>
47.58115,-122.33947,S|Harbor Island/½ MILE
47.57409,-122.33949,S|West Seattle Br/¼ MILE|Harbor Island/>
47.59118,-122.33655,N|SR 99 NORTH/TUNNEL/v|Alaskan Way S/Downtown/>
47.57096,-122.35287,E|1st Ave S/¾ MILE|SR 99 NORTH/>
47.57152,-122.33837,E|4th Ave S/¼ MILE|1st Ave S/>
47.57155,-122.33309,E|I-5 SOUTH/Portland/¼ MILE|4th Ave S/>
47.57150,-122.32653,E|<I-5 NORTH/Vancouver BC/LEFT ¼ MILE|I-5 SOUTH/Portland/>
47.57132,-122.32123,E|<I-5 NORTH/Vancouver BC/<|Columbian Way/v
47.57165,-122.33310,W|Harbor Island/11th Ave SW/¼ MILE|1st Ave S/>
47.57164,-122.33744,W|Delridge Way SW/¾ MILE|Harbor Island/11th Ave SW/>
47.57107,-122.35082,W|Delridge Way SW/¼ MILE
47.57107,-122.35595,W|Harbor Ave SW/Avalon Way/½ MILE|Delridge Way SW/>
47.57158,-122.36439,W|Admiral Way/¼ MILE|Harbor Ave SW/Avalon Way/>`;

/** Whole miles of I-5, I-90 and SR 520, counted along the road: the first one, and where they stand. */
export const MILES: [number, number[]][] = [
  [161, [47.54636, -122.30842, 47.55789, -122.32062, 47.57221, -122.31988, 47.58658, -122.3201, 47.60048, -122.32293, 47.61323, -122.33004, 47.62754, -122.32796, 47.64118, -122.32259, 47.65563, -122.32235, 47.67008, -122.32172, 47.68415, -122.32263, 47.69718, -122.32908, 47.71152, -122.3288]],
  [3, [47.59309, -122.3124, 47.59011, -122.29329, 47.58962, -122.27187, 47.58987, -122.25061]],
  [1, [47.64442, -122.30299, 47.64433, -122.28168, 47.64102, -122.26082, 47.63755, -122.24001]],
];

/** Where a light lets the cars onto the freeway one by one. */
export const METERS = [47.60375, -122.326641, 47.595081, -122.319871, 47.71007, -122.329319, 47.589988, -122.252144, 47.589864, -122.309005, 47.592056, -122.322122, 47.690244, -122.328533, 47.663436, -122.321545, 47.667133, -122.321451, 47.547285, -122.310484, 47.550841, -122.315059, 47.548449, -122.311149, 47.5683, -122.320908, 47.573239, -122.318374, 47.635229, -122.323758, 47.659251, -122.322855, 47.662764, -122.322658, 47.593501, -122.335246, 47.590987, -122.239133, 47.589855, -122.30272, 47.669391, -122.322194, 47.710051, -122.329193, 47.603924, -122.326791, 47.625759, -122.329583];
