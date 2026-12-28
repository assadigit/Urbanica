import { describe, expect, it } from "vitest";
import { TILES } from "../core/contracts";
import { t, tileLabels } from ".";

describe("t", () => {
	it("returns the English string for a key", () => {
		expect(t("app.name")).toBe("Urbanica");
		expect(t("content.placeholder")).toBe("Coming later");
	});

	it("fills placeholders with variables", () => {
		expect(t("home.count", { count: 489 })).toBe("489 suburbs across greater Melbourne");
		expect(t("search.noResults", { query: "Brunswick" })).toContain("Brunswick");
	});
});

describe("tileLabels", () => {
	it("labels every tile in the contract order", () => {
		for (const tile of TILES) {
			expect(tileLabels[tile].length).toBeGreaterThan(0);
		}
	});
});
