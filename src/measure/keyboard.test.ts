// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyTarget, decideKey, isFocusVisible, type KeyInput } from "./keyboard";

/** Every key the tools could conceivably claim, plus a few nobody wants. */
const KEYS = ["Escape", "Backspace", "Delete", " ", "+", "=", "-", "Enter", "a", "ArrowUp", "Tab"];
const TOOLS = ["distance", "area", "circles"] as const;

/** A tool is active and nothing in particular has focus. */
const input = (overrides: Partial<KeyInput>): KeyInput => ({
	key: "a",
	tool: "circles",
	target: "other",
	focusVisible: false,
	mapFocused: false,
	...overrides,
});

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe("decideKey", () => {
	it("leaves every key alone when no tool is active", () => {
		for (const key of KEYS) {
			expect(decideKey(input({ key, tool: null }))).toEqual({ type: "none" });
			expect(decideKey(input({ key, tool: null, target: "editable" }))).toEqual({ type: "none" });
		}
	});

	it("leaves every key alone while an editable element has focus, even Escape", () => {
		for (const key of KEYS) {
			for (const tool of TOOLS) {
				expect(decideKey(input({ key, tool, target: "editable" }))).toEqual({ type: "none" });
			}
		}
	});

	it("Escape ignored inside the search box is not ours (so it does not clear the selected suburb either)", () => {
		const search = document.createElement("input");
		search.setAttribute("role", "combobox");
		document.body.appendChild(search);
		const target = classifyTarget(search);
		expect(target).toBe("editable");
		expect(decideKey({ key: "Escape", tool: "circles", target, focusVisible: false, mapFocused: false })).toEqual(
			{ type: "none" },
		);
	});

	it("Escape turns off whichever tool is active", () => {
		for (const tool of TOOLS) {
			expect(decideKey(input({ key: "Escape", tool }))).toEqual({ type: "off" });
		}
	});

	it("Backspace and Delete undo the last point of a distance or area measurement", () => {
		for (const key of ["Backspace", "Delete"]) {
			expect(decideKey(input({ key, tool: "distance" }))).toEqual({ type: "undo" });
			expect(decideKey(input({ key, tool: "area" }))).toEqual({ type: "undo" });
			expect(decideKey(input({ key, tool: "circles" }))).toEqual({ type: "none" });
		}
	});

	it("Space, + and = add a circle while the circles tool is active", () => {
		for (const key of [" ", "+", "="]) {
			expect(decideKey(input({ key, tool: "circles" }))).toEqual({ type: "addCircle" });
		}
	});

	it("Space, + and = are not ours while measuring distance or area", () => {
		for (const key of [" ", "+", "="]) {
			for (const tool of ["distance", "area"] as const) {
				expect(decideKey(input({ key, tool }))).toEqual({ type: "none" });
			}
		}
	});

	it("Space keeps a keyboard-focused button's normal job", () => {
		expect(decideKey(input({ key: " ", target: "activatable", focusVisible: true }))).toEqual({ type: "none" });
	});

	it("Space adds a circle on a button that only holds focus after a mouse click", () => {
		expect(decideKey(input({ key: " ", target: "activatable", focusVisible: false }))).toEqual({ type: "addCircle" });
	});

	it("focus-visible only matters for buttons and links: Space elsewhere adds a circle regardless", () => {
		expect(decideKey(input({ key: " ", target: "other", focusVisible: true }))).toEqual({ type: "addCircle" });
	});

	it("the Space exception is Space only: + and = add a circle on a keyboard-focused button too", () => {
		for (const key of ["+", "="]) {
			expect(decideKey(input({ key, target: "activatable", focusVisible: true }))).toEqual({ type: "addCircle" });
		}
	});

	it("- removes a circle while the circles tool is active, and is not ours otherwise", () => {
		expect(decideKey(input({ key: "-", tool: "circles" }))).toEqual({ type: "removeCircle" });
		expect(decideKey(input({ key: "-", tool: "distance" }))).toEqual({ type: "none" });
		expect(decideKey(input({ key: "-", tool: "area" }))).toEqual({ type: "none" });
	});

	it("Enter adds a centre point when the map itself has focus and distance or area is active", () => {
		expect(decideKey(input({ key: "Enter", tool: "distance", mapFocused: true }))).toEqual({ type: "addCentrePoint" });
		expect(decideKey(input({ key: "Enter", tool: "area", mapFocused: true }))).toEqual({ type: "addCentrePoint" });
	});

	it("Enter is not ours when the map does not have focus", () => {
		expect(decideKey(input({ key: "Enter", tool: "distance", mapFocused: false }))).toEqual({ type: "none" });
	});

	it("Enter is not ours while a button has focus", () => {
		expect(decideKey(input({ key: "Enter", tool: "distance", mapFocused: true, target: "activatable" }))).toEqual(
			{ type: "none" },
		);
	});

	it("Enter is not ours while the circles tool is active", () => {
		expect(decideKey(input({ key: "Enter", tool: "circles", mapFocused: true }))).toEqual({ type: "none" });
	});

	it("leaves every other key alone", () => {
		for (const key of ["a", "A", "ArrowUp", "Tab", "_", "\u2212", ""]) {
			for (const tool of TOOLS) {
				expect(decideKey(input({ key, tool, mapFocused: true }))).toEqual({ type: "none" });
			}
		}
	});

	it("Space right after clicking the circles button with the mouse adds a circle (spec §8)", () => {
		const button = document.createElement("button");
		document.body.appendChild(button);
		button.focus();
		button.blur();
		expect(classifyTarget(button)).toBe("activatable");
		expect(isFocusVisible(button)).toBe(false);
		expect(
			decideKey({
				key: " ",
				tool: "circles",
				target: classifyTarget(button),
				focusVisible: isFocusVisible(button),
				mapFocused: false,
			}),
		).toEqual({ type: "addCircle" });
	});
});

describe("classifyTarget", () => {
	const make = (html: string): HTMLElement => {
		document.body.innerHTML = html;
		return document.body;
	};

	it("a button inside a div is activatable, the div around it is not", () => {
		const body = make('<div id="outer"><button id="b"><span id="s">Measure</span></button></div>');
		expect(classifyTarget(body.querySelector("#b"))).toBe("activatable");
		// something inside the button activates it too
		expect(classifyTarget(body.querySelector("#s"))).toBe("activatable");
		expect(classifyTarget(body.querySelector("#outer"))).toBe("other");
	});

	it("links, summary and the button/link roles are activatable", () => {
		const body = make('<a id="a" href="/x">x</a><a id="b">x</a><details><summary id="s">y</summary></details><div id="c" role="button">z</div><div id="d" role="link">w</div>');
		expect(classifyTarget(body.querySelector("#a"))).toBe("activatable");
		expect(classifyTarget(body.querySelector("#s"))).toBe("activatable");
		expect(classifyTarget(body.querySelector("#c"))).toBe("activatable");
		expect(classifyTarget(body.querySelector("#d"))).toBe("activatable");
		// an anchor without href activates nothing
		expect(classifyTarget(body.querySelector("#b"))).toBe("other");
	});

	it("an input with the combobox role is editable", () => {
		const body = make('<input id="i" role="combobox">');
		expect(classifyTarget(body.querySelector("#i"))).toBe("editable");
	});

	it("textareas, selects and textboxes are editable", () => {
		const body = make('<textarea id="t"></textarea><select id="s"></select><div id="x" role="textbox">y</div>');
		expect(classifyTarget(body.querySelector("#t"))).toBe("editable");
		expect(classifyTarget(body.querySelector("#s"))).toBe("editable");
		expect(classifyTarget(body.querySelector("#x"))).toBe("editable");
	});

	it("a contenteditable div is editable, and so is anything inside it (even a button)", () => {
		const body = make('<div id="c" contenteditable><button id="b">x</button></div><div id="off" contenteditable="false"></div>');
		expect(classifyTarget(body.querySelector("#c"))).toBe("editable");
		// editable wins over activatable: the button sits inside something being edited
		expect(classifyTarget(body.querySelector("#b"))).toBe("editable");
		// contenteditable="false" is not editable
		expect(classifyTarget(body.querySelector("#off"))).toBe("other");
	});

	it("a plain div, the body, null and non-elements are other", () => {
		const body = make("<div id=\"d\"></div>");
		expect(classifyTarget(body.querySelector("#d"))).toBe("other");
		expect(classifyTarget(document.body)).toBe("other");
		expect(classifyTarget(null)).toBe("other");
		expect(classifyTarget(document.createTextNode("x"))).toBe("other");
		expect(classifyTarget(window)).toBe("other");
	});
});

describe("isFocusVisible", () => {
	it("is false for null and for non-elements", () => {
		expect(isFocusVisible(null)).toBe(false);
		expect(isFocusVisible(document.createTextNode("x"))).toBe(false);
		expect(isFocusVisible(window)).toBe(false);
	});

	it("follows :focus-visible on an element", () => {
		const button = document.createElement("button");
		document.body.appendChild(button);
		expect(isFocusVisible(button)).toBe(false);
		button.focus();
		expect(isFocusVisible(button)).toBe(true);
		button.blur();
		expect(isFocusVisible(button)).toBe(false);
	});

	it("is false on an engine that does not know :focus-visible", () => {
		const button = document.createElement("button");
		vi.spyOn(button, "matches").mockImplementation(() => {
			throw new SyntaxError("':focus-visible' is not a valid selector");
		});
		expect(isFocusVisible(button)).toBe(false);
	});
});
