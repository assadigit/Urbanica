/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — geometry is GeoJSON
 * plus B's self-hosted street tiles, per docs/SPEC.md ("No third-party
 * map tiles"). Drawing order, bottom-up (orchestrator/CONTRACTS.md §5.1
 * and CONTRACTS-DETAIL.md §4):
 *
 *   background → regional context → regional fade → active councils (land
 *   + internal edges) → locality outlines/fill → small parks and tile
 *   water → water → parks → hover/selected tints → precincts → central
 *   city → streets (the detail road hierarchy sits at their slot) →
 *   transit lines → metro perimeter → detail names, stops, landmarks and
 *   shopping → stations → selected outline.
 *
 * The metro perimeter sits above the fade, the regional context and the
 * streets, so it stays continuous and crisp wherever the surroundings
 * dissolve to white. Only `suburbs-fill` is interactive (MapCanvas).
 *
 * The datasets after the opening phase are nullable: while the map streams
 * its data in phases (src/map/data.ts) a null dataset simply omits its
 * source and layers, and the next style adds them through react-map-gl's
 * diffed setStyle. A missing or malformed geographic file therefore omits
 * exactly its own layers (fail-closed) and nothing is ever substituted.
 *
 * The map-detail round's own sources arrive the same way: the `detail`
 * tile source (through the urbanica-tiles protocol) once detail.json
 * parses, the three transit line files as the lazy loader lands them, the
 * shopping source with the sprite (declared only when it probed good).
 */
import type { StyleSpecification } from "maplibre-gl";
import {
	centralCityLayers,
	centralCitySource,
	centralCitySourceId,
} from "../layers/central-city";
import { lgasLayers, lgasSource, lgasSourceId } from "../layers/lgas";
import {
	metroPerimeterLayer,
	metroSource,
	metroSourceId,
} from "../layers/metro";
import { parksLayers, parksSource, parksSourceId } from "../layers/parks";
import {
	precinctsLayers,
	precinctsSource,
	precinctsSourceId,
} from "../layers/precincts";
import {
	regionalFadeLayer,
	regionalFadeSource,
	regionalFadeLayerId,
	regionalLayers,
	regionalSource,
	regionalFadeSourceId,
	regionalSourceId,
} from "../layers/regional";
import {
	detailParkLayer,
	detailRoadNameLayers,
	detailSource,
	detailSourceId,
	detailStopDots,
	detailStationDot,
	detailStationLabelLayers,
	detailTaxiLabelLayers,
	detailTramStopLabelLayers,
	detailWaterLayer,
	detailLandmarkLayers,
	roadLayers,
} from "../layers/detail";
import {
	stationsLayers,
	stationsSource,
	stationsSourceId,
} from "../layers/stations";
import {
	streetsLayers,
	streetsSource,
	streetsSourceId,
} from "../layers/streets";
import { transitLayers, transitSources } from "../layers/transit";
import {
	shoppingLayers,
	shoppingSource,
	shoppingSourceId,
} from "../layers/shopping";
import {
	suburbsBaseLayers,
	suburbsFillLayerId,
	suburbsHighlightLayers,
	suburbsSelectedOutlineLayer,
	suburbsSource,
	suburbsSourceId,
} from "../layers/suburbs";
import { waterLayers, waterSource, waterSourceId } from "../layers/water";
import type { MapData } from "./data";
import { theme } from "./theme";

/** The only interactive layers: hover, click and selection of localities. */
export const interactiveLayerIds = [suburbsFillLayerId] as const;

/** The street source layer name when tiles are in play, else null. */
const streetSourceLayer = (data: Pick<MapData, "streetTiles">) =>
	data.streetTiles?.sourceLayer ?? null;

/** Sources of the style: only those whose data has arrived. */
const sources = (data: MapData): StyleSpecification["sources"] => {
	const result: StyleSpecification["sources"] = {};
	if (data.suburbs) result[suburbsSourceId] = suburbsSource(data.suburbs);
	if (data.regionalContext)
		result[regionalSourceId] = regionalSource(data.regionalContext);
	if (data.metroBoundary) {
		const fade = regionalFadeSource(data.metroBoundary, data.regionalContext);
		if (fade) result[regionalFadeSourceId] = fade;
		result[metroSourceId] = metroSource(data.metroBoundary);
	}
	if (data.lgas) result[lgasSourceId] = lgasSource(data.lgas);
	if (data.centralPrecincts)
		result[precinctsSourceId] = precinctsSource(data.centralPrecincts);
	if (data.centralCity)
		result[centralCitySourceId] = centralCitySource(data.centralCity);
	result[streetsSourceId] = streetsSource(data);
	if (data.stations) result[stationsSourceId] = stationsSource(data.stations);
	// the scenery: water and parks paint above the land (and the fade) as soon
	// as each collection arrives. Both sources must be registered in the same
	// style as their layers — a layer whose source is missing makes MapLibre
	// reject the whole style update (PR #37 dropped every scenery layer this
	// way until round 2; see style.test.ts "every layer's source exists").
	if (data.water) result[waterSourceId] = waterSource(data.water);
	if (data.parks) result[parksSourceId] = parksSource(data.parks);
	// the map-detail round (CONTRACTS-DETAIL §4): the tile source (the
	// protocol fetches nothing below zoom 14, so the opening view pays for
	// none of it), the transit line sources as they land lazily, and the
	// shopping source with its sprite
	if (data.detailTiles) result[detailSourceId] = detailSource(data.detailTiles);
	Object.assign(result, transitSources(data.transit));
	if (data.shopping) result[shoppingSourceId] = shoppingSource(data.shopping);
	return result;
};

export function buildStyle(data: MapData): StyleSpecification {
	const builtSources = sources(data);
	return {
		version: 8,
		// the shopping brand logos (CONTRACTS-DETAIL §9): the sprite is
		// declared only when it probed good, so MapLibre never fetches a
		// missing sprite and never logs the error event. The id "default"
		// keeps the icon names unprefixed (image_manager prefixes any other
		// sprite id onto the image name).
		...(data.shopping?.spriteUrl
			? { sprite: [{ id: "default", url: data.shopping.spriteUrl }] }
			: {}),
		sources: builtSources,
		layers: [
			{
				id: "background",
				type: "background",
				paint: { "background-color": theme.canvas },
			},
			...(data.regionalContext ? regionalLayers : []),
			// the fade draws only when its image could be rasterised
			...(builtSources[regionalFadeSourceId] ? [regionalFadeLayer] : []),
			...(data.lgas ? lgasLayers : []),
			// localities stream in behind the overview (phase 2)
			...(data.suburbs ? suburbsBaseLayers : []),
			// small parks and tile water sit above the land fills and below
			// the Vicmap scenery (CONTRACTS-DETAIL §4)
			...(data.detailTiles ? detailParkLayer(data.detailTiles) : []),
			...(data.detailTiles ? detailWaterLayer(data.detailTiles) : []),
			...(data.water ? waterLayers : []),
			...(data.parks ? parksLayers : []),
			...(data.suburbs ? suburbsHighlightLayers : []),
			...(data.centralPrecincts ? precinctsLayers : []),
			...(data.centralCity ? centralCityLayers : []),
			// the road hierarchy goes where the CBD street layers are today
			// (§4); the detail tiles draw above them until the old set retires
			...streetsLayers(streetSourceLayer(data)),
			...(data.detailTiles ? roadLayers(data.detailTiles) : []),
			// transit lines: above the roads, below the metropolitan perimeter
			...transitLayers(data.transit),
			...(data.metroBoundary ? [metroPerimeterLayer] : []),
			// names, stops, landmarks and shopping: above the perimeter, below
			// the selected outline (§4's bottom-up order)
			...(data.detailTiles ? detailRoadNameLayers(data.detailTiles) : []),
			...(data.detailTiles ? detailStopDots(data.detailTiles) : []),
			...(data.detailTiles ? detailTaxiLabelLayers(data.detailTiles) : []),
			...(data.detailTiles ? detailTramStopLabelLayers(data.detailTiles) : []),
			...(data.detailTiles ? detailStationDot(data.detailTiles) : []),
			...(data.detailTiles
				? detailStationLabelLayers(data.detailTiles)
				: []),
			...(data.detailTiles ? detailLandmarkLayers(data.detailTiles) : []),
			...(data.shopping ? shoppingLayers(data.shopping) : []),
			...(data.stations ? stationsLayers : []),
			...(data.suburbs ? [suburbsSelectedOutlineLayer] : []),
		],
	};
}

/**
 * The drawing order of layer ids, topmost last (handy in tests). Pass the
 * street source layer name when street tiles are in play. The map-detail
 * round's layers appear at the positions of CONTRACTS-DETAIL §4 (null
 * detailTiles / empty transit / null shopping omit them, like buildStyle).
 */
export const layerOrder = (
	sourceLayer: string | null = null,
	options: {
		fade?: boolean;
		detailTiles?: Parameters<typeof roadLayers>[0] | null;
		transit?: MapData["transit"];
		shopping?: MapData["shopping"];
	} = {},
): string[] => [
	"background",
	...regionalLayers.map((layer) => layer.id),
	// the fade only exists where a canvas could rasterise it
	...(options.fade ? [regionalFadeLayerId] : []),
	...lgasLayers.map((layer) => layer.id),
	...suburbsBaseLayers.map((layer) => layer.id),
	...(options.detailTiles ? detailParkLayer(options.detailTiles).map((l) => l.id) : []),
	...(options.detailTiles ? detailWaterLayer(options.detailTiles).map((l) => l.id) : []),
	...waterLayers.map((layer) => layer.id),
	...parksLayers.map((layer) => layer.id),
	...suburbsHighlightLayers.map((layer) => layer.id),
	...precinctsLayers.map((layer) => layer.id),
	...centralCityLayers.map((layer) => layer.id),
	...streetsLayers(sourceLayer).map((layer) => layer.id),
	...(options.detailTiles ? roadLayers(options.detailTiles).map((l) => l.id) : []),
	...(options.transit ? transitLayers(options.transit).map((l) => l.id) : []),
	metroPerimeterLayer.id,
	...(options.detailTiles
		? detailRoadNameLayers(options.detailTiles).map((l) => l.id)
		: []),
	...(options.detailTiles ? detailStopDots(options.detailTiles).map((l) => l.id) : []),
	...(options.detailTiles ? detailTaxiLabelLayers(options.detailTiles).map((l) => l.id) : []),
	...(options.detailTiles
		? detailTramStopLabelLayers(options.detailTiles).map((l) => l.id)
		: []),
	...(options.detailTiles ? detailStationDot(options.detailTiles).map((l) => l.id) : []),
	...(options.detailTiles
		? detailStationLabelLayers(options.detailTiles).map((l) => l.id)
		: []),
	...(options.detailTiles ? detailLandmarkLayers(options.detailTiles).map((l) => l.id) : []),
	...(options.shopping ? shoppingLayers(options.shopping).map((l) => l.id) : []),
	...stationsLayers.map((layer) => layer.id),
	suburbsSelectedOutlineLayer.id,
];
