// @vitest-environment jsdom
/**
 * The selected council (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4.1): the
 * transition rules as a pure function, the store, and the fail-closed
 * resolution against the shipped councils file.
 */
import lgasRaw from "../../public/data/lgas.geojson?raw";
import type { FeatureCollection } from "geojson";
import { beforeEach, describe, expect, it } from "vitest";
import { lgaCorners } from "./flyTo";
import {
	nextSelectedLga,
	useCouncilSelection,
	type CouncilSelectionAction,
} from "./councilSelection";

/** Greater Dandenong's id in public/data/lgas.geojson (lga-<lga_code>). */
const DANDENONG = "lga-326";
const CASEY = "lga-311";

describe("nextSelectedLga", () => {
	it("selects the first council and transfers the highlight to the next", () => {
		expect(nextSelectedLga(null, { type: "council", lgaId: DANDENONG })).toBe(
			DANDENONG,
		);
		expect(
			nextSelectedLga(DANDENONG, { type: "council", lgaId: CASEY }),
		).toBe(CASEY);
	});

	it("re-picking the same council changes nothing", () => {
		expect(
			nextSelectedLga(DANDENONG, { type: "council", lgaId: DANDENONG }),
		).toBe(DANDENONG);
	});

	it("clears on a centre, a suburb and the metropolitan reset", () => {
		const actions: CouncilSelectionAction[] = [
			{ type: "centre" },
			{ type: "suburb" },
			{ type: "reset" },
		];
		for (const action of actions)
			expect(nextSelectedLga(DANDENONG, action)).toBeNull();
	});

	it("never selects an id that is not a non-empty string", () => {
		expect(
			nextSelectedLga(DANDENONG, { type: "council", lgaId: "" }),
		).toBe(DANDENONG);
		expect(
			nextSelectedLga(null, { type: "council", lgaId: "" }),
		).toBeNull();
	});
});

describe("useCouncilSelection", () => {
	beforeEach(() => useCouncilSelection.setState({ selectedLgaId: null }));

	it("select and clear drive the store; a repeated select is a no-op", () => {
		let changes = 0;
		const unsubscribe = useCouncilSelection.subscribe(() => {
			changes += 1;
		});
		useCouncilSelection.getState().select(DANDENONG);
		expect(useCouncilSelection.getState().selectedLgaId).toBe(DANDENONG);
		useCouncilSelection.getState().select(DANDENONG);
		expect(changes).toBe(1);
		useCouncilSelection.getState().clear();
		expect(useCouncilSelection.getState().selectedLgaId).toBeNull();
		useCouncilSelection.getState().clear();
		expect(changes).toBe(2);
		unsubscribe();
	});
});

describe("fail-closed resolution against the shipped file", () => {
	const lgas = JSON.parse(lgasRaw) as FeatureCollection;

	it("resolves Greater Dandenong and does not resolve an unknown id", () => {
		expect(lgaCorners(lgas, DANDENONG)).not.toBeNull();
		expect(lgaCorners(lgas, "lga-999")).toBeNull();
		const dandenong = lgas.features.find(
			(feature) =>
				(feature.properties as { lgaId?: string } | null)?.lgaId === DANDENONG,
		);
		expect(
			(dandenong?.properties as { name?: string } | null | undefined)?.name,
		).toBe("Greater Dandenong");
	});
});
