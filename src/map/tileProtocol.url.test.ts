// @vitest-environment jsdom
/**
 * Browser-path coverage for the protocol handler's fetch URL (the
 * successor of the old street-tile template test): MapLibre v6 calls
 * main-thread protocols from its worker, and inside the blob-URL worker a
 * relative URL cannot be resolved (no document base) —
 * `new Request("/data/…")` throws "Failed to parse URL". The handler must
 * hand fetch an ABSOLUTE URL of the current origin.
 */
import { describe, expect, it, vi } from "vitest";
import { loadDetailTile } from "./tileProtocol";

describe("the protocol's fetch URL in a browser context", () => {
	it("is absolute, on the current origin, with the .pbf extension", async () => {
		const seen: string[] = [];
		globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
			seen.push(url.toString());
			return new Response(new ArrayBuffer(0), {
				status: 200,
				headers: { "content-type": "application/x-protobuf" },
			});
		}) as unknown as typeof fetch;
		await loadDetailTile({ url: "urbanica-tiles://15/29577/20106" });
		expect(seen).toEqual([
			`${window.location.origin}/data/detail/15/29577/20106.pbf`,
		]);
		// a worker must be able to construct a Request from it
		expect(
			() => new Request(`${window.location.origin}/data/detail/15/29577/20106.pbf`),
		).not.toThrow();
	});
});
