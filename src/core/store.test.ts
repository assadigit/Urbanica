import { beforeEach, describe, expect, it } from "vitest";
import { useCouncilSelection, useSelection } from "./store";

const { getState, setState } = useSelection;

describe("selection store", () => {
  beforeEach(() => {
    setState({ hoveredId: null, selectedId: null });
    useCouncilSelection.setState({ selectedLgaId: null });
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
