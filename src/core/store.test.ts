import { beforeEach, describe, expect, it } from "vitest";
import { useSelection } from "./store";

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
