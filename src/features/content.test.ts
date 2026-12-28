import { describe, expect, it } from "vitest";
import { TILES, suburbContent } from "../core/contracts";
import { formatDate, loadContent, placeholderContent, sourceHost } from "./content";

describe("placeholderContent", () => {
	it("matches the content contract", () => {
		const parsed = suburbContent.safeParse(placeholderContent("richmond"));
		expect(parsed.success).toBe(true);
	});

	it("marks the guide line and every tile as placeholder", () => {
		const content = placeholderContent("richmond");
		expect(content.guideLine.status).toBe("placeholder");
		for (const tile of TILES) {
			expect(content.tiles[tile].status).toBe("placeholder");
		}
	});
});

describe("loadContent", () => {
	it("resolves to placeholders when no content file exists for the suburb", async () => {
		const content = await loadContent("zz-no-such-suburb");
		expect(suburbContent.parse(content).suburbId).toBe("zz-no-such-suburb");
		expect(content.guideLine.status).toBe("placeholder");
	});
});

describe("formatting helpers", () => {
	it("formats an ISO date in long Australian form", () => {
		expect(formatDate("2026-12-27")).toBe("27 December 2026");
	});

	it("falls back to the raw string for something that is not a date", () => {
		expect(formatDate("not-a-date")).toBe("not-a-date");
	});

	it("extracts the hostname of a source URL", () => {
		expect(sourceHost("https://www.vic.gov.au/page")).toBe("www.vic.gov.au");
		expect(sourceHost("not a url")).toBe("not a url");
	});
});
