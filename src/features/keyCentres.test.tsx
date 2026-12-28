// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { theme } from "../map/theme";
import { KeyCentres } from "./KeyCentres";
import type { KeyCentre } from "./scope";

const centres: KeyCentre[] = [
	{ centreId: "a", name: "Centre A", status: "existing", placeType: "metropolitan_activity_centre" },
	{ centreId: "b", name: "Centre B", status: "future", placeType: "metropolitan_activity_centre" },
];

afterEach(() => {
	cleanup();
});

describe("KeyCentres", () => {
	it("renders nothing while the list is empty", () => {
		const { container } = render(<KeyCentres centres={[]} />);
		expect(container.firstChild).toBeNull();
	});

	it("is a collapsed disclosure titled with the count", () => {
		const { getByRole } = render(<KeyCentres centres={centres} />);
		expect(getByRole("button", { name: "Key centres (2)" }).getAttribute("aria-expanded")).toBe("false");
	});

	it("marks existing and future centres by text, not colour alone", () => {
		const { getByRole, getAllByRole, getByText } = render(<KeyCentres centres={centres} />);
		fireEvent.click(getByRole("button", { name: "Key centres (2)" }));
		const items = getAllByRole("button", { name: /^Show / });
		expect(items.map((b) => b.getAttribute("data-status"))).toEqual(["existing", "future"]);
		expect(getByText("Existing centre")).toBeTruthy();
		expect(getByText("Future centre · planned")).toBeTruthy();
		/* the marker still follows the map theme */
		const marks = document.querySelectorAll<HTMLElement>(".u-list-sub .u-swatch");
		expect(marks[0]?.style.getPropertyValue("--u-swatch").trim()).toBe(theme.centreDot);
		expect(marks[1]?.style.getPropertyValue("--u-swatch").trim()).toBe(theme.centreFuture);
	});

	it("dispatches urbanica:fly-to-centre with the centreId and reports the pick", () => {
		const seen: string[] = [];
		const listener = (event: Event) => seen.push((event as CustomEvent<{ centreId: string }>).detail.centreId);
		window.addEventListener("urbanica:fly-to-centre", listener);
		const onPick = vi.fn();
		try {
			const { getByRole, getAllByRole } = render(<KeyCentres centres={centres} onPick={onPick} />);
			fireEvent.click(getByRole("button", { name: "Key centres (2)" }));
			fireEvent.click(getAllByRole("button", { name: /^Show / })[1] as HTMLElement);
		} finally {
			window.removeEventListener("urbanica:fly-to-centre", listener);
		}
		expect(seen).toEqual(["b"]);
		expect(onPick).toHaveBeenCalledWith("b");
	});
});
