/**
 * The console collector and the page-error hook of the Playwright gates.
 * Nothing is filtered, so a gate that asks for an empty list is a real
 * gate; the one documented baseline exception (the optional precincts
 * file's 404) is filtered by the map-detail round's own `watchConsole`
 * in tests/e2e/detail.ts, not here.
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import type { Page } from "@playwright/test";

export type ConsoleEntry = {
	kind: "console" | "pageerror";
	type: string;
	text: string;
	url: string;
};

const consoleLogs = new WeakMap<Page, ConsoleEntry[]>();

const consoleLog = (page: Page): ConsoleEntry[] => {
	let entries = consoleLogs.get(page);
	if (!entries) {
		entries = [];
		consoleLogs.set(page, entries);
		page.on("console", (message) => {
			entries?.push({
				kind: "console",
				type: message.type(),
				text: message.text(),
				url: message.location().url ?? "",
			});
		});
		page.on("pageerror", (error) => {
			entries?.push({
				kind: "pageerror",
				type: "error",
				text: `${error.name}: ${error.message}`,
				url: "",
			});
		});
	}
	return entries;
};

/** Every console message and uncaught page error since the collector was installed, in order. */
export const consoleMessages = (page: Page): ConsoleEntry[] => [
	...consoleLog(page),
];

/**
 * Installs the console collector (once) and returns every `console.error`
 * and uncaught page error so far — nothing is filtered, so a gate that
 * asks for an empty list is a real gate. Call it when asserting: the list
 * is a snapshot. Chromium reports a 404 response as a console error of
 * its own ("Failed to load resource…", the resource URL in `url`); a
 * test that expects a 404 names it.
 */
export const consoleErrors = (page: Page): ConsoleEntry[] =>
	consoleLog(page).filter(
		(entry) => entry.kind === "pageerror" || entry.type === "error",
	);

/** Any uncaught page error fails the test that was running (the existing suites' pattern). */
export const failOnPageError = (page: Page) => {
	page.on("pageerror", (error) => {
		throw new Error(`page error: ${error.message}`);
	});
};
