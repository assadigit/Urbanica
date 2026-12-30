/**
 * Which key does what while a toolkit tool is active (§4.2's drawing
 * rules). Pure decisions in the measure keyboard.ts pattern: the component
 * listens on `window` in the capture phase, asks this module, and calls
 * `preventDefault()` / `stopPropagation()` only for actions other than
 * "none" — so Esc does not also clear the selected suburb and `+`/`-` do
 * not also zoom the map. The target classification is the measure one,
 * imported, not copied.
 */
import {
	classifyTarget,
	isFocusVisible,
	type TargetKind,
} from "../measure/keyboard";
import type { ToolkitTool } from "./store";

export type ToolkitKeyAction =
	| { type: "off" }
	| { type: "undo" }
	| { type: "addCentrePoint" }
	| { type: "widthUp" }
	| { type: "widthDown" }
	| { type: "none" };

export type ToolkitKeyInput = {
	/** `KeyboardEvent.key` */
	key: string;
	tool: ToolkitTool | null;
	target: TargetKind;
	mapFocused: boolean;
};

const NONE = (): ToolkitKeyAction => ({ type: "none" });

/**
 * The decision, in order: no tool active → nothing is ours; an editable
 * element swallows every key (even Esc); then the key decides. The width
 * keys belong to the corridor only (§4.2). There is no Space binding
 * (nothing to add a circle of), so the focus-visible rule never applies.
 */
export function decideToolkitKey(input: ToolkitKeyInput): ToolkitKeyAction {
	const { key, tool, target, mapFocused } = input;
	if (tool === null) return NONE();
	if (target === "editable") return NONE();
	if (key === "Escape") return { type: "off" };
	if (key === "Backspace" || key === "Delete") return { type: "undo" };
	if (key === "+" || key === "=") {
		return tool === "corridor" ? { type: "widthUp" } : NONE();
	}
	if (key === "-") {
		return tool === "corridor" ? { type: "widthDown" } : NONE();
	}
	if (key === "Enter") {
		return mapFocused && target !== "activatable"
			? { type: "addCentrePoint" }
			: NONE();
	}
	return NONE();
}

export { classifyTarget, isFocusVisible };
