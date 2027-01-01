/**
 * The style-spec golden lock for `src/layers/` — the behaviour record
 * PR 1 of the A2 plan captures before any split. Every non-function
 * export of the eighteen layer index modules (layer arrays, standalone
 * filters, zoom constants, ids, label datasets) plus the outputs of the
 * layer factories at fixed inputs is locked byte-exact against
 * `src/layers/__goldens__/layer-specs.json`.
 *
 * Why: PR 2 splits `detail/index.ts` by feature group and consolidates
 * the shared style builders (`geojsonSource`, `haloTextPaint`,
 * `suburbChoroplethLayer`, …). The assembled draw order stays locked by
 * `src/map/style.test.ts` (A1's lane) and this file locks the lane's own
 * exported values — any change to a layer id, filter, paint, layout,
 * zoom or width fails here until it is shown to be intended.
 *
 * Regenerating the golden (an approved change only — the snapshot must
 * never be refreshed to make a refactor pass):
 *
 *   UPDATE_LAYER_GOLDENS=1 npx vitest run src/layers/layerSpecs.golden.test.ts
 *
 * and then re-format the file (`npx biome format --write <path>`).
 * Functions are not captured: source factories and `to*` data helpers
 * are behaviour, not spec data, and stay covered by their own unit
 * tests (e.g. `detail/index.test.ts` pins the id list, filters, zooms
 * and widths).
 */
// vitest runs this file in node; @types/node is not installed (package.json
// is orchestrator-owned), so the module's shape is declared here
declare const process: { env: Record<string, string | undefined> };
// @ts-expect-error — no type definitions for "node:fs" in this project
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import type { LandUseData } from "../features/landUse";
import type { SeifaData } from "../features/seifa";
import type { WalkabilityData } from "../features/walkability";
import * as boundaries from "./boundaries";
import * as centralCity from "./central-city";
import * as centres from "./centres";
import * as detail from "./detail";
import * as landUse from "./land-use";
import * as lgas from "./lgas";
import * as metro from "./metro";
import * as newcomer from "./newcomer";
import * as parks from "./parks";
import * as precincts from "./precincts";
import * as regional from "./regional";
import * as services from "./services";
import * as shopping from "./shopping";
import * as socioEconomic from "./socio-economic";
import * as suburbs from "./suburbs";
import * as transit from "./transit";
import * as walkability from "./walkability";
import * as water from "./water";

/**
 * The eighteen layer index modules this lane owns. The key order is
 * fixed here and the export order comes from the module namespace
 * objects (alphabetical per the ES module spec), so the serialized
 * form is stable across runs and Node versions.
 */
const MODULES = {
	boundaries,
	"central-city": centralCity,
	centres,
	detail,
	"land-use": landUse,
	lgas,
	metro,
	newcomer,
	parks,
	precincts,
	regional,
	services,
	shopping,
	"socio-economic": socioEconomic,
	suburbs,
	transit,
	water,
	walkability,
};

/** A truthy, empty collection — `transitLayers` only tests presence. */
const emptyCollection = {
	type: "FeatureCollection",
	features: [],
} as FeatureCollection;

/** Two suburbs each: enough for the colour functions to exercise both branches. */
const sampleLandUse = {
	suburbs: {
		"test-mostly": {
			label: "Mostly residential",
			dominant: "residential",
			dominantShare: 62,
		},
		"test-mixed": { label: "Mixed", dominant: "green", dominantShare: 30 },
	},
} as unknown as LandUseData;

const sampleSeifa = {
	suburbs: {
		"test-low": { decile: 3 },
		"test-high": { decile: 9 },
	},
} as unknown as SeifaData;

const sampleWalkability = {
	suburbs: {
		"test-walkable": { score: 82 },
		"test-not-rated": { notRated: true },
	},
} as unknown as WalkabilityData;

/**
 * The layer factories' outputs at fixed inputs. The phone-parameterised
 * boundary/selection builders are evaluated at both arguments; the three
 * choropleth builders at a two-suburb sample; `transitLayers` at the
 * presence combinations that change the output array.
 */
const collect = (): {
	modules: Record<string, Record<string, unknown>>;
	factories: Record<string, unknown>;
} => {
	const modules: Record<string, Record<string, unknown>> = {};
	for (const [name, module] of Object.entries(MODULES)) {
		for (const [key, value] of Object.entries(module)) {
			if (typeof value === "function") continue;
			modules[name] ??= {};
			modules[name][key] = value;
		}
	}
	const factories: Record<string, unknown> = {
		"boundaries/melbourneCasingLayer@phone=false":
			boundaries.melbourneCasingLayer(false),
		"boundaries/melbourneCasingLayer@phone=true":
			boundaries.melbourneCasingLayer(true),
		"boundaries/melbourneOutlineLayer@phone=false":
			boundaries.melbourneOutlineLayer(false),
		"boundaries/melbourneOutlineLayer@phone=true":
			boundaries.melbourneOutlineLayer(true),
		"land-use/landUseLayer@sample": landUse.landUseLayer(sampleLandUse),
		"lgas/lgasSelectedCasingLayer@phone=false":
			lgas.lgasSelectedCasingLayer(false),
		"lgas/lgasSelectedCasingLayer@phone=true":
			lgas.lgasSelectedCasingLayer(true),
		"lgas/lgasSelectedOutlineLayer@phone=false":
			lgas.lgasSelectedOutlineLayer(false),
		"lgas/lgasSelectedOutlineLayer@phone=true":
			lgas.lgasSelectedOutlineLayer(true),
		"socio-economic/seifaLayer@sample": socioEconomic.seifaLayer(sampleSeifa),
		"transit/transitLayers@all": transit.transitLayers({
			train: emptyCollection,
			tram: emptyCollection,
			bus: emptyCollection,
		}),
		"transit/transitLayers@train-only": transit.transitLayers({
			train: emptyCollection,
			tram: null,
			bus: null,
		}),
		"transit/transitLayers@none": transit.transitLayers({
			train: null,
			tram: null,
			bus: null,
		}),
		"walkability/walkabilityLayer@sample":
			walkability.walkabilityLayer(sampleWalkability),
	};
	return { modules, factories };
};

describe("src/layers style-spec golden", () => {
	it("locks every exported style spec of the eighteen layer modules byte-exact", () => {
		const path = new URL("./__goldens__/layer-specs.json", import.meta.url);
		if (process.env.UPDATE_LAYER_GOLDENS === "1") {
			mkdirSync(new URL("./__goldens__", import.meta.url), { recursive: true });
			writeFileSync(path, `${JSON.stringify(collect(), null, 2)}\n`);
		}
		const golden = JSON.parse(readFileSync(path, "utf8")) as ReturnType<
			typeof collect
		>;
		expect(JSON.stringify(collect())).toBe(JSON.stringify(golden));
	});
});
