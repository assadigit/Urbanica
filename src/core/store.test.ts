// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OVERLAY_IDS,
  OVERLAY_STORAGE_KEY,
  defaultOverlays,
  readStoredOverlays,
  useOverlays,
  useCouncilSelection,
  useSelection,
} from "./store";

const { getState, setState } = useSelection;

describe("selection store", () => {
  beforeEach(() => {
    setState({ hoveredId: null, selectedId: null });
  });

  it("starts with nothing hovered or selected", () => {
    expect(getState().hoveredId).toBeNull();
    expect(getState().selectedId).toBeNull();
  });

  it("hover sets and clears the hovered suburb", () => {
    getState().hover("carlton");
    expect(getState().hoveredId).toBe("carlton");
    getState().hover(null);
    expect(getState().hoveredId).toBeNull();
  });

  it("select sets and clears the selected suburb without touching hover", () => {
    getState().hover("carlton");
    getState().select("melbourne");
    expect(getState().selectedId).toBe("melbourne");
    expect(getState().hoveredId).toBe("carlton");
    getState().select(null);
    expect(getState().selectedId).toBeNull();
    expect(getState().hoveredId).toBe("carlton");
  });
});

describe("overlay store (contract §9, map-detail round)", () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    useOverlays.setState({ overlays: defaultOverlays() });
  });

  it("covers exactly the nine detail groups plus the two boundary overlays", () => {
    /* the REQUEST-1 port (owner ruling, 31 December 2026) adds the two
       Round 4 newcomer groups after taxi: the everyday services and the
       free facilities */
    expect([...OVERLAY_IDS]).toEqual([
      "streets",
      "transit",
      "bus",
      "shopping",
      "landmarks",
      "parks",
      "taxi",
      "services",
      "facilities",
      "melbourneCity",
      "greaterMelbourne",
    ]);
  });

  it("defaults every group on, except bus off on phones (≤768px) and the boundary overlays off everywhere", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const phone = defaultOverlays();
    expect(phone.bus).toBe(false);
    expect(phone.streets && phone.transit && phone.shopping && phone.landmarks && phone.parks && phone.taxi).toBe(true);
    /* the boundary overlays are opt-in emphases: off on first visit,
       whatever the viewport (the owner's "off - on by toggle") */
    expect(phone.melbourneCity).toBe(false);
    expect(phone.greaterMelbourne).toBe(false);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const desktop = defaultOverlays();
    expect(desktop.bus).toBe(true);
    expect(desktop.melbourneCity).toBe(false);
    expect(desktop.greaterMelbourne).toBe(false);
  });

  it("falls back to the defaults without matchMedia (SSR-safe)", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(defaultOverlays().bus).toBe(true);
  });

  it("setOverlay updates the flag and persists every flag under urbanica.overlays.v1", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    useOverlays.setState({ overlays: defaultOverlays() });
    useOverlays.getState().setOverlay("bus", false);
    expect(useOverlays.getState().overlays.bus).toBe(false);
    const stored = JSON.parse(localStorage.getItem(OVERLAY_STORAGE_KEY) ?? "null");
    expect(stored).toEqual(useOverlays.getState().overlays);
    useOverlays.getState().setOverlay("parks", false);
    expect(JSON.parse(localStorage.getItem(OVERLAY_STORAGE_KEY) ?? "null").parks).toBe(false);
  });

  it("restores stored flags per field and ignores garbage", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    localStorage.setItem(
      OVERLAY_STORAGE_KEY,
      JSON.stringify({ streets: false, taxi: false, bus: "not a boolean" }),
    );
    const restored = readStoredOverlays();
    expect(restored.streets).toBe(false);
    expect(restored.taxi).toBe(false);
    // bus falls back to the default (desktop: on); unknown keys are ignored
    expect(restored.bus).toBe(true);
    expect(restored.shopping).toBe(true);
    /* a stored choice from before the boundary overlays (no
       melbourneCity / greaterMelbourne fields) falls back per field to
       the off default — existing visitors never see them appear on */
    expect(restored.melbourneCity).toBe(false);
    expect(restored.greaterMelbourne).toBe(false);
    localStorage.setItem(
      OVERLAY_STORAGE_KEY,
      JSON.stringify({ ...defaultOverlays(), greaterMelbourne: true }),
    );
    expect(readStoredOverlays().greaterMelbourne).toBe(true);
    localStorage.setItem(OVERLAY_STORAGE_KEY, "{not json");
    expect(readStoredOverlays()).toEqual(defaultOverlays());
    localStorage.removeItem(OVERLAY_STORAGE_KEY);
    expect(readStoredOverlays()).toEqual(defaultOverlays());
  });
});

describe("council selection", () => {
  it("selecting a suburb or clearing clears the council highlight", () => {
    useCouncilSelection.getState().selectLga("lga-1");
    expect(useCouncilSelection.getState().selectedLgaId).toBe("lga-1");
    useSelection.getState().select("carlton");
    expect(useCouncilSelection.getState().selectedLgaId).toBeNull();
    useCouncilSelection.getState().selectLga("lga-2");
    useSelection.getState().select(null);
    expect(useCouncilSelection.getState().selectedLgaId).toBeNull();
  });
});
