/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — text draws with the
 * browser's fonts (maplibre-gl rasterises locally when the style carries
 * no `glyphs` URL) and geometry is GeoJSON plus the self-hosted detail
 * tiles through the `urbanica-tiles` protocol, per docs/SPEC.md ("No
 * third-party map tiles"). Drawing order, bottom-up
 * (orchestrator/CONTRACTS.md §5.1, CONTRACTS-DETAIL.md §4):
 *
 *   background → regional context → regional fade → active councils (land
 *   + internal edges) → locality outlines/fill → the Greater Melbourne
 *   tint (while its overlay is on) → detail parks and water
 *   → water → parks → the City of Melbourne's tint → the picked
 *   council's tint → hover/selected tints → precincts → central city →
 *   detail roads (freeway…tram track) → transit lines (bus, tram, train)
 *   → road names (arterial, street) → metro perimeter → the emphasised
 *   perimeter (while its overlay is on) → detail stops,
 *   taxi ranks, stop and station labels, landmarks → shopping (dot,
 *   label) → the City of Melbourne's boundary → selected outline.
 *
 * The metro perimeter sits above the fade, the regional context and the
 * roads, so it stays continuous and crisp wherever the surroundings
 * dissolve to white. Only `suburbs-fill` is interactive (MapCanvas).
 *
 * The datasets after the opening phase are nullable: while the map streams
 * its data in phases (src/map/data.ts) a null dataset simply omits its
 * source and layers, and the next style adds them through react-map-gl's
 * diffed setStyle. A missing or malformed geographic file therefore omits
 * exactly its own layers (fail-closed) and nothing is ever substituted —
 * the detail tile set (no detail.json, no layers), the transit line files
 * and the shopping index (loaded lazily by zoom and overlay flag) follow
 * the same rule. The shopping SPRITE rides with the shopping data, so the
 * opening view never fetches it either (spec §7.4).
 *
 * Overlay groups (CONTRACTS-DETAIL §9): every layer of a legend group
 * takes its `layout.visibility` from the store's `overlays` flags here —
 * baked into the style rather than set imperatively, so a style rebuild
 * can never revert a toggle (see src/map/overlayGroups.ts).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import type { Overlays } from "../core/store";
import {
	centralCityLayers,
	centralCitySource,
	centralCitySourceId,
} from "../layers/central-city";
import {
	detailFacilityLayers,
	detailRoadLayers,
	detailRoadNameLayers,
	detailSource,
	detailSourceId,
	detailStopLayers,
	detailSurfaceLayers,
} from "../layers/detail";
import {
	lgasLayers,
	lgasSelectedCasingLayer,
	lgasSelectedCasingLayerId,
	lgasSelectedFillLayer,
	lgasSelectedOutlineLayer,
	lgasSelectedOutlineLayerId,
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
	newcomerLayers,
	newcomerSource,
	newcomerSourceId,
} from "../layers/newcomer";
import {
	servicesLayers,
	servicesSource,
	servicesSourceId,
} from "../layers/services";
import {
	shoppingLayers,
	shoppingSource,
	shoppingSourceId,
	shoppingSprite,
	SHOPPING_SPRITE_ID,
} from "../layers/shopping";
import {
	suburbsBaseLayers,
	suburbsFillLayerId,
	suburbsHighlightLayers,
	suburbsSelectedOutlineLayer,
	suburbsSource,
	suburbsSourceId,
} from "../layers/suburbs";
import { landUseLayer } from "../layers/land-use";
import { walkabilityLayer } from "../layers/walkability";
import { seifaLayer } from "../layers/socio-economic";
import {
	melbourneCasingLayer,
	melbourneCasingLayerId,
	melbourneFillLayer,
	melbourneFillLayerId,
	melbourneOutlineLayer,
	melbourneOutlineLayerId,
	metroEmphasisFillLayer,
	metroEmphasisFillLayerId,
	metroEmphasisOutlineLayer,
	metroEmphasisOutlineLayerId,
} from "../layers/boundaries";
import type { LandUseData } from "../features/landUse";
import type { WalkabilityData } from "../features/walkability";
import type { SeifaData } from "../features/seifa";
import {
	transitLayers,
	transitSource,
	transitTrainSourceId,
	transitTramSourceId,
	transitBusSourceId,
} from "../layers/transit";
import { waterLayers, waterSource, waterSourceId } from "../layers/water";
import type { MapData, TransitData } from "./data";
import { hiddenLayerIds } from "./overlayGroups";
import { theme } from "./theme";

/** The only interactive layers: hover, click and selection of localities. */
export const interactiveLayerIds = [suburbsFillLayerId] as const;

/**
 * Absolute URL for the shopping sprite: MapLibre rejects a relative sprite
 * URL ("Invalid sprite URL … must be absolute"), the same rule the tile
 * protocol follows (src/map/tileProtocol.ts `absoluteUrl`). Node (the
 * unit tests) has no origin and keeps the path as built.
 */
export const absoluteSpriteUrl = (path: string): string =>
	typeof window === "undefined"
		? path
		: `${new URL(window.location.href).origin}${path}`;

/** Extra runtime inputs of the style beyond the phased datasets. */
export type StyleInputs = {
	/** the lazily loaded transit line files (empty until their zoom) */
	transit?: TransitData;
	/** the lazily loaded shopping index (null until zoom 14.6 with the group on) */
	shopping?: FeatureCollection | null;
	/** the curated newcomer places (Round 4 enrichment layer): null until
	 * zoom 14.6 — always on, 46 curated pins (src/layers/newcomer) */
	newcomer?: FeatureCollection | null;
	/** the everyday-services index (Round 4, the REQUEST-1 port): null until
	 * zoom 15.0 while the services overlay is on (src/layers/services) */
	services?: FeatureCollection | null;
	/** the overlay flags; a group's layers draw only while it is on */
	overlays?: Overlays;
	/** the socio-economic choropleth (main's SEIFA round, kept whole by
	 * the release merge): null until its legend switch loads the file */
	seifa?: SeifaData | null;
	/** the land-use character choropleth: likewise null until its switch loads the file */
	landUse?: LandUseData | null;
	/** the walkability choropleth: likewise null until its switch loads the file */
	walkability?: WalkabilityData | null;
	/** main's council-selection round: the picked council's stroke widths
	 * step down on narrow screens */
	phone?: boolean;
};
/** Sources of the style: only those whose data has arrived. */
const sources = (
	data: MapData,
	transit: TransitData,
	shopping: FeatureCollection | null,
	newcomer: FeatureCollection | null,
	services: FeatureCollection | null,
): StyleSpecification["sources"] => {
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
	// the detail tile set: no validated detail.json, no source (contract §4)
	if (data.detailTiles) result[detailSourceId] = detailSource(data.detailTiles);
	// the transit line files: one source per network, only once loaded
	if (transit.train)
		result[transitTrainSourceId] = transitSource(transit.train);
	if (transit.tram) result[transitTramSourceId] = transitSource(transit.tram);
	if (transit.bus) result[transitBusSourceId] = transitSource(transit.bus);
	// the shopping index: one source, only once loaded (its sprite follows
	// in buildStyle — a sprite without its layers would be bytes for
	// nothing at the opening view)
	if (shopping) result[shoppingSourceId] = shoppingSource(shopping);
	// the newcomer layer (Round 4 enrichment): one source, only once loaded —
	// the layer adds to the established set without touching it
	if (newcomer) result[newcomerSourceId] = newcomerSource(newcomer);
	// the everyday-services index (Round 4, the REQUEST-1 port): one source,
	// only once loaded while its overlay group is on
	if (services) result[servicesSourceId] = servicesSource(services);
	// the scenery: water and parks paint above the land (and the fade) as soon
	// as each collection arrives. Both sources must be registered in the same
	// style as their layers — a layer whose source is missing makes MapLibre
	// reject the whole style update (PR #37 dropped every scenery layer this
	// way until round 2; see style.test.ts "every layer's source exists").
	if (data.water) result[waterSourceId] = waterSource(data.water);
	if (data.parks) result[parksSourceId] = parksSource(data.parks);
	return result;
};

export function buildStyle(
	data: MapData,
	inputs: StyleInputs = {},
): StyleSpecification {
	const transit = inputs.transit ?? { train: null, tram: null, bus: null };
	const shopping = inputs.shopping ?? null;
	const newcomer = inputs.newcomer ?? null;
	const services = inputs.services ?? null;
	// the picked council's stroke widths step down on narrow screens
	const phone = inputs.phone ?? false;
	const builtSources = sources(data, transit, shopping, newcomer, services);
	const layers: LayerSpecification[] = [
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
		// the Greater Melbourne tint (boundary-toggle feature): above the
		// locality fills, below the scenery — water and parks keep their
		// own colours; hidden while the greaterMelbourne flag is off
		...(data.metroBoundary ? [metroEmphasisFillLayer] : []),
		// detail parks and water: above the land, below the Vicmap scenery
		// (contract §4) — the Vicmap polygons stay authoritative, the tile
		// set adds the small features Vicmap does not carry
		...(data.detailTiles ? detailSurfaceLayers : []),
		...(data.water ? waterLayers : []),
		...(data.parks ? parksLayers : []),
		// the socio-economic choropleth (main's SEIFA round): above the
		// land and parks, below hover/selection tints, roads and labels
		...(data.suburbs && inputs.seifa ? [seifaLayer(inputs.seifa)] : []),
		// the land-use character choropleth, in the same slot (one at a time)
		...(data.suburbs && inputs.landUse ? [landUseLayer(inputs.landUse)] : []),
		// the walkability choropleth, in the same slot (one at a time)
		...(data.suburbs && inputs.walkability ? [walkabilityLayer(inputs.walkability)] : []),
		// the City of Melbourne's tint (boundary-toggle feature): beneath
		// the picked council's tint and the locality hover/selection passes,
		// so every interactive state reads on top of it; hidden while the
		// melbourneCity flag is off
		...(data.lgas ? [melbourneFillLayer] : []),
		// the picked council's tint joins the land stack — below the
		// locality hover/selection passes so those stay readable on it
		...(data.lgas ? [lgasSelectedFillLayer] : []),
		...(data.suburbs ? suburbsHighlightLayers : []),
		...(data.centralPrecincts ? precinctsLayers : []),
		...(data.centralCity ? centralCityLayers : []),
		// the road hierarchy where streets-casing/streets-line were
		...(data.detailTiles ? detailRoadLayers : []),
		// transit lines above the roads, below the metropolitan perimeter
		...transitLayers(transit),
		// road names above the coloured lines they name (contract §4 order)
		...(data.detailTiles ? detailRoadNameLayers : []),
		...(data.metroBoundary ? [metroPerimeterLayer] : []),
		// the emphasised perimeter (boundary-toggle feature): the same
		// teal, heavier, right over the always-drawn line while the
		// greaterMelbourne flag is on
		...(data.metroBoundary ? [metroEmphasisOutlineLayer] : []),
		// stops, taxi ranks, stop and station labels and landmarks above
		// the perimeter (contract §4); the shopping pair follows them
		...(data.detailTiles ? detailStopLayers : []),
		// shopping last of the detail overlays, under the selected outline;
		// the newcomer pins (Round 4 enrichment) follow the shopping pair —
		// same symbol treatment, above the detail dots, under the outlines;
		// the everyday services (Round 4, the REQUEST-1 port) follow them,
		// and the facility dots (nameless, from the tiles) sit on top
		...(shopping ? shoppingLayers : []),
		...(newcomer ? newcomerLayers : []),
		...(services ? servicesLayers : []),
		...(data.detailTiles ? detailFacilityLayers : []),
		// the City of Melbourne's municipal boundary (boundary-toggle
		// feature): beneath the picked council's blue pair, above the
		// shopping labels, so the municipality reads against its neighbours
		// while the melbourneCity flag is on
		...(data.lgas
			? [melbourneCasingLayer(phone), melbourneOutlineLayer(phone)]
			: []),
		// the picked council's blue outline is the strongest geographic
		// outline; only a selected locality's outline sits above it
		...(data.lgas
			? [lgasSelectedCasingLayer(phone), lgasSelectedOutlineLayer(phone)]
			: []),
		...(data.suburbs ? [suburbsSelectedOutlineLayer] : []),
	];	return {
		version: 8,
		// the shopping sprite, declared only when its data is — MapLibre
		// would otherwise fetch it for the opening view, where no shopping
		// layer exists (spec §7.4). The diffed setStyle applies the change
		// as a `setSprite` command when the index lands.
		...(shopping
			? {
					sprite: [
						{ id: SHOPPING_SPRITE_ID, url: absoluteSpriteUrl(shoppingSprite) },
					],
				}
			: {}),
		sources: builtSources,
		layers: withOverlayVisibility(layers, inputs.overlays),
	};
}

/**
 * Bakes the overlay flags into the group layers' layout: hidden groups'
 * layers get `visibility: none`, everything else is untouched (a copy —
 * the shared layer definitions are never mutated).
 */
const withOverlayVisibility = (
	layers: LayerSpecification[],
	overlays: Overlays | undefined,
): LayerSpecification[] => {
	if (!overlays) return layers;
	const hidden = hiddenLayerIds(overlays);
	if (hidden.size === 0) return layers;
	return layers.map((layer) => {
		if (!hidden.has(layer.id)) return layer;
		const previous =
			"layout" in layer && layer.layout !== undefined
				? { ...layer.layout }
				: {};
		return {
			...layer,
			layout: { ...previous, visibility: "none" },
		} as LayerSpecification;
	});
};

/** Which datasets a layerOrder model includes. */
export type LayerOrderOptions = {
	fade?: boolean;
	detail?: boolean;
	transit?: { train?: boolean; tram?: boolean; bus?: boolean };
	shopping?: boolean;
	/** the everyday-services index (Round 4, the REQUEST-1 port) */
	services?: boolean;
};

/**
 * The drawing order of layer ids, topmost last (handy in tests). Pass the
 * datasets that are present so the model matches the built style.
 */
export const layerOrder = (options: LayerOrderOptions = {}): string[] => {
	const transit = options.transit ?? {};
	return [
		"background",
		...regionalLayers.map((layer) => layer.id),
		// the fade only exists where a canvas could rasterise it
		...(options.fade ? [regionalFadeLayerId] : []),
		...lgasLayers.map((layer) => layer.id),
		...suburbsBaseLayers.map((layer) => layer.id),
		// the boundary-toggle overlays (unconditional like the lgas entries:
		// the model is compared against a style whose datasets have arrived)
		metroEmphasisFillLayerId,
		...(options.detail
			? detailSurfaceLayers.map((layer) => layer.id)
			: []),
		...waterLayers.map((layer) => layer.id),
		...parksLayers.map((layer) => layer.id),
		// the City of Melbourne's tint (boundary-toggle feature), under
		// the picked council's tint and the hover/selection passes
		melbourneFillLayerId,
		// the picked council's tint joins the land stack — below the
		// locality hover/selection passes so those stay readable on it
		lgasSelectedFillLayer.id,
		...suburbsHighlightLayers.map((layer) => layer.id),
		...precinctsLayers.map((layer) => layer.id),
		...centralCityLayers.map((layer) => layer.id),
		...(options.detail ? detailRoadLayers.map((layer) => layer.id) : []),
		...(transit.bus ? ["transit-bus-line"] : []),
		...(transit.tram ? ["transit-tram-line"] : []),
		...(transit.train
			? [
					"transit-train-casing",
					"transit-train-line",
					"transit-train-line-vline",
				]
			: []),
		...(options.detail
			? detailRoadNameLayers.map((layer) => layer.id)
			: []),
		metroPerimeterLayer.id,
		// the emphasised perimeter (boundary-toggle feature), right over it
		metroEmphasisOutlineLayerId,
		...(options.detail ? detailStopLayers.map((layer) => layer.id) : []),
		...(options.shopping ? shoppingLayers.map((layer) => layer.id) : []),
		// the everyday services and the facility dots (Round 4, the
		// REQUEST-1 port): above the shopping pair, under the outlines
		...(options.services ? servicesLayers.map((layer) => layer.id) : []),
		...(options.detail
			? detailFacilityLayers.map((layer) => layer.id)
			: []),
		// the City of Melbourne's boundary pair (boundary-toggle feature),
		// beneath the picked council's
		melbourneCasingLayerId,
		melbourneOutlineLayerId,
		// main's council-selection pair (the casing under the outline)
		lgasSelectedCasingLayerId,
		lgasSelectedOutlineLayerId,
		suburbsSelectedOutlineLayer.id,
	];
};
