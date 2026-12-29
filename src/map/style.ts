/**
 * Assembles the full MapLibre style from the layer modules in src/layers.
 * There is no glyph server and no third-party source — geometry is GeoJSON
 * plus the self-hosted detail tiles through the `urbanica-tiles` protocol,
 * per docs/SPEC.md ("No third-party map tiles"). Drawing order, bottom-up
 * (orchestrator/CONTRACTS.md §5.1, CONTRACTS-DETAIL.md §4):
 *
 *   background → regional context → regional fade → active councils (land
 *   + internal edges) → locality outlines/fill → detail parks and water
 *   → water → parks → hover/selected tints → precincts → central city →
 *   detail roads (freeway…tram track) → transit lines (bus, tram, train)
 *   → metro perimeter → detail stops (bus, tram, station; the Session 2
 *   labels, landmarks, taxi and shopping follow here) → selected outline.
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
 * the detail tile set (no detail.json, no layers) and the transit line
 * files (loaded lazily by zoom and overlay flag, one source per network)
 * follow the same rule.
 *
 * Overlay groups (CONTRACTS-DETAIL §9): every layer of a legend group
 * takes its `layout.visibility` from the store's `overlays` flags here —
 * baked into the style rather than set imperatively, so a style rebuild
 * can never revert a toggle (see src/map/overlayGroups.ts).
 */
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import type { Overlays } from "../core/store";
import {
	centralCityLayers,
	centralCitySource,
	centralCitySourceId,
} from "../layers/central-city";
import {
	detailLandmarkLayers,
	detailRoadLayers,
	detailRoadNameLayers,
	detailSource,
	detailSourceId,
	detailStationLabelLayers,
	detailStopLayers,
	detailSurfaceLayers,
	detailTaxiDot,
	detailTaxiLabelLayers,
	detailTramStopLabelLayers,
} from "../layers/detail";
import {
	shoppingLayers,
	shoppingSource,
	shoppingSourceId,
} from "../layers/shopping";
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
	suburbsBaseLayers,
	suburbsFillLayerId,
	suburbsHighlightLayers,
	suburbsSelectedOutlineLayer,
	suburbsSource,
	suburbsSourceId,
} from "../layers/suburbs";
import {
	transitLayers,
	transitSource,
	transitTrainSourceId,
	transitTramSourceId,
	transitBusSourceId,
} from "../layers/transit";
import { waterLayers, waterSource, waterSourceId } from "../layers/water";
import type { MapData, ShoppingData, TransitData } from "./data";
import { hiddenLayerIds } from "./overlayGroups";
import { theme } from "./theme";

/** The only interactive layers: hover, click and selection of localities. */
export const interactiveLayerIds = [suburbsFillLayerId] as const;

/** Extra runtime inputs of the style beyond the phased datasets. */
export type StyleInputs = {
	/** the lazily loaded transit line files (empty until their zoom) */
	transit?: TransitData;
	/** the lazily loaded shopping source (empty until its zoom) */
	shopping?: ShoppingData;
	/** the overlay flags; a group's layers draw only while it is on */
	overlays?: Overlays;
};

/** Sources of the style: only those whose data has arrived. */
const sources = (
	data: MapData,
	transit: TransitData,
	shopping: ShoppingData | null,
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
	// the shopping source (the index's points, the class on each feature)
	if (shopping) result[shoppingSourceId] = shoppingSource(shopping);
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
	const builtSources = sources(data, transit, shopping);
	// the layers below read `shopping` (the sprite check and the group)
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
		// detail parks and water: above the land, below the Vicmap scenery
		// (contract §4) — the Vicmap polygons stay authoritative, the tile
		// set adds the small features Vicmap does not carry
		...(data.detailTiles ? detailSurfaceLayers : []),
		...(data.water ? waterLayers : []),
		...(data.parks ? parksLayers : []),
		...(data.suburbs ? suburbsHighlightLayers : []),
		...(data.centralPrecincts ? precinctsLayers : []),
		...(data.centralCity ? centralCityLayers : []),
		// the road hierarchy where streets-casing/streets-line were
		...(data.detailTiles ? detailRoadLayers : []),
		// transit lines above the roads, below the metropolitan perimeter
		...transitLayers(transit),
		...(data.metroBoundary ? [metroPerimeterLayer] : []),
		// names, stops, landmarks and shopping above the perimeter, below
		// the selected outline (contract §4's bottom-up order; the stop dots
		// are Session 1's detailStopLayers plus the Session 2 taxi dot)
		...(data.detailTiles ? detailRoadNameLayers : []),
		...(data.detailTiles ? detailStopLayers : []),
		...(data.detailTiles ? [detailTaxiDot] : []),
		...(data.detailTiles ? detailTaxiLabelLayers : []),
		...(data.detailTiles ? detailTramStopLabelLayers : []),
		...(data.detailTiles ? detailStationLabelLayers : []),
		...(data.detailTiles ? detailLandmarkLayers : []),
		...(shopping ? shoppingLayers(shopping) : []),
		...(data.suburbs ? [suburbsSelectedOutlineLayer] : []),
	];
	return {
		version: 8,
		// the shopping brand logos (contract §9): the sprite is declared
		// only when it probed good, so MapLibre never fetches a missing
		// sprite and never logs the error event. The id "default" keeps
		// the icon names unprefixed (image_manager prefixes any other id)
		...(shopping?.spriteUrl
			? { sprite: [{ id: "default", url: shopping.spriteUrl }] }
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
	shopping?: ShoppingData;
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
		...(options.detail
			? detailSurfaceLayers.map((layer) => layer.id)
			: []),
		...waterLayers.map((layer) => layer.id),
		...parksLayers.map((layer) => layer.id),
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
		metroPerimeterLayer.id,
		...(options.detail ? detailRoadNameLayers.map((l) => l.id) : []),
		...(options.detail ? detailStopLayers.map((l) => l.id) : []),
		...(options.detail ? ["detail-taxi"] : []),
		...(options.detail ? detailTaxiLabelLayers.map((l) => l.id) : []),
		...(options.detail ? detailTramStopLabelLayers.map((l) => l.id) : []),
		...(options.detail ? detailStationLabelLayers.map((l) => l.id) : []),
		...(options.detail ? detailLandmarkLayers.map((l) => l.id) : []),
		...(options.shopping ? shoppingLayers(options.shopping).map((l) => l.id) : []),
		suburbsSelectedOutlineLayer.id,
	];
};
