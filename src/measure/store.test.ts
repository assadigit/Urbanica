import { beforeEach, describe, expect, it } from "vitest";
import type { LngLat } from "../map/geometry";
import {
	DEFAULT_CIRCLES,
	DEFAULT_SPACING_M,
	MAX_CIRCLES,
	MIN_CIRCLES,
	SPACINGS_M,
	radiiOf,
	useMeasure,
} from "./store";

const { getState, setState } = useMeasure;

const A: LngLat = [144.96, -37.82];
const B: LngLat = [144.97, -37.82];
const C: LngLat = [144.97, -37.81];

const defaultCircles = {
	centre: null,
	spacing: DEFAULT_SPACING_M,
	count: DEFAULT_CIRCLES,
	suburb: null,
};

beforeEach(() => {
	setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
});

describe("activating a tool", () => {
	it("creates an empty distance path, which becomes a drawing with its first point", () => {
		getState().toggle("distance");
		expect(getState().activeTool).toBe("distance");
		expect(getState().distance).toEqual({ points: [], finished: false });
		expect(getState().hasDrawing()).toBe(false);

		getState().addPoint(A);
		expect(getState().distance?.points).toEqual([A]);
		expect(getState().hasDrawing()).toBe(true);
	});

	it("creates an empty area path the same way", () => {
		getState().toggle("area");
		expect(getState().activeTool).toBe("area");
		expect(getState().area).toEqual({ points: [], finished: false });
		expect(getState().hasDrawing()).toBe(false);
		getState().addPoint(A);
		expect(getState().hasDrawing()).toBe(true);
	});

	it("creates circles with the default count and spacing and no centre", () => {
		getState().toggle("circles");
		expect(getState().activeTool).toBe("circles");
		expect(getState().circles).toEqual(defaultCircles);
		expect(getState().hasDrawing()).toBe(false);
	});

	it("counts a circle centre as a drawing", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		expect(getState().hasDrawing()).toBe(true);
	});
});

describe("turning a tool off", () => {
	it("pressing the active tool again removes its drawing and deactivates it", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);

		getState().toggle("distance");

		expect(getState().activeTool).toBeNull();
		expect(getState().distance).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});

	it("pressing the active circles button removes the circles", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().toggle("circles");
		expect(getState().activeTool).toBeNull();
		expect(getState().circles).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});

	it("is what × and Esc do, and leaves other tools' drawings alone", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().toggle("distance");
		getState().addPoint(A);

		getState().turnOff();

		expect(getState().activeTool).toBeNull();
		expect(getState().distance).toBeNull();
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
		expect(getState().hasDrawing()).toBe(true);
	});

	it("removes only the circles when they are the active tool", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().toggle("circles");
		getState().placeCentre(A);

		getState().turnOff();

		expect(getState().activeTool).toBeNull();
		expect(getState().circles).toBeNull();
		expect(getState().distance?.points).toEqual([A]);
	});

	it("removes only the area drawing when area is the active tool", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().toggle("area");
		getState().addPoint(A);

		getState().turnOff();

		expect(getState().activeTool).toBeNull();
		expect(getState().area).toBeNull();
		expect(getState().circles?.centre).toEqual(A);
	});

	it("does nothing when no tool is active, even with drawings on the map", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().toggle("circles");
		getState().turnOff();
		expect(getState().activeTool).toBeNull();

		getState().turnOff();

		expect(getState().activeTool).toBeNull();
		expect(getState().distance?.points).toEqual([A]);
		expect(getState().hasDrawing()).toBe(true);
	});
});

describe("distance and area replace each other", () => {
	it("starting area removes the distance drawing", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);

		getState().toggle("area");

		expect(getState().activeTool).toBe("area");
		expect(getState().distance).toBeNull();
		expect(getState().area).toEqual({ points: [], finished: false });
	});

	it("starting distance removes the area drawing", () => {
		getState().toggle("area");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().addPoint(C);

		getState().toggle("distance");

		expect(getState().activeTool).toBe("distance");
		expect(getState().area).toBeNull();
		expect(getState().distance).toEqual({ points: [], finished: false });
	});

	it("does not reset a drawing of the tool being started that is still on the map", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().toggle("circles");
		getState().toggle("area");
		expect(getState().area).toEqual({ points: [], finished: false });
		getState().addPoint(B);
		getState().toggle("circles");
		getState().toggle("area");
		expect(getState().area).toEqual({ points: [B], finished: false });
	});
});

describe("circles stay while measuring", () => {
	it("keeps the circles when distance becomes active, and the line when circles do", () => {
		getState().toggle("circles");
		getState().placeCentre(A);

		getState().toggle("distance");

		expect(getState().activeTool).toBe("distance");
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });

		getState().addPoint(A);
		getState().addPoint(B);

		getState().toggle("circles");

		expect(getState().activeTool).toBe("circles");
		expect(getState().distance?.points).toEqual([A, B]);
		expect(getState().circles?.centre).toEqual(A);
	});

	it("keeps the circles when area becomes active", () => {
		getState().toggle("circles");
		getState().placeCentre(A);

		getState().toggle("area");
		getState().addPoint(B);

		expect(getState().activeTool).toBe("area");
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
	});

	it("brings an existing distance drawing back unchanged", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().finish();

		getState().toggle("circles");
		getState().toggle("distance");

		expect(getState().activeTool).toBe("distance");
		expect(getState().distance).toEqual({ points: [A, B], finished: true });
	});
});

describe("clearAll", () => {
	it("removes every drawing and turns every tool off", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().toggle("distance");
		getState().addPoint(A);

		getState().clearAll();

		expect(getState().activeTool).toBeNull();
		expect(getState().distance).toBeNull();
		expect(getState().area).toBeNull();
		expect(getState().circles).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});

	it("is harmless when nothing is drawn", () => {
		getState().clearAll();
		expect(getState().activeTool).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});
});

describe("distance points", () => {
	it("appends each tap and never mutates the previous points array", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		const before = getState().distance?.points;

		getState().addPoint(B);

		expect(before).toEqual([A]);
		expect(getState().distance?.points).toEqual([A, B]);
		expect(getState().distance?.points).not.toBe(before);
	});

	it("needs two points to finish, and the next tap starts a new line", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().finish();
		expect(getState().distance?.finished).toBe(false);

		getState().addPoint(B);
		getState().finish();
		expect(getState().distance).toEqual({ points: [A, B], finished: true });

		getState().finish();
		expect(getState().distance).toEqual({ points: [A, B], finished: true });

		getState().addPoint(C);
		expect(getState().distance).toEqual({ points: [C], finished: false });
	});

	it("undo removes the last point, un-finishes and keeps the tool active", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().finish();

		getState().undo();

		expect(getState().distance).toEqual({ points: [A], finished: false });
		expect(getState().activeTool).toBe("distance");

		getState().addPoint(C);
		expect(getState().distance?.points).toEqual([A, C]);
	});

	it("undo on an empty path is a no-op", () => {
		getState().toggle("distance");
		const empty = getState().distance;
		getState().undo();
		expect(getState().distance).toBe(empty);

		getState().addPoint(A);
		getState().undo();
		expect(getState().distance).toEqual({ points: [], finished: false });
		expect(getState().activeTool).toBe("distance");
		expect(getState().hasDrawing()).toBe(false);

		const again = getState().distance;
		getState().undo();
		expect(getState().distance).toBe(again);
	});

	it("movePoint replaces one point and ignores an index out of range", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().addPoint(C);
		const before = getState().distance?.points;

		getState().movePoint(1, [145, -38]);

		expect(getState().distance?.points).toEqual([A, [145, -38], C]);
		expect(before).toEqual([A, B, C]);
		expect(getState().distance?.points?.[0]).toBe(A);
		expect(getState().distance?.points?.[2]).toBe(C);

		getState().movePoint(3, [1, 1]);
		getState().movePoint(-1, [1, 1]);
		getState().movePoint(1.5, [1, 1]);
		getState().movePoint(Number.NaN, [1, 1]);
		expect(getState().distance?.points).toEqual([A, [145, -38], C]);
	});

	it("movePoint keeps a finished line finished", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().finish();

		getState().movePoint(1, C);

		expect(getState().distance).toEqual({ points: [A, C], finished: true });
	});
});

describe("area points", () => {
	it("needs three points to close, and the next tap starts a new shape", () => {
		getState().toggle("area");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().finish();
		expect(getState().area?.finished).toBe(false);

		getState().addPoint(C);
		getState().finish();
		expect(getState().area).toEqual({ points: [A, B, C], finished: true });

		getState().addPoint(A);
		expect(getState().area).toEqual({ points: [A], finished: false });
	});

	it("undo re-opens a closed shape and keeps the tool active", () => {
		getState().toggle("area");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().addPoint(C);
		getState().finish();

		getState().undo();

		expect(getState().area).toEqual({ points: [A, B], finished: false });
		expect(getState().activeTool).toBe("area");
	});

	it("movePoint replaces a vertex immutably", () => {
		getState().toggle("area");
		getState().addPoint(A);
		getState().addPoint(B);
		getState().addPoint(C);
		const before = getState().area?.points;

		getState().movePoint(0, [145, -38]);
		getState().movePoint(99, [1, 1]);

		expect(getState().area?.points).toEqual([[145, -38], B, C]);
		expect(before).toEqual([A, B, C]);
	});
});

describe("circles", () => {
	it("start at three circles and step by one", () => {
		getState().toggle("circles");
		expect(getState().circles?.count).toBe(3);

		getState().addCircle();
		expect(getState().circles?.count).toBe(4);

		getState().removeCircle();
		getState().removeCircle();
		expect(getState().circles?.count).toBe(2);
	});

	it("add stops at ten", () => {
		getState().toggle("circles");
		for (let i = 0; i < 20; i++) getState().addCircle();
		expect(getState().circles?.count).toBe(MAX_CIRCLES);
		expect(MAX_CIRCLES).toBe(10);
	});

	it("remove stops at one", () => {
		getState().toggle("circles");
		for (let i = 0; i < 20; i++) getState().removeCircle();
		expect(getState().circles?.count).toBe(MIN_CIRCLES);
		expect(MIN_CIRCLES).toBe(1);
	});

	it("setSpacing accepts every spacing choice", () => {
		getState().toggle("circles");
		for (const spacing of SPACINGS_M) {
			getState().setSpacing(spacing);
			expect(getState().circles?.spacing).toBe(spacing);
		}
	});

	it("setSpacing rejects values that are not spacing choices", () => {
		getState().toggle("circles");
		getState().setSpacing(2000);
		for (const bad of [0, 300, -250, 1000.5, Number.NaN]) {
			getState().setSpacing(bad);
		}
		expect(getState().circles?.spacing).toBe(2000);
	});

	it("the first centre adopts a valid viewport spacing", () => {
		getState().toggle("circles");
		getState().placeCentre(A, 2000);
		expect(getState().circles).toEqual({
			...defaultCircles,
			centre: A,
			spacing: 2000,
		});
	});

	it("the first centre ignores an invalid viewport spacing", () => {
		getState().toggle("circles");
		getState().placeCentre(A, 300);
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
	});

	it("the first centre keeps the default spacing when none is suggested", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
	});

	it("moving an existing centre keeps the spacing and clears the suburb", () => {
		getState().toggle("circles");
		getState().placeCentre(A, 1000);
		getState().centreOnSuburb(B, "Carlton");

		getState().placeCentre(C, 5000);

		expect(getState().circles).toEqual({
			...defaultCircles,
			centre: C,
			spacing: 1000,
		});
	});

	it("moveCentre creates a missing centre", () => {
		getState().toggle("circles");
		getState().moveCentre(A);
		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
	});

	it("moveCentre keeps the spacing and clears the suburb", () => {
		getState().toggle("circles");
		getState().moveCentre(A);
		getState().setSpacing(500);
		getState().centreOnSuburb(B, "Carlton");

		getState().moveCentre(C);

		expect(getState().circles).toEqual({
			...defaultCircles,
			centre: C,
			spacing: 500,
		});
	});

	it("centreOnSuburb moves the centre and names the suburb", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().setSpacing(500);

		getState().centreOnSuburb(B, "Carlton");

		expect(getState().circles).toEqual({
			...defaultCircles,
			centre: B,
			spacing: 500,
			suburb: "Carlton",
		});
	});

	it("centreOnSuburb also works before a centre was placed", () => {
		getState().toggle("circles");
		getState().centreOnSuburb(B, "Carlton");
		expect(getState().circles?.centre).toEqual(B);
		expect(getState().circles?.suburb).toBe("Carlton");
	});

	it("radiiOf lists every radius from the centre outwards", () => {
		expect(
			radiiOf({ centre: null, spacing: 500, count: 3, suburb: null }),
		).toEqual([500, 1000, 1500]);
		expect(
			radiiOf({ centre: null, spacing: 250, count: 1, suburb: null }),
		).toEqual([250]);
		expect(
			radiiOf({ centre: A, spacing: 10000, count: MAX_CIRCLES, suburb: null }),
		).toEqual([
			10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000, 90000, 100000,
		]);
	});
});

describe("announce", () => {
	it("numbers announcements from 1 and re-announces identical text under a new id", () => {
		getState().announce("850 m");
		expect(getState().announcement).toEqual({ id: 1, text: "850 m" });

		getState().announce("850 m");
		expect(getState().announcement).toEqual({ id: 2, text: "850 m" });

		getState().announce("1.24 km");
		expect(getState().announcement).toEqual({ id: 3, text: "1.24 km" });
	});
});

describe("actions for an inactive tool", () => {
	it("ignore distance and area points while circles is active", () => {
		getState().toggle("circles");
		getState().addPoint(A);
		getState().finish();
		getState().undo();
		getState().movePoint(0, A);
		expect(getState().distance).toBeNull();
		expect(getState().area).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});

	it("send points to area only: starting area has already removed the distance drawing", () => {
		getState().toggle("distance");
		getState().addPoint(A);
		getState().toggle("area");
		expect(getState().distance).toBeNull();

		getState().addPoint(B);
		getState().finish();

		expect(getState().distance).toBeNull();
		expect(getState().area?.points).toEqual([B]);
		expect(getState().area?.finished).toBe(false);
	});

	it("ignore circle changes while distance is active, even with circles on the map", () => {
		getState().toggle("circles");
		getState().placeCentre(A);
		getState().toggle("distance");

		getState().placeCentre(B, 5000);
		getState().moveCentre(B);
		getState().centreOnSuburb(B, "Carlton");
		getState().setSpacing(5000);
		getState().addCircle();
		getState().removeCircle();

		expect(getState().circles).toEqual({ ...defaultCircles, centre: A });
	});

	it("ignore every drawing action when no tool is active", () => {
		getState().addPoint(A);
		getState().finish();
		getState().undo();
		getState().movePoint(0, A);
		getState().placeCentre(A);
		getState().moveCentre(A);
		getState().centreOnSuburb(A, "Carlton");
		getState().setSpacing(500);
		getState().addCircle();
		getState().removeCircle();

		expect(getState().activeTool).toBeNull();
		expect(getState().distance).toBeNull();
		expect(getState().area).toBeNull();
		expect(getState().circles).toBeNull();
		expect(getState().hasDrawing()).toBe(false);
	});

	it("still announce with no tool active", () => {
		getState().announce("Ready");
		expect(getState().announcement).toEqual({ id: 1, text: "Ready" });
	});
});
