/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — geometry is Vicmap
 * GeoJSON plus the self-hosted detail tiles and GTFS lines, per docs/SPEC.md
 * ("No third-party map tiles"). Drawing order, bottom-up (orchestrator/
 * CONTRACTS.md §5.1 with the map-detail insertions of CONTRACTS-DETAIL):
 *
 *   background → regional context → regional fade → active councils (land
 *   + internal edges) → locality outlines/fill → water → detail water →
 *   parks → detail parks and waterways → hover/selected tints → precincts
 *   → central city → detail roads → detail rail → transit lines → metro
 *   perimeter → detail stops, landmarks and shopping → selected outline.
 *
 * Tile scenery sits with the Vicmap scenery, roads above it, rail above
 * roads, transit lines above rail but below the metro perimeter (which stays
 * continuous and crisp), stops/landmarks/shopping above streets and below
 * the selected outline. Only `suburbs-fill` is interactive (MapCanvas).
 *
 * Datasets are nullable: a null dataset omits its source and layers and the
 * next style adds them through react-map-gl's diffed setStyle (fail-closed).
 * Bus lines draw only while the legend switch is on (`options.busRoutes`).
 */
import type { StyleSpecification } from "maplibre-gl";
import {
	centralCityLayers,
	centralCitySource,
	centralCitySourceId,
} from "../layers/central-city";
import { detailLayers, detailSourceEntry } from "../layers/detail";
import { lgasLayers, lgasSelectedCasingLayer, lgasSelectedFillLayer, lgasSelectedOutlineLayer, lgasSource, lgasSourceId } from "../layers/lgas";
import { metroPerimeterLayer, metroSource, metroSourceId } from "../layers/metro";
import { parksLayers, parksSource, parksSourceId } from "../layers/parks";
import { precinctsLayers, precinctsSource, precinctsSourceId } from "../layers/precincts";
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
	suburbsBaseLayers,
	suburbsFillLayerId,
	suburbsHighlightLayers,
	suburbsSelectedOutlineLayer,
	suburbsSource,
	suburbsSourceId,
} from "../layers/suburbs";
import { landUseLayer } from "../layers/land-use";
import { seifaLayer } from "../layers/socio-economic";
import type { LandUseData } from "../features/landUse";
import type { SeifaData } from "../features/seifa";
import { transitLayers, transitSources } from "../layers/transit";
import { waterLayers, waterSource, waterSourceId } from "../layers/water";
import type { MapData } from "./data";
import { theme } from "./theme";

/** The only interactive layers: hover, click and selection of localities. */
export const interactiveLayerIds = [suburbsFillLayerId] as const;

export type StyleOptions = {
	busRoutes?: boolean;
	phone?: boolean;
	seifa?: SeifaData | null;
	landUse?: LandUseData | null;
};

/** Sources of the style: only those whose data has arrived. */
const sources = (data: MapData, busRoutes: boolean): StyleSpecification["sources"] => {
	const result: StyleSpecification["sources"] = {};
	if (data.suburbs) result[suburbsSourceId] = suburbsSource(data.suburbs);
	if (data.regionalContext) result[regionalSourceId] = regionalSource(data.regionalContext);
	if (data.metroBoundary) {
		const fade = regionalFadeSource(data.metroBoundary, data.regionalContext);
		if (fade) result[regionalFadeSourceId] = fade;
		result[metroSourceId] = metroSource(data.metroBoundary);
	}
	if (data.lgas) result[lgasSourceId] = lgasSource(data.lgas);
	if (data.centralPrecincts) result[precinctsSourceId] = precinctsSource(data.centralPrecincts);
	if (data.centralCity) result[centralCitySourceId] = centralCitySource(data.centralCity);
	if (data.water) result[waterSourceId] = waterSource(data.water);
	if (data.parks) result[parksSourceId] = parksSource(data.parks);
	// the detail tiles: source and layers only once detail.json has arrived
	if (data.detailTiles) Object.assign(result, detailSourceEntry(data.detailTiles));
	Object.assign(result, transitSources(data.transit, busRoutes));
	return result;
};

export function buildStyle(data: MapData, options: StyleOptions = {}): StyleSpecification {
	const busRoutes = options.busRoutes ?? false;
	// the picked council's stroke widths step down on narrow screens
	const phone = options.phone ?? false;
	const tiles = data.detailTiles;
	const builtSources = sources(data, busRoutes);
	return {
		version: 8,
		sources: builtSources,
		layers: [
			{ id: "background", type: "background", paint: { "background-color": theme.canvas } },
			...(data.regionalContext ? regionalLayers : []),
			...(builtSources[regionalFadeSourceId] ? [regionalFadeLayer] : []),
			...(data.lgas ? lgasLayers : []),
			...(data.suburbs ? suburbsBaseLayers : []),
			...(data.water ? waterLayers : []),
			...(tiles ? detailLayers.water(tiles) : []),
			...(data.parks ? parksLayers : []),
			...(tiles ? detailLayers.parks(tiles) : []),
			...(data.suburbs && options.seifa ? [seifaLayer(options.seifa)] : []),
			...(data.suburbs && options.landUse ? [landUseLayer(options.landUse)] : []),
			// the picked council's tint joins the land stack — below the
			// locality hover/selection passes so those stay readable on it
			...(data.lgas ? [lgasSelectedFillLayer] : []),
			...(data.suburbs ? suburbsHighlightLayers : []),
			...(data.centralPrecincts ? precinctsLayers : []),
			...(data.centralCity ? centralCityLayers : []),
			...(tiles ? detailLayers.roads(tiles) : []),
			...(tiles ? detailLayers.rail(tiles) : []),
			...transitLayers(data.transit, busRoutes),
			...(data.metroBoundary ? [metroPerimeterLayer] : []),
			...(tiles ? detailLayers.points(tiles) : []),
			// the picked council's blue outline is the strongest geographic
			// outline; only a selected locality's outline sits above it
			...(data.lgas
				? [lgasSelectedCasingLayer(phone), lgasSelectedOutlineLayer(phone)]
				: []),
			...(data.suburbs ? [suburbsSelectedOutlineLayer] : []),
		],
	};
}

/** Every layer id of the full style, topmost last (tests and the gates). */
export const layerOrder = (): string[] => [
	"background",
	...regionalLayers.map((layer) => layer.id),
	regionalFadeLayerId,
	...lgasLayers.map((layer) => layer.id),
	...suburbsBaseLayers.map((layer) => layer.id),
	...waterLayers.map((layer) => layer.id),
	"detail-water-fill",
	...parksLayers.map((layer) => layer.id),
	"detail-parks-fill",
	"detail-waterway-line",
	...suburbsHighlightLayers.map((layer) => layer.id),
	...precinctsLayers.map((layer) => layer.id),
	...centralCityLayers.map((layer) => layer.id),
];
