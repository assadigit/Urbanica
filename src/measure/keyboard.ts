/**
 * Which key does what while a measuring tool is active. Pure decisions: the
 * component listens on `window` in the capture phase, asks this module, and
 * calls `preventDefault()` / `stopPropagation()` only for actions other than
 * "none" (so Esc does not also clear the selected suburb and `+`/`-` do not
 * also zoom the map). See docs/features/measure/SPEC.md §3.6.
 */
import type { Tool } from "./store";

export type KeyAction =
	| { type: "off" }
	| { type: "undo" }
	| { type: "addCircle" }
	| { type: "removeCircle" }
	| { type: "addCentrePoint" }
	| { type: "none" };

/** What `document.activeElement` is: something you type into, something you activate, or anything else. */
export type TargetKind = "editable" | "activatable" | "other";

export type KeyInput = {
	/** `KeyboardEvent.key` (" ", "Escape", "Enter", "Backspace", "Delete", "+", "=", "-", "a", …) */
	key: string;
	tool: Tool | null;
	/** what `document.activeElement` is (see `classifyTarget`) */
	target: TargetKind;
	/** activeElement matches `:focus-visible` (only meaningful for "activatable") */
	focusVisible: boolean;
	/** activeElement is the map canvas */
	mapFocused: boolean;
};

const NONE = (): KeyAction => ({ type: "none" });

/**
 * The decision, in order: no tool active → nothing is ours; an editable
 * element swallows every key (even Esc); then the key decides.
 */
export function decideKey(input: KeyInput): KeyAction {
	const { key, tool, target, focusVisible, mapFocused } = input;
	if (tool === null) return NONE();
	if (target === "editable") return NONE();
	if (key === "Escape") return { type: "off" };
	const measures = tool === "distance" || tool === "area";
	if (key === "Backspace" || key === "Delete") {
		return measures ? { type: "undo" } : NONE();
	}
	if (key === " " || key === "+" || key === "=") {
		if (tool !== "circles") return NONE();
		// Space on a button or link focused by keyboard keeps its normal job;
		// a button that merely holds focus after a mouse click must not
		// swallow Space or toggle — Space adds a circle. `+`/`=` always do.
		if (key === " " && target === "activatable" && focusVisible) return NONE();
		return { type: "addCircle" };
	}
	if (key === "-") {
		return tool === "circles" ? { type: "removeCircle" } : NONE();
	}
	if (key === "Enter") {
		return mapFocused && target !== "activatable" && measures
			? { type: "addCentrePoint" }
			: NONE();
	}
	return NONE();
}

const EDITABLE_SELECTOR = [
	"input",
	"textarea",
	"select",
	'[contenteditable]:not([contenteditable="false"])',
	'[role="combobox"]',
	'[role="textbox"]',
].join(",");

const ACTIVATABLE_SELECTOR = [
	"button",
	"a[href]",
	'[role="button"]',
	'[role="link"]',
	"summary",
].join(",");

/** The element itself when `target` is one; null for anything else (and in non-DOM environments). */
const asElement = (target: EventTarget | null): Element | null => {
	if (typeof Element === "undefined" || !(target instanceof Element)) return null;
	return target;
};

/**
 * "editable" when the target is, or sits inside, an input, textarea, select,
 * contenteditable element, combobox or textbox; "activatable" when it is, or
 * sits inside, a button, link or summary. Editable wins (a button inside a
 * contenteditable block is still being typed around).
 */
export function classifyTarget(target: EventTarget | null): TargetKind {
	const element = asElement(target);
	if (!element) return "other";
	if (element.closest(EDITABLE_SELECTOR)) return "editable";
	if (element.closest(ACTIVATABLE_SELECTOR)) return "activatable";
	return "other";
}

/** `target.matches(":focus-visible")`; false when the engine does not know the pseudo-class. */
export function isFocusVisible(target: EventTarget | null): boolean {
	const element = asElement(target);
	if (!element) return false;
	try {
		return element.matches(":focus-visible");
	} catch {
		return false;
	}
}
