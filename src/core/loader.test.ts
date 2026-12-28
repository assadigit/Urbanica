import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests, fetchDataJson } from "./loader";

/** A fetch whose body resolves only when the test lets it. */
function deferredFetch() {
  let resolve!: (value: Response) => void;
  const response = new Promise<Response>((r) => {
    resolve = r;
  });
  return { response, resolve };
}

const jsonResponse = (body: unknown, ok = true) =>
  ({ ok, json: () => Promise.resolve(body) }) as unknown as Response;

describe("shared data loader", () => {
  beforeEach(() => {
    __resetDataLoaderForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns the parsed body of a 200 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ features: [1, 2, 3] })),
    );
    await expect(fetchDataJson("/data/one.geojson")).resolves.toEqual({
      features: [1, 2, 3],
    });
  });

  it("resolves to null for a non-200 response instead of rejecting", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse("nope", false)),
    );
    await expect(fetchDataJson("/data/missing.geojson")).resolves.toBeNull();
  });

  it("resolves to null when fetch or parsing throws instead of rejecting", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(fetchDataJson("/data/one.geojson")).resolves.toBeNull();
  });

  it("shares one request between concurrent callers", async () => {
    const { response, resolve } = deferredFetch();
    const fetchMock = vi.fn(async () => response);
    vi.stubGlobal("fetch", fetchMock);

    const first = fetchDataJson("/data/suburbs.geojson");
    const second = fetchDataJson("/data/suburbs.geojson");
    resolve(jsonResponse({ type: "FeatureCollection", features: [] }));
    const [a, b] = await Promise.all([first, second]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ type: "FeatureCollection", features: [] });
    expect(b).toEqual(a);
  });

  it("serves later callers from cache without refetching", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ n: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchDataJson("/data/suburbs.geojson");
    const again = await fetchDataJson("/data/suburbs.geojson");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(again).toEqual({ n: 1 });
  });

  it("hands every caller the same object identity (parsed once)", async () => {
    const body = { type: "FeatureCollection", features: [] };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(body)));

    const a = await fetchDataJson("/data/suburbs.geojson");
    const b = await fetchDataJson("/data/suburbs.geojson");
    expect(b).toBe(a);
    expect(a).toBe(body);
  });

  it("does not cache failures, so a retry can succeed", async () => {
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(jsonResponse("boom", false))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchDataJson("/data/suburbs.geojson")).resolves.toBeNull();
    await expect(fetchDataJson("/data/suburbs.geojson")).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fetches different URLs independently", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      jsonResponse({ url }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const a = await fetchDataJson("/data/suburbs.geojson");
    const b = await fetchDataJson("/data/water.geojson");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(a).toEqual({ url: "/data/suburbs.geojson" });
    expect(b).toEqual({ url: "/data/water.geojson" });
  });
});
