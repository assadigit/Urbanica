// @vitest-environment jsdom
/**
 * Browser-path coverage for the street tile template: in a window context
 * it must come back ABSOLUTE. MapLibre v6 fetches tiles from its worker and
 * inside the blob-URL worker a relative URL cannot be resolved (no document
 * base) — `new Request("/data/…")` throws "Failed to parse URL". The node
 * tests in data.test.ts cover the relative fallback for non-window hosts.
 */
import { describe, expect, it } from "vitest";
import { loadMapData } from "./data";

const metadata = {
        layer: "streets",
        bounds: [144.9405, -37.8358, 144.9758, -37.8015],
        minzoom: 13,
        maxzoom: 16,
};

describe("street tile template in a browser context", () => {
        it("is an absolute URL on the current origin", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/streets/metadata.json")
                                ? new Response(JSON.stringify(metadata), { status: 200 })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.streetTiles).not.toBeNull();
                        const template = data.streetTiles?.template ?? "";
                        expect(template).toBe(
                                `${window.location.origin}/data/streets/{z}/{x}/{y}.pbf`,
                        );
                        // a worker must be able to construct a Request from it
                        expect(() => new Request(template.replace("{z}/{x}/{y}", "14/14789/10053"))).not.toThrow();
                } finally {
                        globalThis.fetch = original;
                }
        });
});
