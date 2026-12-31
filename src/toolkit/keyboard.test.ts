import { describe, expect, it } from "vitest";
import { decideToolkitKey } from "./keyboard";

const input = {
	key: "",
	tool: "corridor" as const,
	target: "other" as const,
	mapFocused: false,
};

describe("decideToolkitKey (§4.2's rules in the measure pattern)", () => {
	it("nothing is ours with no tool active", () => {
		expect(decideToolkitKey({ ...input, key: "Escape", tool: null }).type).toBe(
			"none",
		);
	});

	it("an editable target swallows every key, even Esc", () => {
		expect(
			decideToolkitKey({ ...input, key: "Escape", target: "editable" }).type,
		).toBe("none");
	});

	it("Esc turns the tool off; Backspace and Delete undo", () => {
		expect(decideToolkitKey({ ...input, key: "Escape" }).type).toBe("off");
		expect(decideToolkitKey({ ...input, key: "Backspace" }).type).toBe("undo");
		expect(decideToolkitKey({ ...input, key: "Delete" }).type).toBe("undo");
	});

	it("+ and = step the width up, − down — corridor only", () => {
		expect(decideToolkitKey({ ...input, key: "+" }).type).toBe("widthUp");
		expect(decideToolkitKey({ ...input, key: "=" }).type).toBe("widthUp");
		expect(decideToolkitKey({ ...input, key: "-" }).type).toBe("widthDown");
		const profile = { ...input, tool: "profile" as const };
		expect(decideToolkitKey({ ...profile, key: "+" }).type).toBe("none");
		expect(decideToolkitKey({ ...profile, key: "-" }).type).toBe("none");
	});

	it("Enter adds the view-centre point only with the map focused", () => {
		expect(decideToolkitKey({ ...input, key: "Enter" }).type).toBe("none");
		expect(
			decideToolkitKey({ ...input, key: "Enter", mapFocused: true }).type,
		).toBe("addCentrePoint");
		// an activatable element (a focused button) keeps Enter's normal job
		expect(
			decideToolkitKey({
				...input,
				key: "Enter",
				mapFocused: true,
				target: "activatable",
			}).type,
		).toBe("none");
	});

	it("Space and anything else is not ours", () => {
		expect(decideToolkitKey({ ...input, key: " " }).type).toBe("none");
		expect(decideToolkitKey({ ...input, key: "a" }).type).toBe("none");
	});
});
