// Kernel unit tests (A5, refactor/a5-pipeline-kernel) — the characterisation
// and unit layer the recon plan §4 requires before any builder moves onto
// the kernel: atomic writes, the directory swap, the pinned clock, the
// pinned collation, the GTFS CSV parser and calendar rule, the tile math
// round trip, and the ArcGIS queryPages stop rules against a local http
// stub. No network, no build, nothing under public/ is touched.
import { spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { arg } from "./arg.mjs";
import { arcgisStubServer } from "./test-helpers.mjs";
import { pipelineDate, pipelineIso, pipelineNow } from "./clock.mjs";
import { compareIds, compareText, sortedReaddir } from "./compare.mjs";
import { activeServices, readGtfsCsv } from "./gtfs.mjs";
import {
	replaceDirectoryAtomic,
	writeJsonAtomic,
	writeTextAtomic,
} from "./fs.mjs";
import {
	bboxOfCoords,
	bboxOfGeometry,
	centroidOfRing,
	pointInPolygons,
	pointInRing,
	polygonsOf,
	ringArea,
} from "./geo2d.mjs";
import { asFeatureCollection, mapshaperRun } from "./mapshaper.mjs";
import {
	ensurePmtilesExtract,
	findPmtilesCli,
	pmtilesExtract,
} from "./pmtiles.mjs";
import { fetchWithRetry, sleep } from "./retry.mjs";
import { latToY, lonToX, tileOf, tileToLngLat } from "./tiles.mjs";
import { localityIndex, suburbOf } from "./locality.mjs";
import { queryPages } from "./arcgis.mjs";

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "urbanica-kernel-"));

afterEach(() => {
	vi.unstubAllEnvs();
});

// ---------------------------------------------------------------------------
// fs: atomic file writes
describe("fs writeTextAtomic / writeJsonAtomic", () => {
	it("writes a new file and overwrites an existing one whole", () => {
		const target = path.join(tmpRoot, "fs", "product.json");
		writeJsonAtomic(target, { a: 1 });
		expect(readFileSync(target, "utf8")).toBe('{"a":1}\n'); // compact + newline: the data lane's exact bytes
		writeJsonAtomic(target, { a: 2 });
		expect(readFileSync(target, "utf8")).toBe('{"a":2}\n');
		const media = path.join(tmpRoot, "fs", "media.json");
		writeJsonAtomic(media, { a: 1 }, { indent: "\t" });
		expect(readFileSync(media, "utf8")).toBe('{\n\t"a": 1\n}\n'); // the media lane's exact bytes
		expect(
			writeTextAtomic(path.join(tmpRoot, "fs", "deep", "text.txt"), "x"),
		).toBe(
			path.join(tmpRoot, "fs", "deep", "text.txt"), // parents created like writeJson does
		);
	});

	it("leaves the target intact and no temp residue when serialisation fails", () => {
		const target = path.join(tmpRoot, "fs", "intact.json");
		writeJsonAtomic(target, { keep: "me" });
		const circular = {};
		circular.self = circular;
		expect(() => writeJsonAtomic(target, circular)).toThrow();
		expect(readFileSync(target, "utf8")).toBe('{"keep":"me"}\n');
		expect(
			readdirSync(path.dirname(target)).filter((f) => f.endsWith(".tmp")),
		).toEqual([]);
	});

	it("leaves the target intact and no temp residue when the write itself fails", () => {
		const dir = path.join(tmpRoot, "fs", "locked");
		mkdirSync(dir, { recursive: true });
		const target = path.join(dir, "intact.json");
		writeJsonAtomic(target, { keep: "me" });
		chmodSync(dir, 0o555);
		try {
			expect(() => writeJsonAtomic(target, { other: 1 })).toThrow();
		} finally {
			chmodSync(dir, 0o755);
		}
		expect(readFileSync(target, "utf8")).toBe('{"keep":"me"}\n');
		expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
	});
});

// ---------------------------------------------------------------------------
// fs: atomic directory replacement
describe("fs replaceDirectoryAtomic", () => {
	it("stages, validates on the staged tree, then swaps", () => {
		const parent = path.join(tmpRoot, "swap1");
		const target = path.join(parent, "tiles");
		mkdirSync(target, { recursive: true });
		writeFileSync(path.join(target, "old.pbf"), "old");
		const validated = [];
		replaceDirectoryAtomic({
			target,
			build: (stage) => {
				writeFileSync(path.join(stage, "a.pbf"), "a");
				writeFileSync(path.join(stage, "b.pbf"), "b");
			},
			validate: (stage) => {
				validated.push(readdirSync(stage).sort());
				expect(existsSync(path.join(stage, "a.pbf"))).toBe(true);
			},
		});
		expect(validated).toEqual([["a.pbf", "b.pbf"]]); // the gate ran on the staged tree, before the swap
		expect(readdirSync(target).sort()).toEqual(["a.pbf", "b.pbf"]);
		expect(readdirSync(parent).sort()).toEqual(["tiles"]); // no stage or previous residue
	});

	it("creates the target when it does not exist", () => {
		const parent = path.join(tmpRoot, "swap2");
		const target = path.join(parent, "tiles");
		replaceDirectoryAtomic({
			target,
			build: (stage) => writeFileSync(path.join(stage, "only.pbf"), "1"),
		});
		expect(readdirSync(target)).toEqual(["only.pbf"]);
	});

	it("keeps the live target when validate throws, and sweeps the stage", () => {
		const parent = path.join(tmpRoot, "swap3");
		const target = path.join(parent, "tiles");
		mkdirSync(target, { recursive: true });
		writeFileSync(path.join(target, "live.pbf"), "live");
		expect(() =>
			replaceDirectoryAtomic({
				target,
				build: (stage) => writeFileSync(path.join(stage, "new.pbf"), "new"),
				validate: () => {
					throw new Error("budget exceeded");
				},
			}),
		).toThrow("budget exceeded");
		expect(readdirSync(target)).toEqual(["live.pbf"]); // untouched
		expect(readdirSync(parent)).toEqual(["tiles"]); // stage swept
	});

	it("sweeps stale stages of dead pids and leaves a live pid's stage alone", () => {
		const parent = path.join(tmpRoot, "swap4");
		const deadStage = path.join(parent, ".tiles-stage-9999999");
		const deadPrevious = path.join(parent, ".tiles-stage-9999999.previous");
		mkdirSync(deadStage, { recursive: true });
		mkdirSync(deadPrevious, { recursive: true });
		writeFileSync(path.join(deadStage, "junk"), "junk");
		const other = spawn("sleep", ["30"]); // a second, genuinely live process
		try {
			const otherStage = path.join(parent, `.tiles-stage-${other.pid}`);
			mkdirSync(otherStage, { recursive: true });
			writeFileSync(path.join(otherStage, "busy"), "busy");
			replaceDirectoryAtomic({
				target: path.join(parent, "tiles"),
				build: () => {},
			});
			expect(existsSync(deadStage)).toBe(false); // swept: its pid is gone
			expect(existsSync(deadPrevious)).toBe(false); // swept: its pid is gone
			expect(existsSync(otherStage)).toBe(true); // a live build's stage is never removed
			rmSync(otherStage, { recursive: true, force: true });
		} finally {
			other.kill();
		}
	});
});

// ---------------------------------------------------------------------------
// clock
describe("clock pipelineNow / pipelineIso / pipelineDate", () => {
	it("uses the wall clock when SOURCE_DATE_EPOCH is unset or empty", () => {
		const before = Date.now();
		const now = pipelineNow().getTime();
		const after = Date.now();
		expect(now).toBeGreaterThanOrEqual(before);
		expect(now).toBeLessThanOrEqual(after);
		vi.stubEnv("SOURCE_DATE_EPOCH", "");
		expect(Math.abs(pipelineNow().getTime() - Date.now())).toBeLessThan(1000);
	});

	it("pins every read to the SOURCE_DATE_EPOCH instant", () => {
		vi.stubEnv("SOURCE_DATE_EPOCH", "1767225600"); // 2026-01-01T00:00:00Z
		expect(pipelineIso()).toBe("2026-01-01T00:00:00.000Z");
		expect(pipelineDate()).toBe("2026-01-01");
		expect(pipelineNow().getTime()).toBe(1767225600000); // the same instant on every call
	});

	it("refuses a malformed or future SOURCE_DATE_EPOCH", () => {
		for (const bad of ["abc", "1.5", "-1", " ", "1767225600.0"]) {
			vi.stubEnv("SOURCE_DATE_EPOCH", bad);
			expect(() => pipelineNow(), `SOURCE_DATE_EPOCH=${bad}`).toThrow(
				/SOURCE_DATE_EPOCH/,
			);
		}
		vi.stubEnv(
			"SOURCE_DATE_EPOCH",
			String(Math.floor(Date.now() / 1000) + 3600),
		);
		expect(() => pipelineNow()).toThrow(/future/);
	});

	it("accepts the epoch of right now", () => {
		vi.stubEnv("SOURCE_DATE_EPOCH", String(Math.floor(Date.now() / 1000)));
		expect(pipelineIso()).toMatch(
			/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
		);
		expect(pipelineDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});
});

// ---------------------------------------------------------------------------
// compare
describe("compare compareText / compareIds / sortedReaddir", () => {
	it("compareText matches the default-locale order on fixtures where code-point order differs", () => {
		// the plan's own examples: case pairs and letter-vs-punctuation pairs
		const fixture = ["St Kilda", "st kilda", "Zoo", "aquarium", "Å", "Zebra"];
		for (let i = 0; i < fixture.length - 1; i++) {
			for (let j = i + 1; j < fixture.length; j++) {
				const a = fixture[i];
				const b = fixture[j];
				expect(Math.sign(compareText(a, b))).toBe(
					Math.sign(a.localeCompare(b)),
				);
				expect(Math.sign(compareText(b, a))).toBe(
					Math.sign(b.localeCompare(a)),
				);
			}
		}
		expect([...fixture].sort(compareText)).toEqual(
			[...fixture].sort((a, b) => a.localeCompare(b)),
		);
	});

	it("compareText does NOT give code-point order on those fixtures (that is the point of pinning)", () => {
		expect(compareText("Zoo", "aquarium")).toBeGreaterThan(0); // ICU: aquarium < Zoo
		expect(compareIds("Zoo", "aquarium")).toBeLessThan(0); // code point: "Z" < "a"
		expect(compareIds("a", "a")).toBe(0);
		expect(compareIds("b", "a")).toBe(1);
	});

	it("sortedReaddir is deterministic code-point order", () => {
		const dir = path.join(tmpRoot, "readdir");
		mkdirSync(dir, { recursive: true });
		for (const name of [
			"b.json",
			"A.json",
			"a.json",
			"B.json",
			"10.json",
			"2.json",
		])
			writeFileSync(path.join(dir, name), "x");
		expect(sortedReaddir(dir)).toEqual([
			"10.json",
			"2.json",
			"A.json",
			"B.json",
			"a.json",
			"b.json",
		]);
	});
});

// ---------------------------------------------------------------------------
// retry
describe("retry fetchWithRetry", () => {
	it("retries 5xx and 429 and succeeds when a later try is ok", async () => {
		const { server, requests } = await arcgisStubServer([500, 429, 200]);
		const res = await fetchWithRetry(`${server.url}/data`, {
			tries: 3,
			waitMs: 1,
		});
		expect(res.status).toBe(200);
		expect(requests.length).toBe(3);
		server.close();
	});

	it("retries a non-retryable status too — verbatim shared.mjs behaviour, the inner throw is caught by the loop's own catch", async () => {
		const { server, requests } = await arcgisStubServer([404]);
		await expect(
			fetchWithRetry(`${server.url}/data`, { tries: 3, waitMs: 1 }),
		).rejects.toThrow("HTTP 404");
		expect(requests.length).toBe(3); // not 1: 404 does not short-circuit, it burns the tries
		server.close();
	});

	it("exhausts the tries and throws the last error", async () => {
		const { server, requests } = await arcgisStubServer([500, 500, 500]);
		await expect(
			fetchWithRetry(`${server.url}/data`, { tries: 3, waitMs: 1 }),
		).rejects.toThrow("HTTP 500");
		expect(requests.length).toBe(3);
		server.close();
	});

	it("sleep resolves", async () => {
		const before = Date.now();
		await sleep(5);
		expect(Date.now() - before).toBeGreaterThanOrEqual(4);
	});
});

// ---------------------------------------------------------------------------
// gtfs
describe("gtfs readGtfsCsv", () => {
	it("handles the byte-order mark, quoted commas, embedded newlines and CRLF endings", () => {
		const file = path.join(tmpRoot, "feed.txt");
		const rows = [
			"route_id,route_short_name,route_long_name",
			'1,"1, via Loop","City Loop"',
			'2,"2","Stop\nStreet"', // embedded newline inside quotes
		];
		writeFileSync(file, `\uFEFF${rows.join("\r\n")}\r\n`); // BOM + CRLF
		expect(readGtfsCsv(file)).toEqual([
			{
				route_id: "1",
				route_short_name: "1, via Loop",
				route_long_name: "City Loop",
			},
			{ route_id: "2", route_short_name: "2", route_long_name: "Stop\nStreet" },
		]);
	});

	it("drops blank lines and empty rows", () => {
		const file = path.join(tmpRoot, "blank.txt");
		writeFileSync(file, "a,b\n1,2\n\n3,4\n,,,,\n");
		expect(readGtfsCsv(file)).toEqual([
			{ a: "1", b: "2" },
			{ a: "3", b: "4" },
		]);
	});

	it("escapes doubled quotes as one quote", () => {
		const file = path.join(tmpRoot, "quotes.txt");
		writeFileSync(file, 'name\n"say ""hi"""\n');
		expect(readGtfsCsv(file)).toEqual([{ name: 'say "hi"' }]);
	});
});

describe("gtfs activeServices", () => {
	const calendar = [
		// A runs Wednesdays; B runs every day; C never runs on a Wednesday
		{
			service_id: "A",
			wednesday: "1",
			start_date: "20260101",
			end_date: "20261231",
		},
		{
			service_id: "B",
			wednesday: "1",
			start_date: "20260101",
			end_date: "20261231",
		},
		{
			service_id: "C",
			wednesday: "0",
			start_date: "20260101",
			end_date: "20261231",
		},
	];

	it("reads the weekday field of the date and the calendar window", () => {
		expect(activeServices(calendar, [], "20260204")).toEqual(
			new Set(["A", "B"]),
		); // a Wednesday
		expect(activeServices(calendar, [], "20260205")).toEqual(new Set()); // a Thursday
		expect(activeServices(calendar, [], "20270203")).toEqual(new Set()); // outside the window
	});

	it("applies calendar_dates exceptions both ways", () => {
		const dates = [
			{ service_id: "B", date: "20260204", exception_type: "2" }, // removed on the day
			{ service_id: "C", date: "20260204", exception_type: "1" }, // added on the day
			{ service_id: "A", date: "20260205", exception_type: "1" }, // another day: ignored
		];
		expect(activeServices(calendar, dates, "20260204")).toEqual(
			new Set(["A", "C"]),
		);
	});
});

// ---------------------------------------------------------------------------
// tiles
describe("tiles lonToX / latToY / tileOf / tileToLngLat", () => {
	it("round trips a lng/lat through the tile grid at several zooms", () => {
		for (const z of [12, 14, 15]) {
			for (const [lng, lat] of [
				[144.9631, -37.8136], // Melbourne
				[0.25, 51.5], // London
				[-73.99, 40.75], // New York
			]) {
				const fx = lonToX(lng, z);
				const fy = latToY(lat, z);
				const [tx, ty] = tileOf(lng, lat, z);
				expect(tx).toBe(Math.floor(fx));
				expect(ty).toBe(Math.floor(fy));
				const back = tileToLngLat(z, tx, ty, [
					(fx - tx) * 4096,
					(fy - ty) * 4096,
				]);
				expect(back[0]).toBeCloseTo(lng, 9);
				expect(back[1]).toBeCloseTo(lat, 9);
			}
		}
	});

	it("places the grid's anchor points", () => {
		expect(tileOf(0, 0, 0)).toEqual([0, 0]);
		expect(tileOf(-180, 85.05, 12)).toEqual([0, 0]); // just inside the Web-Mercator north-west corner
		expect(tileOf(179.99, -85.05, 12)).toEqual([2 ** 12 - 1, 2 ** 12 - 1]); // just inside the south-east edge
		expect(lonToX(180, 12)).toBeCloseTo(2 ** 12, 9); // the east edge lands on the last column via floor
	});

	it("honours a custom extent", () => {
		const atDefault = tileToLngLat(15, 23630, 15226, [2048, 2048], 4096);
		const atCustom = tileToLngLat(15, 23630, 15226, [1024, 1024], 2048);
		expect(atCustom).toEqual(atDefault);
	});
});

// ---------------------------------------------------------------------------
// geo2d
describe("geo2d pointInRing / pointInPolygons", () => {
	const square = (minX, minY, maxX, maxY) => [
		[minX, minY],
		[maxX, minY],
		[maxX, maxY],
		[minX, maxY],
		[minX, minY],
	];
	const donut = {
		type: "Polygon",
		coordinates: [square(0, 0, 10, 10), square(4, 4, 6, 6)],
	};

	it("ray-casts the ring", () => {
		expect(pointInRing(square(0, 0, 10, 10), 5, 5)).toBe(true);
		expect(pointInRing(square(0, 0, 10, 10), 15, 5)).toBe(false);
		expect(pointInRing(square(0, 0, 10, 10), -1, -1)).toBe(false);
	});

	it("is hole-aware: a point in the hole is not in the polygon", () => {
		expect(pointInPolygons([5, 5], [donut])).toBe(false); // in the hole
		expect(pointInPolygons([2, 2], [donut])).toBe(true); // in the outer ring only
		expect(pointInPolygons([12, 12], [donut])).toBe(false);
		expect(pointInPolygons([2, 2], [null, donut])).toBe(true); // null geometries skipped, as shared.mjs today
		const multi = {
			type: "MultiPolygon",
			coordinates: [[square(0, 0, 2, 2)], [square(20, 20, 22, 22)]],
		};
		expect(pointInPolygons([21, 21], [multi])).toBe(true);
		expect(pointInPolygons([10, 10], [multi])).toBe(false);
	});
});

describe("geo2d bboxes, areas, centroids, polygonsOf", () => {
	it("bboxOfCoords walks any nesting", () => {
		const coords = [
			[
				[1, 2],
				[3, 4],
			],
			[[[5, -1]], [[-2, 9]]],
		];
		expect(bboxOfCoords(coords)).toEqual([-2, -1, 5, 9]);
	});

	it("bboxOfGeometry of null stays the degenerate box", () => {
		expect(bboxOfGeometry(null)).toEqual([
			Number.POSITIVE_INFINITY,
			Number.POSITIVE_INFINITY,
			Number.NEGATIVE_INFINITY,
			Number.NEGATIVE_INFINITY,
		]);
	});

	it("ringArea is the shoelace area, winding-independent", () => {
		expect(
			ringArea([
				[0, 0],
				[4, 0],
				[4, 4],
				[0, 4],
				[0, 0],
			]),
		).toBe(16);
		expect(
			ringArea([
				[0, 0],
				[0, 4],
				[4, 4],
				[4, 0],
				[0, 0],
			]),
		).toBe(16);
	});

	it("centroidOfRing is the polygon centroid with a degenerate fallback", () => {
		expect(
			centroidOfRing([
				[0, 0],
				[4, 0],
				[4, 4],
				[0, 4],
				[0, 0],
			]),
		).toEqual([2, 2]);
		expect(
			centroidOfRing([
				[1, 1],
				[2, 2],
				[3, 3],
				[1, 1],
			]),
		).toEqual([1, 1]); // zero area: first vertex
	});

	it("polygonsOf keeps the {outer, holes} view in data order", () => {
		const polys = polygonsOf({
			type: "Polygon",
			coordinates: [
				[
					[0, 0],
					[1, 0],
					[1, 1],
					[0, 0],
				],
				[
					[0.2, 0.2],
					[0.3, 0.2],
					[0.3, 0.3],
					[0.2, 0.2],
				],
			],
		});
		expect(polys).toHaveLength(1);
		expect(polys[0].holes).toHaveLength(1);
		expect(polygonsOf(null)).toEqual([]);
		expect(polygonsOf({ type: "Point", coordinates: [1, 2] })).toEqual([]);
	});
});

// ---------------------------------------------------------------------------
// locality
describe("locality localityIndex / suburbOf", () => {
	const fc = {
		type: "FeatureCollection",
		features: [
			{
				type: "Feature",
				properties: { localityName: "Carlton" },
				geometry: {
					type: "Polygon",
					coordinates: [
						[
							[0, 0],
							[10, 0],
							[10, 10],
							[0, 10],
							[0, 0],
						],
					],
				},
			},
			{
				type: "Feature",
				properties: { name: "Fitzroy" }, // the name fallback both copies share
				geometry: {
					type: "MultiPolygon",
					coordinates: [
						[
							[
								[20, 0],
								[30, 0],
								[30, 10],
								[20, 10],
								[20, 0],
							],
						],
						[
							[
								[0, 20],
								[5, 20],
								[5, 25],
								[0, 20],
							],
						],
					],
				},
			},
		],
	};
	const index = localityIndex(fc);

	it("indexes outer rings with bboxes, per part", () => {
		expect(index).toHaveLength(2);
		expect(index[1].rings).toHaveLength(2); // both MultiPolygon parts
		expect(index[0]).toMatchObject({
			name: "Carlton",
			minLon: 0,
			minLat: 0,
			maxLon: 10,
			maxLat: 10,
		});
		expect(index[1].name).toBe("Fitzroy");
	});

	it("finds the locality of a point, first match wins", () => {
		expect(suburbOf(index, 5, 5)).toBe("Carlton");
		expect(suburbOf(index, 25, 5)).toBe("Fitzroy");
		expect(suburbOf(index, 2, 22)).toBe("Fitzroy");
		expect(suburbOf(index, 15, 15)).toBeNull(); // in no polygon
		expect(suburbOf(index, 11, 11)).toBeNull(); // in Carlton's bbox but outside its ring
	});
});

// ---------------------------------------------------------------------------
// arg
describe("arg", () => {
	it("reads --flag value and --flag=value forms", () => {
		expect(arg(["--out", "/tmp/a", "--extract", "/tmp/b"], "--out")).toBe(
			"/tmp/a",
		);
		expect(arg(["--legacy=public/data/x.json"], "--legacy")).toBe(
			"public/data/x.json",
		);
	});

	it("returns the fallback only when the flag is absent", () => {
		expect(arg(["--other", "1"], "--out", "fallback")).toBe("fallback");
		expect(arg([], "--out", "fallback")).toBe("fallback");
		expect(arg([], "--out")).toBeNull(); // default fallback
	});

	it("keeps the current copies' edge behaviour: a trailing flag reads undefined, the space form wins", () => {
		expect(arg(["--force", "--out"], "--out", "fallback")).toBeUndefined();
		expect(arg(["--out=fromEquals", "--out", "fromSpace"], "--out")).toBe(
			"fromSpace",
		);
	});
});

// ---------------------------------------------------------------------------
// pmtiles
describe("pmtiles findPmtilesCli / pmtilesExtract", () => {
	it("resolves env first, skips configured 'auto', then the cache dir", () => {
		const dir = mkdtempSync(path.join(tmpRoot, "pmtiles-"));
		const envCli = path.join(dir, "env-pmtiles");
		const cached = path.join(dir, "pmtiles");
		writeFileSync(envCli, "bin");
		writeFileSync(cached, "bin");
		expect(
			findPmtilesCli({ env: envCli, configured: "/nope", cacheDir: dir }),
		).toBe(envCli);
		expect(
			findPmtilesCli({ env: "/nope", configured: "auto", cacheDir: dir }),
		).toBe(cached); // 'auto' skipped
		expect(findPmtilesCli({ env: null, configured: null, cacheDir: dir })).toBe(
			cached,
		);
	});

	it("falls back to PATH when no candidate exists", () => {
		const binDir = mkdtempSync(path.join(tmpRoot, "path-"));
		const cli = path.join(binDir, "pmtiles");
		writeFileSync(cli, "#!/bin/sh\nexit 0\n");
		chmodSync(cli, 0o755);
		const emptyCache = mkdtempSync(path.join(tmpRoot, "pmtiles-"));
		const oldPath = process.env.PATH;
		process.env.PATH = `${binDir}:${oldPath}`; // binDir first, but keep /usr/bin so `which` itself resolves
		try {
			expect(
				findPmtilesCli({ env: null, configured: null, cacheDir: emptyCache }),
			).toBe(cli);
		} finally {
			process.env.PATH = oldPath;
		}
	});

	it("ensurePmtilesExtract reuses an existing extract without touching the CLI", async () => {
		const dir = mkdtempSync(path.join(tmpRoot, "ensure-"));
		const extractPath = path.join(dir, "metro.pmtiles");
		writeFileSync(extractPath, "cached");
		const out = await ensurePmtilesExtract({
			extractPath, // the cache hit both readers start their flow with
			archiveUrl: "https://build.protomaps.build/world.pmtiles",
			region: "/repo/public/data/metro-boundary.geojson",
			minZoom: 12,
			maxZoom: 15,
			cacheDir: dir,
		});
		expect(out).toBe(extractPath);
	});

	it("pmtilesExtract builds today's exact CLI arguments", () => {
		const calls = [];
		pmtilesExtract({
			cli: "/bin/pmtiles",
			archiveUrl: "https://build.protomaps.build/world.pmtiles",
			extractPath: "/cache/metro-z12-15-20261228.pmtiles",
			region: "/repo/public/data/metro-boundary.geojson",
			minZoom: 12,
			maxZoom: 15,
			downloadThreads: 16,
			exec: (cli, args, opts) => {
				calls.push([cli, args, opts]);
			},
		});
		expect(calls).toEqual([
			[
				"/bin/pmtiles",
				[
					"extract",
					"https://build.protomaps.build/world.pmtiles",
					"/cache/metro-z12-15-20261228.pmtiles",
					"--region=/repo/public/data/metro-boundary.geojson",
					"--minzoom=12",
					"--maxzoom=15",
					"--download-threads=16",
				],
				{ stdio: "inherit" },
			],
		]);
	});
});

// ---------------------------------------------------------------------------
// mapshaper (the real CLI, already a devDependency — no network)
describe("mapshaper mapshaperRun / asFeatureCollection", () => {
	const snapshot = () =>
		readdirSync("/tmp").filter((f) => f.startsWith("urbanica-mapshaper-"));
	const fc = {
		type: "FeatureCollection",
		features: [
			{
				type: "Feature",
				properties: { name: "a" },
				geometry: {
					type: "Polygon",
					coordinates: [
						[
							[0, 0],
							[1, 0],
							[1, 1],
							[0, 0],
						],
					],
				},
			},
		],
	};

	it("runs the CLI and returns the layer as a FeatureCollection, leaving no temp dir", {
		timeout: 30_000,
	}, () => {
		const before = snapshot();
		const out = mapshaperRun({ in: fc }, ["-filter", "name == 'a'"]); // a command first, like geo.mjs's callers
		expect(out.type).toBe("FeatureCollection");
		expect(out.features).toHaveLength(1);
		expect(out.features[0].properties).toEqual({ name: "a" });
		expect(snapshot().filter((d) => !before.includes(d))).toEqual([]); // cleaned up
	});

	it("cleans the temp dir even when mapshaper fails", {
		timeout: 30_000,
	}, () => {
		const before = snapshot();
		expect(() => mapshaperRun({ in: fc }, ["-bad-command"])).toThrow();
		expect(snapshot().filter((d) => !before.includes(d))).toEqual([]); // still cleaned up
	});

	it("normalises a GeometryCollection to features with empty properties", () => {
		const out = asFeatureCollection({
			type: "GeometryCollection",
			geometries: [{ type: "Point", coordinates: [1, 2] }],
		});
		expect(out).toEqual({
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: {},
					geometry: { type: "Point", coordinates: [1, 2] },
				},
			],
		});
	});

	it("passes a FeatureCollection through and rejects anything else", () => {
		const same = { type: "FeatureCollection", features: [] };
		expect(asFeatureCollection(same)).toBe(same);
		expect(() =>
			asFeatureCollection({ type: "Feature", geometry: null }),
		).toThrow(/unexpected mapshaper output type/);
	});
});

// ---------------------------------------------------------------------------
// arcgis queryPages — against a local http stub
describe("arcgis queryPages stop rules (local http stub)", () => {
	it("stop=shortPage walks until a short page, advancing by page size", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a", "b", "c"], exceededTransferLimit: true }, // full page
			{ features: ["d", "e", "f"], exceededTransferLimit: true }, // full page
			{ features: ["g"], exceededTransferLimit: true }, // short WITH the flag: shortPage stops anyway
		]);
		const { features, pageLog } = await queryPages({
			url: `${server.url}/query`,
			params: { where: "1=1", outFields: "*", f: "geojson" },
			maxPageSize: 3,
			pageSleepMs: 0,
		});
		expect(features).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
		expect(pageLog).toEqual([
			{ offset: 0, received: 3, exceededTransferLimit: true },
			{ offset: 3, received: 3, exceededTransferLimit: true },
			{ offset: 6, received: 1, exceededTransferLimit: true },
		]);
		expect(
			requests.map((r) =>
				new URL(r, server.url).searchParams.get("resultOffset"),
			),
		).toEqual(["0", "3", "6"]);
		expect(
			requests.every(
				(r) =>
					new URL(r, server.url).searchParams.get("orderByFields") ===
					"OBJECTID",
			),
		).toBe(true);
		expect(
			requests.every(
				(r) => new URL(r, server.url).searchParams.get("where") === "1=1",
			),
		).toBe(true);
		server.close();
	});

	it("orderByFields=null omits the parameter (arcgisGeojson's no-ordering semantics)", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a"], exceededTransferLimit: false },
		]);
		await queryPages({
			url: `${server.url}/query`,
			params: { where: "1=1", f: "geojson", resultRecordCount: "2000" },
			maxPageSize: 2000,
			orderByFields: null,
			pageSleepMs: 0,
		});
		const url = new URL(requests[0], server.url);
		expect(url.searchParams.has("orderByFields")).toBe(false);
		expect(url.searchParams.get("resultRecordCount")).toBe("2000"); // the caller's own param is carried through
		server.close();
	});

	it("stop=shortPageWithoutFlag continues on a flagged short page (arcgisFeatures' rule)", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a", "b"], exceededTransferLimit: true }, // short WITH the flag: continue
			{ features: ["c"], exceededTransferLimit: false }, // short without the flag: stop
		]);
		const { features } = await queryPages({
			url: `${server.url}/query`,
			maxPageSize: 3,
			stop: "shortPageWithoutFlag",
			pageSleepMs: 0,
		});
		expect(features).toEqual(["a", "b", "c"]);
		expect(requests.length).toBe(2);
		server.close();
	});

	it("advance=received walks walkability's offsets and honours the properties-plural flag", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a", "b"], properties: { exceededTransferLimits: true } }, // plural spelling, under properties
			{ features: ["c", "d"], exceededTransferLimit: true },
			{ features: ["e"], exceededTransferLimit: false },
		]);
		const { features, pageLog } = await queryPages({
			url: `${server.url}/query`,
			maxPageSize: 3,
			advance: "received",
			stop: "shortPageWithoutFlag",
			pageSleepMs: 0,
		});
		expect(features).toEqual(["a", "b", "c", "d", "e"]);
		expect(pageLog.map((p) => p.offset)).toEqual([0, 2, 4]); // walkability's offset advance
		expect(pageLog.map((p) => p.exceededTransferLimit)).toEqual([
			true,
			true,
			false,
		]);
		expect(requests.length).toBe(3);
		server.close();
	});

	it("stop=noFlag ends on any unflagged page, even a full one (seifa's ABS rule)", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a", "b", "c"], exceededTransferLimit: true },
			{ features: ["d", "e", "f"], exceededTransferLimit: false }, // full page, no flag: stop
		]);
		const { features } = await queryPages({
			url: `${server.url}/query`,
			orderByFields: "sal_code_2021", // the caller's own ordering (seifa's ABS rule)
			maxPageSize: 3,
			stop: "noFlag",
			pageSleepMs: 0,
		});
		expect(features).toEqual(["a", "b", "c", "d", "e", "f"]);
		expect(requests.length).toBe(2);
		expect(
			new URL(requests[1], server.url).searchParams.get("orderByFields"),
		).toBe("sal_code_2021");
		server.close();
	});

	it("a zero-length page ends the walk even when the flag never clears", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: [], exceededTransferLimit: true },
			{ features: ["never"], exceededTransferLimit: true }, // must not be requested
		]);
		const { features } = await queryPages({
			url: `${server.url}/query`,
			maxPageSize: 3,
			stop: "noFlag",
			pageSleepMs: 0,
		});
		expect(features).toEqual([]);
		expect(requests.length).toBe(1); // no infinite loop
		server.close();
	});

	it("reports page errors and unexpected shapes, and rejects unknown rules", async () => {
		const { server } = await arcgisStubServer([
			{ error: { code: 400, details: ["bad where"] } },
		]);
		await expect(
			queryPages({ url: `${server.url}/query`, pageSleepMs: 0 }),
		).rejects.toThrow("ArcGIS error 400");
		server.close();
		const { server: server2 } = await arcgisStubServer([{ something: "else" }]);
		await expect(
			queryPages({ url: `${server2.url}/query`, pageSleepMs: 0 }),
		).rejects.toThrow("Unexpected ArcGIS response");
		server2.close();
		await expect(
			queryPages({ url: "http://localhost/1", stop: "wrong", pageSleepMs: 0 }),
		).rejects.toThrow("unknown stop rule");
		await expect(
			queryPages({
				url: "http://localhost/1",
				advance: "wrong",
				pageSleepMs: 0,
			}),
		).rejects.toThrow("unknown advance rule");
	});

	it("calls onPage per page and uses a custom fetchJson when given one", async () => {
		const { server, requests } = await arcgisStubServer([
			{ features: ["a", "b", "c"], exceededTransferLimit: true },
			{ features: ["d"], exceededTransferLimit: false },
		]);
		const seen = [];
		let hookCalls = 0;
		const { features } = await queryPages({
			url: `${server.url}/query`,
			maxPageSize: 3,
			pageSleepMs: 0,
			fetchJson: async (url) => {
				hookCalls++; // the caller's hook (e.g. land-use's UA-headed fetch) replaces the default
				const res = await fetch(url);
				return res.json();
			},
			onPage: (page, total) => {
				seen.push({ ...page, total });
			},
		});
		expect(features).toEqual(["a", "b", "c", "d"]);
		expect(hookCalls).toBe(2);
		expect(requests.length).toBe(2);
		expect(seen).toEqual([
			{ offset: 0, received: 3, exceededTransferLimit: true, total: 3 },
			{ offset: 3, received: 1, exceededTransferLimit: false, total: 4 },
		]);
		server.close();
	});
});
