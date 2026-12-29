/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — geometry is GeoJSON
 * plus B's self-hosted street tiles, per docs/SPEC.md ("No third-party
 * map tiles"). Drawing order, bottom-up (orchestrator/CONTRACTS.md §5.1):
 *
 *   background → regional context → regional fade → active councils (land
 *   + internal edges) → locality outlines/fill → water → parks → the
 *   selected council's wash → hover/selected tints → precincts → central
 *   city → streets → the selected council's outline → metro perimeter →
 *   stations → selected outline.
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
 */
import type { StyleSpecification } from "maplibre-gl";
import {
	centralCityLayers,
	centralCitySource,
	centralCitySourceId,
} from "../layers/central-city";
import {
	lgasLayers,
	lgasSelectedFillLayer,
	lgasSelectedOutlineLayer,
	lgasSource,
	lgasSourceId,
} from "../layers/lgas";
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
	stationsLayers,
	stationsSource,
	stationsSourceId,
} from "../layers/stations";
import {
	streetsLayers,
	streetsSource,
	streetsSourceId,
} from "../layers/streets";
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
	return result;
};

export function buildStyle(data: MapData): StyleSpecification {
	const builtSources = sources(data);
	return {
		version: 8,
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
			...(data.water ? waterLayers : []),
			...(data.parks ? parksLayers : []),
			// the selected council's wash tints the scenery too, and yields
			// to the suburb hover/selection tints above it
			...(data.lgas ? [lgasSelectedFillLayer] : []),
			...(data.suburbs ? suburbsHighlightLayers : []),
			...(data.centralPrecincts ? precinctsLayers : []),
			...(data.centralCity ? centralCityLayers : []),
			...streetsLayers(streetSourceLayer(data)),
			// the selected council's outline reads above the streets, under the perimeter
			...(data.lgas ? [lgasSelectedOutlineLayer] : []),
			...(data.metroBoundary ? [metroPerimeterLayer] : []),
			...(data.stations ? stationsLayers : []),
			...(data.suburbs ? [suburbsSelectedOutlineLayer] : []),
		],
	};
}

/**
 * The drawing order of layer ids, topmost last (handy in tests). Pass the
 * street source layer name when street tiles are in play.
 */
export const layerOrder = (
	sourceLayer: string | null = null,
	options: { fade?: boolean } = {},
): string[] => [
	"background",
	...regionalLayers.map((layer) => layer.id),
	// the fade only exists where a canvas could rasterise it
	...(options.fade ? [regionalFadeLayerId] : []),
	...lgasLayers.map((layer) => layer.id),
	...suburbsBaseLayers.map((layer) => layer.id),
	...waterLayers.map((layer) => layer.id),
	...parksLayers.map((layer) => layer.id),
	lgasSelectedFillLayer.id,
	...suburbsHighlightLayers.map((layer) => layer.id),
	...precinctsLayers.map((layer) => layer.id),
	...centralCityLayers.map((layer) => layer.id),
	...streetsLayers(sourceLayer).map((layer) => layer.id),
	lgasSelectedOutlineLayer.id,
	metroPerimeterLayer.id,
	...stationsLayers.map((layer) => layer.id),
	suburbsSelectedOutlineLayer.id,
];
