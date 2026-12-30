// @vitest-environment jsdom
/**
 * The opening view's requests, in a window context (where the map runs):
 * it fetches public/data/detail.json with the scenery and nothing else from
 * the detail set — no /data/detail/ tile (MapLibre asks for those through
 * the urbanica-tiles protocol only where the camera shows them) and no
 * /data/transit/ file (lazy by zoom, src/layers/transit/Loader.tsx).
 */
import { describe, expect, it } from "vitest";
import { loadMapData } from "./data";

const meta = {
	bounds: [144.77783, -37.85751, 145.0415, -37.73597],
	minzoom: 14,
	maxzoom: 15,
	layers: ["water", "parks", "waterway", "roads", "rail", "stops", "landmarks", "shopping"],
};

describe("the opening view's requests", () => {
	it("fetch detail.json and no tile and no transit file", async () => {
		const original = globalThis.fetch;
		const urls: string[] = [];
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			const path = url.toString();
			urls.push(path);
			return path.endsWith("/data/detail.json")
				? new Response(JSON.stringify(meta), { status: 200 })
				: new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const data = await loadMapData();
			expect(urls.filter((u) => u.endsWith("/data/detail.json"))).toHaveLength(1);
			expect(urls.some((u) => /\/data\/detail\/\d+\/\d+\/\d+\.pbf$/.test(u))).toBe(false);
			expect(urls.some((u) => u.includes("/data/transit/"))).toBe(false);
			expect(urls.some((u) => u.includes("/data/streets") || u.includes("stations.geojson"))).toBe(false);
			expect(data.detailTiles?.template).toBe("urbanica-tiles://detail/{z}/{x}/{y}.pbf");
		} finally {
			globalThis.fetch = original;
		}
	});
});
